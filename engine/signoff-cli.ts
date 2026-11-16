// The lawyer's signing tool.
//   node engine/signoff-cli.ts verify  --doc <certified-document.json> --processor 0x.. --circuit N --registry 0x.. --rpc URL
//        Public check, no wallet, no trust in us: reads the circuit from the CHAIN and the signed hash from the registry.
//   node engine/signoff-cli.ts prepare --compiled <compiled.json> --doc <certified-document.json> --processor 0x.. --circuit N
//                                      --registry 0x.. --effective <unix seconds> --rpc URL --out typed.json [--test-only]
//        Runs the same check against the chain, measures the gas cap, writes EIP-712 typed data. Refuses otherwise.
//   node engine/signoff-cli.ts sign    (same options) -- <extra args for cast wallet sign, e.g. --account NAME>
//        Prepares, then asks Foundry's `cast` to sign. No signature is produced unless every check passes.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { httpRpc, readNetlist, readCircuitInfo, estimateEvalGas, readSignedRuleHash } from './src/chain.ts';
import { verifyRule } from './src/verify.ts';
import { buildTypedData, signoffDigest, gasCapFrom, signableOrReason, type Manifest } from './src/signoff.ts';

const [cmd, ...rest] = process.argv.slice(2);
const dd = rest.indexOf('--');
const args = dd >= 0 ? rest.slice(0, dd) : rest, passthrough = dd >= 0 ? rest.slice(dd + 1) : [];
const opt = (k: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const need = (k: string) => { const v = opt(k); if (!v) { console.error(`missing ${k}`); process.exit(2); } return v!; };
const fail = (m: string): never => { console.error(`REFUSED: ${m}`); process.exit(1); };

if (!['verify', 'prepare', 'sign'].includes(cmd ?? '')) { console.error('usage: signoff-cli.ts verify|prepare|sign (see the header of this file)'); process.exit(2); }

const rpcUrl = need('--rpc'), rpc = httpRpc(rpcUrl);
const processor = need('--processor'), circuit = BigInt(need('--circuit')), registry = need('--registry');
const certifiedJson = readFileSync(need('--doc'), 'utf8').trim();
const chainId = parseInt(await rpc('eth_chainId', []), 16);

// The ruleId is how the registry keys a rule.
const { keccak_256 } = await import('@noble/hashes/sha3');
const enc = (h: string) => Uint8Array.from(h.replace(/^0x/, '').match(/../g)!.map((x) => parseInt(x, 16)));
const w32 = (n: bigint) => { const b = new Uint8Array(32); let x = n; for (let i = 31; i >= 0; i--) { b[i] = Number(x & 255n); x >>= 8n; } return b; };
const pw = new Uint8Array(32); pw.set(enc(processor), 12);
const ruleId = '0x' + Array.from(keccak_256(new Uint8Array([...pw, ...w32(circuit)])), (b) => b.toString(16).padStart(2, '0')).join('');

// 1. everything below is read from the chain, never from a local build
const info = await readCircuitInfo(rpc, processor, circuit).catch((e) => fail(`cannot read the circuit from the chain: ${e.message}`));
const netlist = await readNetlist(rpc, processor, circuit);

if (cmd === 'verify') {
  const signed = await readSignedRuleHash(rpc, registry, ruleId).catch(() => fail('the registry has no sign-off for this circuit'));
  const r = verifyRule({ certifiedJson, netlistHex: netlist, nInChain: info.nIn, nOutChain: info.nOut, signedRuleHash: signed });
  for (const c of r.checks) console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}`);
  console.log(r.ok ? '\nVERIFIED: this circuit, on this chain, computes exactly the certified rule.' : '\nNOT VERIFIED.');
  process.exit(r.ok ? 0 : 1);
}

// prepare / sign
const manifest = JSON.parse(readFileSync(need('--compiled'), 'utf8')) as Manifest & { ruleHash: string };
const testOnly = args.includes('--test-only');
if (testOnly) {
  const client: string = await rpc('web3_clientVersion', []).catch(() => '');
  if (chainId === 196 && !/anvil/i.test(client)) fail('--test-only is not allowed against the real X Layer chain, only against a local fork');
}
const why = signableOrReason(manifest, testOnly); if (why) fail(why);

// 2. the same check the public page runs, against the netlist read back from the chain, with the hash the lawyer is about to sign
const r = verifyRule({ certifiedJson, netlistHex: netlist, nInChain: info.nIn, nOutChain: info.nOut, signedRuleHash: manifest.ruleHash });
for (const c of r.checks) console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}`);
if (!r.ok) fail('the circuit on the chain does not compute the certified rule. No signature will be produced.');
if (info.nState !== 0) fail('the circuit has state (LATCH); rules must be combinational');

// 3. the gas cap: measured cost x 3
const measured = await estimateEvalGas(rpc, processor, circuit, info.nIn);
const gasCap = gasCapFrom(measured);
const message = { processor, circuitId: circuit.toString(), ruleHash: manifest.ruleHash, jurisdiction: manifest.jurisdictionHash, effectiveDate: need('--effective'), outcomeBits: manifest.outcomeBits, gasCap, factWidths: manifest.factWidths };
const typed = buildTypedData(chainId, registry, message);

// 4. cross-check our digest with the contract's own, when it is deployed
const local = signoffDigest(chainId, registry, message);
const tuple = `(${processor},${circuit},${message.ruleHash},${message.jurisdiction},${message.effectiveDate},${message.outcomeBits},${gasCap},${message.factWidths})`;
const onchain = spawnSync('cast', ['call', registry, 'signoffDigest((address,uint256,bytes32,bytes32,uint64,uint8,uint32,bytes))(bytes32)', tuple, '--rpc-url', rpcUrl], { encoding: 'utf8' });
if (onchain.status === 0 && onchain.stdout.trim().toLowerCase() !== local.toLowerCase()) fail(`the contract's digest ${onchain.stdout.trim()} differs from the tool's ${local}`);
console.log(onchain.status === 0 ? 'PASS  the digest equals the registry contract\'s own' : 'NOTE  could not ask the registry for its digest (is `cast` installed and the registry deployed?)');

console.log(`\nchain ${chainId}, registry ${registry}\ncircuit ${processor} #${circuit} (${info.gateCount} gates), measured eval gas ${measured}, cap ${gasCap}\nrule hash ${manifest.ruleHash}\ndigest ${local}`);
console.log(`registerRule tuple ${tuple}`);
if (cmd === 'prepare') { writeFileSync(need('--out'), JSON.stringify(typed, null, 2) + '\n'); console.log(`wrote ${need('--out')}`); process.exit(0); }

const tmp = `${process.env.TMPDIR ?? '/tmp'}/signoff-${Date.now()}.json`;
writeFileSync(tmp, JSON.stringify(typed));
const s = spawnSync('cast', ['wallet', 'sign', '--data', '--from-file', tmp, ...passthrough], { stdio: ['inherit', 'pipe', 'inherit'], encoding: 'utf8' });
if (s.status !== 0) fail('cast could not sign');
console.log(`\nsignature ${s.stdout.trim()}`);
