import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { parseRule } from '../engine/src/rule.ts';
import { translate, translateGenerated } from './src/i18n.ts';

// Exact translation and parameter boundaries: signing identities and financial values must survive verbatim.
assert.equal(translate('Published by Yes: Test Publisher. Not certified by a lawyer.', 'zh-CN'), '由 Yes: Test Publisher 发布。未经律师认证。');
assert.equal(translate('Published by $& $$ $1. Not certified by a lawyer.', 'zh-CN'), '由 $& $$ $1 发布。未经律师认证。');
assert.equal(translate('Pay 0.0100023456789 OKB and issue', 'zh-CN'), '支付 0.0100023456789 OKB 并签发');
assert.equal(translate('9,216 / 65,536 cases checked', 'zh-CN'), '9,216 / 65,536 种情况已核查');
assert.equal(translate('Showing 20 of 22 rules', 'zh-CN'), '显示 20 / 22 条规则');
for (const original of ['An unknown future rule: No obligation.', 'https://example.com/Yes?amount=0.01', '0xabcdef', '<img src=x onerror=alert(1)>', '__proto__', 'constructor', 'toString']) {
  assert.equal(translate(original, 'zh-CN'), original, 'unmapped content falls back verbatim');
}
const condition = '(Q1. Excluded premises: “No”) AND (Q3. How rent is set: “Monthly” OR “Yearly”)';
assert.equal(translateGenerated(condition, 'zh-CN'), '(Q1. 不适用的房产: “否”) 且 (Q3. 租金确定周期: “按月” 或 “按年”)');
assert.equal(translateGenerated('NOT (Membership type: “Adult member”)', 'zh-CN'), '非 (会员类型: “成年会员”)');
assert.equal(translateGenerated('Number of renewals: “None” (1,234 cases)', 'zh-CN'), '续借次数: “无” (1,234 种情况)');
assert.equal(translate(condition, 'en'), condition);

// Catch omissions in the actual shipped rule titles, questionnaire wording, answer choices and result/reason labels.
for (const id of ['library-late-fee', 'ndpc-registration-nigeria', 'notice-to-quit-lagos']) {
  const doc = JSON.parse(readFileSync(new URL(`../build/${id}/certified-document.json`, import.meta.url), 'utf8'));
  const copy = [doc.title, doc.description, doc.jurisdiction,
    ...doc.facts.flatMap((f) => [f.label, ...f.values.map((v) => v.label)]),
    ...doc.outcomes.flatMap((o) => [o.label, o.summary]), ...doc.reasons.map((r) => r.label),
    ...doc.wordings.flatMap((w) => [w.audience, w.intro, ...Object.values(w.outcomeText ?? {}), ...w.questions.flatMap((q) => [q.text, q.help, ...q.answers.map((a) => a.text)])])];
  for (const source of copy.filter(Boolean)) {
    if (source === 'DVD') continue;
    assert.notEqual(translate(source, 'zh-CN'), source, `missing Chinese display translation: ${id}: ${source}`);
    assert.equal(translate(source, 'en'), source);
  }
}
const folder = new URL('../rules/drafts/ng-common-2026/', import.meta.url);
for (const file of readdirSync(folder).filter((f) => f.endsWith('.rule.yaml'))) {
  const { rule } = parseRule(readFileSync(new URL(file, folder), 'utf8'));
  const copy = [rule.title, rule.description, ...rule.facts.flatMap((f) => [f.label, ...f.values.map((v) => v.label)]),
    ...rule.outcomes.flatMap((o) => [o.label, o.summary]), ...rule.reasons.map((r) => r.label),
    ...rule.wordings.flatMap((w) => [w.title, w.audience, w.intro, ...w.questions.flatMap((q) => [q.text, q.help, ...q.answers.map((a) => a.text)])])];
  for (const source of copy.filter(Boolean)) assert.notEqual(translate(source!, 'zh-CN'), source, `${rule.id} missing display translation: ${source}`);
}
// Every displayed line of the published, lawyer-reviewed rules.
for (const batch of ['ng-2026-11', 'ng-2026-12']) {
  const dir = new URL(`../rules/reviewed/${batch}/`, import.meta.url);
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.rule.yaml'))) {
    const rule = parseRule(readFileSync(new URL(file, dir), 'utf8')).rule;
    const copy = [rule.title, rule.description, ...rule.facts.flatMap((f) => [f.label, ...f.values.map((v) => v.label)]),
      ...rule.outcomes.flatMap((o) => [o.label, o.summary]), ...rule.reasons.map((r) => r.label),
      ...rule.wordings.flatMap((w) => [w.title, w.audience, w.intro, ...Object.values(w.outcomeText ?? {}), ...w.questions.flatMap((q) => [q.text, q.help, ...q.answers.map((a) => a.text)])])];
    for (const source of copy.filter(Boolean)) assert.notEqual(translate(source!, 'zh-CN'), source, `${rule.id} missing display translation: ${source}`);
    assert.notEqual(translate(`Published by Cada Caso. ${rule.statusNote}`, 'zh-CN'), `Published by Cada Caso. ${rule.statusNote}`, `${rule.id} review line`);
  }
}
assert.equal(translate('Published by Cada Caso. Reviewed by Orafu Benedict, called to the Nigerian Bar (Supreme Court enrolment pending), 29 November – 1 December 2026.', 'zh-CN'), '由 Cada Caso 发布。由 Orafu Benedict 审阅，其已获尼日利亚律师资格认许（called to the Nigerian Bar；最高法院律师名册登记待完成），审阅日期：29 November – 1 December 2026。');
console.log('PASS Chinese catalog coverage, verbatim fallback, identity/amount boundaries and generated condition semantics');
