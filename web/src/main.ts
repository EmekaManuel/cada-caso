import { keccak256, toHex, parseEther, type Hex } from 'viem';
import { Chain, describeFee, formatOkb, everyCaseOf, signerStatement, recordNoun, outcomeSummary, type Config, type LoadedRule } from './model.ts';
import { deskAbi } from './abi.ts';
import * as wallet from './wallet.ts';

const app = document.getElementById('app')!;
let cfg: Config, chain: Chain;
let account: `0x${string}` | undefined;

// ---- tiny DOM helpers. Text always goes in as text, never as HTML.
type Kid = Node | string | null | undefined | false;
function h(tag: string, attrs: Record<string, any> = {}, ...kids: Kid[]): HTMLElement {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (k === 'onclick') e.onclick = v; else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : String(v)); }
  for (const k of kids) if (k) e.append(k);
  return e;
}
const note = (cls: string, ...k: Kid[]) => h('div', { class: `note ${cls}`, role: cls === 'bad' ? 'alert' : undefined }, ...k);
const mono = (t: string) => h('span', { class: 'mono' }, t);
const short = (a: string) => `${a.slice(0, 8)}…${a.slice(-6)}`;
const when = (s: bigint | number) => new Date(Number(s) * 1000).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
const tx = (hash: string) => cfg.explorer ? h('a', { href: `${cfg.explorer}/tx/${hash}`, target: '_blank', rel: 'noopener' }, short(hash)) : mono(short(hash));
const show = (...k: Kid[]) => { app.replaceChildren(...(k.filter(Boolean) as Node[])); window.scrollTo(0, 0); };
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const errText = (e: unknown) => (e as any)?.shortMessage ?? (e as any)?.message ?? String(e);

