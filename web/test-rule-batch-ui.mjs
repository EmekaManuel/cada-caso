// Actual built app, with all 20 draft rules registered on the local test fork.
import puppeteer from 'puppeteer-core';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { serveBuild } from './test-server.mjs';
const dist = new URL('./dist/', import.meta.url).pathname;
const cfg = JSON.parse(readFileSync(dist + 'config.json', 'utf8'));
assert.match(cfg.rpcs[0], /^http:\/\/127\.0\.0\.1:\d+$/);
const batch = JSON.parse(readFileSync('build/ng-common-2026/batch.json', 'utf8'));
const proof = JSON.parse(readFileSync('build/ng-common-2026/fork-proof.json', 'utf8'));
const server = await serveBuild(dist);
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage(); const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const base = `http://127.0.0.1:${server.address().port}/`;
const wait = (text) => page.waitForFunction((text) => document.getElementById('app').innerText.includes(text), { timeout: 90000 }, text);
try {
  await page.goto(base); await page.waitForFunction(() => document.querySelectorAll('.rule-card').length === 20, { timeout: 90000 });
  const index = await page.$eval('#app', (e) => e.innerText);
  for (const rule of batch.rules) assert.ok(index.includes(rule.title), 'new draft listed: ' + rule.id);
  assert.equal(await page.$$eval('.draft-label [data-signed-original]', (e) => e.length), 20);
  assert.ok(index.includes('Not certified by a lawyer.'));
  await page.select('#language', 'zh-CN'); await wait('法律问题，预先穷尽每一种情况。');
  for (const width of [390, 1440]) {
    await page.setViewport({ width, height: 900 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Chinese batch index fits viewport');
  }
  const translations = JSON.parse(readFileSync('rules/drafts/ng-common-2026/translations.json', 'utf8'));
  const chineseIndex = await page.$eval('#app', (e) => e.innerText);
  for (const rule of batch.rules) assert.ok(chineseIndex.includes(translations[rule.title]), 'Chinese title: ' + rule.id);
  for (const sample of [proof.rules[0], proof.rules.at(-1)]) {
    const doc = JSON.parse(readFileSync(`build/ng-common-2026/${sample.id}/certified-document.json`, 'utf8'));
    const wording = [...doc.wordings].sort((a, b) => a.id.localeCompare(b.id))[0];
    for (const language of ['en', 'zh-CN']) {
      await page.select('#language', language);
      const localized = (s) => language === 'en' ? s : translations[s];
      await page.goto(base + '#/rule/' + sample.ruleId); await page.waitForSelector('.question-text', { timeout: 90000 });
      const ruleText = await page.$eval('#app', (e) => e.innerText);
      assert.ok(ruleText.includes(localized(doc.description)), 'limited scope displayed: ' + language);
      assert.ok(ruleText.includes(localized(wording.intro)), 'questionnaire introduction displayed: ' + language);
      await page.click('.rule-details summary');
      assert.equal(await page.$eval('.rule-details [data-signed-original]', (e) => e.innerText), doc.statusNote);
      if (language === 'zh-CN') assert.ok(await page.$eval('.translation-note', (e) => e.innerText.includes('未经签署')));
      assert.ok(await page.$eval('.draft-label', (e) => e.innerText.includes('Draft rule, not reviewed by a lawyer. Do not rely on it.')));
      for (let i = 0; i < doc.facts.length; i++) {
        if (await page.$('.result')) break;
        await page.click('button.answer');
      }
      await page.waitForSelector('.result');
      const resultText = await page.$eval('.result', (e) => e.innerText);
      assert.ok(doc.outcomes.some((o) => o.summary && resultText.includes(localized(o.summary))), 'result communicates its limited claim');
      await page.goto(base + '#/cert/' + sample.recordId); await wait(language === 'en' ? 'Re-checked just now' : '刚刚重新核查');
      const recordText = await page.$eval('.certificate', (e) => e.innerText);
      assert.ok(recordText.includes(language === 'en' ? 'Not certified by a lawyer.' : '未经律师认证'));
      assert.ok(recordText.includes(localized(sample.summary)), 'record preserves outcome summary: ' + language);
      await page.emulateMediaType('print');
      assert.ok(await page.$eval('.certificate .draft-label [data-signed-original]', (e) => getComputedStyle(e).display !== 'none' && e.innerText === 'Draft rule, not reviewed by a lawyer. Do not rely on it.'));
      await page.emulateMediaType('screen');
    }
  }
  assert.deepEqual(errors, []);
  console.log('PASS real frontend lists all 20 publisher drafts in English/Chinese, fits phone/desktop and rechecks sample records');
} finally { await browser.close(); server.close(); }
