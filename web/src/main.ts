import { keccak256, toHex, parseEther, type Hex } from 'viem';
import { Chain, describeFee, formatOkb, everyCaseOf, signerStatement, reviewNoteOf, recordNoun, outcomeSummary, type Config, type LoadedRule } from './model.ts';
import { deskAbi } from './abi.ts';
import * as wallet from './wallet.ts';
import { initLanguage, localize, translate } from './i18n.ts';

initLanguage();

const app = document.getElementById('app')!;
let cfg: Config, chain: Chain;
let account: `0x${string}` | undefined;

// ---- tiny DOM helpers. Text always goes in as text, never as HTML.
type Kid = Node | string | null | undefined | false;
function h(tag: string, attrs: Record<string, any> = {}, ...kids: Kid[]): HTMLElement {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (k === 'onclick') e.onclick = v; else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : String(v)); }
  for (const k of kids) if (k) e.append(k);
  localize(e);
  return e;
}
const note = (cls: string, ...k: Kid[]) => h('div', { class: `note ${cls}`, role: cls === 'bad' ? 'alert' : undefined }, ...k);
const mono = (t: string) => h('span', { class: 'mono' }, t);
const short = (a: string) => `${a.slice(0, 8)}…${a.slice(-6)}`;
const when = (s: bigint | number) => new Date(Number(s) * 1000).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
const tx = (hash: string) => cfg.explorer ? h('a', { href: `${cfg.explorer}/tx/${hash}`, target: '_blank', rel: 'noopener' }, short(hash)) : mono(short(hash));
const show = (...k: Kid[]) => { app.className = ''; app.replaceChildren(...(k.filter(Boolean) as Node[])); localize(app); window.scrollTo(0, 0); };
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
// The draft label is part of the signed document; show it exactly as signed, never a substitute.
const draftBanner = (r: { draft: boolean; draftLabel: string; signerKind?: SignerKind; signerName?: string }) => {
  if (!r.draft) return null;
  return note('warn draft-label',
    h('span', { 'data-signed-original': '', lang: 'en' }, r.draftLabel),
    h('span', { class: 'zh-only draft-translation', 'data-localization-ignore': '', lang: 'zh-CN' }, translate(r.draftLabel, 'zh-CN')));
};
const translationNote = () => h('p', { class: 'zh-only translation-note', 'data-localization-ignore': '', lang: 'zh-CN' },
  '中文为界面及已收录规则的辅助翻译，未经签署。英文是已签署的原文，核查始终使用原文。未收录的内容及来源引用保留英文。');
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
let selectedRuleType = '';
// Display groupings only; the signed area and rule document stay unchanged. New areas keep their own name.
const ruleTypeAliases = new Map([
  ['Employment — narrow statutory duties', 'Employment'],
  ['Privacy and data protection', 'Data protection'],
  ['Data protection, registration of data controllers and processors of major importance', 'Data protection'],
  ['Library lending policy (invented)', 'Library policy (demo)'],
  ['Residential tenancy, notices to quit', 'Tenancy'],
]);
function ruleType(area: unknown): string {
  const name = typeof area === 'string' ? area.trim() : '';
  return ruleTypeAliases.get(name) ?? (name || 'Other');
}
async function homePage() {
  const total = await chain.ruleCount();
  const list = h('div', { class: 'rule-list' }), more = h('p');
  const entries: { type: string; card: HTMLElement }[] = [];
  // Read catalog metadata in bounded batches, so filters include rules beyond the visible page.
  for (let next = total; next > 0;) {
    const idxs: number[] = []; for (let i = next - 1; i >= 0 && idxs.length < PAGE; i--) idxs.push(i);
    next -= idxs.length;
    const ids = await Promise.all(idxs.map((i) => chain.ruleIdAtIndex(i)));
    const rules = await Promise.all(ids.map(async (id) => { try { return await chain.ruleOnChain(id); } catch { return null; } }));
    const docs = await Promise.all(rules.map(async (r) => { if (!r) return null; const t = await chain.fetchDoc(r.ruleHash); try { return t ? JSON.parse(t) : null; } catch { return null; } }));
    rules.forEach((r, i) => {
      if (!r) return; const d = docs[i];
      // A rule replaced by a newer version is not listed; its own page and its records stay reachable.
      if (r.supersededEffective > 0n && r.successor !== `0x${'0'.repeat(64)}`) return;
      const type = ruleType(d?.area);
      entries.push({ type, card: h('article', { class: 'card rule-card', 'data-rule-type': type },
        h('p', { class: 'eyebrow' }, d?.jurisdiction ?? 'Jurisdiction unavailable'),
        h('h2', { style: 'margin-top:0' }, h('a', { href: `#/rule/${r.ruleId}` }, d?.title ?? `Rule ${short(r.ruleId)}`)),
        // Owner, 2026-11-29: no draft label on index cards. It stays on the rule page, result, purchase and record.
        d?.description ? h('p', {}, d.description) : null,
        h('p', { class: 'signer' }, h('strong', {}, signerStatement(r.signerKind, r.signerName, r.signerEnrolment, reviewNoteOf(r.draft, d)))),
        h('p', { class: 'rule-meta' }, `${d?.table?.cases?.toLocaleString('en-GB') ?? 'Unknown'} cases`, h('span', {}, statusLabel(r)))) });
    });
  }
  const counts = new Map<string, number>();
  for (const entry of entries) counts.set(entry.type, (counts.get(entry.type) ?? 0) + 1);
  if (!counts.has(selectedRuleType)) selectedRuleType = '';
  const selector = h('select', { id: 'rule-type', 'aria-label': 'Rule type' },
    h('option', { value: '', selected: !selectedRuleType }, 'All types', ` (${entries.length})`),
    ...[...counts].sort(([a], [b]) => a.localeCompare(b, 'en')).map(([type, count]) => h('option', { value: type, selected: selectedRuleType === type }, type, ` (${count})`))) as HTMLSelectElement;
  const countLine = h('p', { class: 'mute', role: 'status', 'aria-live': 'polite' });
  const empty = h('p', { class: 'mute', hidden: true }, 'No rules match this type.');
  let visible = PAGE;
  const render = () => {
    const matching = entries.filter((entry) => !selectedRuleType || entry.type === selectedRuleType);
    list.replaceChildren(...matching.slice(0, visible).map((entry) => entry.card));
    localize(list); // Cards detached during a language switch still display the current language.
    countLine.replaceChildren(`Showing ${Math.min(visible, matching.length)} of ${matching.length} rules`);
    localize(countLine);
    empty.hidden = matching.length > 0 || total === 0;
    more.replaceChildren(visible < matching.length ? h('button', { onclick: () => { visible += PAGE; render(); } }, `Show more (${matching.length - visible} left)`) : '');
  };
  selector.addEventListener('change', () => { selectedRuleType = selector.value; visible = PAGE; render(); });
  render();
  show(
    h('section', { class: 'home-intro' }, h('div', { class: 'case-motif', 'aria-hidden': 'true' }, ...Array.from({ length: 64 }, (_, i) => h('span', { class: i === 37 ? 'chosen' : undefined }))),
      h('p', { class: 'eyebrow' }, 'Cada Caso · Every case'),
      h('h1', {}, 'Legal questions with every case worked out in advance.'),
      h('p', { class: 'lede' }, 'Answer a few questions, see who stands behind the rule, and check every case yourself for free.')),
    h('div', { class: 'section-heading' }, h('h2', {}, 'The rules'), h('p', { class: 'mute' }, 'Free to check. A record or certificate is optional.')),
    translationNote(), total === 0 ? note('warn', 'No rules are registered yet.') : null,
    entries.length ? h('div', { class: 'rule-filters' }, h('label', { for: 'rule-type' }, 'Rule type', selector), countLine) : null,
    list, empty, more);
}

