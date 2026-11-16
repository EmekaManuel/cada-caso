// The every-case document: what the lawyer reviews and signs. Complete by construction (every valid case appears
// exactly once, under the row that decides it) and reconciled with counts. Printed from compiled data, not hand-written.
import type { Rule } from './rule.ts';
import type { Analysis } from './table.ts';
import { decideByBoxes, boxSize } from './boxes.ts';
import { words as exprWords, quotedList } from './expr.ts';

export type CaseBox = { conditions: { fact: string; label: string; values: string[] }[]; cases: number };
export type RowCases = {
  id: string; when: string; whenWords: string; outcome: string; outcomeLabel: string; reason: string; reasonLabel: string;
  basis: string; note?: string; matches: number; decided: number; overriddenBy: Record<string, number>; boxes: CaseBox[];
  /** True when the row's condition holds in every real case: it is a default, and decides whatever nothing above it caught. */
  catchAll: boolean;
  /** For a catch-all row: how its cases split by each fact. */
  breakdown?: { fact: string; label: string; values: { label: string; cases: number }[] }[];
};
export type EveryCase = {
  rows: RowCases[];
  totals: { encodings: number; validCases: number; invalidEncodings: number; decided: number };
  byOutcome: { outcome: string; label: string; code: number; cases: number; byReason: { reason: string; label: string; code: number; cases: number }[] }[];
  invalid: { fact: string; label: string; spareValues: number[]; bits: number }[];
  /** Questions whose answer changes no result anywhere in the rule. Reported, not refused: the owner decides whether that is a mistake. */
  unusedFacts: { fact: string; label: string }[];
};

export function buildEveryCase(rule: Rule, a: Analysis): EveryCase {
  const ns = a.layout.facts.map((f) => f.n);
  const { decided: dboxes, matchCount } = decideByBoxes(rule.rows.map((r) => r.ast), ns);
  const rows: RowCases[] = rule.rows.map((r, i) => {
    const boxes = dboxes[i]!;
    const total = boxes.reduce((n, b) => n + boxSize(b), 0);
    // Two independent computations of the same numbers (per-input interpretation vs. box algebra) must agree.
    if (total !== a.rowStats[i]!.decided || matchCount[i] !== a.rowStats[i]!.matches) throw new Error(`internal check failed for row ${r.id}: boxes say ${total} decided / ${matchCount[i]} matched, table says ${a.rowStats[i]!.decided} / ${a.rowStats[i]!.matches}`);
    const caseBoxes: CaseBox[] = boxes.map((b) => ({
      cases: boxSize(b),
      conditions: b.flatMap((vals, f) => (vals.length === ns[f] ? [] : [{ fact: rule.facts[f]!.id, label: rule.facts[f]!.label, values: vals.map((v) => rule.facts[f]!.values[v]!.label) }])),
    }));
    const catchAll = a.rowStats[i]!.matches === a.validCases;
    const breakdown = catchAll ? rule.facts.map((f, fi) => ({
      fact: f.id, label: f.label,
      values: f.values.map((v, vi) => ({ label: v.label, cases: boxes.reduce((n, b) => (b[fi]!.includes(vi) ? n + boxSize(b) / b[fi]!.length : n), 0) })),
    })) : undefined;
    const o = rule.outcomes.find((x) => x.id === r.outcome)!, re = rule.reasons.find((x) => x.id === r.reason)!;
    return { id: r.id, when: r.when, whenWords: exprWords(r.ast, rule.facts), outcome: o.id, outcomeLabel: o.label, reason: re.id, reasonLabel: re.label, basis: r.basis, ...(r.note ? { note: r.note } : {}), matches: a.rowStats[i]!.matches, decided: a.rowStats[i]!.decided, overriddenBy: a.rowStats[i]!.overriddenBy, boxes: caseBoxes, catchAll, ...(breakdown ? { breakdown } : {}) };
  });
  const decided = rows.reduce((n, r) => n + r.boxes.reduce((m, b) => m + b.cases, 0), 0);
  const cnt = new Map<string, number>();
  rule.rows.forEach((r, i) => cnt.set(`${r.outcome}|${r.reason}`, (cnt.get(`${r.outcome}|${r.reason}`) ?? 0) + a.rowStats[i]!.decided));
  const byOutcome = rule.outcomes.map((o, oi) => {
    const byReason = rule.reasons.map((re, ri) => ({ reason: re.id, label: re.label, code: ri, cases: cnt.get(`${o.id}|${re.id}`) ?? 0 })).filter((x) => x.cases > 0);
    return { outcome: o.id, label: o.label, code: oi, cases: byReason.reduce((n, x) => n + x.cases, 0), byReason };
  });
  const invalid = a.layout.facts.filter((f) => f.n < (1 << f.bits)).map((f) => ({ fact: f.id, label: rule.facts.find((x) => x.id === f.id)!.label, spareValues: Array.from({ length: (1 << f.bits) - f.n }, (_, k) => f.n + k), bits: f.bits }));
  // A question is unused if, for every valid case, changing only its answer leaves the whole result (outcome and reason) as it was.
  const unusedFacts: EveryCase['unusedFacts'] = [];
  a.layout.facts.forEach((lf, fi) => {
    let matters = false;
    for (let x = 0; x < a.size && !matters; x++) {
      if (a.decidedBy[x] === -2 || ((x >>> lf.offset) & ((1 << lf.bits) - 1)) !== 0) continue; // visit each case once, at value 0 of this fact
      for (let v = 1; v < lf.n; v++) if (a.words[x | (v << lf.offset)] !== a.words[x]) { matters = true; break; }
    }
    if (!matters) unusedFacts.push({ fact: lf.id, label: rule.facts[fi]!.label });
  });
  return { rows, unusedFacts, totals: { encodings: a.size, validCases: a.validCases, invalidEncodings: a.invalidEncodings, decided }, byOutcome, invalid };
}

