// Compile lawyer-reviewed FINAL rules and check every input. No RPC, wallet or transaction.
// node scripts/build-reviewed-batch.ts [source directory] [output directory]
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { compileRule } from '../engine/src/compile.ts';
import { signableOrReason } from '../engine/src/signoff.ts';

const source = resolve(process.argv[2] ?? 'rules/reviewed/ng-2026-11');
const output = resolve(process.argv[3] ?? 'build/reviewed-ng-2026-11');
const files = readdirSync(source).filter((f) => f.endsWith('.rule.yaml')).sort();
if (!files.length) throw new Error('No rule YAML files found.');
rmSync(output, { recursive: true, force: true }); mkdirSync(output, { recursive: true });
const rules: Record<string, unknown>[] = [];
for (const file of files) {
  const compiled = await compileRule(readFileSync(join(source, file), 'utf8'));
  const m = compiled.manifest as any, doc = JSON.parse(compiled.certifiedJson);
  const why = signableOrReason(m, false);
  if (why) throw new Error(`${file}: ${why}`);
  if (doc.draft || !m.verification?.exhaustive || m.verification.mismatches !== 0) throw new Error(`${file}: not a final, exhaustively verified rule`);
  if (!String(doc.statusNote ?? '').startsWith('Reviewed by ')) throw new Error(`${file}: missing the signed review note`);
  const dir = join(output, compiled.rule.id); mkdirSync(dir, { recursive: true });
  for (const [name, body] of Object.entries({
    'compiled.json': JSON.stringify(m, null, 2),
    'certified-document.json': compiled.certifiedJson,
    'every-case.md': compiled.markdown,
  })) writeFileSync(join(dir, name), body + '\n');
  rules.push({ id: compiled.rule.id, title: compiled.rule.title, ruleHash: m.ruleHash, gates: m.stats.gates, netlist: m.netlist });
  console.log(`final  ${compiled.rule.id}  ${m.stats.gates} NAND  ${m.ruleHash}`);
}
writeFileSync(join(output, 'batch.json'), JSON.stringify({ format: 'reviewed-rule-batch/1', count: rules.length, rules }, null, 2) + '\n');
console.log(`\nBuilt ${rules.length} final rules into ${output}. Every-case documents: <id>/every-case.md`);