function statusLabel(r: LoadedRule['chain']): string {
  if (r.saleStatus === 'Sellable') return r.price > 0n ? `${recordNoun(r.signerKind)} ${formatOkb(r.price)} OKB` : `${recordNoun(r.signerKind)}s not on sale`;
  return ({ Paused: 'paused', Superseded: 'replaced by a newer rule', SignerNotApproved: 'signer no longer approved', UnknownRule: 'unknown' } as Record<string, string>)[r.saleStatus] ?? r.saleStatus;
}

async function rulePage(ruleId: Hex) {
  const r = await chain.loadRule(ruleId);
  const c = r.chain;
  const head: Kid[] = [h('p', {}, h('a', { href: '#/' }, '← All rules')), draftBanner(c), translationNote()];
  if (!r.doc || !r.q || !r.layout) {
    show(...head, h('h1', {}, `Rule ${short(ruleId)}`), note('bad', r.problem ?? 'This rule could not be loaded.'), r.verify ? checksList(r) : null);
    return;
  }
  const doc = r.doc;
  head.push(h('h1', { class: 'rule-title' }, doc.title), h('p', { class: 'mute' }, `${doc.jurisdiction} · rule in force from ${when(c.effectiveDate)}`));
  if (doc.description) head.push(h('p', { class: 'lede' }, doc.description));
  if (c.supersededEffective > 0n) head.push(note('warn', `This rule was replaced from ${when(c.supersededEffective)}. `, c.successor !== `0x${'0'.repeat(64)}` ? h('a', { href: `#/rule/${c.successor}` }, 'See the newer rule.') : null));
  if (c.paused) head.push(note('warn', `${cap(recordNoun(c.signerKind))}s for this rule are paused: ${c.pauseReason}`));
  if (!c.signerApproved) head.push(note('warn', `${c.signerKind === 'publisher' ? 'The publisher' : 'The lawyer who certified this'} (${c.signerName}) is no longer on the approved list. The checker still works; ${recordNoun(c.signerKind)}s are not on sale.`));
  head.push(h('p', { class: 'signer' }, h('strong', {}, signerStatement(c.signerKind, c.signerName, c.signerEnrolment, reviewNoteOf(c.draft, doc)))), h('p', { class: 'mute' }, 'The rule is built into a checker on X Layer: ', mono(short(c.processor)), ` #${c.circuitId}.`));
  const intro = h('section', { class: 'rule-intro' }, ...head);
  head.length = 0; head.push(intro);

  // wording picker
  const wordings = [...doc.wordings].sort((a, b) => a.id.localeCompare(b.id));
  const body = h('div');
  const pick = h('div', { class: 'row' });
  const audience = h('details', { class: 'audience', open: true }, h('summary', {}, 'Who is asking?'), pick);
  const start = (wi: number) => { audience.removeAttribute('open'); runQuestionnaire(r, wi, body); };
  if (wordings.length > 1) {
    head.push(audience);
    wordings.forEach((w, i) => pick.append(h('button', { onclick: () => start(i) }, w.audience)));
  } else start(0);
  head.push(body);
  const verification = h('details', { id: 'verification', class: 'rule-details' }, h('summary', {}, 'Check this rule yourself'), verifyBox(r),
    h('p', {}, h('a', { href: `#/cases/${c.ruleId}`, target: '_blank', rel: 'noopener' }, 'See every case this rule decides, row by row (opens in a new tab)')));
  head.push(verification, h('details', { class: 'rule-details' }, h('summary', {}, 'Sources for this rule'), h('p', { class: 'mute', 'data-signed-original': '', lang: 'en' }, doc.sources.join(' · '))));
  show(...head);
}

