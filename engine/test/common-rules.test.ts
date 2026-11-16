import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseRule } from '../src/rule.ts';
import { analyze } from '../src/table.ts';

const folder = resolve('rules/drafts/ng-common-2026');
type Example = { name: string; facts: Record<string, string>; outcome: string; reason?: string };
const examples = JSON.parse(readFileSync(resolve(folder, 'cases.json'), 'utf8')) as Record<string, Example[]>;
const files = readdirSync(folder).filter((f) => f.endsWith('.rule.yaml')).sort();

test('common Nigerian batch contains exactly 20 individually reviewable drafts', () => {
  assert.equal(files.length, 20);
  assert.equal(Object.keys(examples).length, 20);
  for (const file of files) {
    const { rule } = parseRule(readFileSync(resolve(folder, file), 'utf8'));
    assert.equal(rule.status, 'draft'); assert.equal(rule.jurisdictionCode, 'NG');
    assert.ok(rule.statusNote?.includes('not reviewed by a lawyer'));
    assert.ok(rule.openPoints.length > 0);
    assert.ok(rule.sources.some((s) => /https:\/\//.test(s)));
    assert.ok(examples[rule.id]?.length >= 3, `${rule.id} needs boundary and exception examples`);
  }
});

for (const file of files) {
  const { rule } = parseRule(readFileSync(resolve(folder, file), 'utf8'));
  const a = analyze(rule);
  for (const example of examples[rule.id] ?? []) test(`${rule.id}: ${example.name}`, () => {
    const checks = Object.entries(example.facts).map(([id, value]) => {
      const f = rule.facts.findIndex((f) => f.id === id); assert.ok(f >= 0, `unknown fact ${id}`);
      const v = rule.facts[f]!.values.findIndex((v) => v.id === value); assert.ok(v >= 0, `unknown value ${id}=${value}`);
      return { field: a.layout.facts[f]!, value: v };
    });
    const outcome = rule.outcomes.findIndex((o) => o.id === example.outcome); assert.ok(outcome >= 0);
    const reason = example.reason ? rule.reasons.findIndex((r) => r.id === example.reason) : undefined;
    if (example.reason) assert.ok(reason! >= 0);
    let matched = 0;
    for (let input = 0; input < a.words.length; input++) {
      if (!checks.every(({ field, value }) => ((input >>> field.offset) & ((1 << field.bits) - 1)) === value)) continue;
      if (!a.layout.facts.every((f) => ((input >>> f.offset) & ((1 << f.bits) - 1)) < f.n)) continue;
      matched++;
      const word = a.words[input]!;
      assert.equal(word & ((1 << a.layout.outcomeBits) - 1), outcome, `outcome at input ${input}`);
      if (reason !== undefined) assert.equal(word >>> a.layout.outcomeBits, reason, `reason at input ${input}`);
    }
    assert.ok(matched > 0, 'example must cover at least one valid set of answers');
  });
}
