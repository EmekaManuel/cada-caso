import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileRule } from '../src/compile.ts';

const lagos = readFileSync('rules/drafts/notice-to-quit-lagos.rule.yaml', 'utf8');
const ndpc = readFileSync('rules/drafts/ndpc-registration-nigeria.rule.yaml', 'utf8');
const compile = (t: string) => compileRule(t, { skipSynth: true });

test('a wording can say an outcome in its own words, and that text is part of the rule hash', async () => {
  const base = await compile(lagos);
  assert.deepEqual(base.rule.wordings.map((w) => w.id), ['receiving', 'serving']);
  assert.ok(base.rule.wordings[1]!.outcomeText!.defective!.includes('serve a fresh notice'));
  assert.equal(base.rule.wordings[0]!.outcomeText, undefined);
  // changing one word of the serving text changes the hash; so does removing the wording's text
  const edited = await compile(lagos.replace('serve a fresh notice', 'serve a new notice'));
  assert.notEqual(edited.ruleHash, base.ruleHash);
  // the same table and the same questions, only different outcome text: the table digest must NOT move
  assert.equal(edited.manifest.tableDigest, base.manifest.tableDigest);
  assert.ok(base.certifiedJson.includes('serve a fresh notice'));
});

test('outcome text for an outcome that does not exist is refused', async () => {
  await assert.rejects(compile(lagos.replace('      out: This check does not cover these premises.', '      nonsense: This check does not cover these premises.')), /not an outcome/);
});

test('a rule without outcome text per wording keeps the hash it had before this feature existed', async () => {
  // the library fixture has no outcome_text; its hash is pinned by the contract fixtures in contracts/test/data
  const fx = await compile(readFileSync('rules/fixtures/library-late-fee.rule.yaml', 'utf8'));
  const pinned = JSON.parse(readFileSync('contracts/test/data/library-late-fee.json', 'utf8')).ruleHash;
  assert.equal(fx.ruleHash, pinned);
});

test('NDPC draft: 9 input bits, 512 cases, no unused encodings, INVALID-INPUT decides nothing', async () => {
  const c = await compile(ndpc);
  const s = c.manifest.stats as Record<string, number>;
  assert.equal(c.manifest.nIn, 9); assert.equal(s.encodings, 512); assert.equal(s.validCases, 512); assert.equal(s.invalidEncodings, 0);
  assert.equal(c.rule.outcomes.length + 1, 6, 'five real outcomes plus the reserved INVALID-INPUT');
  assert.equal(c.rule.reasons.length + 1, 9, 'eight reasons plus the reserved R0');
  assert.equal(c.rule.openPoints.filter((o) => /^OP/.test(o.id)).length, 15);
  assert.equal(c.rule.wordings.length, 1);
  assert.equal(c.everyCase.invalid.length, 0);
});

test('a question that changes no result is reported in the every-case document, not refused', async () => {
  const c = await compile(ndpc);
  assert.deepEqual(c.everyCase.unusedFacts.map((f) => f.fact), ['ordinary_high_type']);
  assert.match(c.markdown, /Questions that change no result/);
  assert.match(c.markdown, /Q8\./);
  // a rule where every question matters reports none
  const lib = await compile(readFileSync('rules/fixtures/library-late-fee.rule.yaml', 'utf8'));
  assert.deepEqual(lib.everyCase.unusedFacts, []);
});

test('NDPC rows decide as the draft says (spot checks, by exhaustive table lookup)', async () => {
  const c = await compile(ndpc);
  const L = c.analysis.layout, W = c.analysis.words;
  const ids = c.rule.facts.map((f) => f.id);
  const at = (a: Record<string, number>) => { let x = 0; L.facts.forEach((f, i) => { x |= (a[ids[i]!] ?? 0) << f.offset; }); return W[x]!; };
  const out = (w: number) => c.rule.outcomes[w & ((1 << L.outcomeBits) - 1)]!.id;
  const why = (w: number) => c.rule.reasons[w >>> L.outcomeBits]!.id;
  const yes = { in_scope: 1, filing_system: 1 };
  assert.equal(out(at({ in_scope: 0 })), 'outside');
  assert.equal(out(at({ in_scope: 1, filing_system: 0 })), 'not_required');
  assert.equal(why(at({ ...yes, data_subjects: 0 })), 'r3');
  assert.equal(out(at({ ...yes, data_subjects: 1 })), 'register_ohl');            // 201 to 999, no trigger
  assert.equal(out(at({ ...yes, data_subjects: 0, ict_services: 1 })), 'register_ohl');
  assert.equal(out(at({ ...yes, data_subjects: 0, ultra_high_type: 1 })), 'register_uhl'); // a fintech with few people
  assert.equal(out(at({ ...yes, data_subjects: 3, extra_high_type: 1 })), 'register_uhl'); // volume beats type
  assert.equal(out(at({ ...yes, data_subjects: 2 })), 'register_ehl');
  // Q8 never matters
  for (const d of [0, 1, 2, 3]) assert.equal(at({ ...yes, data_subjects: d, ordinary_high_type: 1 }), at({ ...yes, data_subjects: d }));
});
