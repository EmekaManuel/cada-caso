// LOCAL PREVIEW ONLY. On an anvil fork of live X Layer, publish the reviewed rules the way mainnet will:
// mint transistors, tape out, sign as publisher "Cada Caso", register, price, and supersede each draft.
// Real accounts are impersonated on the fork; a throwaway key signs. Never uses .env, keystores or mainnet.
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createPublicClient, createWalletClient, http, parseAbi, keccak256, toBytes, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { registryAbi, deskAbi } from '../web/src/abi.ts';

const rpc = process.env.PREVIEW_RPC ?? 'http://127.0.0.1:8595';
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(rpc)) throw new Error('REFUSED: preview runs only against a localhost fork');
const client = createPublicClient({ transport: http(rpc) });
if (!/anvil/i.test(await client.request({ method: 'web3_clientVersion' } as any)) || await client.getChainId() !== 196) throw new Error('REFUSED: not a local anvil fork of X Layer');

const REG = '0xd71cA1837e7323aa6FD9E01dC95Ff53e5AfAf49a' as Hex, DESK = '0x17D81E1c6c6024FdbB16e362D6fbc3592a59FCA3' as Hex;
const PROC = '0x804f00c9fdecbf32c38a73d6b304617d292dce0f' as Hex, BEM = '0x60e62Efa9405d6873C5deaBD4E6CC91c25363952' as Hex;
const ADMIN = '0x79302eB82D38AB4c2DeDec68C6A584D1f90ed0c6' as Hex, DEP = '0xefC401011f9F52aBea61540D887411E497F394DF' as Hex;
const chain = { id: 196, name: 'X Layer LOCAL PREVIEW', nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 }, rpcUrls: { default: { http: [rpc] } } };
for (const a of [ADMIN, DEP]) {
  await client.request({ method: 'anvil_impersonateAccount', params: [a] } as any);
  await client.request({ method: 'anvil_setBalance', params: [a, '0x8AC7230489E80000'] } as any); // 10 OKB, fork only
}
const as = (account: Hex) => createWalletClient({ account, chain, transport: http(rpc) });
const send = async (from: Hex, address: Hex, abi: any, functionName: string, args: any[], value = 0n) => {
  const hash = await as(from).writeContract({ address, abi, functionName, args, value, gas: 15_000_000n } as any);
  const receipt = await client.waitForTransactionReceipt({ hash });
  if (receipt.status !== 'success') throw new Error('Preview transaction failed: ' + functionName);
  return receipt;
};

// A throwaway signer approved on the fork under the real publisher name, so pages read exactly as they will.
const key = keccak256(toBytes('cada-caso local preview publisher'));
const signer = privateKeyToAccount(key);
if (!await client.readContract({ address: REG, abi: registryAbi, functionName: 'isApproved', args: [signer.address] }))
  await send(ADMIN, REG, parseAbi(['function approveSigner(address,uint8,string,string,string)']), 'approveSigner', [signer.address, 1, 'Cada Caso', '', '']);

const procAbi = parseAbi(['function transistors() view returns (address)', 'function TAPEOUT_FEE() view returns (uint256)', 'function tapeout(bytes,uint32,uint32)']);
const trAbi = parseAbi(['function mint(uint256,uint256)', 'function mintPrice() view returns (uint256)', 'function withdraw()']);
const erc20 = parseAbi(['function approve(address,uint256) returns (bool)', 'function balanceOf(address) view returns (uint256)']);
const transistors = await client.readContract({ address: PROC, abi: procAbi, functionName: 'transistors' });
const fee = await client.readContract({ address: PROC, abi: procAbi, functionName: 'TAPEOUT_FEE' });
const minPrice = await client.readContract({ address: DESK, abi: deskAbi, functionName: 'minPrice' });
await send(DEP, BEM, erc20, 'approve', [transistors, 10n ** 12n]);

// Live drafts by rule id, read from the registry and their published documents.
const count = Number(await client.readContract({ address: REG, abi: registryAbi, functionName: 'ruleCount' }));
const drafts = new Map<string, Hex>();
for (let i = 0; i < count; i++) {
  const rid = await client.readContract({ address: REG, abi: registryAbi, functionName: 'ruleIdAt', args: [BigInt(i)] });
  const r = await client.readContract({ address: REG, abi: registryAbi, functionName: 'getRule', args: [rid] });
  try { const d = JSON.parse(readFileSync('web/dist/docs/' + r.ruleHash.toLowerCase() + '.json', 'utf8')); if (r.draft && r.supersededEffective === 0n) drafts.set(d.id, rid); } catch {}
}