function checksList(r: LoadedRule): HTMLElement {
  return h('ul', { class: 'checks' }, ...(r.verify?.checks ?? []).map((k) => h('li', {}, `${k.ok ? '✔' : '✘'} ${k.name}`, h('span', { class: 'd', 'data-signed-original': '', lang: 'en' }, k.detail))));
}
function openVerification(r: LoadedRule) {
  const saved = [...app.childNodes];
  const intro = app.querySelector('.rule-intro')!;
  show(intro, h('section', { class: 'verify-screen' },
    h('button', { class: 'quiet', onclick: () => show(...saved) }, '← Back to your result'),
    h('h2', {}, 'Check this rule yourself'), verifyBox(r),
    h('p', {}, h('a', { href: `#/cases/${r.chain.ruleId}`, target: '_blank', rel: 'noopener' }, 'See every case this rule decides, row by row (opens in a new tab)'))));
}
function verifyBox(r: LoadedRule): HTMLElement {
  const out = h('div');
  const b = h('button', { onclick: async () => {
    b.setAttribute('disabled', '');
    const squares = Array.from({ length: 128 }, () => h('span'));
    const count = h('p', { class: 'verify-count', role: 'status', 'aria-live': 'polite' }, 'Reading the checker from the chain…');
    const grid = h('div', { class: 'verify-grid', role: 'progressbar', 'aria-label': 'Cases checked', 'aria-valuemin': 0, 'aria-valuemax': 2 ** r.chain.nIn, 'aria-valuenow': 0 }, ...squares);
    const report = h('div');
    out.replaceChildren(grid, count, report);
    try {
      const again = await chain.loadRule(r.chain.ruleId, async (checked, total) => {
        grid.setAttribute('aria-valuenow', String(checked));
        squares.forEach((square, i) => square.className = i < Math.floor(checked / total * squares.length) ? 'checked' : '');
        count.textContent = `${checked.toLocaleString('en-GB')} / ${total.toLocaleString('en-GB')} cases checked`;
        // Give each completed batch a paint; reduced-motion users still get exact counts, with no transition.
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      });
      report.replaceChildren(note(again.verify?.ok ? 'ok' : 'bad', again.verify?.ok ? 'Passed. The checker on the chain gives the same answer as the signed rule for every possible input.' : 'FAILED. Do not rely on this rule.'),
        h('details', {}, h('summary', {}, 'Technical checks'), checksList(again)));
    } catch (e) { report.replaceChildren(note('bad', `Verification stopped. ${errText(e)}`)); }
    finally { b.removeAttribute('disabled'); }
  } }, 'Verify this rule');
  return h('section', { class: 'verify-box' }, h('p', {}, 'Read the checker from X Layer and re-run every input against the signed table. No payment or wallet is needed.'), b, out);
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
    const kids: Kid[] = [];
    if (f === null) { kids.push(...resultView(r, wi, answers)); }
    else {
      const qu = w.questions.find((x) => doc.facts.findIndex((ff) => ff.id === x.fact) === f)!;
      const fact = doc.facts[f]!;
      kids.push(
        w.intro ? h('p', { class: 'mute' }, w.intro) : null,
        h('p', { class: 'question-progress' }, `Question ${done + 1} of at most ${total} · Stops when the answer is settled`),
        h('div', { class: 'question-line', 'aria-hidden': 'true' }, h('span', { style: `width:${done / total * 100}%` })),
        h('section', { class: 'question' }, h('h2', { class: 'question-text', tabindex: '-1' }, qu.text), qu.help ? h('p', { class: 'mute' }, qu.help) : null,
          h('div', { class: 'answers' }, ...qu.answers.map((a) => h('button', { class: 'answer', onclick: () => { answers[f] = fact.values.findIndex((v) => v.id === a.value); history.push(f); render(); host.querySelector<HTMLElement>('.question-text, .outcome')?.focus({ preventScroll: true }); } }, a.text)))));
    }
    if (history.length) kids.push(h('button', { class: 'quiet', onclick: () => { answers[history.pop()!] = undefined; render(); } }, '← Back one question'));
    host.replaceChildren(...(kids.filter(Boolean) as Node[]));
  };
  render();
}

