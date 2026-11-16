// Compile draft rules, check every input, and export a review pack. No RPC, wallet or transaction.
// node scripts/build-rule-batch.ts [source directory] [output directory]
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { compileRule } from '../engine/src/compile.ts';
import { validPublication } from '../engine/src/publication.ts';
import { publisherDraftOrReason } from '../engine/src/signoff.ts';

const source = resolve(process.argv[2] ?? 'rules/drafts/ng-common-2026');
const output = resolve(process.argv[3] ?? 'build/ng-common-2026');
const files = readdirSync(source).filter((f) => f.endsWith('.rule.yaml')).sort();
if (!files.length) throw new Error('No rule YAML files found.');
mkdirSync(output, { recursive: true });
// A failed rebuild must not leave an old completed manifest available for publication.
for (const name of ['batch.json', 'REVIEW.md']) rmSync(join(output, name), { force: true });
const records: Record<string, unknown>[] = [], seen = new Set<string>();
for (const file of files) {
  const compiled = await compileRule(readFileSync(join(source, file), 'utf8'));
  const doc = JSON.parse(compiled.certifiedJson);
  const m = compiled.manifest as any;
  if (seen.has(compiled.rule.id)) throw new Error(`Duplicate rule id: ${compiled.rule.id}`);
  seen.add(compiled.rule.id);
  if (!validPublication(doc)) throw new Error(`Incomplete signed label: ${file}`);
  const why = publisherDraftOrReason(m, doc, 'publisher');
  if (why) throw new Error(`${file}: ${why}`);
  const dir = join(output, compiled.rule.id); mkdirSync(dir, { recursive: true });
  for (const [name, body] of Object.entries({
    'compiled.json': JSON.stringify(m, null, 2),
    'certified-document.json': compiled.certifiedJson,
    'every-case.md': compiled.markdown,
    'every-case.json': JSON.stringify(compiled.everyCase, null, 2),
    'rule.v': compiled.verilog,
    'source.rule.yaml': readFileSync(join(source, file), 'utf8').trimEnd(),
  })) writeFileSync(join(dir, name), body + '\n');
  records.push({ id: compiled.rule.id, title: compiled.rule.title, source: join(source, file),
    directory: dir, ruleHash: compiled.ruleHash, tableDigest: m.tableDigest, gates: m.stats.gates,
    inputBits: m.nIn, encodings: m.stats.encodings, validCases: m.stats.validCases,
    openPoints: compiled.rule.openPoints.length, draft: doc.draft, draftLabel: doc.draftLabel });
  console.log(`PASS ${compiled.rule.id}: ${m.stats.gates} NAND; every ${m.stats.encodings} input checked; ${compiled.rule.openPoints.length} review points`);
}
const summary = { format: 'draft-rule-batch/1', published: false, lawyerReviewed: false,
  count: records.length, totalGates: records.reduce((n, r) => n + Number(r.gates), 0),
  totalEncodings: records.reduce((n, r) => n + Number(r.encodings), 0), rules: records };
writeFileSync(join(output, 'batch.json'), JSON.stringify(summary, null, 2) + '\n');
writeFileSync(join(output, 'REVIEW.md'), '# Nigerian rule draft review pack\n\n'
  + 'Draft rule, not reviewed by a lawyer. Do not rely on it.\n\n'
  + 'These are AI-assisted drafts. Exhaustive circuit tests prove that the implementation matches the drafted table, not that the law or its interpretation is correct. Nothing is published by this command.\n\n'
  + 'For each rule review its scope, every question and answer, priority rows, claimed legal basis, catch-all cases and open points in every-case.md. Request edits in the source YAML; recompile before publication. Lawyer-approved versions must be published as new circuits, with draft predecessors marked replaced.\n\n'
  + records.map((r, i) => `${i + 1}. [${r.title}](./${r.id}/every-case.md) — ${r.gates} NAND, ${r.openPoints} open points.\n`).join(''));
console.log(`\nBuilt ${summary.count} publisher-only drafts, ${summary.totalGates} NAND, ${summary.totalEncodings} inputs exhaustively checked. Review index: ${join(output, 'REVIEW.md')}`);
