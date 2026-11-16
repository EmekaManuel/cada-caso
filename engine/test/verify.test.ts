import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compileRule } from '../src/compile.ts';
import { verifyRule, verifyRuleWithProgress } from '../src/verify.ts';
import { compileNetlist, hexToBytes, bytesToHex, encodeNand } from '../src/netlist.ts';
import { tableDigestOfNetlist } from '../src/digest.ts';
import { keccakHex, canonicalJson } from '../src/hash.ts';
import { fixtureText, MINI, ROOT } from './helpers.ts';

type M = { netlist: string; nIn: number; nOut: number; ruleHash: string; tableDigest: string };
const compiled = async (t: string) => { const c = await compileRule(t); return { c, m: c.manifest as unknown as M }; };
const input = (c: { certifiedJson: string }, m: M) => ({ certifiedJson: c.certifiedJson, netlistHex: m.netlist, nInChain: m.nIn, nOutChain: m.nOut, signedRuleHash: m.ruleHash });

test('table digest is the documented construction: pinned on the majority circuit, recomputed by a plain loop', () => {
  const nl = encodeNand([[2, 3], [3, 4], [2, 4], [5, 6], [8, 8], [9, 7]]);
  const c = compileNetlist(nl, 3, 1);
  const bytes = Uint8Array.from({ length: 8 }, (_, x) => c.run(x));          // 8 inputs, 1 byte each, input order
  assert.deepEqual(Array.from(bytes), [0, 0, 0, 1, 0, 1, 1, 1]);
  assert.equal(tableDigestOfNetlist(c), keccakHex(bytes));
});

test('verify: a rule passes against its own chain data, from the netlist and published document alone', async () => {
  const { c, m } = await compiled(fixtureText());
  const r = verifyRule(input(c, m));
  assert.ok(r.ok, JSON.stringify(r.checks.filter((x) => !x.ok)));
  assert.equal(r.circuitDigest, m.tableDigest);
  assert.ok(r.checks.length >= 7);
});

test('yielding verifier checks every input in order and agrees with the independent oracle, including tampering', async () => {
  const { c, m } = await compiled(fixtureText());
  const net = compileNetlist(m.netlist, m.nIn, m.nOut);
  const bytes: number[] = [];
  for (let x = 0; x < 2 ** m.nIn; x++) for (let b = 0; b < Math.ceil(m.nOut / 8); b++) bytes.push((net.run(x) >>> (b * 8)) & 255);
  const counts: number[] = [];
  const result = await verifyRuleWithProgress(input(c, m), async (checked, total) => {
    assert.equal(total, 2 ** m.nIn);
    if (counts.length) assert.ok(checked > counts.at(-1)!);
    counts.push(checked);
  });
  assert.equal(result.circuitDigest, keccakHex(Uint8Array.from(bytes)));
  assert.deepEqual(result, verifyRule(input(c, m)));
  assert.equal(counts[0], 0);
  assert.equal(counts.at(-1), 2 ** m.nIn);
  const changed = hexToBytes(m.netlist); changed[changed.length - 4] ^= 1;
  const tampered = { ...input(c, m), netlistHex: bytesToHex(changed) };
  assert.deepEqual(await verifyRuleWithProgress(tampered, async () => {}), verifyRule(tampered));
});

test('verify: every kind of tampering is caught', async () => {
  const { c, m } = await compiled(fixtureText());
  const fails = (patch: Partial<ReturnType<typeof input>>) => !verifyRule({ ...input(c, m), ...patch }).ok;
  const b = hexToBytes(m.netlist); b[b.length - 4] ^= 1;                       // a different gate wiring on chain
  assert.ok(fails({ netlistHex: bytesToHex(b) }), 'altered netlist');
  assert.ok(fails({ signedRuleHash: '0x' + '11'.repeat(32) }), 'wrong signed hash');
  assert.ok(fails({ certifiedJson: c.certifiedJson.replace('Standard late return', 'Ordinary late return') }), 'edited document');
  assert.ok(fails({ nInChain: m.nIn + 1 }), 'wrong nIn');
  assert.ok(fails({ nOutChain: m.nOut + 1 }), 'wrong nOut');
  assert.ok(fails({ netlistHex: '0x01000002' }), 'LATCH netlist');
  assert.ok(fails({ certifiedJson: '{not json' }), 'garbage document');
  assert.ok(fails({ certifiedJson: c.certifiedJson.replace('"schema":"rule-hash/2"', '"schema":"rule-hash/0"') }), 'wrong schema');
});

test('draft label cannot be removed, relabelled or contradicted by the registry', async () => {
  const { c, m } = await compiled(fixtureText().replace('status: fixture', 'status: draft'));
  const doc = JSON.parse(c.certifiedJson);
  const original = { ...input(c, m), signedDraft: true, signedDraftLabel: doc.draftLabel };
  assert.ok(verifyRule(original).ok);
  for (const patch of [{ draft: false }, { draftLabel: '' }, { statusNote: '' }, { status: 'final' }]) {
    assert.ok(!verifyRule({ ...original, certifiedJson: canonicalJson({ ...doc, ...patch }) }).ok);
  }
  assert.ok(!verifyRule({ ...original, signedDraft: false }).ok);
  assert.ok(!verifyRule({ ...original, signedDraftLabel: 'Different label' }).ok);
});

test('verify: a circuit that computes a different table fails on the digest specifically, not on a side check', async () => {
  const { c, m } = await compiled(fixtureText());
  const b = hexToBytes(m.netlist);
  b[b.length - 4] ^= 1;   // rewire the last gate: still a well-formed netlist, same sizes, different function
  const r = verifyRule({ ...input(c, m), netlistHex: bytesToHex(b) });
  assert.ok(!r.ok);
  const failed = r.checks.filter((x) => !x.ok).map((x) => x.name);
  assert.deepEqual(failed, ['the on-chain circuit, run on every input, reproduces the certified table']);
  assert.notEqual(r.circuitDigest, r.tableDigest);
});

test('verify refuses a rule over the size limit', () => {
  const doc = { schema: 'rule-hash/2', status: 'final', statusNote: '', draft: false, draftLabel: '', layout: { nIn: 25, nOut: 4 }, table: { cases: 2 ** 25, digest: '0x00' } };
  const json = JSON.stringify(doc);
  const r = verifyRule({ certifiedJson: json, netlistHex: '0x', nInChain: 25, nOutChain: 4, signedRuleHash: '0x00' });
  assert.ok(!r.ok); assert.ok(r.checks.some((x) => x.name.includes('size limit') && !x.ok));
});

test('independent check: plain Python + `cast keccak` reproduces the digest (skipped if python3 or cast is missing)', async (t) => {
  if (spawnSync('cast', ['--version']).status !== 0 || spawnSync('python3', ['--version']).status !== 0) return t.skip('python3 or cast not installed');
  const { m } = await compiled(fixtureText());
  const dir = mkdtempSync(join(tmpdir(), 'digest-'));
  writeFileSync(join(dir, 'compiled.json'), JSON.stringify(m));
  const r = spawnSync('python3', ['-I', join(ROOT, 'scripts/check-digest.py'), join(dir, 'compiled.json')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
