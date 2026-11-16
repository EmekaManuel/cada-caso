import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseRule } from '../src/rule.ts';
import { analyze, decode, type Analysis } from '../src/table.ts';
import { Questionnaire, type Answers } from '../src/questionnaire.ts';
import { ROOT, fixtureText, MINI } from './helpers.ts';

const load = (t: string) => { const { rule } = parseRule(t); const a = analyze(rule); return { rule, a, q: new Questionnaire(a.layout, a.words) }; };

/** Independent brute-force oracle: no shared code with Questionnaire. Ranges over VALID completions only. */
function oracle(a: Analysis, answers: Answers) {
  const L = a.layout, t = new Int32Array(L.facts.length);
  const words = new Set<number>();
  for (let x = 0; x < a.size; x++) {
    if (!decode(L, x, t)) continue;                                    // valid encodings only
    if (answers.every((v, i) => v === undefined || t[i] === v)) words.add(a.words[x]!);
  }
  return words;
}
/** The tempting wrong version: completions range over every encoding, valid or not. */
function naiveSettled(a: Analysis, answers: Answers): boolean {
  const L = a.layout; const words = new Set<number>();
  for (let x = 0; x < a.size; x++) {
    let match = true;
    L.facts.forEach((f, i) => { const v = answers[i]; if (v !== undefined && ((x >>> f.offset) & ((1 << f.bits) - 1)) !== v) match = false; });
    if (match) words.add(a.words[x]!);
  }
  return words.size === 1;
}

test('settled <=> every valid completion gives one result: ALL partial answer sets of a small rule, against the oracle', () => {
  const { rule, a, q } = load(MINI);
  const ns = rule.facts.map((f) => f.values.length);
  let states = 0, settledStates = 0;
  const walk = (i: number, cur: Answers) => {
    if (i === ns.length) {
      states++;
      const ws = oracle(a, cur), st = q.status(cur);
      assert.equal(st.settled, ws.size === 1, `answers ${JSON.stringify(cur)}`);
      if (st.settled) { settledStates++; assert.equal(st.word, [...ws][0]); }
      assert.equal(st.settled, st.relevant.length === 0, 'unsettled iff some open question is relevant');
      return;
    }
    for (const v of [undefined, ...Array.from({ length: ns[i]! }, (_, k) => k)]) walk(i + 1, [...cur, v]);
  };
  walk(0, []);
  assert.equal(states, ns.reduce((n, k) => n * (k + 1), 1)); assert.ok(settledStates > 0 && settledStates < states);
});

test('the subtlety: unasked multiple-choice questions do not block settling, and the naive version proves why they would', () => {
  const { rule, a, q } = load(fixtureText());
  const idx = (id: string) => rule.facts.findIndex((f) => f.id === id);
  const staff: Answers = Array(rule.facts.length).fill(undefined); staff[idx('membership')] = 2; // staff member, nothing else asked
  const st = q.status(staff);
  assert.equal(st.settled, true, 'one answer settles it: staff are exempt whatever else is true');
  assert.equal(naiveSettled(a, staff), false, 'if invalid encodings were included, the same state could never settle');
  assert.equal(oracle(a, staff).size, 1);
  const r = q.finish(staff);
  assert.equal(r.askedMask, 0b11, 'only the two membership bits were asked');
  assert.equal(r.input, 2);
});

/** Run the questionnaire for one real case, exactly as the app would, in wording order. */
function run(q: Questionnaire, tuple: number[], order: number[]) {
  const a: Answers = Array(tuple.length).fill(undefined); let asked = 0;
  for (;;) {
    const f = q.next(a, order); if (f === null) break;
    assert.ok(q.status(a).relevant.includes(f), 'only relevant questions are asked');
    a[f] = tuple[f]; asked++;
  }
  return { a, asked };
}

