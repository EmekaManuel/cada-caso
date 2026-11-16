// Recheck each fork-published draft against the chain and issue/recheck one throwaway record. No real wallet.
import { readFileSync, writeFileSync } from 'node:fs';
import { createWalletClient, http, type Hex } from 'viem';
import { Chain, outcomeSummary } from '../web/src/model.ts';
import { deskAbi } from '../web/src/abi.ts';
const cfg = JSON.parse(readFileSync('web/dist/config.json', 'utf8'));
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(cfg.rpcs[0])) throw new Error('REFUSED: localhost only');
const chain = new Chain(cfg);
const client = await chain.rpc('web3_clientVersion', []);
if (!/anvil|hardhat/i.test(client) || Number(await chain.rpc('eth_chainId', [])) !== 196) throw new Error('REFUSED: wrong fork client');
chain.fetchDoc = async (hash) => readFileSync('web/dist/docs/' + hash.toLowerCase() + '.json', 'utf8').trim();
const rows = readFileSync('build/ng-common-2026/fork-rules.jsonl', 'utf8').trim().split('\n').map((s) => JSON.parse(s));
if (rows.length !== 20) throw new Error('Expected exactly 20 newly published test rules');
const account = '0x52ff6f9a9e2daeb1c36b37bc7e064a7240771b94';
const wallet = createWalletClient({ account, chain: { id: 196, name: 'X Layer LOCAL TEST FORK', nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 }, rpcUrls: { default: { http: cfg.rpcs } } }, transport: http(cfg.rpcs[0]) });
const report: Record<string, unknown>[] = [];
for (const row of rows) {
  const r = await chain.loadRule(row.ruleId);
  if (!r.verify?.ok || !r.doc || !r.q || !r.layout || !r.chain.draft || r.chain.signerKind !== 'publisher') throw new Error('Unverified or incorrectly labelled draft: ' + row.id);
  const doc = r.doc, layout = r.layout, q = r.q;
  // Choose a substantive outcome rather than an out-of-scope/review result, then follow the derived questionnaire.
  let candidate = -1;
  for (let input = 0; input < q.words.length; input++) {
    if (!layout.facts.every((f) => ((input >>> f.offset) & ((1 << f.bits) - 1)) < f.n)) continue;
    const outcome = doc.outcomes[q.words[input]! & ((1 << layout.outcomeBits) - 1)];
    if (outcome && !/outside|scope|review|uncertain|unknown/i.test(outcome.id)) { candidate = input; break; }
  }
  if (candidate < 0) throw new Error('No substantive example for ' + row.id);
  const wording = [...doc.wordings].sort((a, b) => a.id.localeCompare(b.id))[0]!;
  const order = wording.questions.map((question) => doc.facts.findIndex((f) => f.id === question.fact));
  const answers: (number | undefined)[] = doc.facts.map(() => undefined);
  for (let f = q.next(answers, order); f !== null; f = q.next(answers, order)) {
    const field = layout.facts[f]!; answers[f] = (candidate >>> field.offset) & ((1 << field.bits) - 1);
  }
  const fin = q.finish(answers);
  const hash = await wallet.writeContract({ address: cfg.desk, abi: deskAbi, functionName: 'issue',
    args: [row.ruleId as Hex, fin.input, fin.askedMask, 0, `0x${'0'.repeat(64)}`, r.chain.price], value: r.chain.price });
  const receipt = await chain.client.waitForTransactionReceipt({ hash });
  if (receipt.status !== 'success') throw new Error('Fork record issue failed: ' + row.id);
  const event = receipt.logs.find((log) => log.address.toLowerCase() === cfg.desk.toLowerCase());
  if (!event?.topics[1]) throw new Error('Missing record receipt');
  const id = BigInt(event.topics[1]), issued = await chain.certificate(id);
  const stored = issued.c;
  if (stored.input !== fin.input || stored.askedMask !== fin.askedMask || !issued.draft || issued.signerKind !== 'publisher' || !q.checkCertificateInputs(stored.input, stored.askedMask).ok || await chain.evalOnChain(r.chain.processor, r.chain.circuitId, r.chain.nIn, stored.input) !== stored.result) throw new Error('Record did not recheck: ' + row.id);
  report.push({ id: row.id, ruleId: row.ruleId, recordId: id.toString(), input: fin.input, askedMask: fin.askedMask, label: issued.draftLabel,
    summary: outcomeSummary(doc, 0, stored.result & ((1 << layout.outcomeBits) - 1)), verified: true });
  console.log('PASS fork signature, public verification, record issue and recheck: ' + row.id);
}
writeFileSync('build/ng-common-2026/fork-proof.json', JSON.stringify({ localForkOnly: true, publishedToMainnet: false, rules: report }, null, 2) + '\n');
