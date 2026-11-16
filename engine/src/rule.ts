// Rule file format "rule/1": human-writable YAML. Nothing here knows about any area of law.
import YAML from 'yaml';
import { parseExpr, ExprError, type Ast } from './expr.ts';

export type Value = { id: string; label: string };
export type Fact = { id: string; label: string; kind: 'yes_no' | 'choice'; values: Value[]; note?: string };
export type Outcome = { id: string; label: string; summary?: string };
export type Reason = { id: string; label: string; explanation?: string };
export type Row = { id: string; when: string; ast: Ast; outcome: string; reason: string; basis: string; note?: string };
export type Question = { fact: string; text: string; help?: string; answers: { value: string; text: string }[] };
/** `outcomeText` lets a wording say an outcome in its own words (the receiving and the serving side need different sentences). It is part of the rule hash. */
export type Wording = { id: string; title: string; audience: string; intro?: string; questions: Question[]; outcomeText?: Record<string, string> };
export type OpenPoint = { id: string; text: string; affects: string[] };
export type Status = 'fixture' | 'placeholder' | 'draft' | 'final';
export type Rule = {
  format: 'rule/1'; id: string; status: Status; statusNote?: string; title: string; area: string; jurisdiction: string; jurisdictionCode: string;
  description?: string; sources: string[]; facts: Fact[]; outcomes: Outcome[]; reasons: Reason[]; rows: Row[];
  wordings: Wording[]; openPoints: OpenPoint[];
};

export type Issue = { level: 'error' | 'warning'; where: string; msg: string };
export class RuleError extends Error {
  issues: Issue[];
  constructor(issues: Issue[]) {
    super(issues.filter((i) => i.level === 'error').map((i) => `${i.where}: ${i.msg}`).join('\n'));
    this.issues = issues;
  }
}

export const RESERVED_ID = 'invalid_input';
const ID = /^[a-z][a-z0-9_]*$/;
const LABEL_ID = /^[A-Za-z][A-Za-z0-9_-]*$/;
const SLUG = /^[a-z][a-z0-9-]*$/;
/** Canonical place code, hashed for the sign-off. ISO 3166-2 where one exists (NG-LA), else ISO 3166-1 (NG); ZZ is the user-assigned code for "no place" (test data). */
export const JURISDICTION_CODE = /^[A-Z]{2}(-[A-Z0-9]{1,3})?$/;
const STATUSES = ['fixture', 'placeholder', 'draft', 'final'];

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const nfc = (s: string) => s.normalize('NFC').replace(/\r\n/g, '\n').trim();

