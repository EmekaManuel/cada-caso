// The lawyer's signing tool.
//   node engine/signoff-cli.ts verify  --doc <certified-document.json> --processor 0x.. --circuit N --registry 0x.. --rpc URL
//        Public check, no wallet, no trust in us: reads the circuit from the CHAIN and the signed hash from the registry.
//   node engine/signoff-cli.ts prepare --compiled <compiled.json> --doc <certified-document.json> --processor 0x.. --circuit N
//                                      --registry 0x.. --effective <unix seconds> --rpc URL --out typed.json [--publish-draft --as publisher | --test-only]
//        Runs the same check against the chain, measures the gas cap, writes EIP-712 typed data. Refuses otherwise.
//   node engine/signoff-cli.ts sign    (same options) -- <extra args for cast wallet sign, e.g. --account NAME>
//        Needs --as practitioner|publisher, matching how the admin approved the signing wallet.
//        Shows a plain-language summary of what is being signed, then asks for the word SIGN. --yes skips the question (tests only).
//        Prepares, then asks Foundry's `cast` to sign. No signature is produced unless every check passes.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { httpRpc, readNetlist, readCircuitInfo, measureEvalGas, readSignedRuleHash } from './src/chain.ts';
import { verifyRule } from './src/verify.ts';
import { buildTypedData, signoffDigest, gasCapFrom, signableOrReason, publisherDraftOrReason, plainSummary } from './src/signoff.ts';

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
let doc: any;
try { doc = JSON.parse(certifiedJson); } catch { fail('the certified document is not valid JSON'); }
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
  const { createPublicClient, http } = await import('viem');
  const { registryAbi } = await import('../web/src/abi.ts');
  const registered = await createPublicClient({ transport: http(rpcUrl) }).readContract({ address: registry as `0x${string}`, abi: registryAbi, functionName: 'getRule', args: [ruleId as `0x${string}`] });
  const r = verifyRule({ certifiedJson, netlistHex: netlist, nInChain: info.nIn, nOutChain: info.nOut, signedRuleHash: signed, signedDraft: registered.draft, signedDraftLabel: registered.draftLabel });
  if (registered.draft) console.log(registered.draftLabel);
  for (const c of r.checks) console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}`);
  console.log(r.ok ? '\nVERIFIED: this circuit, on this chain, computes exactly the signed rule document.' : '\nNOT VERIFIED.');
  process.exit(r.ok ? 0 : 1);
}

// prepare / sign
const manifest = JSON.parse(readFileSync(need('--compiled'), 'utf8'));
const testOnly = args.includes('--test-only');
if (testOnly) {
  const client: string = await rpc('web3_clientVersion', []).catch(() => '');
  if (!/anvil|hardhat/i.test(client)) fail('--test-only is only allowed against a local fork');
}
const signerAs = opt('--as'); if (signerAs !== 'practitioner' && signerAs !== 'publisher') fail('say who is signing: --as practitioner (a lawyer certifying the rule) or --as publisher (not a lawyer; the rule will read "Not certified by a lawyer"). It must match how the admin approved this wallet.');
const publishDraft = args.includes('--publish-draft');
if (publishDraft && testOnly) fail('choose --publish-draft or --test-only, not both');
if (manifest.status !== doc.status || manifest.statusNote !== doc.statusNote) fail('compiled publication status and review note differ from the signed document');
const why = publishDraft ? publisherDraftOrReason(manifest, doc, signerAs) : signableOrReason(manifest, testOnly); if (why) fail(why);
if (doc.draft && signerAs !== 'publisher') fail('a draft can only be signed by a publisher, including on forks');
if (args.includes('--yes') && !testOnly) fail('--yes is only allowed with --test-only; publishing requires the SIGN confirmation');

// 2. the same check the public page runs, against the netlist read back from the chain, with the hash the lawyer is about to sign
const r = verifyRule({ certifiedJson, netlistHex: netlist, nInChain: info.nIn, nOutChain: info.nOut, signedRuleHash: manifest.ruleHash, signedDraft: manifest.draft, signedDraftLabel: manifest.draftLabel });
for (const c of r.checks) console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}`);
if (!r.ok) fail('the circuit on the chain does not compute the certified rule. No signature will be produced.');
if (info.nState !== 0) fail('the circuit has state (LATCH); rules must be combinational');

// 3. the gas cap is not signed; this is the suggestion for the registration call: highest cost over 8 inputs, times 3
const measured = await measureEvalGas(rpc, processor, circuit, info.nIn);
const gasCap = gasCapFrom(measured);
const message = { processor, circuitId: circuit.toString(), ruleHash: manifest.ruleHash, jurisdiction: manifest.jurisdictionHash, effectiveDate: need('--effective'), outcomeBits: manifest.outcomeBits, factWidths: manifest.factWidths, draft: doc.draft, draftLabel: doc.draftLabel };
const typed = buildTypedData(chainId, registry, message);