for (const [name, file] of [['library fixture', null], ['Lagos draft', 'rules/drafts/notice-to-quit-lagos.rule.yaml']] as const) {
  test(`${name}: for every real case, the questionnaire settles, and every valid completion gives the stored outcome and reason`, () => {
    const text = file ? readFileSync(resolve(ROOT, file), 'utf8') : fixtureText();
    const { rule, a, q } = load(text);
    const order = rule.facts.map((_, i) => i);
    const t = new Int32Array(rule.facts.length);
    let cases = 0, totalAsked = 0, maxAsked = 0, shorter = 0;
    const checked = new Map<string, number>(); // distinct settled states, each verified once against the oracle
    for (let x = 0; x < a.size; x++) {
      if (!decode(a.layout, x, t)) continue;
      cases++;
      const { a: ans, asked } = run(q, Array.from(t), order);
      totalAsked += asked; maxAsked = Math.max(maxAsked, asked); if (asked < rule.facts.length) shorter++;
      const fin = q.finish(ans);
      assert.equal(fin.word, a.words[x], 'the settled result is the true result of the full case');
      const key = ans.map((v) => v ?? '_').join(',');
      if (!checked.has(key)) {
        const ws = oracle(a, ans);
        assert.deepEqual([...ws], [fin.word], `a valid completion of ${key} gives a different outcome or reason`);
        // the stored default-input evaluates to the same result
        assert.equal(a.words[fin.input], fin.word);
        // the public check accepts it
        const c = q.checkCertificateInputs(fin.input, fin.askedMask);
        assert.ok(c.ok, c.reason); assert.equal(c.word, fin.word);
        checked.set(key, 1);
      }
    }
    assert.equal(cases, a.validCases);
    assert.ok(shorter > 0, 'some cases must finish early');
    console.log(`    ${name}: ${rule.facts.length} questions; ${cases} cases; asked on average ${(totalAsked / cases).toFixed(2)}, at most ${maxAsked}; ${checked.size} distinct settled answer sets verified against the oracle`);
  });
}

test('certificate input check rejects every kind of dishonest or sloppy record', () => {
  const { rule, a, q } = load(fixtureText());
  const L = a.layout;
  const idx = (id: string) => rule.facts.findIndex((f) => f.id === id);
  const staff: Answers = Array(rule.facts.length).fill(undefined); staff[idx('membership')] = 2;
  const good = q.finish(staff);
  assert.ok(q.checkCertificateInputs(good.input, good.askedMask).ok);
  // an unasked bit carries a non-default value: it would assert an answer nobody gave
  assert.match(q.checkCertificateInputs(good.input | (1 << L.facts[idx('item_returned')]!.offset), good.askedMask).reason, /unasked input bit/);
  // the mask marks half of a multiple-choice question
  assert.match(q.checkCertificateInputs(0, 0b01).reason, /partly marked/);
  // a spare (invalid) encoding recorded as an answer
  assert.match(q.checkCertificateInputs(3, 0b11).reason, /unused encoding/);
  // claims a result settled when asking only a question that does not settle it
  const one: Answers = Array(rule.facts.length).fill(undefined); one[idx('item_kind')] = 0;
  assert.equal(q.status(one).settled, false);
  assert.match(q.checkCertificateInputs(q.inputOf(one), q.askedMaskOf(one)).reason, /not settled/);
  // bits outside the rule
  assert.match(q.checkCertificateInputs(1 << L.nIn, good.askedMask).reason, /outside/);
  assert.throws(() => q.finish(one), /not settled/);
});

test('a question that can never change the result is never asked', () => {
  const { rule, a, q } = load(fixtureText());
  const idx = (id: string) => rule.facts.findIndex((f) => f.id === id);
  // not returned: the item is referred before anything else matters, so later questions are irrelevant
  const ans: Answers = Array(rule.facts.length).fill(undefined);
  ans[idx('membership')] = 0; ans[idx('hardship_waiver_granted')] = 0; ans[idx('item_returned')] = 0;
  assert.equal(q.status(ans).settled, true);
  assert.equal(q.next(ans, rule.facts.map((_, i) => i)), null);
  assert.equal(oracle(a, ans).size, 1);
});
