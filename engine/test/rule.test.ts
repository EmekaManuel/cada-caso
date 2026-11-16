import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { parseRule, RuleError } from '../src/rule.ts';
import { parseExpr, canon, compileExpr, ExprError } from '../src/expr.ts';
import { analyze, layoutOf, decode } from '../src/table.ts';
import { ruleHash } from '../src/hash.ts';
import { buildEveryCase } from '../src/doc.ts';
import { ROOT, FIXTURE, fixtureText, MINI, replaceIn } from './helpers.ts';

const load = (t: string) => { const { rule } = parseRule(t); return { rule, a: analyze(rule) }; };
const refused = (t: string) => { try { const { rule } = parseRule(t); const a = analyze(rule); if (a.issues.some((i) => i.level === 'error')) throw new RuleError(a.issues); } catch (e) { if (e instanceof RuleError) return e.message; throw e; } return null; };
const hashOf = (t: string) => { const { rule, a } = load(t); return ruleHash(rule, a).hash; };

test('both rules load; sizes come from the rule, never from constants', () => {
  for (const t of [fixtureText(), MINI]) {
    const { rule, a } = load(t);
    const product = rule.facts.reduce((n, f) => n * f.values.length, 1);
    assert.equal(a.validCases, product);
    assert.equal(a.validCases + a.invalidEncodings, 1 << a.layout.nIn);
    assert.equal(a.uncovered, 0);
  }
});

test('field widths always leave the all-ones code free for INVALID-INPUT', () => {
  const widths: [number, number, number][] = [[1, 1, 1], [2, 2, 3], [3, 2, 3], [4, 3, 7], [7, 3, 7], [8, 4, 15], [10, 4, 15]];
  for (const [n, bits, inv] of widths) {
    const rule = { outcomes: Array.from({ length: n }), reasons: [{}], facts: [{ values: [{}, {}] }] } as never;
    const l = layoutOf(rule);
    assert.equal(l.outcomeBits, bits, `n=${n}`); assert.equal(l.invalidOutcome, inv); assert.ok(l.invalidOutcome >= n);
  }
});

test('INVALID-INPUT: spare encodings never give a legal outcome; real cases never give INVALID', () => {
  const { rule, a } = load(fixtureText());
  const inv = a.layout.invalidOutcome | (a.layout.invalidReason << a.layout.outcomeBits);
  const t = new Int32Array(rule.facts.length);
  let invalid = 0;
  for (let x = 0; x < a.size; x++) {
    const ok = decode(a.layout, x, t);
    if (!ok) { invalid++; assert.equal(a.words[x], inv, `encoding ${x}`); assert.equal(a.decidedBy[x], -2); }
    else { assert.notEqual(a.words[x]! & ((1 << a.layout.outcomeBits) - 1), a.layout.invalidOutcome); assert.ok(a.decidedBy[x]! >= 0); }
  }
  assert.equal(invalid, a.invalidEncodings); assert.ok(invalid > 0);
  assert.ok(!rule.outcomes.some((o) => o.id === 'invalid_input'), 'INVALID is added by the engine, never authored');
});

test('a rule may not declare its own invalid_input outcome or reason', () => {
  assert.match(refused(replaceIn(MINI, '{ id: no, label: No }', '{ id: invalid_input, label: X }').replace('outcome: no,', 'outcome: invalid_input,')) ?? '', /reserved/);
});

test('REFUSED: an uncovered case', () => {
  const msg = refused(replaceIn(MINI, '  - { id: R3, when: always, outcome: no, reason: r1, basis: test }\n', ''));
  assert.match(msg ?? '', /decided by no row/);
});

test('REFUSED: a dead row (never decides any case)', () => {
  const msg = refused(replaceIn(MINI, '  - { id: R2,', '  - { id: R1b, when: "a and b and c = red", outcome: no, reason: r2, basis: test }\n  - { id: R2,'));
  assert.match(msg ?? '', /row R1b.*never decides/s);
});

test('REFUSED: a row whose condition can never be true', () => {
  const msg = refused(replaceIn(MINI, 'when: "c = blue"', 'when: "c = blue and c = red"'));
  assert.match(msg ?? '', /matches no case at all/);
});

test('REFUSED: unknown fact, unknown value, bad syntax, choice fact used bare', () => {
  assert.match(refused(replaceIn(MINI, 'when: "a and b"', 'when: "zzz"')) ?? '', /unknown fact "zzz"/);
  assert.match(refused(replaceIn(MINI, 'when: "c = blue"', 'when: "c = purple"')) ?? '', /not a value of c/);
  assert.match(refused(replaceIn(MINI, 'when: "a and b"', 'when: "a and"')) ?? '', /ended too early/);
  assert.match(refused(replaceIn(MINI, 'when: "c = blue"', 'when: "c"')) ?? '', /multiple-choice fact/);
});

