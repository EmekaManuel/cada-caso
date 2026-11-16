// Derived skip logic. Nothing is authored: from the full table, a question is worth asking only if some answer to it
// could still change the result, given the answers so far. The questionnaire shortens itself and stops when the
// result is SETTLED. Pure functions, no Node APIs: the web app runs this file.
//
// "Result" means the whole output word: the outcome AND the reason code. The reason is part of what the lawyer
// certified and what the certificate shows, so it must be fully determined by the answers actually given.
//
// Unasked questions range over VALID encodings only. Otherwise an unasked multiple-choice question would always have
// a completion that yields INVALID-INPUT, and nothing would ever settle. Unasked input bits are stored as 0, which is a
// valid value of every fact; `askedMask` (one bit per input bit, 1 = this bit was answered by the person) says they were
// not asked, so the certificate never asserts an answer that was not given.
import type { Layout } from './table.ts';

export type Answers = (number | undefined)[]; // value index per fact, undefined = not asked
export type Status = { settled: boolean; word: number; relevant: number[] };

export class Questionnaire {
  layout: Layout;
  words: ArrayLike<number>;
  private cache = new Map<string, Status>();
  constructor(layout: Layout, words: ArrayLike<number>) { this.layout = layout; this.words = words; }

  /** Input word with the asked facts filled in and every unasked fact at its default (value 0, always valid). */
  inputOf(a: Answers): number {
    let x = 0;
    this.layout.facts.forEach((f, i) => { const v = a[i]; if (v !== undefined) x |= v << f.offset; });
    return x >>> 0;
  }
  /** One bit per input bit, 1 where the person answered. A fact is entirely asked or entirely not. */
  askedMaskOf(a: Answers): number {
    let m = 0;
    this.layout.facts.forEach((f, i) => { if (a[i] !== undefined) m |= ((1 << f.bits) - 1) << f.offset; });
    return m >>> 0;
  }

  /**
   * Is the result settled, and which unanswered questions could still change it?
   * Scans every valid completion of the unasked questions. A question is relevant if, in some completion, changing only
   * that question changes the result. Unsettled implies at least one relevant question.
   */
  status(a: Answers): Status {
    const key = a.map((v) => (v === undefined ? '_' : v)).join(',');
    const hit = this.cache.get(key); if (hit) return hit;
    const L = this.layout;
    const open: number[] = []; for (let i = 0; i < L.facts.length; i++) if (a[i] === undefined) open.push(i);
    const base = this.inputOf(a);
    const w0 = this.words[base]!;
    const relevant = new Set<number>();
    const val = new Int32Array(open.length);
    let x = base, settled = true;
    // odometer over the valid values of the open facts
    for (;;) {
      const w = this.words[x]!;
      if (w !== w0) settled = false;
      if (relevant.size < open.length) {
        for (let k = 0; k < open.length; k++) {
          const f = open[k]!; if (val[k] === 0 || relevant.has(f)) continue;
          if (this.words[x - (val[k]! << L.facts[f]!.offset)] !== w) relevant.add(f);
        }
      }
      let k = open.length - 1;
      for (; k >= 0; k--) {
        const f = L.facts[open[k]!]!;
        if (val[k]! + 1 < f.n) { val[k]!++; x += 1 << f.offset; break; }
        x -= val[k]! << f.offset; val[k] = 0;
      }
      if (k < 0) break;
    }
    const st: Status = { settled, word: w0, relevant: [...relevant].sort((p, q) => p - q) };
    if (this.cache.size > 100_000) this.cache.clear();
    this.cache.set(key, st);
    return st;
  }

  /** The next question to ask, following the wording's order, or null when the result is settled. */
  next(a: Answers, order: number[]): number | null {
    const st = this.status(a);
    if (st.settled) return null;
    for (const f of order) if (a[f] === undefined && st.relevant.includes(f)) return f;
    throw new Error('internal: unsettled but no relevant question'); // cannot happen: see status()
  }

  /** What a certificate stores: input with unasked bits at 0, the mask, and the settled result. Requires settled. */
  finish(a: Answers): { input: number; askedMask: number; word: number } {
    const st = this.status(a);
    if (!st.settled) throw new Error('the result is not settled yet');
    return { input: this.inputOf(a), askedMask: this.askedMaskOf(a), word: st.word };
  }

  /**
   * Public check of a stored (input, askedMask): the mask covers whole facts, unasked bits are the default 0, asked
   * values are real answers, and the result is settled by the asked facts alone. Anyone can run this on a certificate.
   */
  checkCertificateInputs(input: number, askedMask: number): { ok: boolean; reason: string; word?: number } {
    const L = this.layout, a: Answers = [];
    if (input >>> L.nIn !== 0 || askedMask >>> L.nIn !== 0) return { ok: false, reason: 'input or mask has bits outside the rule\'s inputs' };
    if (((input & ~askedMask) >>> 0) !== 0) return { ok: false, reason: 'an unasked input bit is not the default value 0' };
    for (let i = 0; i < L.facts.length; i++) {
      const f = L.facts[i]!, m = ((1 << f.bits) - 1) << f.offset, got = askedMask & m;
      if (got !== 0 && got !== m) return { ok: false, reason: `question ${i + 1} is only partly marked as asked` };
      if (got === 0) { a.push(undefined); continue; }
      const v = (input >>> f.offset) & ((1 << f.bits) - 1);
      if (v >= f.n) return { ok: false, reason: `question ${i + 1} holds an unused encoding` };
      a.push(v);
    }
    const st = this.status(a);
    if (!st.settled) return { ok: false, reason: 'the result is not settled by the questions that were asked: an unasked answer could change it' };
    return { ok: true, reason: 'settled', word: st.word };
  }
}
