// The rule hash: ONE keccak-256 over everything the lawyer certifies. Same hash function as the contracts use.
import { keccak_256 } from '@noble/hashes/sha3';
import type { Rule } from './rule.ts';
import type { Analysis } from './table.ts';
import { tableBytes } from './table.ts';
import { canon } from './expr.ts';
import { publicationOf } from './publication.ts';

export const ENGINE_VERSION = '0.1.0';
export const HASH_SCHEMA = 'rule-hash/2';

export const toHex = (b: Uint8Array) => '0x' + Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
export const keccakHex = (b: Uint8Array) => toHex(keccak_256(b));

/** Deterministic JSON: keys sorted, strings NFC, integers only, no undefined. Arrays keep their order. */
export function canonicalJson(v: unknown): string {
  if (v === null) return 'null';
  if (typeof v === 'string') return JSON.stringify(v.normalize('NFC'));
  if (typeof v === 'number') { if (!Number.isInteger(v)) throw new Error('non-integer in certified document'); return String(v); }
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (Array.isArray(v)) return '[' + v.map(canonicalJson).join(',') + ']';
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return '{' + Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + canonicalJson(o[k])).join(',') + '}';
  }
  throw new Error(`cannot canonicalise ${typeof v}`);
}

export function tableDigest(a: Analysis): string { return keccakHex(tableBytes(a)); }

/**
 * What is hashed: identity, facts and their value order (so the bit layout), outcomes, reasons, every row with its
 * basis and its canonical condition, the digest of the complete truth table, and EVERY wording (question text, help,
 * answer text and order), status, the review note and the exact draft label. NOT hashed: open_points.
 * Wordings are sorted by id, so listing them in a different order does not change the hash.
 */
export function certifiedDocument(rule: Rule, a: Analysis) {
  return {
    schema: HASH_SCHEMA,
    ...publicationOf(rule),
    id: rule.id, title: rule.title, area: rule.area, jurisdiction: rule.jurisdiction, jurisdictionCode: rule.jurisdictionCode, description: rule.description, sources: rule.sources,
    facts: rule.facts.map((f) => ({ id: f.id, label: f.label, kind: f.kind, note: f.note, values: f.values.map((v) => ({ id: v.id, label: v.label })) })),
    outcomes: rule.outcomes.map((o) => ({ id: o.id, label: o.label, summary: o.summary })),
    reasons: rule.reasons.map((o) => ({ id: o.id, label: o.label, explanation: o.explanation })),
    rows: rule.rows.map((r) => ({ id: r.id, when: canon(r.ast, rule.facts), outcome: r.outcome, reason: r.reason, basis: r.basis, note: r.note })),
    layout: { nIn: a.layout.nIn, nOut: a.layout.nOut, outcomeBits: a.layout.outcomeBits, reasonBits: a.layout.reasonBits, invalidOutcome: a.layout.invalidOutcome, invalidReason: a.layout.invalidReason },
    table: { cases: a.size, digest: tableDigest(a) },
    wordings: [...rule.wordings].sort((x, y) => (x.id < y.id ? -1 : 1)).map((w) => ({
      id: w.id, title: w.title, audience: w.audience, intro: w.intro,
      questions: w.questions.map((q) => ({ fact: q.fact, text: q.text, help: q.help, answers: q.answers.map((x) => ({ value: x.value, text: x.text })) })),
      outcomeText: w.outcomeText,
    })),
  };
}

export function ruleHash(rule: Rule, a: Analysis): { hash: string; json: string } {
  const json = canonicalJson(certifiedDocument(rule, a));
  return { hash: keccakHex(new TextEncoder().encode(json)), json };
}
