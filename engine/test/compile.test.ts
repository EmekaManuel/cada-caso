import test from 'node:test';
import assert from 'node:assert/strict';
import { compileRule, checkNetlistAgainstTable } from '../src/compile.ts';
import { compileNetlist, hexToBytes, bytesToHex } from '../src/netlist.ts';
import { keccakHex } from '../src/hash.ts';
import { analyze } from '../src/table.ts';
import { parseRule } from '../src/rule.ts';
import { fixtureText, MINI } from './helpers.ts';

type M = { netlist: string; nIn: number; nOut: number; tableDigest: string; outcomeBits: number; reasonBits: number; invalidOutcome: number; invalidReason: number; ruleHash: string; stats: { gates: number }; signable: { ok: boolean }; verification: { exhaustive: boolean; mismatches: number } };

/** The re-check procedure printed in section 9 of every-case.md, done independently of the compiler. */
function digestFromCircuit(m: M): string {
  const c = compileNetlist(m.netlist, m.nIn, m.nOut);
  const nb = Math.ceil(m.nOut / 8), out = new Uint8Array((1 << m.nIn) * nb);
  for (let x = 0; x < 1 << m.nIn; x++) { const w = c.run(x); for (let k = 0; k < nb; k++) out[x * nb + k] = (w >>> (8 * k)) & 255; }
  return keccakHex(out);
}

test('fixture: synthesized circuit equals the table on every input, and the document re-check reproduces the digest', async () => {
  const c = await compileRule(fixtureText());
  const m = c.manifest as unknown as M;
  assert.equal(m.verification.exhaustive, true); assert.equal(m.verification.mismatches, 0);
  assert.equal(checkNetlistAgainstTable(m.netlist, c.analysis).mismatches, 0);
  assert.equal(digestFromCircuit(m), m.tableDigest);
  assert.equal(m.signable.ok, false, 'a fixture is never signable');
  assert.ok(m.stats.gates > 0 && m.stats.gates < 2000, `gates ${m.stats.gates}`);
});

test('INVALID-INPUT is produced by the real circuit for every spare encoding, and desk-style detection works', async () => {
  const c = await compileRule(fixtureText()); const m = c.manifest as unknown as M;
  const net = compileNetlist(m.netlist, m.nIn, m.nOut);
  const omask = (1 << m.outcomeBits) - 1;
  let invalid = 0;
  for (let x = 0; x < c.analysis.size; x++) {
    const w = net.run(x), outcome = w & omask, reason = w >>> m.outcomeBits;
    const isInvalidInput = c.analysis.decidedBy[x] === -2;
    assert.equal(outcome === m.invalidOutcome, isInvalidInput, `outcome code at ${x}`);   // "all ones in the outcome field" is the whole check a desk needs
    if (isInvalidInput) { invalid++; assert.equal(reason, m.invalidReason); }
  }
  assert.equal(invalid, c.analysis.invalidEncodings);
});

test('a corrupted gate is caught by the table check', async () => {
  const c = await compileRule(MINI); const m = c.manifest as unknown as M;
  const b = hexToBytes(m.netlist);
  const last = b.length - 7;                       // the final gate drives the last output bit
  b[last + 3] = b[last + 3]! === 0 ? 1 : 0;        // point its first input at a different signal
  let caught = false;
  try { caught = checkNetlistAgainstTable(bytesToHex(b), c.analysis).mismatches > 0; } catch { caught = true; }
  assert.ok(caught, 'mutation went unnoticed');
});

test('compiling twice gives the same hashes (deterministic)', async () => {
  const a = await compileRule(MINI), b = await compileRule(MINI);
  assert.equal(a.ruleHash, b.ruleHash);
  assert.equal((a.manifest as unknown as M).netlist, (b.manifest as unknown as M).netlist);
});

test('two unrelated rules compile with the same engine and nothing in common but the format', async () => {
  const [x, y] = [await compileRule(fixtureText()), await compileRule(MINI)];
  assert.notEqual(x.ruleHash, y.ruleHash);
  assert.notEqual((x.manifest as unknown as M).nIn, (y.manifest as unknown as M).nIn);
});