function resultView(r: LoadedRule, wi: number, answers: (number | undefined)[]): Kid[] {
  const doc = r.doc!, q = r.q!, c = r.chain, L = r.layout!;
  const fin = q.finish(answers);
  const oc = fin.word & ((1 << L.outcomeBits) - 1), rs = fin.word >>> L.outcomeBits;
  const outcome = doc.outcomes[oc], reason = doc.reasons[rs];
  const summary = outcomeSummary(doc, wi, oc);
  const chainLine = h('p', { class: 'mute' }, 'Confirming with the chain…');
  (async () => {
    try {
      const cw = await chain.evalOnChain(c.processor, c.circuitId, c.nIn, fin.input);
      chainLine.replaceChildren(cw === fin.word
        ? h('span', {}, '✔ Confirmed by on-chain circuit ', mono(short(c.processor)), ` #${c.circuitId} (free read, no wallet used).`)
        : '✘ The chain disagrees with the rule document. Do not rely on this result.');
    } catch (e) { chainLine.replaceChildren('Could not reach the chain to confirm: ' + errText(e)); }
  })();

  const w = [...doc.wordings].sort((a, b) => a.id.localeCompare(b.id))[wi];
  const answerRows: HTMLElement[] = [];
  doc.facts.forEach((f, i) => {
    const ansIdx = answers[i];
    const qt = w?.questions.find((x) => x.fact === f.id)?.text ?? f.label;
    if (ansIdx !== undefined) {
      const val = f.values[ansIdx]?.label ?? 'Answered';
      answerRows.push(h('li', {}, h('strong', {}, qt), h('span', { class: 'd' }, `Answered: ${val}`)));
    } else {
      answerRows.push(h('li', { class: 'mute' }, qt, h('span', { class: 'd' }, 'Not asked (earlier answers already settled the result)')));
    }
  });
  const inputSummary = h('details', { class: 'rule-details result-answers', open: true },
    h('summary', {}, 'Inputs that determined this result'),
    h('ul', { class: 'checks letter-answers' }, ...answerRows)
  );

  const payment = certBox(r, wi, fin); payment.hidden = true;
  const kids: Kid[] = [
    h('section', { class: 'result' }, draftBanner(c), h('p', { class: 'eyebrow' }, 'Your result'), h('h2', { class: 'outcome', tabindex: '-1' }, outcome?.label ?? 'Result'),
      h('p', { class: 'result-reason' }, h('strong', {}, 'Why: '), reason?.label ? reason.label.replace(/[.!?]?$/, '.') : ''),
      summary ? h('p', {}, summary) : null,
      inputSummary,
      h('p', { class: 'mute' }, 'Covers only these answers and this rule; it is not legal advice on your situation.'), chainLine,
      c.signerKind === 'publisher' ? h('p', { class: 'mute' }, 'A record of this result is not a certificate.') : null,
      h('div', { class: 'result-actions' }, h('button', { onclick: () => openVerification(r) }, 'Check this rule yourself'),
        h('button', { class: 'primary', onclick: () => { payment.hidden = false; payment.scrollIntoView({ block: 'start' }); } }, `Get a ${recordNoun(c.signerKind)}`))),
    payment,
  ];
  return kids;
}

