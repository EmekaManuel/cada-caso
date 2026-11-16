// node engine/cli.ts compile <rule.yaml> [--out build/] [--no-synth] [--max-gates N]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { compileRule } from './src/compile.ts';
import { RuleError } from './src/rule.ts';

const [cmd, file, ...rest] = process.argv.slice(2);
if (cmd !== 'compile' || !file) { console.error('usage: node engine/cli.ts compile <rule.yaml> [--out build] [--no-synth] [--max-gates N]'); process.exit(2); }
const opt = (k: string) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : undefined; };
const outRoot = resolve(opt('--out') ?? 'build');
try {
  const c = await compileRule(readFileSync(file, 'utf8'), { skipSynth: rest.includes('--no-synth'), maxGates: opt('--max-gates') ? Number(opt('--max-gates')) : undefined });
  const dir = join(outRoot, c.rule.id); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'compiled.json'), JSON.stringify(c.manifest, null, 2) + '\n');
  writeFileSync(join(dir, 'every-case.md'), c.markdown + '\n');
  writeFileSync(join(dir, 'every-case.json'), JSON.stringify(c.everyCase, null, 2) + '\n');
  writeFileSync(join(dir, 'rule.v'), c.verilog);
  writeFileSync(join(dir, 'certified-document.json'), c.certifiedJson + '\n');
  const s = c.manifest.stats as Record<string, number>;
  console.log(`${c.rule.id} [${c.rule.status}]`);
  console.log(`  rule hash    ${c.ruleHash}`);
  console.log(`  table digest ${c.manifest.tableDigest}`);
  console.log(`  cases        ${s.encodings} encodings, ${s.validCases} valid, ${s.invalidEncodings} invalid-input`);
  console.log(`  circuit      ${s.gates} NAND, depth ${s.depth}, ${c.manifest.nIn} in / ${c.manifest.nOut} out, verified on every input: ${(c.manifest.verification as { exhaustive: boolean }).exhaustive}`);
  const sg = c.manifest.signable as { ok: boolean; blockers: string[] };
  console.log(`  signable     ${sg.ok ? 'yes' : 'no: ' + sg.blockers.join(' ')}`);
  for (const i of c.issues.filter((x) => x.level === 'warning')) console.log(`  warning: ${i.where}: ${i.msg}`);
  console.log(`  wrote ${dir}`);
} catch (e) {
  if (e instanceof RuleError) { console.error('REFUSED:'); for (const i of e.issues) console.error(`  ${i.level}: ${i.where}: ${i.msg}`); process.exit(1); }
  throw e;
}
