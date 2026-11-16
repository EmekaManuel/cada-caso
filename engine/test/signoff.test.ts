import test from 'node:test';
import assert from 'node:assert/strict';
import { signoffDigest, buildTypedData, gasCapFrom, signableOrReason, plainSummary, MAX_GAS_CAP, SIGNOFF_TYPE } from '../src/signoff.ts';
import { keccak_256 } from '@noble/hashes/sha3';

const M = { processor: '0x2222222222222222222222222222222222222222', circuitId: 1, ruleHash: '0x' + '33'.repeat(32), jurisdiction: '0x' + '44'.repeat(32), effectiveDate: 1700000000, outcomeBits: 3, factWidths: '0x0202' };
const REG = '0x1111111111111111111111111111111111111111';

test('EIP-712 digest: pinned known answer, also asserted by contracts/test/Digest.t.sol against the contract', () => {
  assert.equal(signoffDigest(196, REG, M), '0x0c94b3183a95fd7bc2e3d2bf5c9fe247e057181621bd2478a832aa6a7f37fa21');
});

test('every signed field, the chain and the registry address change the digest', () => {
  const base = signoffDigest(196, REG, M);
  const variants = [
    signoffDigest(1, REG, M), signoffDigest(196, '0x1111111111111111111111111111111111111112', M),
    signoffDigest(196, REG, { ...M, processor: '0x2222222222222222222222222222222222222223' }), signoffDigest(196, REG, { ...M, circuitId: 2 }),
    signoffDigest(196, REG, { ...M, ruleHash: '0x' + '34'.repeat(32) }), signoffDigest(196, REG, { ...M, jurisdiction: '0x' + '45'.repeat(32) }),
    signoffDigest(196, REG, { ...M, effectiveDate: 1700000001 }), signoffDigest(196, REG, { ...M, outcomeBits: 4 }),
    signoffDigest(196, REG, { ...M, factWidths: '0x0203' }),
  ];
  assert.equal(new Set([base, ...variants]).size, variants.length + 1);
});

test('typed data carries the same type string the contract hashes', () => {
  const td = buildTypedData(196, REG, M);
  const fields = td.types.Signoff.map((f) => `${f.type} ${f.name}`).join(',');
  assert.equal(SIGNOFF_TYPE, `Signoff(${fields})`);
  assert.equal(td.domain.chainId, 196); assert.equal(td.domain.verifyingContract, REG); assert.equal(td.primaryType, 'Signoff');
  assert.equal(td.domain.name, 'RuleRegistry');
});

test('gas cap is measured x 3 and never above the global ceiling', () => {
  assert.equal(gasCapFrom(217046), 651138);
  assert.equal(gasCapFrom(1000.2), 3001);
  assert.throws(() => gasCapFrom(MAX_GAS_CAP / 3 + 1), /ceiling/);
  assert.equal(gasCapFrom(MAX_GAS_CAP / 3), MAX_GAS_CAP);
});

test('a rule that is not final with no open points is not signable, except for a labelled test', () => {
  const draft = { status: 'draft', ruleHash: '0x', jurisdictionHash: '0x', outcomeBits: 3, factWidths: '0x01', signable: { ok: false, blockers: ['Status is "draft", not "final".', '14 open point(s) remain.'] } };
  assert.match(signableOrReason(draft, false) ?? '', /not ready to sign.*14 open point/);
  assert.equal(signableOrReason(draft, true), null);
  assert.equal(signableOrReason({ ...draft, signable: { ok: true, blockers: [] } }, false), null);
  assert.ok(keccak_256);
});

test('the gas cap is not part of what is signed', () => {
  assert.ok(!SIGNOFF_TYPE.includes('gasCap'));
  assert.ok(!buildTypedData(196, REG, M).types.Signoff.some((f) => f.name === 'gasCap'));
});

test('the plain-language summary leads with words and carries the facts the lawyer must see', () => {
  const doc = { title: 'Is this notice to quit valid?', jurisdiction: 'Lagos State, Nigeria', jurisdictionCode: 'NG-LA', table: { cases: 65536 }, rows: new Array(12), wordings: new Array(1) };
  const lines = plainSummary(doc, M, '0x' + '33'.repeat(32), 196);
  const text = lines.join('\n');
  for (const want of ['Is this notice to quit valid?', 'Lagos State, Nigeria', 'NG-LA', '2023-11-14', '65,536', '0x' + '33'.repeat(32), 'chain 196']) assert.ok(text.includes(want), want);
  assert.match(lines[0]!, /^YOU ARE ABOUT TO SIGN/);
  // no raw field names or hex blobs other than the one document hash
  assert.ok(!/outcomeBits|factWidths|0x0202/.test(text));
  assert.equal((text.match(/0x[0-9a-f]{20,}/g) ?? []).length, 1);
});

test('a publisher is told they are publishing, not certifying', () => {
  const doc = { title: 'T', jurisdiction: 'Nigeria', jurisdictionCode: 'NG', table: { cases: 512 }, rows: new Array(8), wordings: new Array(1) };
  const text = plainSummary(doc, M, '0x' + '33'.repeat(32), 196, 'publisher').join('\n');
  assert.match(text, /PUBLISH THIS RULE \(NOT AS A LAWYER\)/);
  assert.match(text, /Not certified by a lawyer/);
  assert.doesNotMatch(text, /correctly applies the law/);
  assert.match(plainSummary(doc, M, '0x' + '33'.repeat(32), 196).join('\n'), /correctly applies the law/);
});
