// Real frontend + local fork. All wallet writes go to localhost with an impersonated throwaway account.
import puppeteer from 'puppeteer-core';
import { readFileSync, mkdirSync } from 'node:fs';
import { serveBuild } from './test-server.mjs';
import assert from 'node:assert/strict';
import { decodeFunctionData } from 'viem';
import { Chain } from './src/model.ts';
import { deskAbi } from './src/abi.ts';
const DIST = new URL('./dist/', import.meta.url).pathname;
const cfg = JSON.parse(readFileSync(process.env.WEB_FIXTURE_CONFIG || DIST + 'config.json', 'utf8'));
assert.match(cfg.rpcs[0], /^http:\/\/127\.0\.0\.1:\d+$/, 'wallet tests must target localhost');
const LABEL = 'Draft rule, not reviewed by a lawyer. Do not rely on it.';
const srv = await serveBuild(DIST, (p, original) => {
  let body = original;
  if (process.argv.includes('--tamper') && p.includes('/docs/')) body = Buffer.from(body.toString().replace('Processes personal data', 'Processes changed personal data'));
  if (process.argv.includes('--drop-draft-label') && p.includes('/docs/')) { const doc = JSON.parse(body); if (doc.draft) { delete doc.draftLabel; body = Buffer.from(JSON.stringify(doc)); } }
  return body;
});
const base = `http://127.0.0.1:${srv.address().port}/`;
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
const pass = (name) => console.log('PASS ' + name);
const wait = (s) => page.waitForFunction((s) => document.getElementById('app').innerText.includes(s), { timeout: 90000 }, s);
const click = async (s) => {
  const b = await page.evaluateHandle((s) => [...document.querySelectorAll('button')].find((e) => e.innerText.includes(s)), s);
  assert.ok(b.asElement(), 'button exists: ' + s); await b.asElement().click();
};
const language = async (lang) => { await page.select('#language', lang); await page.waitForFunction((lang) => document.documentElement.lang === lang, {}, lang); };
const text = () => page.$eval('#app', (e) => e.innerText);
const capture = async (name) => {
  for (const [device, width, height] of [['phone', 390, 844], ['desktop', 1440, 1000]]) {
    await page.setViewport({ width, height });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${name} fits ${device}`);
    if (process.argv.includes('--screenshots')) {
      mkdirSync('/private/tmp/cada-caso-zh', { recursive: true });
      await page.screenshot({ path: `/private/tmp/cada-caso-zh/${name}-${device}.png`, fullPage: true });
    }
  }
  pass(`${name} fits phone and desktop`);
};
try {
  await page.evaluateOnNewDocument((rpc, noWallet) => {
    // Allow the test to observe intermediate verification progress reliably.
    const frame = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (fn) => frame((time) => setTimeout(() => fn(time), 30));
    window.__sends = [];
    if (!noWallet) window.ethereum = { request: async ({ method, params }) => {
      if (method === 'eth_requestAccounts' || method === 'eth_accounts') return [window.__acct || '0x52ff6f9a9e2daeb1c36b37bc7e064a7240771b94'];
      if (method === 'eth_chainId') return '0xc4';
      if (method === 'wallet_switchEthereumChain') return null;
      if (method === 'eth_sendTransaction') window.__sends.push(params[0]);
      const r = await fetch(rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
      const j = await r.json(); if (j.error) throw Object.assign(new Error(j.error.message), { code: j.error.code }); return j.result;
    } };
  }, cfg.rpcs[0], process.argv.includes('--no-wallet'));
  await page.goto(base); await wait('Must this organisation register');
  const originalHome = await text();
  await language('zh-CN'); await wait('法律问题，预先穷尽每一种情况。');
  // owner decision 2026-11-29: the draft label is off the index cards; the rule, result, payment, cases and record pages keep it
  assert.ok(!(await text()).includes(LABEL));
  assert.ok((await text()).includes('未经律师认证')); await capture('home');
  await language('en'); assert.equal(await text(), originalHome, 'English round trip restores original copy');
  await language('zh-CN'); await page.reload(); await wait('法律问题，预先穷尽每一种情况。');
  assert.equal(await page.$eval('#language', (e) => e.value), 'zh-CN');
  pass('language choice persists and restores original English exactly');
  // Same-origin new tabs inherit the saved choice. The document served to the model remains original.
  const other = await browser.newPage(); await other.goto(base);
  await other.waitForFunction(() => document.documentElement.lang === 'zh-CN'); await other.close();
  const ruleHash = await page.$eval('.rule-card h2 a', (e) => e.getAttribute('href'));
  await page.click('.rule-card h2 a');
  if (process.argv.includes('--tamper') || process.argv.includes('--drop-draft-label')) {
    await wait('未通过公开核查'); assert.ok((await text()).includes(LABEL));
    assert.equal(await page.$('button.answer'), null); assert.equal(await page.$('.payment'), null);
    pass('Chinese UI refuses tampered signed content and retains canonical chain label');
  } else {
    await page.waitForSelector('.question-text');
    await page.evaluate(() => { window.__question = document.querySelector('.question-text'); });
    await language('en'); const first = await page.$eval('.question-text', (e) => e.innerText);
    await language('zh-CN');
    assert.equal(await page.evaluate(() => window.__question === document.querySelector('.question-text')), true);
    assert.notEqual(await page.$eval('.question-text', (e) => e.innerText), first);
    await page.click('button.answer');
    await page.waitForSelector('.question-text');
    await language('en'); const questionAfterAnswer = await page.$eval('.question-text', (e) => e.innerText);
    assert.notEqual(questionAfterAnswer, first);
    await language('zh-CN'); await language('en');
    assert.equal(await page.$eval('.question-text', (e) => e.innerText), questionAfterAnswer);
    await language('zh-CN'); await capture('question');
    pass('switching languages retains the current question and earlier answers');
    for (let i = 0; i < 15 && await page.$('button.answer'); i++) await page.click('button.answer');
    await wait('已获 X Layer 核查电路确认');
    assert.ok((await text()).includes('此结果的记录不属于律师认证证书')); await capture('result');
    await click('获取记录'); await page.type('#ref', 'Rules: Yes / 案件 123');
    assert.ok((await text()).includes('0.01 OKB（总价）')); await capture('payment');
    await click('自行核查此规则'); await click('验证此规则');
    await page.waitForFunction(() => { const e = document.querySelector('.verify-grid'); return e && +e.getAttribute('aria-valuenow') > 0 && +e.getAttribute('aria-valuenow') < +e.getAttribute('aria-valuemax'); });
    const count = await page.$eval('.verify-grid', (e) => e.getAttribute('aria-valuenow'));
    await language('en'); await language('zh-CN');
    assert.ok(+await page.$eval('.verify-grid', (e) => e.getAttribute('aria-valuenow')) >= +count);
    await wait('核查通过。');
    assert.equal(await page.$eval('.verify-grid', (e) => e.getAttribute('aria-valuenow') === e.getAttribute('aria-valuemax')), true);
    await capture('verification'); await click('返回您的结果');
    assert.equal(await page.$eval('#ref', (e) => e.value), 'Rules: Yes / 案件 123');
    assert.equal(await page.$eval('.payment', (e) => e.hidden), false);
    await language('en'); assert.ok((await text()).includes('0.01 OKB, all in')); await language('zh-CN');
    pass('async verification and detached result preserve progress, payment visibility and reference input');
    if (process.argv.includes('--no-wallet')) {
      await click('支付 0.01 OKB'); await wait('此浏览器未检测到钱包');
      assert.equal(await page.evaluate(() => window.__sends.length), 0);
      pass('Chinese free check works without a wallet; payment explains missing wallet');
    } else {
      const r = await new Chain({ ...cfg, docsBase: base + 'docs' }).loadRule(ruleHash.split('/').at(-1));
      const w = [...r.doc.wordings].sort((a, b) => a.id.localeCompare(b.id))[0];
      const order = w.questions.map((q) => r.doc.facts.findIndex((f) => f.id === q.fact));
      const answers = r.doc.facts.map(() => undefined);
      for (let i = 0; i < 20; i++) { const f = r.q.next(answers, order); if (f === null) break; const q = w.questions.find((q) => q.fact === r.doc.facts[f].id); answers[f] = r.doc.facts[f].values.findIndex((v) => v.id === q.answers[0].value); }
      const fin = r.q.finish(answers);
      await click('支付 0.01 OKB'); await wait('记录已签发。');
      assert.ok((await text()).includes('Rules: Yes / 案件 123'), 'issuer reference is never translated');
      const [sent] = await page.evaluate(() => window.__sends);
      const { functionName, args } = decodeFunctionData({ abi: deskAbi, data: sent.data });
      assert.equal(functionName, 'issue');
      assert.equal(sent.to.toLowerCase(), cfg.desk.toLowerCase());
      assert.equal(BigInt(sent.value), r.chain.price);
      assert.equal(args[0].toLowerCase(), r.chain.ruleId.toLowerCase());
      assert.equal(Number(args[1]), fin.input); assert.equal(Number(args[2]), fin.askedMask); assert.equal(Number(args[3]), 0);
      assert.equal(args[5], r.chain.price);
      pass('Chinese payment keeps original rule, input, mask, wording index and live fee');
      await page.evaluate(() => [...document.querySelectorAll('a')].find((e) => e.innerText.startsWith('打开记录')).click());
      await wait('刚刚重新核查'); assert.ok((await text()).includes(LABEL));
      assert.ok((await text()).includes('未经律师认证')); assert.ok((await text()).includes('草案规则，未经律师审阅')); await capture('record');
      await page.emulateMediaType('print');
      for (const s of ['.draft-label [data-signed-original]', '.draft-translation', '.translation-note', '#banner']) {
        assert.equal(await page.$eval(s, (e) => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0), true, `print shows ${s}`);
      }
      if (process.argv.includes('--screenshots')) await page.pdf({ path: '/private/tmp/cada-caso-zh/record.pdf', preferCSSPageSize: true, printBackground: true });
      await page.emulateMediaType('screen');
      await language('en'); assert.ok((await text()).includes('Record #')); await language('zh-CN');
      pass('issued Chinese record rechecks; print retains canonical draft label and unsigned translation notice');
    }
    await page.goto(base + ruleHash.replace('/rule/', '/cases/')); await wait('所有 512 种可能输入的结果均一致');
    assert.ok((await text()).includes('按应用顺序排列的规则行')); assert.ok((await text()).includes('所述依据：'));
    await capture('every-case');
    await language('en'); assert.ok((await text()).includes('Q1. Processes personal data with a Nigerian connection: “No”')); await language('zh-CN');
    assert.ok((await text()).includes('Q1. 处理与尼日利亚有关联的个人数据: “否”'));
    await page.goto(base + '#/mine'); await wait('我的记录与收益');
    if (!process.argv.includes('--no-wallet')) { await click('连接钱包'); await wait('您签发的证书与记录'); }
    await capture('my-records');
    if (!process.argv.includes('--no-wallet')) {
      await page.evaluate(() => { window.__acct = '0x72882b26f801f747d38dd763c1065e69c0b3a319'; });
      await page.goto(base + '#/mine'); await click('连接钱包'); await wait('尚未提取的收益');
      const before = await page.evaluate(() => window.__sends.length);
      await page.$eval('input[aria-label="价格（OKB）"]', (e) => { e.value = '0.0001'; });
      await language('en'); assert.equal(await page.$eval('input[aria-label="Price in OKB"]', (e) => e.value), '0.0001');
      await language('zh-CN'); await click('设置价格'); await wait('最低价格为 0.001 OKB');
      await page.$eval('.card details', (e) => { e.open = true; });
      await click('标记此规则已被替代'); await wait('请勾选确认框');
      assert.equal(await page.evaluate(() => window.__sends.length), before);
      await capture('owner'); pass('Chinese owner controls preserve entered price and reject unconfirmed actions before signing');
    }
  }
  assert.deepEqual(errors, []); pass('no browser runtime errors');
} finally { await browser.close(); srv.close(); }
