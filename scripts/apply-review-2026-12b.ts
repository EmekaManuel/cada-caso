// One-off, after the lawyer's confirmation of 1 December 2026.
// rules/reviewed/ng-2026-12: rules 1-7, 16, 17 (from rules/pending) and 19 become final. rules/pending/ng-2026-12: 18 and 21 rebuilt, still drafts.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import YAML from 'yaml';
const NOTE = 'Reviewed by Orafu Benedict, called to the Nigerian Bar (Supreme Court enrolment pending), 1 December 2026.';
const PEND = 'rules/pending/ng-2026-12/', DONE = 'rules/reviewed/ng-2026-12/', SRC = 'rules/drafts/ng-common-2026/';
mkdirSync(DONE, { recursive: true });
const load = (p: string) => YAML.parse(readFileSync(p, 'utf8'));
const rep = (r: any, pairs: [string, string][]) => { let s = JSON.stringify(r); for (const [a, b] of pairs) { if (!s.includes(a)) throw new Error('not found: ' + a); s = s.replaceAll(a, b); } return JSON.parse(s); };
const final = (r: any) => { r.status = 'final'; r.status_note = NOTE; delete r.open_points; writeFileSync(`${DONE}${r.id}.rule.yaml`, `# ${NOTE}\n` + YAML.stringify(r, { lineWidth: 110 })); };
const pend = (r: any) => { r.status = 'draft'; r.status_note = 'Rebuilt from a lawyer’s notes of 1 December 2026; the rebuilt logic is not yet approved by that lawyer. Do not rely on it.'; r.open_points = [{ id: 'CONFIRM', text: 'The reviewing lawyer must approve the rebuilt logic and final text before it can be published.', affects: [] }]; writeFileSync(`${PEND}${r.id}.rule.yaml`, '# NOT APPROVED. Awaiting the lawyer’s approval; must not be published.\n' + YAML.stringify(r, { lineWidth: 110 })); };

for (const f of readdirSync(PEND)) { const r = load(PEND + f); if (/breach|ndpc/.test(r.id)) continue;
  if (r.id.startsWith('consumer')) r.description += ' The FCCPC 2026 Consumer Protection Regulations are exposure drafts and are not relied on.';
  final(r); rmSync(PEND + f); }

// Rule 19: wording only
final(rep(load(SRC + 'nigeria-planned-processing-dpia.rule.yaml'), [
  ['Carry out and submit the required DPIA before processing; GAID requires accredited certified-DPO vetting. This result does not validate a completed assessment or dispense with prior NDPC consultation where residual high risk remains.',
   'Carry out the DPIA and file it with the Commission before processing; GAID Art 28(3) and (9) require both, and GAID requires accredited certified-DPO vetting. If high risk remains after the planned measures, the controller must also consult the Commission before processing (NDPA s28(2)). This result does not validate a completed assessment.'],
  ['Residual-risk consultation under NDPA s28(2) is separately unassessed.', 'Where high risk remains, NDPA s28(2) also requires prior consultation.'],
  ['breadth explicitly left for lawyer review.', 'a screening decision does not displace a listed category.'],
  ['Article 28(2)/(3) breadth requires lawyer confirmation; do not assume self-assessed low risk removes a listed trigger.', 'A self-assessed low risk or a screening decision does not remove a listed trigger.'],
  [' by draft policy.', ' by this check.'] ]));