// ---- routing
const routes: [RegExp, (m: RegExpMatchArray) => Promise<void>][] = [
  [/^#\/rule\/(0x[0-9a-fA-F]{64})$/, (m) => rulePage(m[1] as Hex)],
  [/^#\/cases\/(0x[0-9a-fA-F]{64})$/, (m) => casesPage(m[1] as Hex)],
  [/^#\/cert\/(\d+)$/, (m) => certPage(BigInt(m[1]!))],
  [/^#\/mine$/, () => minePage()],
  [/^#?\/?$/, () => homePage()],
];
async function route() {
  const hash = location.hash || '#/';
  show(h('p', {}, 'Loading…'));
  try { for (const [re, f] of routes) { const m = hash.match(re); if (m) return await f(m); } show(h('h1', {}, 'Page not found'), h('a', { href: '#/' }, 'Back to the rules')); }
  catch (e) { const net = /HTTP request failed|fetch failed|Failed to fetch|network/i.test(errText(e)); show(h('h1', {}, 'Something went wrong'), net ? note('bad', `Cannot reach the chain through ${cfg.rpcs.join(' or ')}.`) : note('bad', errText(e)), net && cfg.working ? note('warn', 'This is a test deployment on a local fork. Start it with: npm run web:fixture') : null, h('p', {}, 'Checking the chain failed. This is usually the network. ', h('a', { href: location.hash, onclick: () => route() }, 'Try again.'))); }
}

// ---- pages
const PAGE = 20;
async function homePage() {
  const total = await chain.ruleCount();
  const list = h('div'), more = h('p');
  let next = total; // newest first
  const loadPage = async () => {
    const idxs: number[] = []; for (let i = next - 1; i >= 0 && idxs.length < PAGE; i--) idxs.push(i);
    next -= idxs.length;
    const ids = await Promise.all(idxs.map((i) => chain.ruleIdAtIndex(i)));
    const rules = await Promise.all(ids.map(async (id) => { try { return await chain.ruleOnChain(id); } catch { return null; } }));
    const docs = await Promise.all(rules.map(async (r) => { if (!r) return null; const t = await chain.fetchDoc(r.ruleHash); try { return t ? JSON.parse(t) : null; } catch { return null; } }));
    rules.forEach((r, i) => {
      if (!r) return; const d = docs[i];
      list.append(h('div', { class: 'card' },
        h('h2', { style: 'margin-top:0' }, h('a', { href: `#/rule/${r.ruleId}` }, d?.title ?? `Rule ${short(r.ruleId)}`)),
        d?.description ? h('p', {}, d.description) : null,
        h('p', { class: 'mute' }, `${d?.jurisdiction ?? ''} · `, h('strong', {}, signerStatement(r.signerKind, r.signerName, r.signerEnrolment)), ' · ', statusLabel(r))));
    });
    more.replaceChildren(next > 0 ? h('button', { onclick: async () => { more.replaceChildren('Loading…'); await loadPage(); } }, `Show more (${next} left)`) : '');
  };
  await loadPage();
  show(
    h('h1', {}, 'Is this allowed? Answer a few questions and get a straight answer.'),
    h('p', {}, 'Each rule below is a decision table built into a checker on X Layer. The name of whoever stands behind it is shown on every rule: either a lawyer who has certified it, or a publisher who is not a lawyer and has not had it certified. Checking costs nothing and needs no wallet. If you need something you can show others, you can buy a certificate (for a lawyer-certified rule) or a record (for a publisher’s rule).'),
    total === 0 ? note('warn', 'No rules are registered yet.') : null, list, more);
}

function statusLabel(r: LoadedRule['chain']): string {
  if (r.saleStatus === 'Sellable') return r.price > 0n ? `${recordNoun(r.signerKind)} ${formatOkb(r.price)} OKB` : `${recordNoun(r.signerKind)}s not on sale`;
  return ({ Paused: 'paused', Superseded: 'replaced by a newer rule', SignerNotApproved: 'signer no longer approved', UnknownRule: 'unknown' } as Record<string, string>)[r.saleStatus] ?? r.saleStatus;
}

async function rulePage(ruleId: Hex) {
  const r = await chain.loadRule(ruleId);
  const c = r.chain;
  const head: Kid[] = [h('p', {}, h('a', { href: '#/' }, '← All rules'))];
  if (!r.doc || !r.q || !r.layout) {
    show(...head, h('h1', {}, `Rule ${short(ruleId)}`), note('bad', r.problem ?? 'This rule could not be loaded.'), r.verify ? checksList(r) : null);
    return;
  }
  const doc = r.doc;
  head.push(h('h1', {}, doc.title), h('p', { class: 'mute' }, `${doc.jurisdiction} · rule in force from ${when(c.effectiveDate)}`));
  if (c.supersededEffective > 0n) head.push(note('warn', `This rule was replaced from ${when(c.supersededEffective)}. `, c.successor !== `0x${'0'.repeat(64)}` ? h('a', { href: `#/rule/${c.successor}` }, 'See the newer rule.') : null));
  if (c.paused) head.push(note('warn', `${cap(recordNoun(c.signerKind))}s for this rule are paused: ${c.pauseReason}`));
  if (!c.signerApproved) head.push(note('warn', `${c.signerKind === 'publisher' ? 'The publisher' : 'The lawyer who certified this'} (${c.signerName}) is no longer on the approved list. The checker still works; ${recordNoun(c.signerKind)}s are not on sale.`));
  head.push(h('p', { class: 'signer' }, h('strong', {}, signerStatement(c.signerKind, c.signerName, c.signerEnrolment))), h('p', { class: 'mute' }, 'The rule is built into a checker on X Layer: ', mono(short(c.processor)), ` #${c.circuitId}.`));

  // wording picker
  const wordings = [...doc.wordings].sort((a, b) => a.id.localeCompare(b.id));
  const body = h('div');
  const pick = h('div', { class: 'row' });
  const start = (wi: number) => runQuestionnaire(r, wi, body);
  if (wordings.length > 1) {
    head.push(h('h2', {}, 'Who is asking?'), pick);
    wordings.forEach((w, i) => pick.append(h('button', { onclick: () => start(i) }, w.audience)));
  } else start(0);
  head.push(body);
  head.push(h('h2', {}, 'Check this rule yourself'), verifyBox(r), h('p', {}, h('a', { href: `#/cases/${c.ruleId}`, target: '_blank', rel: 'noopener' }, 'See every case this rule decides, row by row (opens in a new tab)')), h('p', { class: 'mute' }, 'Sources the lawyer used: ', doc.sources.join(' · ')));
  show(...head);
}

function checksList(r: LoadedRule): HTMLElement {
  return h('ul', { class: 'checks' }, ...(r.verify?.checks ?? []).map((k) => h('li', {}, `${k.ok ? '✔' : '✘'} ${k.name}`, h('span', { class: 'd' }, k.detail))));
}
function verifyBox(r: LoadedRule): HTMLElement {
  const out = h('div');
  const b = h('button', { onclick: async () => {
    b.setAttribute('disabled', ''); out.replaceChildren(h('p', {}, 'Reading the checker from the chain and running every possible input…'));
    const again = await chain.loadRule(r.chain.ruleId);
    out.replaceChildren(note(again.verify?.ok ? 'ok' : 'bad', again.verify?.ok ? 'Passed. The checker on the chain gives the same answer as the signed rule for every possible input.' : 'FAILED. Do not rely on this rule.'), checksList(again));
    b.removeAttribute('disabled');
  } }, 'Verify this rule');
  return h('div', { class: 'card' }, h('p', {}, 'This reads the checker from the chain, runs every possible set of answers through it, and compares the result with the document that was signed. It does not trust this website.'), b, out);
}

function runQuestionnaire(r: LoadedRule, wi: number, host: HTMLElement) {
  const doc = r.doc!, q = r.q!, c = r.chain;
  const wordings = [...doc.wordings].sort((a, b) => a.id.localeCompare(b.id));
  const w = wordings[wi]!;
  const order = w.questions.map((x) => doc.facts.findIndex((f) => f.id === x.fact));
  const answers: (number | undefined)[] = doc.facts.map(() => undefined);
  const history: number[] = [];

  const render = () => {
    const f = q.next(answers, order);
    const done = history.length, total = doc.facts.length;
    const kids: Kid[] = [h('h2', {}, 'Your questions'), w.intro ? h('p', { class: 'mute' }, w.intro) : null];
    if (f === null) { kids.push(...resultView(r, wi, answers)); }
    else {
      const qu = w.questions.find((x) => doc.facts.findIndex((ff) => ff.id === x.fact) === f)!;
      const fact = doc.facts[f]!;
      kids.push(
        h('p', { class: 'mute' }, `Question ${done + 1}. There are at most ${total}; it stops as soon as your answer is settled.`),
        h('div', { class: 'card' }, h('p', { style: 'margin-top:0' }, qu.text), qu.help ? h('p', { class: 'mute' }, qu.help) : null,
          h('div', { class: 'row' }, ...qu.answers.map((a) => h('button', { class: 'answer', onclick: () => { answers[f] = fact.values.findIndex((v) => v.id === a.value); history.push(f); render(); } }, a.text)))));
    }
    if (history.length) kids.push(h('button', { onclick: () => { answers[history.pop()!] = undefined; render(); } }, '← Back one question'));
    host.replaceChildren(...(kids.filter(Boolean) as Node[]));
  };
  render();
}

function resultView(r: LoadedRule, wi: number, answers: (number | undefined)[]): Kid[] {
  const doc = r.doc!, q = r.q!, c = r.chain, L = r.layout!;
  const fin = q.finish(answers);
  const oc = fin.word & ((1 << L.outcomeBits) - 1), rs = fin.word >>> L.outcomeBits;
  const outcome = doc.outcomes[oc], reason = doc.reasons[rs];
  const chainLine = h('p', { class: 'mute' }, 'Confirming with the chain…');
  (async () => {
    try {
      const cw = await chain.evalOnChain(c.processor, c.circuitId, c.nIn, fin.input);
      chainLine.replaceChildren(cw === fin.word ? '✔ Confirmed by the checker on X Layer (a free read, no wallet used).' : '✘ The chain disagrees with the rule document. Do not rely on this result.');
    } catch (e) { chainLine.replaceChildren('Could not reach the chain to confirm: ' + errText(e)); }
  })();
  const kids: Kid[] = [
    h('div', { class: 'card' }, h('h2', { style: 'margin-top:0' }, outcome?.label ?? 'Result'), outcomeSummary(doc, wi, oc) ? h('p', {}, outcomeSummary(doc, wi, oc)) : null,
      h('p', {}, h('strong', {}, 'Why: '), reason?.label ?? ''), reason?.explanation ? h('p', { class: 'mute' }, reason.explanation) : null, chainLine,
      h('p', { class: 'mute' }, 'This is based only on the answers you gave. It is not legal advice on your situation.')),
    certBox(r, wi, fin),
  ];
  return kids;
}

function certBox(r: LoadedRule, wi: number, fin: { input: number; askedMask: number; word: number }): HTMLElement {
  const c = r.chain, box = h('div', { class: 'card' }, h('h2', { style: 'margin-top:0' }, `Get a ${recordNoun(c.signerKind)}`));
  if (c.saleStatus !== 'Sellable' || c.price === 0n) { box.append(h('p', {}, `${cap(recordNoun(c.signerKind))}s are not on sale for this rule right now: `, statusLabel(c), '.')); return box; }
  const fee = describeFee(c.price, c.platformShare);
  const refIn = h('input', { type: 'text', id: 'ref', autocomplete: 'off', placeholder: 'Optional: your own reference, e.g. a matter number' });
  const msg = h('div');
  const pay = h('button', { class: 'primary', onclick: async () => {
    pay.setAttribute('disabled', ''); msg.replaceChildren(h('p', {}, 'Waiting for your wallet…'));
    try {
      account = await wallet.connect(cfg);
      const sr = wallet.saltedReference((refIn as HTMLInputElement).value);
      const hash = await wallet.issue(cfg, account, { ruleId: c.ruleId, input: fin.input, askedMask: fin.askedMask, wording: wi, issuerRef: sr?.ref ?? (`0x${'0'.repeat(64)}` as Hex), price: fee.total });
      msg.replaceChildren(h('p', {}, 'Sent. Waiting for it to be confirmed… ', tx(hash)));
      const rc = await chain.client.waitForTransactionReceipt({ hash });
      if (rc.status !== 'success') throw new Error('The transaction failed on the chain. You were not charged for a ' + recordNoun(c.signerKind) + '.');
      const ev = rc.logs.find((l) => l.address.toLowerCase() === cfg.desk.toLowerCase());
      const id = ev ? BigInt(ev.topics[1]!) : null;
      msg.replaceChildren(note('ok', `${cap(recordNoun(c.signerKind))} issued. `, id !== null ? h('a', { href: `#/cert/${id}` }, `Open ${recordNoun(c.signerKind)} #${id}`) : null),
        sr ? note('warn', 'Keep this salt. Only you can prove your reference later, and nobody can recover the salt for you: ', mono(sr.salt), ` (reference text: "${(refIn as HTMLInputElement).value}")`) : null);
    } catch (e) { msg.replaceChildren(note('bad', errText(e))); pay.removeAttribute('disabled'); }
  } }, `Pay ${formatOkb(fee.total)} OKB and issue`);
  box.append(
    h('p', {}, c.signerKind === 'publisher'
      ? 'A record is a permanent public entry on X Layer that this rule gave this result for these answers. The rule was published by someone who is not a lawyer and has NOT been certified by a lawyer, so the record is not a certificate and must not be presented as one. It can be re-checked by anyone and records no names or contact details, only your answers.'
      : 'A certificate is a permanent public record on X Layer that this rule gave this result for these answers. It names the lawyer who certified the rule and can be re-checked by anyone. It records no names or contact details, only your answers.'),
    h('p', { class: 'signer' }, h('strong', {}, signerStatement(c.signerKind, c.signerName, c.signerEnrolment))),
    h('dl', {}, h('dt', {}, 'Total to pay'), h('dd', {}, `${formatOkb(fee.total)} OKB, all in`), h('dt', {}, 'Of which the rule’s owner'), h('dd', {}, `${formatOkb(fee.toRule)} OKB`),
      h('dt', {}, 'Of which the platform'), h('dd', {}, `${formatOkb(fee.platform)} OKB`), h('dt', {}, 'Plus'), h('dd', {}, 'the network’s gas fee, a tiny amount, shown by your wallet')),
    h('label', { for: 'ref' }, 'Your reference (kept private by a secret salt)'), refIn, h('p', {}), pay, msg);
  return box;
}

async function casesPage(ruleId: Hex) {
  const r = await chain.loadRule(ruleId);
  const back = h('p', {}, h('a', { href: `#/rule/${ruleId}` }, '← Back to the rule'));
  if (!r.doc || !r.q) { show(back, h('h1', {}, 'Every case'), note('bad', r.problem ?? 'This rule could not be loaded.')); return; }
  const { ec, agrees, mismatches } = everyCaseOf(r);
  const kids: Kid[] = [back, h('h1', {}, `Every case: ${r.doc.title}`), h('p', { class: 'signer' }, h('strong', {}, signerStatement(r.chain.signerKind, r.chain.signerName, r.chain.signerEnrolment)))];
  kids.push(agrees
    ? note('ok', `✔ Rebuilt here from the signed document and compared with the checker on the chain: they agree on all ${ec.totals.encodings.toLocaleString('en-GB')} possible inputs.`)
    : note('bad', `✘ The signed document and the checker disagree on ${mismatches} inputs. Do not rely on this rule.`));
  if (!agrees) { show(...kids); return; }
  kids.push(h('p', {}, `The rows are read in order. The first row that matches decides. ${ec.totals.validCases.toLocaleString('en-GB')} different sets of answers are possible, and each is decided by exactly one row.`));
  if (ec.unusedFacts.length) kids.push(note('warn', `${ec.unusedFacts.length === 1 ? 'One question changes' : 'Some questions change'} no result anywhere in this rule: ${ec.unusedFacts.map((u) => u.label).join('; ')}. ${ec.unusedFacts.length === 1 ? 'It is' : 'They are'} part of the rule, but the questionnaire never asks ${ec.unusedFacts.length === 1 ? 'it' : 'them'}, because no answer could matter.`));
  kids.push(h('h2', {}, 'What the rule says, in totals'));
  for (const o of ec.byOutcome.filter((x) => x.cases > 0)) kids.push(h('div', { class: 'card' }, h('strong', {}, `${o.label}: ${o.cases.toLocaleString('en-GB')} cases`), h('ul', {}, ...o.byReason.map((b) => h('li', {}, `${b.label}: ${b.cases.toLocaleString('en-GB')}`)))));
  kids.push(h('h2', {}, 'The rows, in the order they are applied'));
  for (const row of ec.rows) {
    kids.push(h('div', { class: 'card' },
      h('p', { style: 'margin-top:0' }, h('strong', {}, `${row.id}. `), row.whenWords),
      h('p', {}, `→ ${row.outcomeLabel}. Why: ${row.reasonLabel}.`),
      h('p', { class: 'mute' }, `Basis claimed: ${row.basis}`),
      row.note ? h('p', { class: 'mute' }, row.note) : null,
      row.catchAll ? note('warn', 'This row matches every case. It decides whatever the rows above it did not catch. A lawyer should look at what falls here.') : null,
      h('p', { class: 'mute' }, `Matches ${row.matches.toLocaleString('en-GB')} cases; decides ${row.decided.toLocaleString('en-GB')}` + (Object.keys(row.overriddenBy).length ? `; the rest are decided by an earlier row (${Object.entries(row.overriddenBy).map(([k, v]) => `${k}: ${v.toLocaleString('en-GB')}`).join(', ')})` : '') + '.'),
      row.boxes.length ? h('details', {}, h('summary', {}, `Which cases it decides (${row.boxes.length} group${row.boxes.length === 1 ? '' : 's'})`),
        h('ul', {}, ...row.boxes.slice(0, 60).map((b) => h('li', {}, (b.conditions.length ? b.conditions.map((c) => `${c.label}: ${c.values.join(' or ')}`).join('; ') : 'any answers') + ` (${b.cases.toLocaleString('en-GB')} cases)`)),
          row.boxes.length > 60 ? h('li', {}, `…and ${row.boxes.length - 60} more groups`) : null)) : null,
      row.breakdown ? h('details', {}, h('summary', {}, 'How the cases this row catches split up'), h('ul', {}, ...row.breakdown.map((b) => h('li', {}, `${b.label}: ` + b.values.map((v) => `${v.label} ${v.cases.toLocaleString('en-GB')}`).join(', '))))) : null));
  }
  if (ec.invalid.length) kids.push(h('p', { class: 'mute' }, `${ec.totals.invalidEncodings.toLocaleString('en-GB')} further encodings are never produced by this site (unused codes of multiple-choice questions). The checker returns "invalid input" for them and no certificate can be issued.`));
  show(...kids);
}

async function certPage(id: bigint) {
  const total = await chain.certCount();
  if (id === 0n || id > total) { show(h('h1', {}, `Record #${id}`), note('warn', 'Nothing with this number exists.')); return; }
  const { c, outcome, reason, ruleSuperseded, signerApproved, signerKind } = await chain.certificate(id);
  const noun = recordNoun(signerKind), Noun = cap(noun);
  const r = await chain.loadRule(c.ruleId);
  const kids: Kid[] = [h('p', {}, h('a', { href: '#/' }, '← All rules')), h('h1', {}, `${Noun} #${id}`), h('p', { class: 'signer' }, h('strong', {}, signerStatement(signerKind, r.chain.signerName, r.chain.signerEnrolment)))];
  if (!r.doc || !r.q || !r.layout) { show(...kids, note('bad', r.problem ?? `The rule behind this ${noun} could not be checked.`), r.verify ? checksList(r) : null); return; }
  const doc = r.doc, L = r.layout;
  const chk = r.q.checkCertificateInputs(c.input, c.askedMask);
  const cw = await chain.evalOnChain(r.chain.processor, r.chain.circuitId, r.chain.nIn, c.input);
  const consistent = cw === c.result && chk.ok && chk.word === c.result;
  kids.push(note(consistent ? 'ok' : 'bad', consistent ? '✔ Re-checked just now: the checker on the chain, run on these answers, gives the recorded result, and the questions that were asked are enough to settle it.' : `✘ This ${noun} does not re-check. Do not rely on it.`));
  kids.push(h('div', { class: 'card' }, h('h2', { style: 'margin-top:0' }, doc.outcomes[outcome]?.label ?? ''), h('p', {}, h('strong', {}, 'Why: '), doc.reasons[reason]?.label ?? ''), outcomeSummary(doc, c.wording, outcome) ? h('p', {}, outcomeSummary(doc, c.wording, outcome)) : null));
  if (ruleSuperseded) kids.push(note('warn', `The rule behind this ${noun} has since been replaced by a newer one. The ${noun} shows what the rule said when it was issued.`));
  kids.push(note(signerApproved ? 'ok' : 'warn', signerApproved ? `${signerKind === 'publisher' ? 'The publisher' : 'The lawyer who certified the rule'} (${r.chain.signerName}) is still on the approved list today.` : `${signerKind === 'publisher' ? 'The publisher' : 'The lawyer who certified the rule'} (${r.chain.signerName}) is no longer on the approved list. The ${noun} stays; the checker marks it.`));
  kids.push(h('dl', {}, h('dt', {}, 'Rule'), h('dd', {}, h('a', { href: `#/rule/${c.ruleId}` }, doc.title)), h('dt', {}, 'Issued'), h('dd', {}, when(c.issuedAt)), h('dt', {}, 'Issued by (wallet)'), h('dd', {}, mono(c.issuer)),
    h('dt', {}, signerKind === 'publisher' ? 'Published by' : 'Certified by'), h('dd', {}, signerStatement(signerKind, r.chain.signerName, r.chain.signerEnrolment)), h('dt', {}, 'Paid'), h('dd', {}, `${formatOkb(c.price)} OKB`),
    h('dt', {}, 'Reference'), h('dd', {}, c.issuerRef === `0x${'0'.repeat(64)}` ? 'none' : mono(c.issuerRef))));
  // what was and was not answered
  const w = [...doc.wordings].sort((a, b) => a.id.localeCompare(b.id))[c.wording];
  const rows: HTMLElement[] = [];
  doc.facts.forEach((f, i) => {
    const fl = L.facts[i]!, asked = ((c.askedMask >>> fl.offset) & ((1 << fl.bits) - 1)) !== 0;
    const ans = asked ? f.values[(c.input >>> fl.offset) & ((1 << fl.bits) - 1)]?.label : null;
    const qt = w?.questions.find((x) => x.fact === f.id)?.text ?? f.label;
    rows.push(h('li', {}, qt, h('span', { class: 'd' }, asked ? `Answered: ${ans}` : 'Not asked, because the earlier answers already settled the result')));
  });
  kids.push(h('h2', {}, 'The answers behind it'), h('ul', { class: 'checks' }, ...rows));
  kids.push(h('p', { class: 'mute' }, `Another contract can read this ${noun} with check(certId, ruleId) on the desk contract `, mono(short(cfg.desk)), signerKind === 'publisher' ? '. It returns the signer kind too: a consumer that needs a lawyer’s certification must reject a publisher’s.' : '.'));
  show(...kids);
}

function supersedeForm(rid: Hex, ruleStart: bigint, others: Hex[], refresh: () => Promise<void>): HTMLElement {
  const today = new Date().toISOString().slice(0, 10);
  const date = h('input', { type: 'date', value: today, 'aria-label': 'Replaced from' }) as HTMLInputElement;
  const succ = h('select', { 'aria-label': 'Newer rule' }, h('option', { value: `0x${'0'.repeat(64)}` }, 'No newer rule yet'), ...others.map((o) => h('option', { value: o }, `Rule ${short(o)}`))) as HTMLSelectElement;
  const sure = h('input', { type: 'checkbox', id: 'sure' }) as HTMLInputElement;
  const msg = h('div');
  const btn = h('button', { onclick: async () => {
    try {
      if (!sure.checked) throw new Error('Tick the box to confirm. Replacing a rule cannot be undone.');
      // "today" means from now. Never earlier than the rule's own start, which the contract requires.
      const picked = date.value === today ? BigInt(Math.floor(Date.now() / 1000)) : BigInt(Math.floor(Date.parse(date.value + 'T00:00:00Z') / 1000));
      const t = picked < ruleStart ? ruleStart : picked;
      btn.setAttribute('disabled', ''); msg.replaceChildren('Waiting for your wallet…');
      const hs = await wallet.supersede(cfg, account!, rid, t, succ.value as Hex);
      await chain.client.waitForTransactionReceipt({ hash: hs });
      await refresh();
    } catch (e) { msg.replaceChildren(note('bad', errText(e))); btn.removeAttribute('disabled'); }
  } }, 'Replace this rule');
  return h('details', {}, h('summary', {}, 'Replace this rule (the law has changed)'),
    h('p', { class: 'mute' }, 'From the date you choose, no new certificates or records are sold for this rule. Ones already issued stay, and say the rule has since been replaced. This cannot be undone. A date in the future is binding.'),
    h('div', { class: 'row' }, h('label', {}, 'Replaced from ', date), h('label', {}, 'Newer rule ', succ)),
    h('p', {}, sure, h('label', { for: 'sure' }, ' I understand this cannot be undone')), btn, msg);
}

function priceForm(rid: Hex, current: bigint, area: HTMLElement, refresh: () => Promise<void>): HTMLElement {
  const input = h('input', { type: 'text', inputmode: 'decimal', 'aria-label': 'Price in OKB', value: formatOkb(current), style: 'max-width:12em' }) as HTMLInputElement;
  const msg = h('div');
  const btn = h('button', { onclick: async () => {
    try {
      const min = await chain.minPrice();
      const wei = parseEther(input.value.trim() || '0');
      if (wei !== 0n && wei < min) throw new Error(`The lowest price allowed is ${formatOkb(min)} OKB. Use 0 to take the rule off sale.`);
      btn.setAttribute('disabled', ''); msg.replaceChildren('Waiting for your wallet…');
      const hs = await wallet.setPrice(cfg, account!, rid, wei);
      await chain.client.waitForTransactionReceipt({ hash: hs });
      await refresh();
    } catch (e) { msg.replaceChildren(note('bad', errText(e))); btn.removeAttribute('disabled'); }
  } }, 'Set price');
  return h('div', {}, h('p', { class: 'mute' }, 'Price per certificate, all in, in OKB. The platform keeps its share of this; 0 takes the rule off sale.'), h('div', { class: 'row' }, input, btn), msg, h('p', {}));
}

async function minePage() {
  const kids: Kid[] = [h('h1', {}, 'My records and earnings')];
  const area = h('div');
  const go = h('button', { class: 'primary', onclick: async () => { try { account = await wallet.connect(cfg); await fill(); } catch (e) { area.replaceChildren(note('bad', errText(e))); } } }, 'Connect wallet');
  const fill = async () => {
    area.replaceChildren(h('p', {}, 'Loading…'));
    const me = account!;
    const ids = await chain.client.readContract({ address: cfg.desk, abi: deskAbi, functionName: 'certsOfIssuer', args: [me, 0n, 100n] });
    const owned: Kid[] = [];
    const allIds = await chain.ruleIds();
    for (const rid of allIds) {
      const on = await chain.ruleOnChain(rid);
      const owner = await chain.client.readContract({ address: cfg.registry, abi: (await import('./abi.ts')).registryAbi, functionName: 'circuitOwner', args: [rid] });
      const isOwner = owner.toLowerCase() === me.toLowerCase(), isSigner = on.signer.toLowerCase() === me.toLowerCase();
      if (!isOwner && !isSigner) continue;
      const bal = await chain.client.readContract({ address: cfg.desk, abi: deskAbi, functionName: 'balanceOf', args: [rid] });
      const parts: Kid[] = [h('p', { style: 'margin-top:0' }, h('a', { href: `#/rule/${rid}` }, `Rule ${short(rid)}`), ` · ${isOwner ? 'you own it' : ''}${isOwner && isSigner ? ' and ' : ''}${isSigner ? 'you signed it' : ''}`)];
      if (isOwner) parts.push(h('p', { class: 'mute' }, `Price ${formatOkb(on.price)} OKB · earned and not yet withdrawn: ${formatOkb(bal)} OKB`), priceForm(rid, on.price, area, fill),
        h('button', { disabled: bal === 0n, onclick: async () => { try { const hs = await wallet.withdraw(cfg, me, rid); await chain.client.waitForTransactionReceipt({ hash: hs }); await fill(); } catch (e) { area.prepend(note('bad', errText(e))); } } }, 'Withdraw to this wallet'));
      parts.push(on.supersededEffective > 0n ? note('warn', `This rule is replaced from ${when(on.supersededEffective)}. That cannot be undone.`) : supersedeForm(rid, on.effectiveDate, allIds.filter((x) => x !== rid), fill));
      owned.push(h('div', { class: 'card' }, ...parts));
    }
    area.replaceChildren(h('h2', {}, 'Certificates and records you issued'), ids.length ? h('ul', {}, ...ids.map((i) => h('li', {}, h('a', { href: `#/cert/${i}` }, `Certificate #${i}`)))) : h('p', {}, 'None yet.'),
      h('h2', {}, 'Rules you own or signed'), ...(owned.length ? owned : [h('p', {}, 'None. Earnings go to whoever owns the rule’s checker.')]));
  };
  kids.push(h('p', {}, 'Connect a wallet to see what you issued, what you have earned, and to set a price or replace a rule you own or signed. Nothing here is stored on our side.'), go, area);
  show(...kids);
}

// ---- start
(async () => {
  try {
    cfg = await (await fetch('config.json', { cache: 'no-store' })).json();
    if (cfg.working) document.getElementById('banner')!.textContent = cfg.working;
    // The same files are published on X Layer and on ordinary hosting. On a gateway host (<id>-2-<n>.<gateway>) this is the reference
    // copy; anywhere else it is a mirror, and says so. The bytes are identical; only the page's own address differs.
    const onGateway = /^\d+(-\d+){1,2}(-open)?$/.test(location.hostname.split('.')[0] ?? '');
    if (cfg.onChainUrl && !onGateway) {
      const b = document.getElementById('mirror')!;
      b.replaceChildren('This is a mirror. The copy stored on X Layer is the reference: ', h('a', { href: cfg.onChainUrl, rel: 'noopener' }, cfg.onChainUrl), '. The two are byte-for-byte identical, and anyone can check that.');
      b.removeAttribute('hidden');
    }
    chain = new Chain(cfg);
    addEventListener('hashchange', route); route();
  } catch (e) { show(note('bad', 'The site is not configured: ' + errText(e))); }
})();
