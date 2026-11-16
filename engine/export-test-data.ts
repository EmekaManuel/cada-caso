// node engine/export-test-data.ts <rule.yaml> <out.json>
// Test vectors for the Solidity tests: the circuit, the signed layout fields, and representative cases with the result
// the TABLE says (never the circuit), so the contract tests compare chain behaviour with the rule's meaning.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { compileRule } from './src/compile.ts';
import { decode } from './src/table.ts';
import { Questionnaire, type Answers } from './src/questionnaire.ts';

const [file, out] = process.argv.slice(2);
if (!file || !out) { console.error('usage: node engine/export-test-data.ts <rule.yaml> <out.json>'); process.exit(2); }
const c = await compileRule(readFileSync(file, 'utf8'));
const { analysis: a, rule } = c; const m = c.manifest as any;
const q = new Questionnaire(a.layout, a.words);
const t = new Int32Array(rule.facts.length);
const fullMask = (1 << a.layout.nIn) - 1;

const inputs: number[] = [], masks: number[] = [], words: number[] = [], kinds: string[] = [];
const add = (input: number, mask: number, word: number, kind: string) => { inputs.push(input); masks.push(mask); words.push(word); kinds.push(kind); };

const seenRow = new Set<number>(), seenSettled = new Set<string>(); let invalid = 0, plain = 0;
for (let x = 0; x < a.size; x++) {
  const r = a.decidedBy[x]!;
  if (r === -2) { if (invalid < 4 && x % 997 === 0) { add(x, fullMask, a.words[x]!, 'invalid'); invalid++; } continue; }
  decode(a.layout, x, t);
  if (!seenRow.has(r)) { seenRow.add(r); add(x, fullMask, a.words[x]!, `row:${rule.rows[r]!.id}`); }
  // run the questionnaire for this case: a settled partial answer set, as a real issuer would submit it
  const ans: Answers = Array(rule.facts.length).fill(undefined); const order = rule.facts.map((_, i) => i);
  for (let f = q.next(ans, order); f !== null; f = q.next(ans, order)) ans[f] = t[f]!;
  const fin = q.finish(ans), key = fin.input + ':' + fin.askedMask;
  if (!seenSettled.has(key) && fin.askedMask !== fullMask && seenSettled.size < 12) { seenSettled.add(key); add(fin.input, fin.askedMask, fin.word, 'settled'); }
  if (plain < 6 && x % 1237 === 0) { add(x, fullMask, a.words[x]!, 'plain'); plain++; }
}
const data = {
  ruleId: rule.id, status: rule.status, draft: m.draft, draftLabel: m.draftLabel, netlist: m.netlist, nIn: m.nIn, nOut: m.nOut, outcomeBits: m.outcomeBits, reasonBits: m.reasonBits,
  invalidOutcome: m.invalidOutcome, invalidReason: m.invalidReason, factWidths: m.factWidths, ruleHash: m.ruleHash, tableDigest: m.tableDigest,
  jurisdictionCode: m.jurisdictionCode, jurisdictionHash: m.jurisdictionHash, gates: m.stats.gates, fullMask, certifiedDocument: c.certifiedJson,
  caseInputs: inputs, caseMasks: masks, caseWords: words, caseKinds: kinds,
};
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(data, null, 1) + '\n');
console.log(`${rule.id}: ${inputs.length} cases (${kinds.filter((k) => k === 'settled').length} settled partial, ${invalid} invalid) -> ${out}`);
