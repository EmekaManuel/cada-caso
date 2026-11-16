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
  for(const [type,count] of [['Consumer protection',7],['Employment',7],['Company formation',2],['Data protection',5],['Library policy (demo)',1]]) {
    await page.select('#rule-type',type);
    assert.equal(await page.$$eval('.rule-card',cards=>cards.length),count,'whole-catalog type count: '+type);
    assert.ok(await page.$$eval('.rule-card',(cards,type)=>cards.every(card=>card.dataset.ruleType===type),type));
    assert.equal(await page.$eval('.rule-filters [role="status"]',element=>element.innerText),`Showing ${count} of ${count} rules`);
  }
  await page.select('#rule-type','Data protection');
  assert.ok((await page.$eval('#app',element=>element.innerText)).includes('Must this organisation register with the Nigeria Data Protection Commission'),'filter includes an older rule beyond the first page');
  await page.click('.rule-card h2 a');
  await page.waitForSelector('.question-text',{timeout:90000});
  await page.evaluate(()=>location.hash='#/');
  await page.waitForSelector('#rule-type',{timeout:90000});
  assert.equal(await page.$eval('#rule-type',element=>element.value),'Data protection','filter survives a return from a rule');
  assert.equal(await page.$$eval('.rule-card',cards=>cards.length),5);
  await page.select('#language','zh-CN');
  assert.equal(await page.$eval('#rule-type',element=>element.value),'Data protection');
  assert.equal(await page.$eval('#rule-type option:checked',element=>element.textContent),'数据保护 (5)');
  assert.equal(await page.$eval('.rule-filters [role="status"]',element=>element.innerText),'显示 5 / 5 条规则');
  await page.select('#rule-type','Consumer protection');
  text=await page.$eval('#app',element=>element.innerText);
  for(const rule of batch.rules.filter(rule=>rule.id.startsWith('consumer-'))) assert.ok(text.includes(translations[rule.title]),'detached cards use the selected language');
  await page.select('#rule-type','');
  assert.equal(await page.$$eval('.rule-card',cards=>cards.length),20,'clearing the filter resets pagination');
  await page.evaluate(()=>[...document.querySelectorAll('button')].find(button=>button.innerText==='显示更多（剩余 2 条）').click());
  await page.waitForFunction(()=>document.querySelectorAll('.rule-card').length===22);
  text=await page.$eval('#app',element=>element.innerText);
  for(const rule of batch.rules) assert.ok(text.includes(translations[rule.title]),'Chinese draft visible: '+rule.id);
  for(const width of [390,1440]) {
    await page.setViewport({width,height:900});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  assert.deepEqual(errors,[]);
  console.log('PASS whole-catalog type filters, older matches, navigation/language retention, clearing/pagination and English/Chinese phone/desktop layout');
} finally { await browser.close(); }
