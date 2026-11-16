import { parseRule, RuleError, type Rule, type Issue } from './rule.ts';
import { analyze, tableBytes, type Analysis } from './table.ts';
import { ruleHash, tableDigest, keccakHex, ENGINE_VERSION, HASH_SCHEMA } from './hash.ts';
import { publicationOf, validPublication } from './publication.ts';
import { toVerilog, runTapeSynth } from './synth.ts';
import { compileNetlist, depth, hexToBytes, NetlistError, evalAll } from './netlist.ts';
import { tableDigestOfNetlist } from './digest.ts';
import { buildEveryCase, renderMarkdown, type EveryCase } from './doc.ts';

export type Compiled = {
  rule: Rule; analysis: Analysis; issues: Issue[]; manifest: Record<string, unknown>; everyCase: EveryCase;
  markdown: string; verilog: string; certifiedJson: string; ruleHash: string;
};

/** Compare a netlist with the table on EVERY input (bit-parallel, exhaustive, never sampled). */
export function checkNetlistAgainstTable(netlist: string, a: Analysis) {
  const c = compileNetlist(netlist, a.layout.nIn, a.layout.nOut);
  let bad = 0; const examples: { input: number; table: number; circuit: number }[] = [];
  evalAll(c, (base, words, count) => {
    for (let j = 0; j < count; j++) {
      if (words[j] !== a.words[base + j]) { bad++; if (examples.length < 5) examples.push({ input: base + j, table: a.words[base + j]!, circuit: words[j]! }); }
    }
  });
  return { cases: a.size, mismatches: bad, examples, gates: c.nGates, depth: depth(c), digest: tableDigestOfNetlist(c) };
}

export type Options = { skipSynth?: boolean; maxGates?: number };

export async function compileRule(text: string, opts: Options = {}): Promise<Compiled> {
  const { rule, issues } = parseRule(text);
  const analysis = analyze(rule);
  const all = [...issues, ...analysis.issues];
  if (all.some((i) => i.level === 'error')) throw new RuleError(all);
  const publication = publicationOf(rule);
  if (!validPublication(publication)) throw new Error('a draft needs a review note and a complete label of at most 2048 UTF-8 bytes');
  const { hash, json } = ruleHash(rule, analysis);
  const digest = tableDigest(analysis);
  const verilog = toVerilog(rule, analysis.layout);

  let netlist = '', gates = 0, dep = 0, synthLabel = 'not built', verification: Record<string, unknown> = { exhaustive: false };
  let synthInfo: unknown = null;
  if (!opts.skipSynth) {
    const s = await runTapeSynth(verilog);
    if (s.nIn !== analysis.layout.nIn || s.nOut !== analysis.layout.nOut) throw new Error(`TapeSynth returned ${s.nIn} in / ${s.nOut} out, expected ${analysis.layout.nIn} / ${analysis.layout.nOut}`);
    if (s.nState !== 0) throw new Error('the netlist has state (LATCH); rules must be combinational');
    netlist = s.netlist;
    let chk;
    try { chk = checkNetlistAgainstTable(netlist, analysis); } catch (e) { if (e instanceof NetlistError) throw new Error(`netlist is not well-formed: ${e.message}`); throw e; }
    if (chk.mismatches > 0) throw new Error(`NETLIST DOES NOT MATCH THE TABLE on ${chk.mismatches} of ${chk.cases} inputs. First: ${JSON.stringify(chk.examples)}`);
    if (chk.digest !== digest) throw new Error(`the circuit's table digest ${chk.digest} differs from the table's ${digest}`);
    gates = chk.gates; dep = chk.depth;
    if (opts.maxGates && gates > opts.maxGates) throw new Error(`the circuit has ${gates} gates, more than the allowed ${opts.maxGates}`);
    synthLabel = 'TapeSynth (Yosys + ABC)';
    verification = { exhaustive: true, cases: chk.cases, mismatches: 0, checker: 'engine/src/netlist.ts (independent TAP-02 simulator)', synthesizerOwnCheck: s.verification };
    synthInfo = { tool: 'tapesynth', objective: 'area', info: s.synth, metrics: s.metrics };
  }
  const netlistHash = netlist ? keccakHex(hexToBytes(netlist)) : '';
  const everyCase = buildEveryCase(rule, analysis);

  const blockers: string[] = [];
  if (rule.status !== 'final') blockers.push(`Status is "${rule.status}", not "final".`);
  if (rule.openPoints.length) blockers.push(`${rule.openPoints.length} open point(s) remain.`);
  if (opts.skipSynth) blockers.push('No circuit was built.');
  const signable = { ok: blockers.length === 0, blockers };
  const markdown = renderMarkdown(rule, analysis, everyCase, { ruleHash: hash, tableDigest: digest, netlistHash, gateCount: gates, depth: dep, synthLabel }, signable);

  const lay = analysis.layout;
  const manifest = {
    format: 'rule-compiled/1', engine: ENGINE_VERSION,
    id: rule.id, title: rule.title, area: rule.area, jurisdiction: rule.jurisdiction, jurisdictionCode: rule.jurisdictionCode, jurisdictionHash: keccakHex(new TextEncoder().encode(rule.jurisdictionCode)), status: rule.status, statusNote: rule.statusNote ?? null,
    ...publication,
    ruleHash: hash, tableDigest: digest, netlistHash, netlist,
    nIn: lay.nIn, nOut: lay.nOut, factWidths: '0x' + lay.facts.map((f) => f.bits.toString(16).padStart(2, '0')).join(''), outcomeBits: lay.outcomeBits, reasonBits: lay.reasonBits, invalidOutcome: lay.invalidOutcome, invalidReason: lay.invalidReason,
    facts: rule.facts.map((f, i) => ({ id: f.id, label: f.label, kind: f.kind, offset: lay.facts[i]!.offset, bits: lay.facts[i]!.bits, values: f.values.map((v, k) => ({ id: v.id, label: v.label, code: k })) })),
    outcomes: rule.outcomes.map((o, i) => ({ id: o.id, label: o.label, summary: o.summary ?? null, code: i })),
    reasons: rule.reasons.map((o, i) => ({ id: o.id, label: o.label, explanation: o.explanation ?? null, code: i })),
    wordings: rule.wordings, rows: everyCase.rows.map((r) => ({ id: r.id, outcome: r.outcome, reason: r.reason, basis: r.basis, decided: r.decided })),
    openPoints: rule.openPoints, sources: rule.sources,
    stats: { encodings: analysis.size, validCases: analysis.validCases, invalidEncodings: analysis.invalidEncodings, gates, depth: dep },
    synth: synthInfo, verification, signable, hashSchema: HASH_SCHEMA,
  };
  return { rule, analysis, issues: all, manifest, everyCase, markdown, verilog, certifiedJson: json, ruleHash: hash };
}