export function parseRule(text: string): { rule: Rule; issues: Issue[] } {
  const issues: Issue[] = [];
  const err = (where: string, msg: string) => issues.push({ level: 'error', where, msg });
  const warn = (where: string, msg: string) => issues.push({ level: 'warning', where, msg });

  let doc: unknown;
  try { doc = YAML.parse(text, { uniqueKeys: true }); } catch (e) { throw new RuleError([{ level: 'error', where: 'file', msg: `not valid YAML: ${(e as Error).message}` }]); }
  if (!isObj(doc)) throw new RuleError([{ level: 'error', where: 'file', msg: 'the file must contain a mapping at the top level' }]);

  const str = (o: Record<string, unknown>, k: string, where: string, required = true): string => {
    const v = o[k];
    if (v === undefined || v === null) { if (required) err(where, `"${k}" is required`); return ''; }
    if (typeof v !== 'string') { err(where, `"${k}" must be text`); return ''; }
    const s = nfc(v);
    if (required && !s) err(where, `"${k}" must not be empty`);
    return s;
  };
  const list = (o: Record<string, unknown>, k: string, where: string, required = true): unknown[] => {
    const v = o[k];
    if (v === undefined || v === null) { if (required) err(where, `"${k}" is required`); return []; }
    if (!Array.isArray(v)) { err(where, `"${k}" must be a list`); return []; }
    return v;
  };
  const known = (o: Record<string, unknown>, allowed: string[], where: string) => {
    for (const k of Object.keys(o)) if (!allowed.includes(k)) err(where, `unknown field "${k}" (allowed: ${allowed.join(', ')})` + (/\s/.test(k) ? '. If this is part of a label, a comma inside unquoted text inside { } splits it into a new field: put the whole text in quotes' : ''));
  };

  known(doc, ['format', 'id', 'status', 'status_note', 'title', 'area', 'jurisdiction', 'jurisdiction_code', 'description', 'sources', 'facts', 'outcomes', 'reasons', 'rows', 'wordings', 'open_points'], 'file');
  if (doc.format !== 'rule/1') err('format', 'must be exactly "rule/1"');
  const id = str(doc, 'id', 'id'); if (id && !SLUG.test(id)) err('id', 'must be lowercase letters, digits and hyphens, starting with a letter');
  const jcode = str(doc, 'jurisdiction_code', 'jurisdiction_code');
  if (jcode && !JURISDICTION_CODE.test(jcode)) err('jurisdiction_code', `"${jcode}" is not a canonical code: use ISO 3166-2 such as NG-LA, or ISO 3166-1 such as NG (ZZ for test data)`);
  const status = str(doc, 'status', 'status') as Status; if (status && !STATUSES.includes(status)) err('status', `must be one of ${STATUSES.join(', ')}`);

  // ---- facts
  const facts: Fact[] = [];
  const factIds = new Set<string>();
  list(doc, 'facts', 'facts').forEach((raw, n) => {
    const w = `facts[${n}]`;
    if (!isObj(raw)) return err(w, 'must be a mapping');
    known(raw, ['id', 'label', 'kind', 'values', 'note'], w);
    const fid = str(raw, 'id', w); const label = str(raw, 'label', w); const kind = raw.kind;
    if (fid && !ID.test(fid)) err(w, `id "${fid}" must be lowercase letters, digits, underscores, starting with a letter`);
    if (fid && factIds.has(fid)) err(w, `duplicate fact id "${fid}"`);
    factIds.add(fid);
    if (kind !== 'yes_no' && kind !== 'choice') { err(w, '"kind" must be yes_no or choice'); return; }
    let values: Value[];
    if (kind === 'yes_no') {
      if (raw.values !== undefined) err(w, 'a yes_no fact has the fixed values no and yes; remove "values"');
      values = [{ id: 'no', label: 'No' }, { id: 'yes', label: 'Yes' }];
    } else {
      const vs = list(raw, 'values', w); values = [];
      const seen = new Set<string>();
      vs.forEach((v, k) => {
        const vw = `${w}.values[${k}]`;
        if (!isObj(v)) return err(vw, 'must be a mapping with id and label');
        known(v, ['id', 'label'], vw);
        const vid = str(v, 'id', vw); const vl = str(v, 'label', vw);
        if (vid && !ID.test(vid)) err(vw, `id "${vid}" must be lowercase letters, digits, underscores`);
        if (vid === 'yes' || vid === 'no') warn(vw, 'a multiple-choice value named yes/no is confusing next to yes/no facts');
        if (seen.has(vid)) err(vw, `duplicate value id "${vid}"`);
        seen.add(vid); values.push({ id: vid, label: vl });
      });
      if (values.length < 2) err(w, 'a multiple-choice fact needs at least two values');
    }
    facts.push({ id: fid, label, kind, values, ...(raw.note ? { note: str(raw, 'note', w, false) } : {}) });
  });
  if (facts.length === 0) err('facts', 'a rule needs at least one fact');

  // ---- outcomes, reasons
  const mk = <T extends { id: string; label: string }>(key: string, extra: string[]): T[] => {
    const out: T[] = []; const seen = new Set<string>();
    list(doc as Record<string, unknown>, key, key).forEach((raw, n) => {
      const w = `${key}[${n}]`;
      if (!isObj(raw)) return err(w, 'must be a mapping');
      known(raw, ['id', 'label', ...extra], w);
      const oid = str(raw, 'id', w); const label = str(raw, 'label', w);
      if (oid && !ID.test(oid)) err(w, `id "${oid}" must be lowercase letters, digits, underscores`);
      if (oid === RESERVED_ID) err(w, `"${RESERVED_ID}" is reserved: the engine adds it to every rule`);
      if (seen.has(oid)) err(w, `duplicate id "${oid}"`);
      seen.add(oid);
      const item: Record<string, string> = { id: oid, label };
      for (const e of extra) { const s = str(raw, e, w, false); if (s) item[e] = s; }
      out.push(item as T);
    });
    if (out.length === 0) err(key, `at least one entry is required`);
    return out;
  };
  const outcomes = mk<Outcome>('outcomes', ['summary']);
  const reasons = mk<Reason>('reasons', ['explanation']);
  if (outcomes.length > 250 || reasons.length > 250) err('outcomes', 'too many outcomes or reasons');
  const outcomeIds = new Set(outcomes.map((o) => o.id)); const reasonIds = new Set(reasons.map((r) => r.id));

  // ---- rows
  const rows: Row[] = []; const rowIds = new Set<string>();
  list(doc, 'rows', 'rows').forEach((raw, n) => {
    const w = `rows[${n}]`;
    if (!isObj(raw)) return err(w, 'must be a mapping');
    known(raw, ['id', 'when', 'outcome', 'reason', 'basis', 'note'], w);
    const rid = str(raw, 'id', w); const when = str(raw, 'when', w); const outcome = str(raw, 'outcome', w); const reason = str(raw, 'reason', w);
    const basis = str(raw, 'basis', w);
    if (rid && !LABEL_ID.test(rid)) err(w, `id "${rid}" must start with a letter and use letters, digits, - or _`);
    if (rowIds.has(rid)) err(w, `duplicate row id "${rid}"`);
    rowIds.add(rid);
    if (outcome && !outcomeIds.has(outcome)) err(w, `outcome "${outcome}" is not in the outcomes list`);
    if (reason && !reasonIds.has(reason)) err(w, `reason "${reason}" is not in the reasons list`);
    let ast: Ast | undefined;
    if (when && facts.length) { try { ast = parseExpr(when, facts); } catch (e) { if (e instanceof ExprError) err(`${w} (${rid}).when`, e.message); else throw e; } }
    if (ast) rows.push({ id: rid, when, ast, outcome, reason, basis, ...(raw.note ? { note: str(raw, 'note', w, false) } : {}) });
  });
  if (rows.length === 0) err('rows', 'at least one row is required');

  // ---- wordings
  const wordings: Wording[] = []; const wIds = new Set<string>();
  const wl = list(doc, 'wordings', 'wordings');
  if (wl.length === 0) err('wordings', 'at least one wording (a set of questions) is required');
  wl.forEach((raw, n) => {
    const w = `wordings[${n}]`;
    if (!isObj(raw)) return err(w, 'must be a mapping');
    known(raw, ['id', 'title', 'audience', 'intro', 'questions', 'outcome_text'], w);
    const wid = str(raw, 'id', w); const title = str(raw, 'title', w); const audience = str(raw, 'audience', w);
    if (wid && !ID.test(wid)) err(w, `id "${wid}" must be lowercase letters, digits, underscores`);
    if (wIds.has(wid)) err(w, `duplicate wording id "${wid}"`);
    wIds.add(wid);
    const questions: Question[] = []; const asked = new Set<string>();
    list(raw, 'questions', w).forEach((q, k) => {
      const qw = `${w}(${wid}).questions[${k}]`;
      if (!isObj(q)) return err(qw, 'must be a mapping');
      known(q, ['fact', 'text', 'help', 'answers'], qw);
      const fid = str(q, 'fact', qw); const text = str(q, 'text', qw);
      const fact = facts.find((f) => f.id === fid);
      if (fid && !fact) { err(qw, `fact "${fid}" does not exist`); return; }
      if (asked.has(fid)) err(qw, `fact "${fid}" is asked twice in this wording`);
      asked.add(fid);
      if (!isObj(q.answers)) { err(qw, '"answers" must map each value of the fact to the text shown to the user'); return; }
      const answers: { value: string; text: string }[] = [];
      for (const [val, t] of Object.entries(q.answers)) {
        if (typeof t !== 'string' || !nfc(t)) { err(qw, `answer text for "${val}" must be non-empty text`); continue; }
        if (fact && !fact.values.some((v) => v.id === val)) err(qw, `"${val}" is not a value of ${fid}`);
        answers.push({ value: val, text: nfc(t) });
      }
      if (fact) {
        for (const v of fact.values) if (!answers.some((a) => a.value === v.id)) err(qw, `no answer text for value "${v.id}" of ${fid}: every value must be answerable`);
        const texts = answers.map((a) => a.text); if (new Set(texts).size !== texts.length) err(qw, 'two answers have the same text');
      }
      questions.push({ fact: fid, text, ...(q.help ? { help: str(q, 'help', qw, false) } : {}), answers });
    });
    for (const f of facts) if (!asked.has(f.id)) err(w + `(${wid})`, `this wording never asks fact "${f.id}": every wording must cover the same inputs`);
    let outcomeText: Record<string, string> | undefined;
    if (raw.outcome_text !== undefined) {
      if (!isObj(raw.outcome_text)) err(w, '"outcome_text" must map an outcome id to the sentence this wording shows for it');
      else {
        outcomeText = {};
        for (const [oid, t] of Object.entries(raw.outcome_text)) {
          if (!outcomes.some((o) => o.id === oid)) err(w, `outcome_text names "${oid}", which is not an outcome`);
          else if (typeof t !== 'string' || !nfc(t)) err(w, `outcome_text for "${oid}" must be non-empty text`);
          else outcomeText[oid] = nfc(t);
        }
      }
    }
    wordings.push({ id: wid, title, audience, ...(raw.intro ? { intro: str(raw, 'intro', w, false) } : {}), questions, ...(outcomeText && Object.keys(outcomeText).length ? { outcomeText } : {}) });
  });

  // ---- open points, sources
  const openPoints: OpenPoint[] = []; const opIds = new Set<string>();
  list(doc, 'open_points', 'open_points', false).forEach((raw, n) => {
    const w = `open_points[${n}]`;
    if (!isObj(raw)) return err(w, 'must be a mapping');
    known(raw, ['id', 'text', 'affects'], w);
    const oid = str(raw, 'id', w); const t = str(raw, 'text', w);
    if (opIds.has(oid)) err(w, `duplicate open point id "${oid}"`); opIds.add(oid);
    const affects = Array.isArray(raw.affects) ? raw.affects.map(String) : [];
    for (const a of affects) if (!rowIds.has(a) && !factIds.has(a)) err(w, `affects "${a}", which is neither a row nor a fact id`);
    openPoints.push({ id: oid, text: t, affects });
  });
  const sources = list(doc, 'sources', 'sources', false).map((s) => (typeof s === 'string' ? nfc(s) : (err('sources', 'each source must be text'), '')));
  if (status === 'draft' || status === 'placeholder' || status === 'fixture') {
    if (!doc.status_note) warn('status_note', 'a non-final rule should say in "status_note" what is unreviewed');
  }

  const rule: Rule = {
    format: 'rule/1', id, status, ...(doc.status_note ? { statusNote: str(doc, 'status_note', 'status_note', false) } : {}),
    title: str(doc, 'title', 'title'), area: str(doc, 'area', 'area'), jurisdiction: str(doc, 'jurisdiction', 'jurisdiction'), jurisdictionCode: jcode,
    ...(doc.description ? { description: str(doc, 'description', 'description', false) } : {}),
    sources, facts, outcomes, reasons, rows, wordings, openPoints,
  };
  if (issues.some((i) => i.level === 'error')) throw new RuleError(issues);
  return { rule, issues };
}