// Rule 18: affected-person duty added
{ const r = rep(load(SRC + 'nigeria-personal-data-breach-notification.rule.yaml'), [
    ['This draft cannot', 'This check cannot'], ['outside this draft.', 'outside this check.'],
    ['It does not decide affected-person notice, report adequacy', 'It states when affected people must be told. It does not decide report adequacy'],
    ['immediate containment information and the controller’s 72-hour NDPC notice trigger', 'immediate containment information, the controller’s 72-hour NDPC notice and notice to affected people'],
    ['NDPA 2023 s40(2),(7); unknown risk', 'NDPA 2023 s40(2)-(3),(7); unknown risk'],
    ['at least72hours', 'at least 72 hours'], ['Exact72 boundary is reached, not categorically labelled overdue.', 'Notice made at exactly 72 hours is in time.'],
    ['Exactly 72 hours means deadline reached; later means passed.', 'Notice at exactly 72 hours is in time; later is out of time. Notify sooner where possible.'],
    ['Affected-person high-risk notice needs separate assessment.', 'High risk means a person may become a victim of fraud, identity theft or exposure of sensitive data (GAID Art 33(2)).'],
    ['Exactly 72 hours is the deadline point; later is beyond it.', 'Notice at exactly 72 hours is in time; later is out of time.'],
  ]);
  const duty = ' If a breach is confirmed and people are affected, a controller must also tell them immediately: under NDPA s40(3) and GAID Art 33(3) where the risk is high, and under GAID Art 33(3) otherwise.';
  const o = (id: string) => r.outcomes.find((x: any) => x.id === id);
  o('urgent_review').summary += ' If a breach is confirmed and a controller finds risk is likely, do not wait for this review to meet the 72-hour NDPC duty.' + duty;
  o('immediate_authorities').summary = 'Provide the GAID containment information immediately to relevant authorities including NDPC. This runs alongside the 72-hour NDPC duty and does not replace it. A processor must also notify its engager. Keep records.' + duty;
  o('no_commission_trigger').summary = 'On the assessed not-likely-risk fact, no section 40(2) NDPC trigger is identified. The reason shown states whether affected people must still be told. Keep breach records; dual-role operators must also notify their engager on awareness.';
  o('reported_unvalidated').summary = 'A report is recorded, but its timing, content and follow-up are unvalidated. The reason shown states the duty to affected people. Keep records and preserve dual-role engager duties.';
  o('notify_by72').summary = 'Notify NDPC within 72 hours of awareness, and sooner where possible. The reason shown states the duty to affected people, which is immediate. Keep records, and notify the engager on awareness if also a processor.';
  o('notify_now').summary = 'The 72-hour point has been reached or passed and no NDPC report is established. Notify immediately. The reason shown states the duty to affected people, which is also immediate. Keep records and preserve dual-role engager duties.';
  const risk = r.facts.find((f: any) => f.id === 'rights_risk');
  risk.values = [{ id: 'likely', label: 'Likely risk, not high' }, { id: 'not_likely', label: 'Risk assessed as not likely' }, { id: 'unknown', label: 'Unknown / needs urgent review' }, { id: 'high', label: 'Likely high risk' }];
  const q = (id: string) => r.wordings[0].questions.find((x: any) => x.fact === id);
  q('rights_risk').answers = Object.fromEntries(risk.values.map((v: any) => [v.id, v.label]));
  r.facts.push({ id: 'affected', label: 'People affected by the breach', kind: 'choice', values: [{ id: 'present', label: 'Confirmed yes' }, { id: 'absent', label: 'Confirmed no' }, { id: 'unknown', label: 'Unknown / needs review' }] });
  r.wordings[0].questions.push({ fact: 'affected', text: 'Are there people affected by the breach?', help: 'Choose unknown if there is real doubt whether someone counts as affected or whether their data was actually exposed.', answers: { present: 'Confirmed yes', absent: 'Confirmed no', unknown: 'Unknown / needs review' } });
  r.reasons.push({ id: 'affected_conflict', label: 'Risk is likely but nobody is said to be affected', explanation: 'These answers contradict each other. A breach likely to put individuals at risk normally affects someone. The 72-hour NDPC duty still runs.' });
  const K = { high: ['Tell affected people now: high risk', 'NDPA s40(3) and GAID Art 33(3) require affected people to be told immediately.', 'NDPA s40(3) and GAID 2025 Art33(3)'],
    other: ['Tell affected people now: GAID duty', 'GAID Art 33(3) requires affected people to be told immediately. In this case the duty comes from the GAID alone.', 'GAID 2025 Art33(3)'],
    none: ['No affected people on these answers', 'It was confirmed that nobody is affected, so no affected-person notice is identified.', 'no affected person on the stated facts'] } as const;
  const out: any[] = [], old: Record<string, [string, string]> = { NO_RISK_TRIGGER: ['Risk not likely', ''], REPORTED: ['NDPC report recorded', ''], UNDER72: ['Below 72 hours', ''], DEADLINE: ['72 hours reached or passed', ''] };
  const used = new Set(Object.keys(old).map((k) => r.rows.find((x: any) => x.id === k).reason));
  r.reasons = r.reasons.filter((x: any) => !used.has(x.id));
  r.reasons.push({ id: 'affected_unknown', label: 'Whether anyone is affected is unknown', explanation: 'A real doubt about who is affected, or whether data was exposed, needs urgent advice. The 72-hour NDPC duty still runs.' });
  for (const row of r.rows) {
    if (!old[row.id]) { out.push(row); if (row.id === 'RISK_UNKNOWN') out.push({ id: 'AFFECTED_UNKNOWN', when: 'affected = unknown', outcome: 'urgent_review', reason: 'affected_unknown', basis: 'NDPA 2023 s40(3); GAID 2025 Art33(3); real doubt about affected people or exposure is referred to a lawyer.' }, { id: 'AFFECTED_CONFLICT', when: 'affected = absent and rights_risk in [likely, high]', outcome: 'urgent_review', reason: 'affected_conflict', basis: 'NDPA 2023 s40(2)-(3); GAID 2025 Art33(3); contradictory answers are referred to a lawyer.' }); continue; }
    for (const k of row.id === 'NO_RISK_TRIGGER' ? ['other', 'none'] as const : ['high', 'other'] as const) {
      const c = k === 'high' ? 'rights_risk = high and affected = present' : k === 'other' ? (row.id === 'NO_RISK_TRIGGER' ? 'affected = present' : 'rights_risk != high and affected = present') : 'affected = absent';
      const base = row.when === 'always' ? '' : row.when + ' and ', reason = `${row.reason}_${k}`;
      const last = row.id === 'DEADLINE' && k === 'other';
      out.push({ id: `${row.id}_${k.toUpperCase()}`, when: last ? 'always' : base + c, outcome: row.outcome, reason, basis: `${row.basis.replace(/\.$/, '')}; affected people: ${K[k][2]}.` });
      r.reasons.push({ id: reason, label: `${old[row.id]![0]}. ${K[k][0]}`, explanation: K[k][1] });
    } }
  r.rows = out; pend(r); }