test('a rule wider than 16 inputs works (TapeSynth PLA mode would refuse it)', async () => {
  const n = 20, ids = Array.from({ length: n }, (_, i) => `f${i}`);
  const text = `
format: rule/1
id: wide
status: fixture
status_note: test
title: Wide
area: Testing
jurisdiction: Nowhere
jurisdiction_code: ZZ
facts:
${ids.map((i) => `  - { id: ${i}, label: Fact ${i}, kind: yes_no }`).join('\n')}
outcomes:
  - { id: p, label: P }
  - { id: q, label: Q }
  - { id: s, label: S }
reasons:
  - { id: x1, label: X1 }
  - { id: x2, label: X2 }
rows:
  - { id: R1, when: "f0 and f1 and f2", outcome: p, reason: x1, basis: test }
  - { id: R2, when: "f3 and (f4 or f19)", outcome: q, reason: x2, basis: test }
  - { id: R3, when: "f10 and not f11 and f12", outcome: s, reason: x1, basis: test }
  - { id: R4, when: always, outcome: q, reason: x1, basis: test }
wordings:
  - id: w
    title: W
    audience: tests
    questions:
${ids.map((i) => `      - { fact: ${i}, text: "Is ${i} true?", answers: { yes: "Yes", no: "No" } }`).join('\n')}
`;
  const c = await compileRule(text); const m = c.manifest as unknown as M;
  assert.equal(m.nIn, 20); assert.equal(m.verification.mismatches, 0);
  assert.equal(digestFromCircuit(m), m.tableDigest);
});

test('without synthesis nothing is signable and no circuit is claimed', async () => {
  const c = await compileRule(MINI, { skipSynth: true }); const m = c.manifest as unknown as M;
  assert.equal(m.netlist, ''); assert.equal(m.verification.exhaustive, false); assert.equal(m.signable.ok, false);
});

test('analysis of the compiled rule matches a fresh parse (no hidden state)', async () => {
  const c = await compileRule(MINI); const { rule } = parseRule(MINI);
  assert.deepEqual(Array.from(analyze(rule).words), Array.from(c.analysis.words));
});

const wideRule = (n: number) => {
  const ids = Array.from({ length: n }, (_, i) => `f${i}`);
  return `
format: rule/1
id: wide
status: fixture
status_note: test
title: Wide
area: Testing
jurisdiction: Nowhere
jurisdiction_code: ZZ
facts:
${ids.map((i) => `  - { id: ${i}, label: Fact ${i}, kind: yes_no }`).join('\n')}
outcomes:
  - { id: p, label: P }
  - { id: q, label: Q }
reasons:
  - { id: x1, label: X1 }
rows:
  - { id: R1, when: "f0 and f1 and f2", outcome: p, reason: x1, basis: test }
  - { id: R2, when: "f3 and (f4 or f${n - 1})", outcome: q, reason: x1, basis: test }
  - { id: R3, when: always, outcome: p, reason: x1, basis: test }
wordings:
  - id: w
    title: W
    audience: tests
    questions:
${ids.map((i) => `      - { fact: ${i}, text: "Is ${i} true?", answers: { yes: "Yes", no: "No" } }`).join('\n')}
`;
};

test('24 input bits (16.7M cases) are checked exhaustively; 25 is refused', async () => {
  const t0 = Date.now();
  const c = await compileRule(wideRule(24)); const m = c.manifest as unknown as M;
  assert.equal(m.nIn, 24); assert.equal((m as unknown as { verification: { cases: number; mismatches: number } }).verification.cases, 2 ** 24);
  assert.equal(digestFromCircuit(m), m.tableDigest);
  assert.ok(Date.now() - t0 < 60_000, 'must stay fast');
  await assert.rejects(() => compileRule(wideRule(25)), /more than the supported 24/);
});