// 4. cross-check our digest with the contract's own, when it is deployed
const local = signoffDigest(chainId, registry, message);
const tuple = `(${processor},${circuit},${message.ruleHash},${message.jurisdiction},${message.effectiveDate},${message.outcomeBits},${message.factWidths},${message.draft},${JSON.stringify(message.draftLabel)})`;
const onchain = spawnSync('cast', ['call', registry, 'signoffDigest((address,uint256,bytes32,bytes32,uint64,uint8,bytes,bool,string))(bytes32)', tuple, '--rpc-url', rpcUrl], { encoding: 'utf8' });
if (onchain.status === 0 && onchain.stdout.trim().toLowerCase() !== local.toLowerCase()) fail(`the contract's digest ${onchain.stdout.trim()} differs from the tool's ${local}`);
if (onchain.status !== 0) fail('could not ask the registry for its digest; check that cast is installed and the registry is deployed');
console.log('PASS  the digest equals the registry contract\'s own');

console.log('\n' + plainSummary(doc, message, manifest.ruleHash, chainId, signerAs).join('\n'));
console.log(`  Registry:        ${registry}`);
console.log(`\n--- technical details, for the record (you do not need to read these) ---`);
console.log(`chain ${chainId}, registry ${registry}\ncircuit ${processor} #${circuit} (${info.gateCount} gates)\nmeasured eval gas (highest of 8 inputs) ${measured}; suggested gas cap for registration ${gasCap} (NOT signed; the registry checks it and the signer or circuit owner may raise it later)\nrule hash ${manifest.ruleHash}\ndigest ${local}`);
console.log(`registerRule tuple ${tuple}`);
console.log(`registerRule gasCap ${gasCap}`);
if (cmd === 'prepare') { writeFileSync(need('--out'), JSON.stringify(typed, null, 2) + '\n'); console.log(`wrote ${need('--out')}`); process.exit(0); }

// Resolve the actual signing wallet, then compare its approval and role with the registry.
const walletAddress = spawnSync('cast', ['wallet', 'address', ...passthrough], { stdio: ['inherit', 'pipe', 'inherit'], encoding: 'utf8' });
if (walletAddress.status !== 0 || !/^0x[0-9a-fA-F]{40}$/.test(walletAddress.stdout.trim())) fail('cannot resolve the signing wallet address');
const signer = walletAddress.stdout.trim() as `0x${string}`;
const { createPublicClient, http } = await import('viem');
const { registryAbi } = await import('../web/src/abi.ts');
const publicClient = createPublicClient({ transport: http(rpcUrl) });
const approved = await publicClient.readContract({ address: registry as `0x${string}`, abi: registryAbi, functionName: 'isApproved', args: [signer] });
const identity = await publicClient.readContract({ address: registry as `0x${string}`, abi: registryAbi, functionName: 'identityOf', args: [signer] });
if (!approved || identity.kind !== (signerAs === 'publisher' ? 1 : 0)) fail('the signing wallet is not approved in the registry with the requested signer kind');
console.log(`  Signing wallet:  ${signer} (${identity.name})`);

async function askLine(): Promise<string> {
  if (process.stdin.isTTY) {
    const { createInterface } = await import('node:readline');
    return new Promise((res) => { const rl = createInterface({ input: process.stdin }); rl.once('line', (l) => { rl.close(); res(l.trim()); }); rl.once('close', () => res('')); });
  }
  let text = ''; for await (const c of process.stdin) text += c;   // piped input: read it all, take the first line
  return text.split('\n')[0]!.trim();
}
if (!args.includes('--yes')) {
  // the summary above is what the lawyer is agreeing to; ask in words, not hex
  process.stdout.write('\nType SIGN to continue, or anything else to stop: ');
  const answer = await askLine();
  if (answer !== 'SIGN') fail('not confirmed, so nothing was signed.');
}
const tmp = `${process.env.TMPDIR ?? '/tmp'}/signoff-${Date.now()}.json`;
writeFileSync(tmp, JSON.stringify(typed));
const s = spawnSync('cast', ['wallet', 'sign', '--data', '--from-file', tmp, ...passthrough], { stdio: ['inherit', 'pipe', 'inherit'], encoding: 'utf8' });
if (s.status !== 0) fail('cast could not sign');
console.log(`\nsignature ${s.stdout.trim()}`);
