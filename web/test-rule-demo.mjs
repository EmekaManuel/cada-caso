// Check the same localhost URL the user browses, including pagination and both display languages.
import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const base='http://localhost:8080/';
const cfg=await (await fetch(base+'config.json')).json();
assert.equal(cfg.rpcs[0],'http://127.0.0.1:8590');
const batch=JSON.parse(readFileSync('build/ng-common-2026/batch.json','utf8'));
const translations=JSON.parse(readFileSync('rules/drafts/ng-common-2026/translations.json','utf8'));
const browser=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
const page=await browser.newPage(); const errors=[];
page.on('pageerror',error=>errors.push(String(error)));
try {
  await page.goto(base);
  await page.waitForFunction(()=>document.querySelectorAll('.rule-card').length===20,{timeout:90000});
  let text=await page.$eval('#app',element=>element.innerText);
  for(const rule of batch.rules) assert.ok(text.includes(rule.title),'new draft visible: '+rule.id);
  assert.equal(await page.$$eval('.rule-card .draft-label',elements=>elements.length),20);
  await page.evaluate(()=>[...document.querySelectorAll('button')].find(button=>button.innerText==='Show more (2 left)').click());
  await page.waitForFunction(()=>document.querySelectorAll('.rule-card').length===22);
  await page.select('#language','zh-CN');
  text=await page.$eval('#app',element=>element.innerText);
  for(const rule of batch.rules) assert.ok(text.includes(translations[rule.title]),'Chinese draft visible: '+rule.id);
  for(const width of [390,1440]) {
    await page.setViewport({width,height:900});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  assert.deepEqual(errors,[]);
  console.log('PASS localhost:8080 shows all 20 new drafts, expands to22 total, and fits English/Chinese phone and desktop views');
} finally { await browser.close(); }
