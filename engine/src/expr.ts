// The `when:` language of a rule row. Small on purpose, readable by a lawyer:
//   always
//   some_fact                              (a yes/no fact on its own means "yes")
//   colour = red              colour != red
//   colour in [red, green]                 colour not in [red]
//   not (a and b) or c                     precedence: not > and > or
import type { Fact } from './rule.ts';

export class ExprError extends Error {}

export type Ast =
  | { t: 'always' }
  | { t: 'in'; f: number; vals: number[]; neg: boolean }   // fact index, sorted value indices
  | { t: 'not'; x: Ast }
  | { t: 'and'; l: Ast; r: Ast }
  | { t: 'or'; l: Ast; r: Ast };

const KEYWORDS = new Set(['and', 'or', 'not', 'in', 'always']);
type Tok = { k: 'id' | 'sym'; v: string; pos: number };

function lex(src: string): Tok[] {
  const toks: Tok[] = [];
  const re = /\s*(?:([a-z][a-z0-9_]*)|(!=|==|=|\(|\)|\[|\]|,)|(\S))/gy;
  let m: RegExpExecArray | null;
  let last = 0;
  while (last < src.length && (m = re.exec(src))) {
    last = re.lastIndex;
    if (m[3] !== undefined) throw new ExprError(`unexpected character "${m[3]}" at position ${m.index + m[0].length - 1}`);
    if (m[1] !== undefined) toks.push({ k: 'id', v: m[1], pos: m.index });
    else if (m[2] !== undefined) toks.push({ k: 'sym', v: m[2], pos: m.index });
    if (/^\s*$/.test(src.slice(last))) break;
  }
  return toks;
}

/** Parse and resolve against the rule's facts. Throws ExprError with a plain message. */
export function parseExpr(src: string, facts: Fact[]): Ast {
  const toks = lex(src);
  let i = 0;
  const fidx = new Map(facts.map((f, n) => [f.id, n]));
  const peek = () => toks[i];
  const isId = (v: string) => peek()?.k === 'id' && peek()!.v === v;
  const isSym = (v: string) => peek()?.k === 'sym' && peek()!.v === v;
  const fail = (m: string): never => { throw new ExprError(m); };
  const expectSym = (v: string) => { if (!isSym(v)) fail(`expected "${v}"${peek() ? ` but found "${peek()!.v}"` : ' but the expression ended'}`); i++; };

  function valueIndex(f: number, name: string): number {
    const ix = facts[f]!.values.findIndex((v) => v.id === name);
    if (ix < 0) fail(`"${name}" is not a value of ${facts[f]!.id} (values: ${facts[f]!.values.map((v) => v.id).join(', ')})`);
    return ix;
  }
  function parseOr(): Ast { let l = parseAnd(); while (isId('or')) { i++; l = { t: 'or', l, r: parseAnd() }; } return l; }
  function parseAnd(): Ast { let l = parseNot(); while (isId('and')) { i++; l = { t: 'and', l, r: parseNot() }; } return l; }
  function parseNot(): Ast { if (isId('not')) { i++; return { t: 'not', x: parseNot() }; } return parseAtom(); }
  function parseAtom(): Ast {
    const t = peek();
    if (!t) return fail('the expression ended too early');
    if (isSym('(')) { i++; const e = parseOr(); expectSym(')'); return e; }
    if (t.k !== 'id') return fail(`unexpected "${t.v}"`);
    if (t.v === 'always') { i++; return { t: 'always' }; }
    if (KEYWORDS.has(t.v)) return fail(`unexpected keyword "${t.v}"`);
    const f = fidx.get(t.v);
    if (f === undefined) return fail(`unknown fact "${t.v}"`);
    i++;
    const fact = facts[f]!;
    if (isSym('=') || isSym('==') || isSym('!=')) {
      const neg = peek()!.v === '!='; i++;
      const v = peek();
      if (!v || v.k !== 'id') return fail(`expected a value of ${fact.id} after the comparison`);
      i++;
      return { t: 'in', f, vals: [valueIndex(f, v.v)], neg };
    }
    let neg = false;
    if (isId('not') && toks[i + 1]?.v === 'in') { neg = true; i++; }
    if (isId('in')) {
      i++; expectSym('[');
      const vals: number[] = [];
      for (;;) {
        const v = peek();
        if (!v || v.k !== 'id') return fail(`expected a value of ${fact.id} inside [ ]`);
        i++; vals.push(valueIndex(f, v.v));
        if (isSym(',')) { i++; continue; }
        break;
      }
      expectSym(']');
      return { t: 'in', f, vals: [...new Set(vals)].sort((a, b) => a - b), neg };
    }
    if (fact.kind !== 'yes_no') return fail(`"${fact.id}" is a multiple-choice fact; write "${fact.id} = <value>" or "${fact.id} in [..]"`);
    return { t: 'in', f, vals: [1], neg: false }; // bare yes/no fact means "yes"
  }
  const ast = parseOr();
  if (i < toks.length) fail(`unexpected "${toks[i]!.v}" after the end of the condition`);
  return ast;
}

