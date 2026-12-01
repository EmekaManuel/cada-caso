// One-off: apply the lawyer's notes of 1 December 2026 to copies of rules 1-7, 16 and 17.
// Output stays status "draft" with an open point until the lawyer confirms, so it cannot be signed as final.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import YAML from 'yaml';
const SRC = 'rules/drafts/ng-common-2026/', OUT = 'rules/pending/ng-2026-12/';
mkdirSync(OUT, { recursive: true });
type Edit = { help?: Record<string, string>; add?: Record<string, string>; text?: [string, string][]; sources?: string[] };
const FCCPA_REGS = 'The FCCPC 2026 Consumer Protection Regulations are exposure drafts and are not relied on.';
const E: Record<string, Edit> = {
  'consumer-booking-cancellation-fee-nigeria': { add: {
    advance_booking_or_order: 'A deposit the supplier keeps on cancellation is treated as a cancellation fee.',
    beneficiary_event: 'The payer or a relative counts only if the booking was also made for them. Hospitalisation means admission as an in-patient; an outpatient visit alone is not a qualifying event. For anything in between, choose uncertain.',
    event_prevents_performance: 'If one member of a group booking died or was hospitalised, choose uncertain.' } },
  'consumer-defective-goods-return-nigeria': { help: {
    return_within_three_months: 'Use the actual return and delivery dates without entering them here. Three calendar months are counted without the day of delivery, and a return on the last day is in time. If the last day is a public holiday, the period runs to the next working day. If the dates are disputed, choose uncertain.' },
    add: { fails_general_standards: 'Defects caused by the consumer’s own misuse or damage are outside this protection; if the cause is in issue, choose uncertain.' },
    text: [['This draft does not decide who chooses the remedy.', 'Section 132(2) does not say who chooses the remedy, and this check does not decide it.']] },
  'consumer-displayed-price-nigeria': { add: {
    charge_comparison: 'Section 115 has no exception for a genuine pricing mistake. It does not expressly say that a displayed price must include tax; if the difference is only tax, choose uncertain.' } },
  'consumer-risk-term-notice-nigeria': { add: {
    attention_notice: 'A click-to-accept screen can be enough only if the specific risk term is shown prominently before the click. For a general “I agree” box with a link, or any borderline case, choose uncertain.' },
    text: [['This does not determine fairness, consent or enforceability, and does not validate a term prohibited by s.129.', 'Proper notice under s.128 does not make a term fair under s.129. This does not determine fairness, consent or enforceability.']] },
  'consumer-sales-record-nigeria': { help: {
    written_record: 'A record is required whether or not the consumer asks for one. An electronic receipt shown in readable form counts as written.' },
    add: { impracticability_claim: 'Section 118 excepts cases where giving a record is impracticable.', minimum_details: 'Tax may be shown as zero where that is accurate.' } },
  'consumer-unexamined-goods-return-nigeria': { help: {
    opportunity_before_delivery: 'Online photos are a description of the goods, not an opportunity to examine them. The statutory condition is no opportunity before delivery, not merely choosing not to examine. If inspection access is disputed, choose uncertain.' },
    add: { mismatch: 'Handling needed to examine the goods does not remove this right. If the goods were actually used, or damaged by the consumer, choose uncertain.' },
    text: [['subject to evidence and the unresolved scope and interpretation points.', 'subject to evidence.']] },
  'consumer-used-goods-disclosure-nigeria': { help: {
    notice_on_goods: 'The notice must be applied to the goods. If it is only on packaging, a shelf card or an online listing, choose uncertain. For online sales the listing should show the notice and the goods should carry it too. A verbal statement alone is not a notice on the goods.' },
    add: { goods_condition: 'An item that was opened and returned unchanged, or was only on display, is not for that reason used, reconditioned or remade. An item that was actually used is covered. For mixed cases, choose uncertain.' } },
  'nigeria-direct-marketing-objection': { add: {
    objection: 'The organisation may keep the minimum details needed to honour the objection, and only for that purpose.' },
    text: [['Other lawful purposes and minimal suppression records need separate assessment.', 'The minimum details needed to honour the objection may be kept for that purpose only. Other lawful purposes need separate assessment.']] },
  'nigeria-express-consent-formal-checks': { add: {
    scope: 'Children, sensitive data and implied consent are excluded from this check.' } },
};
const words = (s: string) => s
  .replace(/narrow scope assumption of this draft/g, 'narrow scope of this check')
  .replace(/draft (review|safety) classification (for|where)/g, 'referred to a lawyer $2')
  .replace(/\b(before relying on) this draft\b/g, '$1 this check').replace(/ by draft policy/g, ' by this check').replace(/\b([Tt])his draft\b/g, '$1his check').replace(/; draft /g, '; this check ')
  .replace(/ Unreviewed hackathon draft\.?/g, '').replace(/Calendar-month counting and inclusive boundary dates need legal confirmation; /g, '');
const walk = (v: any): any => typeof v === 'string' ? words(v) : Array.isArray(v) ? v.map(walk) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v;
for (const [id, e] of Object.entries(E)) {
  const raw = YAML.parse(readFileSync(SRC + id + '.rule.yaml', 'utf8'));
  let s = JSON.stringify(raw);
  for (const [a, b] of e.text ?? []) { const n = s.split(a).length - 1; if (!n) throw new Error(`${id}: text not found: ${a}`); s = s.replaceAll(a, b); }
  const r = walk(JSON.parse(s));
  for (const w of r.wordings) for (const q of w.questions) {
    if (e.help?.[q.fact]) q.help = e.help[q.fact];
    if (e.add?.[q.fact]) q.help = [q.help, e.add[q.fact]].filter(Boolean).join(' ');
  }
  for (const k of [...Object.keys(e.help ?? {}), ...Object.keys(e.add ?? {})]) if (!r.wordings.every((w: any) => w.questions.some((q: any) => q.fact === k))) throw new Error(`${id}: no question ${k}`);
  r.status = 'draft';
  r.status_note = 'Edited from a lawyer’s notes of 1 December 2026; not yet confirmed by that lawyer. Do not rely on it.' + (id.startsWith('consumer') ? ' ' + FCCPA_REGS : '');
  r.sources = r.sources.map((x: string) => x.replace(/\s+/g, ' '));
  r.open_points = [{ id: 'CONFIRM', text: 'The reviewing lawyer must confirm the answers as their own review and approve this final text before it can be published.', affects: [] }];
  writeFileSync(OUT + id + '.rule.yaml', '# NOT APPROVED. Awaiting the lawyer’s confirmation; must not be published.\n' + YAML.stringify(r, { lineWidth: 110 }));
}
