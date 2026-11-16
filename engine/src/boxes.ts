// Sets of cases as unions of "boxes" (each fact restricted to a set of values). Exact, and independent of the
// per-input table, so it scales to any width and doubles as a second computation of what each row decides.
import type { Ast } from './expr.ts';

export type Box = number[][]; // per fact: sorted value indices
export class BoxLimitError extends Error {}
const LIMIT = 200_000;

const inter = (a: number[], b: number[]) => a.filter((x) => b.includes(x));
const minus = (a: number[], b: number[]) => a.filter((x) => !b.includes(x));
export const universe = (ns: number[]): Box => ns.map((n) => Array.from({ length: n }, (_, i) => i));
export const boxSize = (b: Box) => b.reduce((n, s) => n * s.length, 1);
const guard = (l: Box[]) => { if (l.length > LIMIT) throw new BoxLimitError(`more than ${LIMIT} boxes: this rule is too tangled to list case by case`); return l; };

export function intersect(a: Box, b: Box): Box | null {
  const out: Box = [];
  for (let d = 0; d < a.length; d++) { const s = inter(a[d]!, b[d]!); if (s.length === 0) return null; out.push(s); }
  return out;
}
/** a minus c, as disjoint boxes. */
export function subtract(a: Box, c: Box): Box[] {
  if (intersect(a, c) === null) return [a];
  const out: Box[] = []; const cur = a.map((s) => [...s]);
  for (let d = 0; d < a.length; d++) {
    const outside = minus(cur[d]!, c[d]!);
    if (outside.length) out.push(cur.map((s, k) => (k === d ? outside : s)));
    cur[d] = inter(cur[d]!, c[d]!);
  }
  return out;
}
export const subtractList = (pieces: Box[], list: Box[]) => { let p = pieces; for (const c of list) p = guard(p.flatMap((x) => subtract(x, c))); return p; };
export const complement = (list: Box[], ns: number[]) => subtractList([universe(ns)], list);
export function intersectLists(a: Box[], b: Box[]): Box[] {
  const out: Box[] = [];
  for (const x of a) for (const y of b) { const i = intersect(x, y); if (i) out.push(i); }
  return guard(out);
}
export function disjointify(list: Box[]): Box[] {
  const out: Box[] = [];
  for (const b of list) out.push(...subtractList([b], out));
  return guard(out);
}

/** The cases where the condition is true, as boxes (possibly overlapping). */
export function matchBoxes(a: Ast, ns: number[]): Box[] {
  switch (a.t) {
    case 'always': return [universe(ns)];
    case 'in': {
      const vals = a.neg ? Array.from({ length: ns[a.f]! }, (_, i) => i).filter((i) => !a.vals.includes(i)) : a.vals;
      if (vals.length === 0) return [];
      return [universe(ns).map((s, k) => (k === a.f ? vals : s))];
    }
    case 'not': return complement(matchBoxes(a.x, ns), ns);
    case 'and': return intersectLists(matchBoxes(a.l, ns), matchBoxes(a.r, ns));
    case 'or': return guard([...matchBoxes(a.l, ns), ...matchBoxes(a.r, ns)]);
  }
}

/** Merge boxes that differ in exactly one fact, until no more merge. Keeps the exact set, makes it readable. */
export function mergeBoxes(list: Box[]): Box[] {
  let cur = list;
  for (let changed = true; changed;) {
    changed = false;
    const nf = cur[0]?.length ?? 0;
    for (let d = 0; d < nf; d++) {
      const groups = new Map<string, Box>();
      for (const b of cur) {
        const key = JSON.stringify(b.map((s, k) => (k === d ? null : s)));
        const g = groups.get(key);
        if (g) { g[d] = [...new Set([...g[d]!, ...b[d]!])].sort((x, y) => x - y); changed = true; }
        else groups.set(key, b.map((s) => [...s]));
      }
      cur = [...groups.values()];
    }
  }
  return cur.sort((x, y) => JSON.stringify(x) < JSON.stringify(y) ? -1 : 1);
}

/** For each row: the cases it matches, and the cases it actually decides after earlier rows took theirs (disjoint boxes). */
export function decideByBoxes(asts: Ast[], ns: number[]) {
  const matches = asts.map((a) => matchBoxes(a, ns));
  const decided = asts.map((_, i) => mergeBoxes(subtractList(disjointify(matches[i]!), matches.slice(0, i).flat())));
  const matchCount = matches.map((m) => disjointify(m).reduce((n, b) => n + boxSize(b), 0));
  return { decided, matchCount };
}