/** Fully parenthesised canonical form, used for hashing (so spacing and parentheses never change a hash). */
export function canon(a: Ast, facts: Fact[]): string {
  switch (a.t) {
    case 'always': return 'always';
    case 'in': return `${facts[a.f]!.id} ${a.neg ? 'not in' : 'in'} [${a.vals.map((v) => facts[a.f]!.values[v]!.id).join(',')}]`;
    case 'not': return `not (${canon(a.x, facts)})`;
    case 'and': return `(${canon(a.l, facts)}) and (${canon(a.r, facts)})`;
    case 'or': return `(${canon(a.l, facts)}) or (${canon(a.r, facts)})`;
  }
}

/** "A", "B" or "C" with every label quoted, so labels that contain "or" stay unambiguous. */
export function quotedList(labels: string[]): string {
  const q = labels.map((l) => `\u201c${l}\u201d`);
  return q.length === 1 ? q[0]! : q.length === 2 ? `${q[0]} or ${q[1]}` : q.slice(0, -1).join(', ') + ', or ' + q[q.length - 1];
}

/** Plain-words rendering using the facts' own labels. */
export function words(a: Ast, facts: Fact[], top = true): string {
  switch (a.t) {
    case 'always': return 'in every case that reaches this row';
    case 'in': {
      const f = facts[a.f]!;
      const comp = f.values.map((_, i) => i).filter((i) => !a.vals.includes(i));
      if (a.neg && comp.length <= 3) return `${f.label}: ${quotedList(comp.map((v) => f.values[v]!.label))}`; // "not yes" reads as "No"
      return `${f.label}: ${a.neg ? 'anything except ' : ''}${quotedList(a.vals.map((v) => f.values[v]!.label))}`;
    }
    case 'not': return a.x.t === 'in' ? words({ ...a.x, neg: !a.x.neg }, facts, top) : `NOT (${words(a.x, facts, false)})`;
    case 'and': return top ? `${words(a.l, facts, false)} AND ${words(a.r, facts, false)}` : `(${words(a.l, facts, false)} AND ${words(a.r, facts, false)})`;
    case 'or': return top ? `${words(a.l, facts, false)} OR ${words(a.r, facts, false)}` : `(${words(a.l, facts, false)} OR ${words(a.r, facts, false)})`;
  }
}

export function compileExpr(a: Ast): (t: ArrayLike<number>) => boolean {
  switch (a.t) {
    case 'always': return () => true;
    case 'in': { const set = new Set(a.vals); const f = a.f; const neg = a.neg; return (t) => set.has(t[f]!) !== neg; }
    case 'not': { const x = compileExpr(a.x); return (t) => !x(t); }
    case 'and': { const l = compileExpr(a.l), r = compileExpr(a.r); return (t) => l(t) && r(t); }
    case 'or': { const l = compileExpr(a.l), r = compileExpr(a.r); return (t) => l(t) || r(t); }
  }
}