const BANNER: Record<string, string> = {
  fixture: 'TEST FIXTURE. The content of this rule is invented to test the software. It is not law and must never be signed off or presented as real.',
  placeholder: 'PLACEHOLDER. No lawyer has reviewed this rule. It is not legal content and must not be presented as real.',
  draft: 'DRAFT. No lawyer has signed this rule off. Treat every row below as a claim awaiting review, not as law.',
  final: '',
};

export type Meta = { ruleHash: string; tableDigest: string; netlistHash: string; gateCount: number; depth: number; synthLabel: string };

export function renderMarkdown(rule: Rule, a: Analysis, ec: EveryCase, m: Meta, signable: { ok: boolean; blockers: string[] }): string {
  const L: string[] = [];
  const n = (x: number) => x.toLocaleString('en-US');
  const pct = (x: number) => (ec.totals.validCases ? (100 * x) / ec.totals.validCases : 0).toFixed(1) + '%';
  const boxLine = (b: CaseBox) => (b.conditions.length === 0 ? `- Every case that reaches this row \u2014 ${n(b.cases)}` : `- ${b.conditions.map((c) => `${c.label}: ${quotedList(c.values)}`).join('; ')} \u2014 ${n(b.cases)}`);
  const catchAlls = ec.rows.filter((r) => r.catchAll);

  L.push(`# Every case: ${rule.title}`, '');
  if (BANNER[rule.status]) L.push(`> **${BANNER[rule.status]}**`, '');
  if (rule.statusNote) L.push(`> ${rule.statusNote}`, '');
  L.push(`| | |`, `|---|---|`, `| Rule id | \`${rule.id}\` |`, `| Area | ${rule.area} |`, `| Jurisdiction | ${rule.jurisdiction} |`, `| Status | ${rule.status} |`);
  L.push(`| Rule hash (what the sign-off covers) | \`${m.ruleHash}\` |`, `| Table digest | \`${m.tableDigest}\` |`, `| Circuit | ${m.gateCount} NAND gates, ${m.depth} levels deep, built by ${m.synthLabel}; hash \`${m.netlistHash}\` |`, '');
  if (rule.description) L.push(rule.description, '');
  if (rule.sources.length) { L.push('**Sources the rule claims to rest on**', ''); rule.sources.forEach((s) => L.push(`- ${s}`)); L.push(''); }

  L.push('## 1. Open points', '');
  if (rule.openPoints.length === 0) L.push('None recorded.', '');
  else { L.push('These are unresolved. The rule cannot be signed off while any remains.', ''); rule.openPoints.forEach((o) => L.push(`- **${o.id}**${o.affects.length ? ` (affects ${o.affects.join(', ')})` : ''}: ${o.text}`)); L.push(''); }
  L.push(`**Ready to sign off:** ${signable.ok ? 'yes' : 'no'}${signable.blockers.length ? '. ' + signable.blockers.join(' ') : ''}`, '');

  L.push('## 2. What is being certified', '',
    `Every possible set of answers is covered. There are **${n(ec.totals.encodings)}** ways to fill in the input bits; **${n(ec.totals.validCases)}** of them are real combinations of answers and **${n(ec.totals.invalidEncodings)}** are unused patterns that the questions can never produce (section 8). Every one of the ${n(ec.totals.validCases)} real cases appears once in section 6, under the row that decides it, and the counts reconcile (section 9).`, '');
  L.push('| Outcome | Cases | Of which |', '|---|---:|---|');
  ec.byOutcome.forEach((o) => L.push(`| ${o.label} (\`${o.outcome}\`, code ${o.code}) | ${n(o.cases)} | ${o.byReason.map((r) => `${r.label}: ${n(r.cases)}`).join('; ') || 'none'} |`));
  L.push('');
  if (ec.unusedFacts.length) {
    L.push('**Questions that change no result.** For every real case, changing the answer to the question(s) below changes neither the outcome nor the reason. They are kept in the rule, but the questionnaire will never ask them, because no answer could matter. If the lawyer expects them to matter, a row is missing.', '');
    ec.unusedFacts.forEach((u) => L.push(`- ${u.label} (\`${u.fact}\`)`));
    L.push('');
  }

  L.push('## 3. The catch-all row: what falls into it', '');
  if (catchAlls.length === 0) L.push('No row is a catch-all: every row has a specific condition, and every real case is decided by one of them. Nothing is decided by default.', '');
  else {
    L.push('A catch-all row has no specific condition. It decides every case that nothing above it caught, including combinations of answers nobody thought about. **It is the most dangerous line in a rule. Read every group below and confirm each one really deserves this outcome.** Shares in this document count every combination of answers equally; they say nothing about how often each combination happens in real life.', '');
    for (const r of catchAlls) {
      L.push(`### ${r.id}: ${r.outcomeLabel}, because: ${r.reasonLabel}`, '', `- **Decides ${n(r.decided)} case(s), which is ${pct(r.decided)} of all real cases, by default.**`, `- **Basis claimed:** ${r.basis}`, '');
      L.push('How those cases split by each fact:', '', '| Fact | Split of the cases that fall into this row |', '|---|---|');
      for (const f of r.breakdown ?? []) L.push(`| ${f.label} | ${f.values.map((v) => `${v.label}: ${n(v.cases)}`).join('; ')} |`);
      L.push('', 'Every group of cases that falls into this row:', '');
      r.boxes.forEach((b) => L.push(boxLine(b)));
      L.push('');
    }
  }

  L.push('## 4. The questions, in every wording', '',
    'The lawyer certifies what each question means as well as the logic. Each answer below shows the fact it records. All wordings feed the same inputs and the same table, and the rule hash covers every one of them.', '');
  for (const w of rule.wordings) {
    L.push(`### Wording \`${w.id}\`: ${w.title}`, '', `For: ${w.audience}`, '');
    if (w.intro) L.push(`*${w.intro}*`, '');
    w.questions.forEach((q, i) => {
      const f = rule.facts.find((x) => x.id === q.fact)!;
      L.push(`${i + 1}. **${q.text}**${q.help ? ` _${q.help}_` : ''}`);
      q.answers.forEach((an) => L.push(`    - "${an.text}" records: ${f.label} = ${f.values.find((v) => v.id === an.value)!.label}`));
    });
    if (w.outcomeText) {
      L.push('Outcome text in this wording (overrides the rule\'s default text; part of what is certified):', '');
      Object.entries(w.outcomeText).forEach(([oid, t]) => L.push(`- **${rule.outcomes.find((o) => o.id === oid)!.label}**: ${t}`));
      L.push('');
    }
    L.push('');
  }

  L.push('## 5. Facts and how they are encoded', '', '| # | Fact | Kind | Values (code) | Input bits |', '|---|---|---|---|---|');
  rule.facts.forEach((f, i) => { const l = a.layout.facts[i]!; L.push(`| ${i + 1} | ${f.label} (\`${f.id}\`) | ${f.kind === 'yes_no' ? 'yes / no' : 'multiple choice'} | ${f.values.map((v, k) => `${v.label} (${k})`).join('; ')} | ${l.bits === 1 ? `bit ${l.offset}` : `bits ${l.offset} to ${l.offset + l.bits - 1}`} |`); });
  L.push('', `Output: ${a.layout.outcomeBits} outcome bits then ${a.layout.reasonBits} reason bits (${a.layout.nOut} in all).`, '');
  L.push('| Outcome | Code |', '|---|---|'); rule.outcomes.forEach((o, i) => L.push(`| ${o.label} (\`${o.id}\`) | ${i} |`)); L.push(`| INVALID-INPUT (reserved) | ${a.layout.invalidOutcome} |`, '');
  L.push('| Reason | Code |', '|---|---|'); rule.reasons.forEach((o, i) => L.push(`| ${o.label} (\`${o.id}\`) | ${i} |`)); L.push(`| INVALID-INPUT (reserved) | ${a.layout.invalidReason} |`, '');

  L.push('## 6. The rows, in priority order', '', 'The first row whose condition is true decides the case. A later row therefore only decides the cases that no earlier row caught. **"Actually decides" is the number of cases a row decides after the rows above it have taken theirs.** Shares count every combination of answers equally, not how often each happens in real life.', '',
    '| Row | Outcome | Reason | Condition is true in | **Actually decides** | Share of real cases |', '|---|---|---|---:|---:|---:|');
  ec.rows.forEach((r) => L.push(`| ${r.id}${r.catchAll ? ' **(catch-all)**' : ''} | ${r.outcomeLabel} | ${r.reasonLabel} | ${n(r.matches)} | **${n(r.decided)}** | ${pct(r.decided)} |`));
  L.push(`| **Total** | | | | **${n(ec.rows.reduce((x, r) => x + r.decided, 0))}** | 100.0% |`, '');
  ec.rows.forEach((r) => {
    L.push(`### ${r.id}: ${r.outcomeLabel}, because: ${r.reasonLabel}${r.catchAll ? ' (CATCH-ALL, see section 3)' : ''}`, '');
    L.push(`- **Condition:** ${r.whenWords}  \n  _(as written: \`${r.when}\`)_`);
    L.push(`- **Basis claimed:** ${r.basis}`);
    if (r.note) L.push(`- **Note:** ${r.note}`);
    const ov = Object.entries(r.overriddenBy);
    L.push(`- **Actually decides ${n(r.decided)} case(s)** (its condition is true in ${n(r.matches)}${ov.length ? `; the other ${n(r.matches - r.decided)} are decided by an earlier row: ${ov.map(([k, v]) => `${k} (${n(v)})`).join(', ')}` : ''}).`, '');
    L.push('Cases decided by this row:', '');
    r.boxes.forEach((b) => L.push(boxLine(b)));
    L.push('');
  });

  L.push('## 7. Gaps and overlaps', '', `Cases decided by no row: **${n(a.uncovered)}** (the compiler refuses a rule where this is not zero).`, '',
    'Rows that also match cases decided earlier are listed under each row above. They are allowed because the first match decides, but the lawyer should check that each overlap is intended.', '');

  L.push('## 8. Inputs that are not real answers (INVALID-INPUT)', '');
  if (ec.invalid.length === 0) L.push('Every pattern of input bits is a real answer, so INVALID-INPUT cannot occur for this rule. Its codes are still reserved.', '');
  else {
    L.push(`The questions can never produce the patterns below, but a person calling the circuit directly could send them. Any such input returns the outcome **INVALID-INPUT** (outcome code ${a.layout.invalidOutcome}, reason code ${a.layout.invalidReason}), never a legal outcome. The certificate desk refuses to issue a certificate for it. ${n(ec.totals.invalidEncodings)} patterns return it.`, '');
    ec.invalid.forEach((x) => L.push(`- ${x.label}: ${x.bits}-bit code, unused value(s) ${x.spareValues.join(', ')}`));
    L.push('');
  }
  L.push('## 9. Reconciliation', '', `- Input patterns: ${n(ec.totals.encodings)}`, `- Real cases: ${n(ec.totals.validCases)}; unused patterns: ${n(ec.totals.invalidEncodings)}`, `- Cases listed under rows in section 6: ${n(ec.totals.decided)}`, `- Match: ${ec.totals.decided === ec.totals.validCases && ec.totals.validCases + ec.totals.invalidEncodings === ec.totals.encodings ? 'yes' : '**NO, DO NOT SIGN**'}`,
    '- Each row\'s numbers were computed twice by independent methods (case by case, and by set arithmetic) and agree.', '',
    '## 10. Re-checking the circuit', '',
    `The circuit that answers questions is the one on the chain, and anyone can re-check it from the circuit alone. **Table digest:** for every input x from 0 to ${n(ec.totals.encodings - 1)} in order (bit i of x is input i), take the circuit's output word (bit i is output i), write it as ${Math.ceil(a.layout.nOut / 8)} byte(s) little-endian, join all of them with nothing in between, and take the keccak-256 hash. It must equal \`${m.tableDigest}\`. The rule hash \`${m.ruleHash}\` is the keccak-256 hash of \`certified-document.json\`, which contains that digest. The "verify this rule" check on the rule's page does exactly this against the netlist read from the chain.`, '');
  return L.join('\n');
}