function certBox(r: LoadedRule, wi: number, fin: { input: number; askedMask: number; word: number }): HTMLElement {
  const c = r.chain, box = h('section', { class: 'card payment' }, draftBanner(c), h('p', { class: 'eyebrow' }, 'A permanent record'), h('h2', {}, `Get a ${recordNoun(c.signerKind)}`));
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
        sr ? note('warn', 'Keep this salt. Only you can prove your reference later, and nobody can recover the salt for you: ', mono(sr.salt), ' (reference text: ', h('span', { 'data-localization-ignore': '' }, `"${(refIn as HTMLInputElement).value}"`), ')') : null);
    } catch (e) { msg.replaceChildren(note('bad', errText(e))); pay.removeAttribute('disabled'); }
  } }, `Pay ${formatOkb(fee.total)} OKB and issue`);
  box.append(
    h('p', {}, c.signerKind === 'publisher' && reviewNoteOf(c.draft, r.doc)
      ? 'A record is a permanent public entry on X Layer that this rule gave this result for these answers. The rule was reviewed by a lawyer and published by Cada Caso; it is not certified by a lawyer, so the record is not a certificate. It can be re-checked by anyone and records no names or contact details, only your answers.'
      : c.signerKind === 'publisher'
      ? 'A record is a permanent public entry on X Layer that this rule gave this result for these answers. The rule was published by someone who is not a lawyer and has NOT been certified by a lawyer, so the record is not a certificate and must not be presented as one. It can be re-checked by anyone and records no names or contact details, only your answers.'
      : 'A certificate is a permanent public record on X Layer that this rule gave this result for these answers. It names the lawyer who certified the rule and can be re-checked by anyone. It records no names or contact details, only your answers.'),
    h('p', { class: 'signer' }, h('strong', {}, signerStatement(c.signerKind, c.signerName, c.signerEnrolment, reviewNoteOf(c.draft, r.doc)))),
    h('dl', {}, h('dt', {}, 'Total to pay'), h('dd', {}, `${formatOkb(fee.total)} OKB, all in`), h('dt', {}, 'Of which the rule’s owner'), h('dd', {}, `${formatOkb(fee.toRule)} OKB`),
      h('dt', {}, 'Of which the platform'), h('dd', {}, `${formatOkb(fee.platform)} OKB`), h('dt', {}, 'Plus'), h('dd', {}, 'the network’s gas fee, a tiny amount, shown by your wallet')),
    h('label', { for: 'ref' }, 'Your reference (kept private by a secret salt)'), refIn, h('p', {}), pay, msg);
  return box;
}