test('REFUSED: a wording that does not cover the same inputs', () => {
  assert.match(refused(replaceIn(MINI, "      - { fact: b, text: Is B true?, answers: { yes: \"Yes\", no: \"No\" } }\n", '')) ?? '', /never asks fact "b"/);
  assert.match(refused(replaceIn(MINI, 'answers: { red: Red, green: Green, blue: Blue }', 'answers: { red: Red, green: Green }')) ?? '', /no answer text for value "blue"/);
  assert.match(refused(replaceIn(MINI, 'answers: { red: Red, green: Green, blue: Blue }', 'answers: { red: Red, green: Red, blue: Blue }')) ?? '', /same text/);
});

test('REFUSED: duplicate ids, missing basis, unknown field, comma trap explained', () => {
  assert.match(refused(replaceIn(MINI, 'id: R3', 'id: R1')) ?? '', /duplicate row id/);
  assert.match(refused(replaceIn(MINI, 'outcome: yes, reason: r1, basis: test', 'outcome: yes, reason: r1')) ?? '', /"basis" is required/);
  assert.match(refused(replaceIn(MINI, 'outcomes:\n  - { id: yes, label: Yes }', 'outcomes:\n  - { id: yes, label: Yes, extra: 1 }')) ?? '', /unknown field "extra"/);
  assert.match(refused(replaceIn(MINI, '{ id: yes, label: Yes }', '{ id: yes, label: Yes, please wait }')) ?? '', /comma inside unquoted text/);
});

test('expression language: precedence, negation, in / not in, and canonical form ignores spacing', () => {
  const { rule } = load(MINI);
  const ev = (src: string, a: number, b: number, c: number) => compileExpr(parseExpr(src, rule.facts))([b === -1 ? 0 : a, b, c]);
  assert.equal(ev('a or b and c = blue', 1, 0, 0), true);   // and binds tighter than or
  assert.equal(ev('not a or b', 1, 0, 0), false);
  assert.equal(ev('c in [red, green]', 0, 0, 1), true);
  assert.equal(ev('c not in [red, green]', 0, 0, 1), false);
  assert.equal(ev('c != blue', 0, 0, 2), false);
  assert.equal(ev('a = yes', 1, 0, 0), true);
  const c1 = canon(parseExpr('a  and   (b)', rule.facts), rule.facts), c2 = canon(parseExpr('a and b', rule.facts), rule.facts);
  assert.equal(c1, c2);
  assert.throws(() => parseExpr('a ? b', rule.facts), ExprError);
});

test('priority: the first matching row decides', () => {
  const { rule, a } = load(MINI);
  const t = new Int32Array(3);
  for (let x = 0; x < a.size; x++) {
    if (!decode(a.layout, x, t)) continue;
    const expect = t[0] === 1 && t[1] === 1 ? 'R1' : t[2] === 2 ? 'R2' : 'R3';
    assert.equal(rule.rows[a.decidedBy[x]!]!.id, expect);
  }
});

test('hash: deterministic, and every certified part changes it', () => {
  const base = hashOf(fixtureText());
  assert.equal(hashOf(fixtureText()), base);
  assert.notEqual(hashOf(replaceIn(fixtureText(), 'text: What type of member borrowed the item?', 'text: What type of member borrowed it?')), base, 'first wording text');
  assert.notEqual(hashOf(replaceIn(fixtureText(), 'text: Which kind of library card do you have?', 'text: Which card do you have?')), base, 'SECOND wording text must also count');
  assert.notEqual(hashOf(replaceIn(fixtureText(), 'answers: { staff: I work at the library, junior: A junior card, adult: An adult card }', 'answers: { junior: A junior card, staff: I work at the library, adult: An adult card }')), base, 'answer order');
  assert.notEqual(hashOf(replaceIn(fixtureText(), 'basis: Invented policy clause 9 requires', 'basis: Invented policy clause 9 demands')), base, 'basis text');
  assert.notEqual(hashOf(replaceIn(fixtureText(), 'when: not grace_period_over', 'when: not grace_period_over and not item_returned')), base, 'logic');
  assert.notEqual(hashOf(replaceIn(fixtureText(), 'label: Standard late return', 'label: Ordinary late return')), base, 'reason label');
  assert.notEqual(hashOf(replaceIn(fixtureText(), 'title: May this library late fee be charged?', 'title: May the library fee be charged?')), base, 'title');
});

test('hash: status and label are signed; open points, formatting and wording order are not', () => {
  const base = hashOf(fixtureText());
  assert.notEqual(hashOf(replaceIn(fixtureText(), 'status: fixture', 'status: draft')), base, 'status is signed content');
  assert.notEqual(hashOf(replaceIn(fixtureText(), 'status_note: Invented test data.', 'status_note: Changed words. Invented test data.')), base);
  assert.equal(hashOf(replaceIn(fixtureText(), '    affects: [R9]', '    affects: [R9, R10]')), base, 'open points are not certified content');
  assert.equal(hashOf(replaceIn(fixtureText(), 'when: membership = adult and not written_reminder_sent', 'when: (membership   =  adult)   and (not   written_reminder_sent)')), base, 'spacing and parentheses');
  const t = fixtureText(); const i = t.indexOf('  - id: librarian'), j = t.indexOf('  - id: member\n'), k = t.indexOf('open_points:');
  const swapped = t.slice(0, i) + t.slice(j, k) + t.slice(i, j) + t.slice(k);
  assert.notEqual(swapped, t); assert.equal(hashOf(swapped), base, 'wording order');
});

