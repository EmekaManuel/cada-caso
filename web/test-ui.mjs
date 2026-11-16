// Browser test against the local fork (scripts/web-fixture.sh must be running). Drives the real built site in headless Chrome.
// The wallet is a TEST provider that forwards to the fork's impersonated throwaway account. No real wallet or key.
//   node web/test-ui.mjs
import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';
const DIST = new URL('./dist/', import.meta.url).pathname;
const OWNER = process.env.OWNER ?? '0x72882b26f801f747d38dd763c1065e69c0b3a319'; // deterministic web-taper fixture account
const PAYER = process.env.PAYER ?? '0x52ff6f9a9e2daeb1c36b37bc7e064a7240771b94';
const RPC = JSON.parse(readFileSync(DIST + 'config.json', 'utf8')).rpcs[0];
const DRAFT_LABEL = 'Draft rule, not reviewed by a lawyer. Do not rely on it.';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const srv = createServer((q, s) => { const p = join(DIST, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': types[extname(p)] ?? 'text/plain' }); let body = readFileSync(p); if (process.argv.includes('--tamper') && p.includes('/docs/')) body = Buffer.from(body.toString().replace('Adult member', 'Adult memberr')); if (process.argv.includes('--drop-draft-label') && p.includes('/docs/')) { const doc = JSON.parse(body.toString()); if (doc.draft) { delete doc.draftLabel; body = Buffer.from(JSON.stringify(doc)); } } s.end(body); }).listen(0);
const base = `http://127.0.0.1:${srv.address().port}/`;
let bad = 0; const ok = (n, c, d = '') => { console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${d ? '  ' + d : ''}`); if (!c) bad++; };

const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage(); await page.setViewport({ width: 390, height: 800 });
const errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const withWallet = process.argv.includes('--no-wallet') ? '' : `window.ethereum={request:async({method,params})=>{if(method==='eth_requestAccounts'||method==='eth_accounts')return[window.__acct||'${PAYER}'];if(method==='eth_chainId')return'0xc4';if(method==='wallet_switchEthereumChain')return null;const r=await fetch('${RPC}',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});const j=await r.json();if(j.error)throw Object.assign(new Error(j.error.message),{code:j.error.code});return j.result}};`;
await page.evaluateOnNewDocument(withWallet);
const text = () => page.evaluate(() => document.getElementById('app').innerText);
const waitText = (t, ms = 60000) => page.waitForFunction((t) => document.getElementById('app').innerText.includes(t), { timeout: ms }, t);
const clickBtn = async (label) => { const h = await page.evaluateHandle((l) => [...document.querySelectorAll('button')].find((b) => b.innerText.includes(l)), label); if (!h.asElement()) throw new Error('no button: ' + label); await h.asElement().click(); };
const screenshots = process.argv.includes('--screenshots');
const shotDir = new URL('../docs/screenshots/', import.meta.url).pathname;
if (screenshots) {
  mkdirSync(shotDir, { recursive: true });
  // Slow only the rendering yield so two viewport captures can observe real intermediate case counts.
  await page.evaluateOnNewDocument(() => {
    const frame = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (fn) => frame((time) => setTimeout(() => fn(time), 40));
  });
}
const capture = async (name) => {
  if (!screenshots) return;
  for (const [device, width, height] of [['phone', 390, 844], ['desktop', 1440, 1000]]) {
    await page.setViewport({ width, height });
    ok(`${name} fits ${device} width`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({ path: `${shotDir}${name}-${device}.png`, fullPage: true });
  }
  await page.setViewport({ width: 390, height: 844 });
};

await page.goto(base); await waitText('May this library late fee be charged?');
{ const ht = await text();
  ok('home lists both rules with their prices', ht.includes('certificate 0.02 OKB') && ht.includes('record 0.01 OKB'));
  ok('a lawyer-certified rule says so, with the enrolment number', ht.includes('Certified by Test Lawyer (fork only), TEST-0001.'));
  ok('a publisher rule reads exactly "Published by <name>. Not certified by a lawyer."', ht.includes('Published by Test Publisher (fork only). Not certified by a lawyer.'));
  ok('no publisher rule is called certified anywhere on the list', !/Certified by Test Publisher/.test(ht));
  ok('home preserves the exact draft label from the chain', ht.includes(DRAFT_LABEL));
  ok('the app is called Cada Caso', (await page.title()) === 'Cada Caso' && (await page.$eval('.brand', (e) => e.innerText)) === 'Cada Caso'); }
ok('brand mark is inline and favicon is local', await page.evaluate(() => !!document.querySelector('.brand svg') && document.querySelector('link[rel="icon"]').getAttribute('href') === 'favicon.svg'));
ok('home uses the brand headline', (await text()).includes('Legal questions with every case worked out in advance.'));
await capture('home');
{ // the same bytes serve as the reference (on a gateway host) and as a mirror (anywhere else); only the mirror says so
  const mirrorText = () => page.$eval('#mirror', (e) => ({ hidden: e.hidden, text: e.innerText }));
  const m1 = await mirrorText();
  ok('on ordinary hosting the page says it is a mirror and links to the on-chain copy', !m1.hidden && m1.text.includes('This is a mirror') && m1.text.includes('https://1-2-424.tapekit.org/'));
  const gw = await browser.newPage(); await gw.goto(base.replace('127.0.0.1', '1-2-424.localhost'));
  await gw.waitForFunction(() => document.getElementById('app').innerText.includes('May this library late fee be charged?'), { timeout: 60000 });
  const m2 = await gw.$eval('#mirror', (e) => ({ hidden: e.hidden, text: e.innerText }));
  ok('on a gateway host (<id>-2-<n>.<gateway>) there is no mirror line: it is the reference', m2.hidden === true && m2.text === '');
  await gw.close(); }
if (process.argv.includes('--tamper')) {
  await page.evaluate(() => [...document.querySelectorAll('.card h2 a')].find((a) => a.innerText.includes('library late fee')).click()); await waitText('failed the public check');
  const tt = await text();
  ok('a tampered document is refused and nothing can be bought', tt.includes('Do not rely on it') && !tt.includes('Get a certificate') && !tt.includes('Question 1'));
  await browser.close(); srv.close(); console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
}
if (process.argv.includes('--drop-draft-label')) {
  await page.evaluate(() => [...document.querySelectorAll('.card h2 a')].find((a) => a.innerText.includes('register with the Nigeria Data Protection Commission')).click()); await waitText('failed the public check');
  const t = await text();
  ok('dropping the hosted label fails verification and the on-chain label stays visible', t.includes(DRAFT_LABEL) && !t.includes('Question 1') && !t.includes('Get a record'));
  await browser.close(); srv.close(); console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
}
// the publisher's rule: its own page says what it is, and offers a record, never a certificate
{ const p3 = await browser.newPage(); await p3.evaluateOnNewDocument(withWallet); await p3.goto(base);
  await p3.waitForFunction(() => document.getElementById('app').innerText.includes('Published by Test Publisher'), { timeout: 60000 });
  await p3.evaluate(() => [...document.querySelectorAll('.card h2 a')].find((a) => a.innerText.includes('register with the Nigeria Data Protection Commission')).click());
  await p3.waitForFunction(() => document.getElementById('app').innerText.includes('Question 1'), { timeout: 60000 });
  const pt = await p3.evaluate(() => document.getElementById('app').innerText);
  ok('publisher rule page shows the statement under the title', pt.includes('Published by Test Publisher (fork only). Not certified by a lawyer.'));
  ok('publisher rule page preserves the exact draft label', pt.includes(DRAFT_LABEL));
  ok('the questionnaire never asks the question that changes no result (Q8)', !pt.includes('small or medium enterprise'));
  for (let i = 0; i < 12; i++) { const t = await p3.evaluate(() => document.getElementById('app').innerText); if (t.includes('Get a record')) break; await p3.click('button.answer'); await new Promise((r) => setTimeout(r, 60)); }
  await p3.waitForFunction(() => document.getElementById('app').innerText.includes('Get a record'), { timeout: 60000 });
  const rt = await p3.evaluate(() => document.getElementById('app').innerText);
  ok('it offers a record, says it is not a certificate, and never says "Get a certificate"', rt.includes('is not a certificate') && !rt.includes('Get a certificate') && !/Certified by/.test(rt));
  ok('result preserves the draft label', await p3.$eval('.result .draft-label', (e, label) => e.innerText === label, DRAFT_LABEL));
  const draftCases = await browser.newPage(); await draftCases.goto(base + await p3.evaluate(() => location.hash.replace('/rule/', '/cases/')));
  await draftCases.waitForFunction(() => document.getElementById('app').innerText.includes('Rebuilt here from the signed document'), { timeout: 60000 });
  ok('every-case page preserves the draft label', (await draftCases.$eval('#app', e => e.innerText)).includes(DRAFT_LABEL));
  await draftCases.close();
  await p3.evaluate(() => [...document.querySelectorAll('button')].find(b => b.innerText === 'Get a record').click());
  ok('payment preserves the draft label', await p3.$eval('.payment .draft-label', (e, label) => e.innerText === label, DRAFT_LABEL));
  if (withWallet) {
    await p3.evaluate(() => [...document.querySelectorAll('button')].find(b => b.innerText.includes('Pay 0.01 OKB')).click());
    await p3.waitForFunction(() => document.getElementById('app').innerText.includes('Record issued'), { timeout: 90000 });
    await p3.evaluate(() => [...document.querySelectorAll('a')].find(a => a.innerText.startsWith('Open record')).click());
    await p3.waitForFunction(() => document.getElementById('app').innerText.includes('Re-checked just now'), { timeout: 60000 });
    ok('permanent draft record preserves the exact label', await p3.$eval('.certificate .draft-label', (e, label) => e.innerText === label, DRAFT_LABEL));
    await p3.emulateMediaType('print');
    ok('printing a draft record preserves its label', await p3.$eval('.certificate .draft-label', (e, label) => getComputedStyle(e).display !== 'none' && e.innerText === label, DRAFT_LABEL));
  }
  await p3.close(); }
await page.evaluate(() => [...document.querySelectorAll('.card h2 a')].find((a) => a.innerText.includes('library late fee')).click()); await waitText('Who is asking?'); await clickBtn('Library staff'); await waitText('Question 1');
ok('rule page: questions shown, not a wall of fields', (await text()).includes('Question 1'));
ok('one large question and full-width answers', await page.evaluate(() => document.querySelectorAll('.question-text').length === 1 && [...document.querySelectorAll('.answer')].every(e => Math.abs(e.getBoundingClientRect().width - document.querySelector('.answers').getBoundingClientRect().width) < 1)));
await capture('question');
// answer the first listed answer until a result shows
for (let i = 0; i < 20; i++) { const t = await text(); if (t.includes('Get a certificate')) break; await page.click('button.answer'); await new Promise((r) => setTimeout(r, 50)); }
await waitText('Confirmed by the checker on X Layer');
ok('result confirmed by the chain with no wallet', true);
await capture('result');
await clickBtn('Get a certificate');
const t1 = await text(); ok('fee total shown before paying, with the split', t1.includes('0.02 OKB, all in') && t1.includes('0.018 OKB') && t1.includes('0.002 OKB'));
await capture('payment');
await clickBtn('Check this rule yourself');
await clickBtn('Verify this rule');
await page.waitForFunction(() => { const grid = document.querySelector('.verify-grid'); return grid && Number(grid.getAttribute('aria-valuenow')) > 0 && Number(grid.getAttribute('aria-valuenow')) < Number(grid.getAttribute('aria-valuemax')); });
ok('verification reports actual intermediate case counts', true);
await capture('verify-in-progress');
await waitText('Passed.');
ok('verification finishes at the full case count', await page.$eval('.verify-grid', e => e.getAttribute('aria-valuenow') === e.getAttribute('aria-valuemax')));
ok('verify button passes', true);
const casesHref = await page.evaluate(() => [...document.querySelectorAll('a')].find((a) => a.innerText.startsWith('See every case')).href);
ok('every-case link opens in a new tab so answers are not lost', await page.evaluate(() => [...document.querySelectorAll('a')].find((a) => a.innerText.startsWith('See every case')).target === '_blank'));
const p2 = await browser.newPage(); await p2.evaluateOnNewDocument(withWallet); await p2.goto(casesHref);
await p2.waitForFunction(() => document.getElementById('app').innerText.includes('Rebuilt here from the signed document'), { timeout: 60000 });
{ const ct = await p2.evaluate(() => document.getElementById('app').innerText);
  ok('every-case page agrees with the chain on all inputs', ct.includes('they agree on all 32,768 possible inputs'));
  ok('every row is listed, in order, with its basis', ct.includes('R1.') && ct.includes('Basis claimed:') && ct.includes('The rows are read in order'));
  ok('totals by outcome shown', ct.includes('What the rule says, in totals') && ct.includes('The fee is waived:')); }
await p2.close();
await clickBtn('Back to your result');
ok('returning from verification preserves the result and payment', (await text()).includes('Get a certificate') && (await text()).includes('0.02 OKB, all in'));
if (withWallet) {
  await page.type('#ref', 'matter 123');
  await clickBtn('Pay 0.02 OKB'); await waitText('Certificate issued', 90000);
  ok('payment works and a certificate is issued', true);
  ok('the salt is shown to the issuer', (await text()).includes('Keep this salt'));
  await page.evaluate(() => [...document.querySelectorAll('a')].find((a) => a.innerText.startsWith('Open certificate')).click());
  await waitText('Re-checked just now');
  const ct = await text();
  ok('certificate page re-checks itself', ct.includes('✔ Re-checked just now'));
  ok('asked and not-asked answers shown separately', ct.includes('Answered:') && ct.includes('Not asked'));
  ok('lawyer still approved today', ct.includes('is still on the approved list today'));
  await capture('certificate');
  await page.emulateMediaType('print');
  ok('certificate fits a single A4 print page', await page.$eval('.certificate', e => e.getBoundingClientRect().height <= 1124 && e.scrollHeight <= 1124));
  ok('print preserves the test-deployment label', await page.$eval('#banner', e => getComputedStyle(e).display !== 'none' && e.innerText === 'Test deployment on a local fork. Nothing here is real.'));
  await page.emulateMediaType('screen');
  // earnings: connect as the circuit's OWNER (not the payer) and take the money
  await page.evaluate((o) => { window.__acct = o; }, OWNER);
  await page.goto(base + '#/mine'); await page.evaluate((o) => { window.__acct = o; }, OWNER);
  await clickBtn('Connect wallet'); await waitText('earned and not yet withdrawn');
  ok('owner sees the 90% share waiting', (await text()).includes('earned and not yet withdrawn: 0.018 OKB'));
  await clickBtn('Withdraw to this wallet'); await page.waitForFunction(() => !document.getElementById('app').innerText.includes('not yet withdrawn: 0.018 OKB'), { timeout: 60000 });
  ok('withdrawal empties the balance', true);
  await page.waitForSelector('input[aria-label="Price in OKB"]', { timeout: 60000 });
  // price setting: below the minimum is refused in words, a valid price shows on the home page
  await page.$eval('input[aria-label="Price in OKB"]', (e) => { e.value = '0.0001'; });
  await clickBtn('Set price'); await waitText('The lowest price allowed is 0.001 OKB');
  ok('a price below the minimum is refused with the minimum stated', true);
  await page.$eval('input[aria-label="Price in OKB"]', (e) => { e.value = '0.03'; });
  await clickBtn('Set price'); await waitText('Price 0.03 OKB');
  ok('owner can set a price', true);
  await page.goto(base + '#/'); await waitText('certificate 0.03 OKB');
  ok('the new price shows on the rule list', true);
  // replacing a rule: needs the box ticked, then the list says so and stops selling
  await page.goto(base + '#/mine'); await page.evaluate((o) => { window.__acct = o; }, OWNER); await clickBtn('Connect wallet'); await waitText('Replace this rule');
  await page.evaluate(() => [...document.querySelectorAll('summary')].find((s) => s.innerText.startsWith('Replace this rule')).click());
  await clickBtn('Replace this rule'); await waitText('Tick the box to confirm');
  ok('replacing a rule is refused until the owner confirms it cannot be undone', true);
  await page.click('#sure'); await clickBtn('Replace this rule'); await waitText('That cannot be undone.');
  ok('a replaced rule is shown as replaced', true);
  // the fork only moves its clock when a block is mined, and "from now" is a few seconds after the last block
  await new Promise((r) => setTimeout(r, 2000)); await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'evm_mine', params: [] }) });
  await page.goto(base + '#/'); await waitText('replaced by a newer rule');
  ok('the rule list shows the rule as replaced', true);
}
ok('no browser errors', errors.length === 0, errors.join(' | '));
await browser.close(); srv.close(); console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