async function casesPage(ruleId: Hex) {
  const r = await chain.loadRule(ruleId);
  const back = h('p', {}, h('a', { href: `#/rule/${ruleId}` }, '← Back to the rule'));
  if (!r.doc || !r.q) { show(back, draftBanner(r.chain), translationNote(), h('h1', {}, 'Every case'), note('bad', r.problem ?? 'This rule could not be loaded.')); return; }
  const { ec, agrees, mismatches } = everyCaseOf(r);
  const kids: Kid[] = [back, draftBanner(r.chain), translationNote(), h('h1', {}, `Every case: ${r.doc.title}`), h('p', { class: 'signer' }, h('strong', {}, signerStatement(r.chain.signerKind, r.chain.signerName, r.chain.signerEnrolment, reviewNoteOf(r.chain.draft, r.doc))))];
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
      h('p', { style: 'margin-top:0' }, h('strong', {}, `${row.id}. `), h('span', { 'data-generated-text': '' }, row.whenWords)),
      h('p', {}, `→ ${row.outcomeLabel}. Why: ${row.reasonLabel}.`),
      h('p', { class: 'mute' }, `Basis claimed: ${row.basis}`),
      row.note ? h('p', { class: 'mute' }, row.note) : null,
      row.catchAll ? note('warn', 'This row matches every case. It decides whatever the rows above it did not catch. A lawyer should look at what falls here.') : null,
      h('p', { class: 'mute' }, `Matches ${row.matches.toLocaleString('en-GB')} cases; decides ${row.decided.toLocaleString('en-GB')}` + (Object.keys(row.overriddenBy).length ? `; the rest are decided by an earlier row (${Object.entries(row.overriddenBy).map(([k, v]) => `${k}: ${v.toLocaleString('en-GB')}`).join(', ')})` : '') + '.'),
      row.boxes.length ? h('details', {}, h('summary', {}, `Which cases it decides (${row.boxes.length} group${row.boxes.length === 1 ? '' : 's'})`),
        h('ul', {}, ...row.boxes.slice(0, 60).map((b) => h('li', { 'data-generated-text': '' }, (b.conditions.length ? b.conditions.map((c) => `${c.label}: ${c.values.join(' or ')}`).join('; ') : 'any answers') + ` (${b.cases.toLocaleString('en-GB')} cases)`)),
          row.boxes.length > 60 ? h('li', {}, `…and ${row.boxes.length - 60} more groups`) : null)) : null,
      row.breakdown ? h('details', {}, h('summary', {}, 'How the cases this row catches split up'), h('ul', {}, ...row.breakdown.map((b) => h('li', { 'data-generated-text': '' }, `${b.label}: ` + b.values.map((v) => `${v.label} ${v.cases.toLocaleString('en-GB')}`).join(', '))))) : null));
  }
  if (ec.invalid.length) kids.push(h('p', { class: 'mute' }, `${ec.totals.invalidEncodings.toLocaleString('en-GB')} further encodings are never produced by this site (unused codes of multiple-choice questions). The checker returns "invalid input" for them and no certificate can be issued.`));
  show(...kids);
}

