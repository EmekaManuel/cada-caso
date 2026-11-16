// Layout, the complete truth table, and the coverage checks. This module defines what a rule MEANS.
import type { Rule, Issue } from './rule.ts';
import { RuleError } from './rule.ts';
import { compileExpr } from './expr.ts';

/** Hard cap: every case is checked exhaustively, never sampled. 24 bits is 16.7M cases and stays fast; anything larger is refused. */
export const MAX_INPUT_BITS = 24;

export type FactLayout = { id: string; offset: number; bits: number; n: number };
export type Layout = {
  facts: FactLayout[]; nIn: number;
  outcomeBits: number; reasonBits: number; nOut: number;
  /** All-ones in a field is never a real code, so a consumer can detect it without knowing the rule. */
  invalidOutcome: number; invalidReason: number;
};

const ceilLog2 = (n: number) => { let b = 0; while ((1 << b) < n) b++; return b; };
/** Smallest width w >= 1 such that 2^w >= n + 1, so the all-ones code is free for INVALID-INPUT. */
const fieldBits = (n: number) => Math.max(1, ceilLog2(n + 1));

/** The layout from sizes alone, so the web app can rebuild it from a published certified document. */
export function layoutFromSizes(factIds: string[], valueCounts: number[], nOutcomes: number, nReasons: number): Layout {
  let offset = 0;
  const facts: FactLayout[] = valueCounts.map((n, i) => {
    const bits = ceilLog2(n);
    const l = { id: factIds[i]!, offset, bits, n };
    offset += bits; return l;
  });
  const outcomeBits = fieldBits(nOutcomes), reasonBits = fieldBits(nReasons);
  return { facts, nIn: offset, outcomeBits, reasonBits, nOut: outcomeBits + reasonBits, invalidOutcome: (1 << outcomeBits) - 1, invalidReason: (1 << reasonBits) - 1 };
}

export function layoutOf(rule: Rule): Layout {
  return layoutFromSizes(rule.facts.map((f) => f.id), rule.facts.map((f) => f.values.length), rule.outcomes.length, rule.reasons.length);
}

export type RowStats = { id: string; matches: number; decided: number; overriddenBy: Record<string, number> };
export type Analysis = {
  layout: Layout;
  size: number;                 // 2^nIn input encodings
  validCases: number;           // encodings where every fact is in range
  invalidEncodings: number;
  /** words[x] = outcome code | reason code << outcomeBits, for every input x. */
  words: Uint32Array;
  /** decidedBy[x] = row index, -1 uncovered, -2 invalid input */
  decidedBy: Int16Array;
  rowStats: RowStats[];
  uncovered: number;
  uncoveredExamples: number[];  // encodings
  issues: Issue[];
};

export function decode(layout: Layout, x: number, out: Int32Array): boolean {
  let ok = true;
  for (let i = 0; i < layout.facts.length; i++) {
    const f = layout.facts[i]!;
    const v = (x >>> f.offset) & ((1 << f.bits) - 1);
    out[i] = v; if (v >= f.n) ok = false;
  }
  return ok;
}