const out = 'build/preview-reviewed'; rmSync(out, { recursive: true, force: true });
const batch = JSON.parse(readFileSync('build/reviewed-ng-2026-11/batch.json', 'utf8'));
const topic = keccak256(toBytes('TapedOut(uint256,address,uint32,uint32)'));
const bemStart = await client.readContract({ address: BEM, abi: erc20, functionName: 'balanceOf', args: [DEP] });
const docs: string[] = [];
for (const row of batch.rules) {
  const dir = 'build/reviewed-ng-2026-11/' + row.id;
  const m = JSON.parse(readFileSync(dir + '/compiled.json', 'utf8')), doc = JSON.parse(readFileSync(dir + '/certified-document.json', 'utf8'));
  await send(DEP, transistors, trAbi, 'mint', [0n, BigInt(m.stats.gates)]);
  const receipt = await send(DEP, PROC, procAbi, 'tapeout', [m.netlist, m.nIn, m.nOut], fee);
  const ev = receipt.logs.find((l) => l.address.toLowerCase() === PROC.toLowerCase() && l.topics[0] === topic);
  if (!ev?.topics[1]) throw new Error('No receipt-derived circuit ID');
  const circuitId = BigInt(ev.topics[1]);
  await send(DEP, transistors, trAbi, 'withdraw', []);
  const effectiveDate = BigInt((await client.getBlock()).timestamp);
  const signed = spawnSync('node', ['engine/signoff-cli.ts', 'sign', '--compiled', dir + '/compiled.json', '--doc', dir + '/certified-document.json', '--circuit', String(circuitId), '--processor', PROC, '--registry', REG, '--rpc', rpc, '--effective', String(effectiveDate), '--as', 'publisher', '--', '--private-key', key], { input: 'SIGN\n', encoding: 'utf8' });
  if (signed.status !== 0) throw new Error('Signing failed: ' + row.id + '\n' + signed.stderr + signed.stdout);
  const signature = signed.stdout.match(/^signature (0x[0-9a-f]+)$/mi)?.[1];
  const gasCap = Number(signed.stdout.match(/^registerRule gasCap (\d+)$/m)?.[1]);
  if (!signature || !gasCap) throw new Error('Missing checked signature: ' + row.id);
  const tuple = { processor: PROC, circuitId, ruleHash: m.ruleHash, jurisdiction: m.jurisdictionHash, effectiveDate, outcomeBits: m.outcomeBits, factWidths: m.factWidths, draft: false, draftLabel: '' };
  await send(DEP, REG, parseAbi(['struct Signoff {address processor;uint256 circuitId;bytes32 ruleHash;bytes32 jurisdiction;uint64 effectiveDate;uint8 outcomeBits;bytes factWidths;bool draft;string draftLabel;}', 'function registerRule(Signoff,address,bytes,uint32)']), 'registerRule', [tuple, signer.address, signature, gasCap]);
  const ruleId = await client.readContract({ address: REG, abi: parseAbi(['function ruleIdOf(address,uint256) pure returns (bytes32)']), functionName: 'ruleIdOf', args: [PROC, circuitId] });
  await send(DEP, DESK, deskAbi, 'setPrice', [ruleId, minPrice]);
  const old = drafts.get(row.id);
  if (old) await send(DEP, REG, registryAbi, 'supersede', [old, effectiveDate, ruleId]);
  docs.push(dir + '/certified-document.json:' + m.ruleHash.toLowerCase());
  console.log(`PREVIEW READY  ${row.id}  circuit #${circuitId}${old ? '  (draft marked replaced)' : '  (no draft found to replace)'}`);
}
const bemEnd = await client.readContract({ address: BEM, abi: erc20, functionName: 'balanceOf', args: [DEP] });
console.log(`BEM spent by the deployer on the fork: ${(Number(bemStart - bemEnd) / 1e8).toFixed(4)} BEM`);

// A separate copy of the site, pointed at the fork. web/dist (the mainnet build) is not modified.
mkdirSync(out, { recursive: true }); cpSync('web/dist', out + '/site', { recursive: true });
for (const d of docs) { const [src, hash] = d.split(':'); cpSync(src, `${out}/site/docs/${hash}.json`); }
const cfg = JSON.parse(readFileSync('web/dist/config.json', 'utf8'));
writeFileSync(out + '/site/config.json', JSON.stringify({ ...cfg, rpcs: [rpc], working: 'Local preview of the reviewed rules (a fork, not mainnet)' }, null, 2));
console.log(`\nPreview site: ${out}/site`);