async function certPage(id: bigint) {
  const total = await chain.certCount();
  if (id === 0n || id > total) { show(h('h1', {}, `Record #${id}`), note('warn', 'Nothing with this number exists.')); return; }
  const { c, outcome, reason, ruleSuperseded, signerApproved, signerKind, draft, draftLabel } = await chain.certificate(id);
  const noun = recordNoun(signerKind), Noun = cap(noun);
  const r = await chain.loadRule(c.ruleId);
  const kids: Kid[] = [draftBanner({ draft, draftLabel, signerKind, signerName: r.chain.signerName }), translationNote(), h('img', { src: 'logo-mark.svg', alt: 'Cada Caso', class: 'letter-mark', width: 48, height: 48 }),
    h('p', { class: 'letter-date' }, when(c.issuedAt)), h('h1', {}, `${Noun} #${id}`), h('p', { class: 'signer' }, h('strong', {}, signerStatement(signerKind, r.chain.signerName, r.chain.signerEnrolment, reviewNoteOf(draft, r.doc))))];
  if (!r.doc || !r.q || !r.layout) { show(...kids, note('bad', r.problem ?? `The rule behind this ${noun} could not be checked.`), r.verify ? checksList(r) : null); return; }
  const doc = r.doc, L = r.layout;
  const chk = r.q.checkCertificateInputs(c.input, c.askedMask);
  const cw = await chain.evalOnChain(r.chain.processor, r.chain.circuitId, r.chain.nIn, c.input);
  const consistent = cw === c.result && chk.ok && chk.word === c.result;
  kids.push(note(consistent ? 'ok' : 'bad', consistent ? '✔ Re-checked just now: the checker on the chain, run on these answers, gives the recorded result, and the questions that were asked are enough to settle it.' : `✘ This ${noun} does not re-check. Do not rely on it.`));
  const summary = outcomeSummary(doc, c.wording, outcome);
  kids.push(h('section', { class: 'letter-outcome' }, h('h2', {}, doc.outcomes[outcome]?.label ?? ''), h('p', {}, h('strong', {}, 'Why: '), doc.reasons[reason]?.label ?? ''), summary ? h('p', { class: 'mute' }, summary) : null));
  if (ruleSuperseded) kids.push(note('warn', `The rule behind this ${noun} has since been replaced by a newer one. The ${noun} shows what the rule said when it was issued.`));
  kids.push(note(signerApproved ? 'ok' : 'warn', signerApproved ? `${signerKind === 'publisher' ? 'The publisher' : 'The lawyer who certified the rule'} (${r.chain.signerName}) is still on the approved list today.` : `${signerKind === 'publisher' ? 'The publisher' : 'The lawyer who certified the rule'} (${r.chain.signerName}) is no longer on the approved list. The ${noun} stays; the checker marks it.`));
  kids.push(h('dl', {}, h('dt', {}, 'Rule'), h('dd', {}, h('a', { href: `#/rule/${c.ruleId}` }, doc.title)), h('dt', {}, 'Issued'), h('dd', {}, when(c.issuedAt)), h('dt', {}, 'Issued by (wallet)'), h('dd', {}, mono(c.issuer)),
    h('dt', {}, signerKind === 'publisher' ? 'Published by' : 'Certified by'), h('dd', {}, signerStatement(signerKind, r.chain.signerName, r.chain.signerEnrolment, reviewNoteOf(draft, r.doc))), h('dt', {}, 'Paid'), h('dd', {}, `${formatOkb(c.price)} OKB`),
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
  kids.push(h('h2', {}, 'The answers behind it'), h('ul', { class: 'checks letter-answers' }, ...rows));
  kids.push(h('p', { class: 'mute' }, 'This document records only this rule and the answers given. It is not legal advice on your situation.', signerKind === 'publisher' ? ' This is a record, not a certificate.' : ''));
  kids.push(h('p', { class: 'mute' }, `Another contract can read this ${noun} with check(certId, ruleId) on the desk contract `, mono(short(cfg.desk)), '. It returns the signer kind, draft flag and exact label. A consumer that needs a lawyer’s certification must require a practitioner and reject a draft.'));
  show(h('div', { class: 'letter-controls' }, h('a', { href: '#/' }, '← All rules'), h('button', { onclick: () => window.print() }, `Print ${noun}`)), h('article', { class: 'certificate' }, ...kids));
  app.className = 'certificate-page';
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
      b.replaceChildren('This is a mirror. The copy stored on X Layer is the reference: ', h('a', { href: cfg.onChainUrl, rel: 'noopener' }, cfg.onChainUrl), cfg.working ? '. This reference URL is a placeholder on this test deployment.' : '. The two are byte-for-byte identical, and anyone can check that.');
      b.removeAttribute('hidden');
    }
    chain = new Chain(cfg);
    addEventListener('hashchange', route); route();
  } catch (e) { show(note('bad', 'The site is not configured: ' + errText(e))); }
})();