export function analyze(rule: Rule): Analysis {
  const layout = layoutOf(rule);
  const issues: Issue[] = [];
  if (layout.nIn > MAX_INPUT_BITS) throw new RuleError([{ level: 'error', where: 'facts', msg: `${layout.nIn} input bits is more than the supported ${MAX_INPUT_BITS}` }]);
  const size = 1 << layout.nIn;
  const preds = rule.rows.map((r) => compileExpr(r.ast));
  const oc = new Map(rule.outcomes.map((o, i) => [o.id, i])), rc = new Map(rule.reasons.map((o, i) => [o.id, i]));
  const rowWord = rule.rows.map((r) => oc.get(r.outcome)! | (rc.get(r.reason)! << layout.outcomeBits));
  const invalidWord = layout.invalidOutcome | (layout.invalidReason << layout.outcomeBits);

  const words = new Uint32Array(size), decidedBy = new Int16Array(size);
  const matches = new Array(rule.rows.length).fill(0), decided = new Array(rule.rows.length).fill(0);
  const over: Record<string, number>[] = rule.rows.map(() => ({}));
  const tuple = new Int32Array(rule.facts.length);
  let validCases = 0, uncovered = 0; const uncoveredExamples: number[] = [];

  for (let x = 0; x < size; x++) {
    if (!decode(layout, x, tuple)) { words[x] = invalidWord; decidedBy[x] = -2; continue; }
    validCases++;
    let first = -1;
    for (let r = 0; r < preds.length; r++) {
      if (!preds[r]!(tuple)) continue;
      matches[r]++;
      if (first < 0) { first = r; decided[r]++; } else over[r]![rule.rows[first]!.id] = (over[r]![rule.rows[first]!.id] ?? 0) + 1;
    }
    if (first < 0) { uncovered++; if (uncoveredExamples.length < 20) uncoveredExamples.push(x); words[x] = invalidWord; decidedBy[x] = -1; }
    else { words[x] = rowWord[first]!; decidedBy[x] = first; }
  }
  const rowStats: RowStats[] = rule.rows.map((r, i) => ({ id: r.id, matches: matches[i], decided: decided[i], overriddenBy: over[i]! }));

  if (uncovered > 0) {
    const show = uncoveredExamples.slice(0, 5).map((x) => { decode(layout, x, tuple); return '  - ' + rule.facts.map((f, i) => `${f.id}=${f.values[tuple[i]!]!.id}`).join(', '); }).join('\n');
    issues.push({ level: 'error', where: 'rows', msg: `${uncovered} valid case(s) are decided by no row, so the rule would have no answer for them. Add a row (a final "when: always" row is the usual fix). First examples:\n${show}` });
  }
  rowStats.forEach((s, i) => {
    if (s.decided === 0) {
      const by = Object.entries(s.overriddenBy).map(([k, v]) => `${k} (${v})`).join(', ');
      issues.push({ level: 'error', where: `row ${rule.rows[i]!.id}`, msg: s.matches === 0 ? 'this row matches no case at all (its condition can never be true)' : `this row never decides a case: every case it matches is decided earlier by ${by}. Move it up, narrow the earlier rows, or delete it` });
    }
  });
  const usedO = new Set(rule.rows.map((r) => r.outcome)), usedR = new Set(rule.rows.map((r) => r.reason));
  rule.outcomes.forEach((o) => { if (!usedO.has(o.id)) issues.push({ level: 'warning', where: `outcome ${o.id}`, msg: 'no row produces this outcome' }); });
  rule.reasons.forEach((o) => { if (!usedR.has(o.id)) issues.push({ level: 'warning', where: `reason ${o.id}`, msg: 'no row produces this reason code' }); });
  if (layout.facts.every((f) => f.n === (1 << f.bits))) issues.push({ level: 'warning', where: 'facts', msg: 'every encoding is valid, so INVALID-INPUT can never be produced for this rule (the code is still reserved)' });
  return { layout, size, validCases, invalidEncodings: size - validCases, words, decidedBy, rowStats, uncovered, uncoveredExamples, issues };
}

/** Every input's output word, in input order, as little-endian bytes. This is what "the table" is, byte for byte. */
export function tableBytes(a: Analysis): Uint8Array {
  const nb = Math.ceil(a.layout.nOut / 8);
  const out = new Uint8Array(a.size * nb);
  for (let x = 0; x < a.size; x++) { const w = a.words[x]!; for (let k = 0; k < nb; k++) out[x * nb + k] = (w >>> (8 * k)) & 255; }
  return out;
}

// ---- grouping decided cases into boxes (exact, complete) for the every-case document
export type Box = number[][]; // per fact: sorted value indices allowed in this box
export function boxify(tuples: number[][], ns: number[]): Box[] {
  const nf = ns.length;
  const build = (ts: number[][], d: number): Box[] => {
    if (d === nf) return [[]];
    const groups = new Map<number, number[][]>();
    for (const t of ts) { const g = groups.get(t[d]!); if (g) g.push(t); else groups.set(t[d]!, [t]); }
    const byKey = new Map<string, { vals: number[]; boxes: Box[] }>();
    for (const v of [...groups.keys()].sort((a, b) => a - b)) {
      const boxes = build(groups.get(v)!, d + 1);
      const key = JSON.stringify(boxes);
      const e = byKey.get(key); if (e) e.vals.push(v); else byKey.set(key, { vals: [v], boxes });
    }
    const out: Box[] = [];
    for (const { vals, boxes } of byKey.values()) for (const b of boxes) out.push([vals, ...b]);
    return out;
  };
  return build(tuples, 0);
}
export const boxSize = (b: Box) => b.reduce((n, s) => n * s.length, 1);
