// Add the authored catalog to an existing, explicitly identified LOCAL test fixture. Never uses .env or real keys.
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createPublicClient, createWalletClient, http, parseAbi, keccak256, toBytes, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { registryAbi, deskAbi } from '../web/src/abi.ts';

const cfg = JSON.parse(readFileSync('web/dist/config.json', 'utf8'));
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(cfg.rpcs?.[0]) || !cfg.working) throw new Error('REFUSED: a labelled localhost fixture is required');
const rpc = cfg.rpcs[0], client = createPublicClient({ transport: http(rpc) });
if (!/anvil|hardhat/i.test(await client.request({ method: 'web3_clientVersion' } as any)) || await client.getChainId() !== 196) throw new Error('REFUSED: not a local X Layer test fork');
const publisherKey = keccak256(toBytes('rule-certificates web publisher'));
const publisher = privateKeyToAccount(publisherKey);
const identity = await client.readContract({ address: cfg.registry, abi: registryAbi, functionName: 'identityOf', args: [publisher.address] });
if (identity.kind !== 1 || identity.name !== 'Test Publisher (fork only)' || !await client.readContract({ address: cfg.registry, abi: registryAbi, functionName: 'isApproved', args: [publisher.address] })) throw new Error('REFUSED: expected throwaway test publisher is not approved');
const owner = '0x72882b26f801f747d38dd763c1065e69c0b3a319' as const;
const count = Number(await client.readContract({ address: cfg.registry, abi: registryAbi, functionName: 'ruleCount' }));
if (count < 2) throw new Error('REFUSED: baseline fixture missing');
const ids = await Promise.all(Array.from({ length: count }, (_, i) => client.readContract({ address: cfg.registry, abi: registryAbi, functionName: 'ruleIdAt', args: [BigInt(i)] })));
const registered = await Promise.all(ids.map((id) => client.readContract({ address: cfg.registry, abi: registryAbi, functionName: 'getRule', args: [id] })));
const processor = registered[0]!.processor;
if ((await client.readContract({ address: cfg.registry, abi: registryAbi, functionName: 'circuitOwner', args: [ids[0]!] })).toLowerCase() !== owner) throw new Error('REFUSED: fixture circuit owner differs');
const chain = { id: 196, name: 'X Layer LOCAL DEMO ONLY', nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 }, rpcUrls: { default: { http: [rpc] } } };
const wallet = createWalletClient({ account: owner, chain, transport: http(rpc) });
const send = async (address: Hex, abi: any, functionName: string, args: any[], value = 0n) => {
  const hash = await wallet.writeContract({ address, abi, functionName, args, value, gas: 12_000_000n, gasPrice: 20_000_000n } as any);
  const receipt = await client.waitForTransactionReceipt({ hash });
  if (receipt.status !== 'success') throw new Error('Local demo transaction failed: ' + functionName);
  return receipt;
};
const factoryAbi = parseAbi(['function transistors() view returns (address)', 'function TAPEOUT_FEE() view returns (uint256)', 'function tapeout(bytes,uint32,uint32)', 'event TapedOut(uint256 indexed id,address indexed owner,uint32 nIn,uint32 nOut)']);
const transistorAbi = parseAbi(['function mint(uint256,uint256)', 'function mintPrice() view returns (uint256)', 'function bem() view returns (address)']);
const transistors = await client.readContract({ address: processor, abi: factoryAbi, functionName: 'transistors' });
if (await client.readContract({ address: transistors, abi: transistorAbi, functionName: 'mintPrice' }) !== 0n) throw new Error('REFUSED: expected zero-price baseline test fixture');
const fee = await client.readContract({ address: processor, abi: factoryAbi, functionName: 'TAPEOUT_FEE' });
const minPrice = await client.readContract({ address: cfg.desk, abi: deskAbi, functionName: 'minPrice' });
const batch = JSON.parse(readFileSync('build/ng-common-2026/batch.json', 'utf8'));
if (batch.count !== 20 || batch.published || batch.lawyerReviewed) throw new Error('Expected 20 compiled, unreviewed drafts');
const results: object[] = [];
mkdirSync('web/dist/docs', { recursive: true });
for (const row of batch.rules) {
  const dir = 'build/ng-common-2026/' + row.id;
  const m = JSON.parse(readFileSync(dir + '/compiled.json', 'utf8'));
  const doc = JSON.parse(readFileSync(dir + '/certified-document.json', 'utf8'));
  let ruleId = ids[registered.findIndex((r) => r.ruleHash.toLowerCase() === row.ruleHash.toLowerCase())];
  if (!ruleId) {
    await send(transistors, transistorAbi, 'mint', [0n, BigInt(m.stats.gates)]);
    const receipt = await send(processor, factoryAbi, 'tapeout', [m.netlist, m.nIn, m.nOut], fee);
    const topic = keccak256(toBytes('TapedOut(uint256,address,uint32,uint32)'));
    const event = receipt.logs.find((l) => l.address.toLowerCase() === processor.toLowerCase() && l.topics[0] === topic);
    if (!event?.topics[1]) throw new Error('No receipt-derived circuit ID');
    const circuitId = BigInt(event.topics[1]);
    const effectiveDate = BigInt((await client.getBlock()).timestamp);
    const signed = spawnSync('node', ['engine/signoff-cli.ts', 'sign', '--compiled', dir + '/compiled.json', '--doc', dir + '/certified-document.json', '--circuit', String(circuitId), '--processor', processor, '--registry', cfg.registry, '--rpc', rpc, '--effective', String(effectiveDate), '--as', 'publisher', '--publish-draft', '--', '--private-key', publisherKey], { input: 'SIGN\n', encoding: 'utf8' });
    if (signed.status !== 0) throw new Error('Draft public verification/signing failed: ' + row.id + '\n' + signed.stderr);
    const signature = signed.stdout.match(/^signature (0x[0-9a-f]+)$/mi)?.[1];
    const gasCap = Number(signed.stdout.match(/^registerRule gasCap (\d+)$/m)?.[1]);
    if (!signature || !gasCap) throw new Error('Missing checked signature');
    const tuple = { processor, circuitId, ruleHash: m.ruleHash, jurisdiction: m.jurisdictionHash, effectiveDate, outcomeBits: m.outcomeBits, factWidths: m.factWidths, draft: doc.draft, draftLabel: doc.draftLabel };
    await send(cfg.registry, parseAbi(['struct Signoff {address processor;uint256 circuitId;bytes32 ruleHash;bytes32 jurisdiction;uint64 effectiveDate;uint8 outcomeBits;bytes factWidths;bool draft;string draftLabel;}', 'function registerRule(Signoff,address,bytes,uint32)']), 'registerRule', [tuple, publisher.address, signature, gasCap]);
    ruleId = await client.readContract({ address: cfg.registry, abi: registryAbi, functionName: 'ruleIdAt', args: [BigInt(count + results.filter((r: any) => r.created).length)] });
    await send(cfg.desk, deskAbi, 'setPrice', [ruleId, minPrice]);
    results.push({ id: row.id, ruleId, hash: row.ruleHash, created: true });
  } else results.push({ id: row.id, ruleId, hash: row.ruleHash, created: false });
  copyFileSync(dir + '/certified-document.json', 'web/dist/docs/' + m.ruleHash.toLowerCase() + '.json');
  console.log('LOCAL DEMO READY: ' + row.id);
}
writeFileSync('build/ng-common-2026/demo-rules.json', JSON.stringify({ localForkOnly: true, publishedToMainnet: false, rules: results }, null, 2) + '\n');
console.log('All 20 Nigerian drafts are registered on the current localhost demo. Refresh http://localhost:8080/.');