// Rule 21: rebuilt on the Commission's own Guidance Notice
{ const r = load('rules/drafts/ndpc-registration-nigeria.rule.yaml');
  const ch = (id: string, label: string, v: [string, string][]) => ({ id, label, kind: 'choice', values: v.map(([i, l]) => ({ id: i, label: l })) });
  const yn: [string, string][] = [['yes', 'Yes'], ['no', 'No'], ['unsure', 'Not sure']];
  const q: any[] = [];
  const add = (f: any, text: string, help?: string) => { q.push({ fact: f.id, text, ...(help ? { help } : {}), answers: Object.fromEntries(f.values.map((v: any) => [v.id, v.label])) }); return f; };
  r.description = 'On the facts given, is the organisation a data controller or processor "of major importance" that must register with the Commission, and at which level? It does not decide whether any particular processing is lawful or what else the organisation must do.';
  r.sources = ['NDPC Guidance Notice NDPC/HQ/GN/VOL.03/B/24, 19 December 2024 (GAID 2025 Schedule 7), read 1 December 2026: https://ndpc.gov.ng/wp-content/uploads/2025/07/Updated-Guidance-Notice-on-Registtration-2024.pdf',
    'GAID 2025 Arts 9 and 10 and Schedule 7, read 1 December 2026: https://ndpc.gov.ng/wp-content/uploads/2025/07/NDP-ACT-GAID-2025-MARCH-20TH.pdf',
    'Nigeria Data Protection Act 2023 ss2, 3, 44 and 65: https://ndpc.gov.ng/wp-content/uploads/2024/03/Nigeria_Data_Protection_Act_2023.pdf'];
  r.facts = [
    add(ch('status', 'Position under the Act and the Notice', [['covered', 'None of the others: ordinary coverage'], ['outside', 'No Nigerian connection (s2)'], ['excluded', 'Only processing excluded by s3, such as purely personal or household use'], ['not_major', 'Listed in paragraph 4 of the Notice'], ['exempt', 'Listed in paragraph 6 of the Notice'], ['unsure', 'Not sure']]), 'Which of these describes your organisation and its processing?',
      'The Act covers organisations domiciled in, resident in or operating in Nigeria, or processing the data of people in Nigeria. Paragraph 4: traders or artisans who do not transmit personal data as a trade or business object to others who may process it for their business goals; traders with fewer than 15 employees, or artisans, who keep no specific filing system beyond routine phone contacts, receipts, contact addresses and email addresses; communities of friends, professionals or people of common interest on social media. Paragraph 6: community-based associations; faith-based organisations; foreign embassies and high commissions; judicial establishments or bodies carrying out adjudicatory functions; multigovernmental organisations.'),
    add(ch('filing_system', 'Keeps or has access to a filing system', yn), 'Does your organisation keep, or have access to, a filing system (analogue or digital) for processing personal data?'),
    add(ch('data_subjects', 'People whose data is processed in six months', [['up_to_200', '200 or fewer'], ['from_201_to_999', 'More than 200 but fewer than 1,000'], ['exactly_1000', 'Exactly 1,000'], ['from_1001_to_4999', 'More than 1,000 but fewer than 5,000'], ['exactly_5000', 'Exactly 5,000'], ['over_5000', 'More than 5,000'], ['unsure', 'Not sure']]), 'In any six-month period, how many people’s personal data does your organisation process?',
      'Employees count. A wallet address counts if it can be linked to a person. The Notice does not say how the six months run; this check assumes any rolling six-month period.'),
    add(ch('ict_services', 'Commercial ICT services on other people’s devices', yn), 'Does your organisation carry out commercial ICT services on a digital device that can store personal data and belongs to another individual?'),
    add(ch('listed_sector', 'Processes personal data in a listed sector', yn), 'Does your organisation process personal data as an organisation or service provider in any of these sectors?',
      'Aviation; Communication; Education; Electric Power; Export and Import; Financial; Health; Hospitality; Insurance; Oil and Gas; Tourism; E-Commerce; Public Service.'),
    add(ch('type', 'Listed type of organisation', [['none', 'None of these types'], ['ultra', 'Ultra-High type'], ['extra', 'Extra-High type'], ['ordinary', 'Ordinary-High type'], ['large_hotel', 'Hotel or guest house with 50 or more suites'], ['unsure', 'Not sure']]), 'Which listed type is your organisation? If more than one applies, choose the highest.',
      'Ultra-High: commercial banks operating at national or regional level; telecommunication, insurance, multinational, electricity distribution and oil and gas companies; public social media or e-mail app developers and proprietors; communication device manufacturers; payment gateway service providers; fintechs. Extra-High: ministries, departments and agencies of government; micro finance banks; higher institutions; hospitals providing tertiary or secondary services; mortgage banks. Ordinary-High: primary and secondary schools; corporate training service providers; primary health centres; independent medical laboratories; hotels and guest houses with fewer than 50 suites; processors of sensitive personal data of more than 200 people for commercial purposes. "Fintech" and "multinational" are not defined; crypto businesses should choose Not sure.'),
  ];
  const due = ' Registration is due within six months of becoming of major importance (s44(1)).';
  r.outcomes = [
    { id: 'outside', label: 'OUTSIDE', summary: 'On the facts you gave, this processing has no Nigerian connection under s2, so no registration arises under the Act.' },
    { id: 'excluded', label: 'EXCLUDED', summary: 'On the facts you gave, the only processing is excluded by s3 of the Act, so it falls outside the Notice (para 1(2)).' },
    { id: 'not_major', label: 'NOT-MAJOR', summary: 'On the facts you gave, your organisation is in a class the Notice says is not of major importance (para 4), so it does not reach registration. The Act’s other duties still apply.' },
    { id: 'exempt', label: 'EXEMPT', summary: 'On the facts you gave, your organisation is in a class the Commission exempts from registration (s44(6); para 6). The Act’s other duties still apply.' },
    { id: 'not_required', label: 'NOT-REQUIRED', summary: 'On the facts you gave, your organisation is not designated as of major importance and is not required to register. The Act’s other duties still apply.' },
    { id: 'register_uhl', label: 'REGISTER-UHL', summary: 'On the facts you gave, your organisation must register at the Ultra-High Level. Registration fee: ₦250,000. It registers once and files a Compliance Audit Return every year, by the date the GAID sets (see Arts 7 and 10); the filing fee is separate.' + due },
    { id: 'register_ehl', label: 'REGISTER-EHL', summary: 'On the facts you gave, your organisation must register at the Extra-High Level. Registration fee: ₦100,000. It registers once and files a Compliance Audit Return every year, by the date the GAID sets (see Arts 7 and 10); the filing fee is separate.' + due },
    { id: 'register_ohl', label: 'REGISTER-OHL', summary: 'On the facts you gave, your organisation must register at the Ordinary-High Level. Registration fee: ₦10,000, renewed every year. It is not required to file an annual Compliance Audit Return when it renews its registration annually (GAID Art 9(3)).' + due },
    { id: 'level_review', label: 'REGISTER-LEVEL-UNCLEAR', summary: 'On the facts you gave, your organisation must register, but its level is not settled. Check the level with a lawyer.' + due },
    { id: 'review', label: 'REVIEW', summary: 'The Notice does not settle this case, or a fact is uncertain. Check with a lawyer before deciding not to register.' } ];
  const rows: [string, string, string, string, string][] = [
    ['outside', 'status = outside', 'outside', 'No Nigerian connection', 'NDPA s2'],
    ['excluded', 'status = excluded', 'excluded', 'Processing excluded by s3', 'NDPA s3; Guidance Notice para 1(2)'],
    ['not-major', 'status = not_major', 'not_major', 'Class not of major importance', 'Guidance Notice para 4'],
    ['exempt', 'status = exempt', 'exempt', 'Class exempt from registration', 'NDPA s44(6); Guidance Notice para 6'],
    ['status-unsure', 'status = unsure', 'review', 'Position under the Act or Notice is uncertain', 'NDPA ss2, 3 and 44(6); Guidance Notice paras 1(2), 4 and 6'],
    ['no-filing', 'filing_system = no', 'not_required', 'No filing system', 'Guidance Notice para 1(1)'],
    ['fact-unsure', 'filing_system = unsure or data_subjects = unsure', 'review', 'Filing system or number of people is uncertain', 'Guidance Notice para 1(1)'],
    ['over-5000', 'data_subjects = over_5000', 'register_uhl', 'More than 5,000 people', 'Guidance Notice para 3(1)(b); the higher level prevailing is the publisher’s reading'],
    ['small-unsure', 'data_subjects = up_to_200 and ict_services != yes and listed_sector != yes and (ict_services = unsure or listed_sector = unsure)', 'review', 'ICT services or sector is uncertain', 'Guidance Notice para 1(1)(b)–(c)'],
    ['small-none', 'data_subjects = up_to_200 and ict_services = no and listed_sector = no and type = none', 'not_required', '200 or fewer people and no designating trigger', 'Guidance Notice para 1(1); NDPA s65'],
    ['small-listed', 'data_subjects = up_to_200 and ict_services = no and listed_sector = no', 'review', 'Listed type outside every listed sector, 200 or fewer people', 'Guidance Notice paras 1(1) and 3(1); the text does not settle this'],
    ['ultra', 'type = ultra', 'register_uhl', 'Listed Ultra-High type', 'Guidance Notice para 3(1)(a)'],
    ['type-unsure', 'type = unsure', 'level_review', 'Type of organisation is uncertain', 'Guidance Notice para 3(1); fintech and multinational are not defined'],
    ['exactly-5000', 'data_subjects = exactly_5000', 'level_review', 'Exactly 5,000 people', 'Guidance Notice para 3(1)(b) and (d): no band covers exactly 5,000'],
    ['extra', 'type = extra', 'register_ehl', 'Listed Extra-High type', 'Guidance Notice para 3(1)(c)'],
    ['exactly-1000', 'data_subjects = exactly_1000', 'level_review', 'Exactly 1,000 people', 'Guidance Notice para 3(1)(d) and (f): no band covers exactly 1,000'],
    ['volume-extra', 'data_subjects = from_1001_to_4999', 'register_ehl', 'More than 1,000 but fewer than 5,000 people', 'Guidance Notice para 3(1)(d)'],
    ['large-hotel', 'type = large_hotel and data_subjects = up_to_200', 'level_review', 'Hotel with 50 or more suites and 200 or fewer people', 'Guidance Notice paras 1(1)(c) and 3(1)(e)(v): designated, but the listed type covers fewer than 50 suites'],
    ['ordinary', 'always', 'register_ohl', 'Designated at the Ordinary-High Level', 'Guidance Notice paras 1(1) and 3(1)(e)–(f); for a listed sector or ICT service with 200 or fewer people, the level is the publisher’s reading'] ];
  r.reasons = rows.map(([id, , , label], i) => ({ id: 'r' + (i + 1), label }));
  r.rows = rows.map(([id, when, outcome, , basis], i) => ({ id, when, outcome, reason: 'r' + (i + 1), basis }));
  r.wordings = [{ id: 'organisation', title: 'For the organisation', audience: 'The organisation ("your organisation")', questions: q }];
  pend(r); }
