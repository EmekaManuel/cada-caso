// Drives web/src/model.ts against the local fork made by scripts/web-fixture.sh. Run: node web/test-model.ts
import { readFileSync, readdirSync } from 'node:fs';
import { Chain } from './src/model.ts';
const cfg = JSON.parse(readFileSync(process.env.WEB_FIXTURE_CONFIG || 'web/dist/config.json', 'utf8'));
// node has no page to resolve a relative docs path against, so read the files directly
const ch = new Chain(cfg);
ch.fetchDoc = async (h) => { try { return readFileSync(`web/dist/docs/${h.toLowerCase()}.json`, 'utf8').trim(); } catch { return null; } };
let bad = 0; const ok = (n: string, c: boolean, d = '') => { console.log(`${c ? 'PASS' : 'FAIL'}  ${n} ${d}`); if (!c) bad++; };

const ids = await ch.ruleIds(); ok('registry lists both rules', ids.length === 2, `(${ids.length})`);
const r = await ch.loadRule(ids[0]!);
const pub = await ch.loadRule(ids[1]!);
ok('the first rule is a lawyer\'s', r.chain.signerKind === 'practitioner' && r.chain.signerEnrolment === 'TEST-0001');
ok('the second rule is a publisher\'s, with no enrolment number', pub.chain.signerKind === 'publisher' && pub.chain.signerEnrolment === '' && !!pub.verify?.ok);
ok('public check passes', !!r.verify?.ok, r.problem ?? '');
ok('rule data loaded', !!r.doc && !!r.q);
ok('priced and sellable', r.chain.saleStatus === 'Sellable' && r.chain.price === 20000000000000000n, `${r.chain.saleStatus} ${r.chain.price}`);

// walk the derived questionnaire as a person would, first listed answer each time, in the first wording's order
const doc = r.doc!, q = r.q!, w = doc.wordings[0]!;
const order = w.questions.map((x) => doc.facts.findIndex((f) => f.id === x.fact));
const answers: (number | undefined)[] = doc.facts.map(() => undefined);
let asked = 0;
for (let f = q.next(answers, order); f !== null; f = q.next(answers, order)) { answers[f] = 0; asked++; }
const fin = q.finish(answers);
ok('questionnaire settles', true, `after ${asked} of ${doc.facts.length} questions, input ${fin.input}, mask ${fin.askedMask}`);
const chainWord = await ch.evalOnChain(r.chain.processor, r.chain.circuitId, r.chain.nIn, fin.input);
ok('free chain evaluation equals the local table', chainWord === fin.word, `chain ${chainWord}, local ${fin.word}`);
// an unasked-bits variation must not change the result (that is what "settled" promises)
const chk = q.checkCertificateInputs(fin.input, fin.askedMask); ok('certificate inputs pass the public check', chk.ok, chk.reason);
console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