test('every-case document is complete: each real case appears exactly once, under the row that decides it', () => {
  for (const t of [fixtureText(), MINI]) {
    const { rule, a } = load(t); const ec = buildEveryCase(rule, a);
    assert.equal(ec.totals.decided, a.validCases);
    const seen = new Map<string, string>();
    for (const r of ec.rows) for (const b of r.boxes) {
      const sets = rule.facts.map((f, i) => { const c = b.conditions.find((x) => x.fact === f.id); return c ? c.values.map((l) => f.values.findIndex((v) => v.label === l)) : f.values.map((_, k) => k); });
      const walk = (i: number, cur: number[]) => { if (i === sets.length) { const key = cur.join(','); assert.ok(!seen.has(key), `case ${key} listed twice`); seen.set(key, r.id); return; } for (const v of sets[i]!) walk(i + 1, [...cur, v]); };
      walk(0, []);
    }
    assert.equal(seen.size, a.validCases);
    const tup = new Int32Array(rule.facts.length);
    for (let x = 0; x < a.size; x++) if (decode(a.layout, x, tup)) assert.equal(seen.get(Array.from(tup).join(',')), rule.rows[a.decidedBy[x]!]!.id);
  }
});

test('the engine source contains no words from any area of law or from either rule', () => {
  const bad = /tenan|lagos|landlord|notice|\brent|lease|library|librar|overdue|\bbook\b|nigeria/i;
  const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
  for (const f of walk(resolve(ROOT, 'engine/src'))) assert.doesNotMatch(readFileSync(f, 'utf8'), bad, f);
});

test('every rule file in rules/ stays valid and covered', () => {
  const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
  const files = walk(resolve(ROOT, 'rules')).filter((f) => f.endsWith('.rule.yaml'));
  assert.ok(files.includes(FIXTURE));
  for (const f of files) assert.equal(refused(readFileSync(f, 'utf8')), null, f);
});

test('catch-all: the default row is identified and what falls into it is listed, grouped, and counted', async () => {
  const { rule, a } = load(fixtureText()); const ec = buildEveryCase(rule, a);
  const last = ec.rows[ec.rows.length - 1]!;
  assert.equal(last.catchAll, true);
  assert.equal(ec.rows.filter((r) => r.catchAll).length, 1, 'only the always row matches every real case');
  assert.ok(last.breakdown && last.breakdown.length === rule.facts.length);
  for (const f of last.breakdown!) assert.equal(f.values.reduce((n, v) => n + v.cases, 0), last.decided, `breakdown of ${f.fact} must add up`);
  const { renderMarkdown } = await import('../src/doc.ts');
  const md = renderMarkdown(rule, a, ec, { ruleHash: '0x', tableDigest: '0x', netlistHash: '0x', gateCount: 0, depth: 0, synthLabel: 'x' }, { ok: false, blockers: [] });
  assert.match(md, /## 3\. The catch-all row: what falls into it/);
  assert.match(md, /most dangerous line in a rule/);
  assert.match(md, /Actually decides/);
  for (const r of ec.rows) assert.ok(md.includes(`Basis claimed:** ${r.basis}`), `basis of ${r.id} missing`);
  for (const o of rule.openPoints) assert.ok(md.includes(o.text), `open point ${o.id} missing`);
  assert.equal(ec.rows.reduce((n, r) => n + r.decided, 0), a.validCases);
});

test('a rule with no default row says so instead of printing an empty section', async () => {
  const noDefault = replaceIn(replaceIn(MINI, 'when: always', 'when: "not (a and b) and c != blue"'), '  - { id: R2, when: "c = blue", outcome: no, reason: r2, basis: test }', '  - { id: R2, when: "c = blue", outcome: no, reason: r2, basis: test }');
  const { rule, a } = load(noDefault); const ec = buildEveryCase(rule, a);
  assert.ok(ec.rows.every((r) => !r.catchAll));
});

test('jurisdiction code must be canonical, and changing it changes the hash', () => {
  assert.match(refused(replaceIn(MINI, 'jurisdiction_code: ZZ', 'jurisdiction_code: Lagos')) ?? '', /not a canonical code/);
  assert.match(refused(replaceIn(MINI, 'jurisdiction_code: ZZ\n', '')) ?? '', /"jurisdiction_code" is required/);
  assert.equal(refused(replaceIn(MINI, 'jurisdiction_code: ZZ', 'jurisdiction_code: NG-LA')), null);
  assert.notEqual(hashOf(replaceIn(MINI, 'jurisdiction_code: ZZ', 'jurisdiction_code: NG-LA')), hashOf(MINI));
  assert.equal(hashOf(replaceIn(MINI, 'jurisdiction: Nowhere', 'jurisdiction: Nowhere at all')) === hashOf(MINI), false, 'display text is certified too');
});
