// Gate synthesis is TapeSynth's job (Yosys + ABC). We write the Verilog from the rule's rows, hand it over,
// and then check what comes back ourselves (see compile.ts). We do not write a synthesizer.
import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Rule } from './rule.ts';
import type { Ast } from './expr.ts';
import type { Layout } from './table.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
export const TAPESYNTH_DIST = resolve(HERE, '../../tools/tapesynth/packages/synth/dist/index.js');

function vExpr(a: Ast, rule: Rule, lay: Layout): string {
  switch (a.t) {
    case 'always': return `1'b1`;
    case 'in': {
      const f = rule.facts[a.f]!, b = lay.facts[a.f]!.bits;
      const terms = a.vals.map((v) => `(f_${f.id} == ${b}'d${v})`);
      const t = terms.length === 1 ? terms[0]! : `(${terms.join(' || ')})`;
      return a.neg ? `(!${t})` : t;
    }
    case 'not': return `(!${vExpr(a.x, rule, lay)})`;
    case 'and': return `(${vExpr(a.l, rule, lay)} && ${vExpr(a.r, rule, lay)})`;
    case 'or': return `(${vExpr(a.l, rule, lay)} || ${vExpr(a.r, rule, lay)})`;
  }
}

/** Verilog for the whole rule: decode fields, INVALID-INPUT detection, then the priority chain. Input port x, output port y. */
export function toVerilog(rule: Rule, lay: Layout): string {
  const oc = new Map(rule.outcomes.map((o, i) => [o.id, i])), rc = new Map(rule.reasons.map((o, i) => [o.id, i]));
  const code = (o: number, r: number) => `{${lay.reasonBits}'d${r}, ${lay.outcomeBits}'d${o}}`;
  const L: string[] = [];
  L.push(`// Generated from rule "${rule.id}". Do not edit.`);
  L.push(`module rule(input [${lay.nIn - 1}:0] x, output [${lay.nOut - 1}:0] y);`);
  lay.facts.forEach((f) => L.push(`  wire [${f.bits - 1}:0] f_${f.id} = x[${f.offset} +: ${f.bits}];`));
  const bad = lay.facts.filter((f) => f.n < (1 << f.bits));
  bad.forEach((f) => L.push(`  wire bad_${f.id} = (f_${f.id} >= ${f.bits}'d${f.n});`));
  L.push(`  wire invalid = ${bad.length ? bad.map((f) => `bad_${f.id}`).join(' | ') : `1'b0`};`);
  rule.rows.forEach((r, i) => L.push(`  wire r_${i} = ${vExpr(r.ast, rule, lay)}; // ${r.id}`));
  const inv = code(lay.invalidOutcome, lay.invalidReason);
  let chain = inv;
  for (let i = rule.rows.length - 1; i >= 0; i--) chain = `r_${i} ? ${code(oc.get(rule.rows[i]!.outcome)!, rc.get(rule.rows[i]!.reason)!)} : ${chain}`;
  L.push(`  assign y = invalid ? ${inv} : ${chain};`);
  L.push('endmodule');
  return L.join('\n') + '\n';
}

export type SynthOutput = {
  netlist: string; nIn: number; nOut: number; nState: number;
  metrics: { gateCount: number; depth: number; nand: number; latch: number; [k: string]: number };
  verification: unknown; synth: unknown; warnings: string[]; candidates: unknown[];
};

export async function runTapeSynth(verilog: string): Promise<SynthOutput> {
  if (!existsSync(TAPESYNTH_DIST)) throw new Error('TapeSynth is not built. Run: npm run setup:synth');
  const mod = await import(pathToFileURL(TAPESYNTH_DIST).href);
  return (await mod.synthesize({ kind: 'verilog', source: verilog, top: 'rule', objective: 'area', tier: 'free' })) as SynthOutput;
}
