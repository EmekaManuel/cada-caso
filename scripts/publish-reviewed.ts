// Publish the lawyer-reviewed rules: upload the site, then per rule mint, tape out, withdraw, sign, register, price, replace the draft.
// Run it through scripts/publish-reviewed-mainnet.sh (owner's keystores) or scripts/publish-reviewed-rehearsal.sh (local fork).
//   node scripts/publish-reviewed.ts plan|run
// Resumable: what is already done is read from the chain, never from a local file. Never prints or reads a key or password.
import { readFileSync, mkdirSync, cpSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createPublicClient, http, parseAbi, keccak256, toBytes, formatEther, type Hex } from 'viem';
import { registryAbi, deskAbi } from '../web/src/abi.ts';

const cmd = process.argv[2];
if (cmd !== 'plan' && cmd !== 'run') throw new Error('usage: publish-reviewed.ts plan|run');
const env = (k: string) => { const v = process.env[k]; if (!v) throw new Error('missing ' + k); return v; };
const stop = (m: string): never => { console.error('STOPPED: ' + m); process.exit(1); };
const BATCH = process.env.PUB_BATCH ?? 'ng-2026-11';
if (!['ng-2026-11', 'ng-2026-12'].includes(BATCH)) throw new Error('unknown batch ' + BATCH);
const NEW_CIRCUIT = new Set(BATCH === 'ng-2026-12' ? ['nigeria-personal-data-breach-notification', 'ndpc-registration-nigeria'] : []); // rebuilt logic
const BUILD = 'build/reviewed-' + BATCH;
const rpc = process.env.PUB_RPC ?? 'https://rpc.xlayer.tech';
const rehearsal = process.env.PUB_MODE === 'rehearsal';
const client = createPublicClient({ transport: http(rpc, { timeout: 60_000 }) });
if (await client.getChainId() !== 196) stop('not X Layer');
const isAnvil = /anvil/i.test(await client.request({ method: 'web3_clientVersion' } as any).catch(() => '') as string);
if (rehearsal !== isAnvil) stop(rehearsal ? 'rehearsal runs only on a local fork' : 'this is a local fork, not mainnet');
if (rehearsal && !/^http:\/\/127\.0\.0\.1:\d+$/.test(rpc)) stop('rehearsal runs only on localhost');

const REG: Hex = '0xd71cA1837e7323aa6FD9E01dC95Ff53e5AfAf49a', DESK: Hex = '0x17D81E1c6c6024FdbB16e362D6fbc3592a59FCA3';
const PROC: Hex = '0x804f00c9fdecbf32c38a73d6b304617d292dce0f', BEM: Hex = '0x60e62Efa9405d6873C5deaBD4E6CC91c25363952', TR: Hex = '0x9C85969C44076e1B7932d3Bed2Af142FA2CCfC72';
const ADMIN: Hex = '0x79302eB82D38AB4c2DeDec68C6A584D1f90ed0c6', DEP: Hex = '0xefC401011f9F52aBea61540D887411E497F394DF';
const CONTAINER: Hex = '0x2f1AEB1D974C2B5e43c95ab1aC7f2c268613447a';
const ZERO = '0x' + '0'.repeat(64);
const MAX_GAS_PRICE = 200_000_000n;                        // 0.2 gwei, 10x today's price
const PRICE_GAS = { site: 5_700_000n, rule: 12_000_000n }; // planning ceilings; the rehearsal reports what was really used

// The exact documents agreed for publication. Any edit to a rule changes its hash and is refused here.
const EXPECTED: Record<string, string> = JSON.parse(readFileSync(`rules/reviewed/${BATCH}/hashes.json`, 'utf8'));
const batch = JSON.parse(readFileSync(BUILD + '/batch.json', 'utf8'));
if (batch.rules.length !== Object.keys(EXPECTED).length) stop('the built rules are not the agreed set');
const rules = batch.rules.map((row: any) => {
  const dir = BUILD + '/' + row.id;
  const m = JSON.parse(readFileSync(dir + '/compiled.json', 'utf8')), doc = JSON.parse(readFileSync(dir + '/certified-document.json', 'utf8'));
  if (EXPECTED[row.id]?.toLowerCase() !== m.ruleHash.toLowerCase()) stop(row.id + ' differs from the agreed text (rule hash)');
  if (doc.draft || doc.draftLabel || !String(doc.statusNote).startsWith('Reviewed by ')) stop(row.id + ' is not a final reviewed rule');
  return { id: row.id as string, title: row.title as string, dir, m, doc, gates: BigInt(m.stats.gates) };
});

const procAbi = parseAbi(['function transistors() view returns (address)', 'function TAPEOUT_FEE() view returns (uint256)', 'function nextId() view returns (uint256)', 'function netlist(uint256) view returns (bytes)', 'function ownerOf(uint256) view returns (address)']);
const trAbi = parseAbi(['function mintPrice() view returns (uint256)', 'function protocolFee() view returns (uint256)', 'function owed(address) view returns (uint256)', 'function creator() view returns (address)', 'function balanceOf(address,uint256) view returns (uint256)']);
const erc = parseAbi(['function balanceOf(address) view returns (uint256)', 'function allowance(address,address) view returns (uint256)']);
const moreAbi = parseAbi(['function admin() view returns (address)', 'function owner() view returns (address)', 'function exists(bytes32) view returns (bool)', 'function ruleIdOf(address,uint256) pure returns (bytes32)', 'function priceOf(bytes32) view returns (uint256)']);
const read = (address: Hex, abi: any, functionName: string, args: any[] = []): Promise<any> => client.readContract({ address, abi, functionName, args } as any);
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
/** The public RPC can lag behind its own receipts, so wait for a state change to be visible before relying on it. */
async function until(what: string, f: () => Promise<boolean>) {
  for (let i = 0; i < 60; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 1000)); }
  stop(`the RPC does not show "${what}" yet. Wait a minute and run the script again; it continues from the chain.`);
}

// --- Checks and current state (read only)
if (!same(await read(PROC, procAbi, 'transistors'), TR)) stop('unexpected transistor contract');
if (!same(await read(TR, trAbi, 'creator'), DEP)) stop('the deployer does not receive the mint proceeds');
if (!same(await read(REG, moreAbi, 'admin'), ADMIN) || !same(await read(CONTAINER, moreAbi, 'owner'), ADMIN)) stop('admin is not the registry admin and site owner');
const ident = await read(REG, registryAbi, 'identityOf', [DEP]);
if (!await read(REG, registryAbi, 'isApproved', [DEP]) || ident.kind !== 1 || ident.name !== 'Cada Caso') stop('the deployer is not the approved publisher "Cada Caso"');
for (const [who, a] of [['deployer', DEP], ['admin', ADMIN]] as const)
  if (await client.getTransactionCount({ address: a, blockTag: 'pending' }) !== await client.getTransactionCount({ address: a, blockTag: 'latest' })) stop(`${who} has a pending transaction; wait for it to finish and run again`);
const gasPrice = await client.getGasPrice(); if (gasPrice > MAX_GAS_PRICE) stop(`gas price ${gasPrice} wei is unusually high`);
const [fee, mintPrice, protocolFee, minPrice] = await Promise.all([read(PROC, procAbi, 'TAPEOUT_FEE'), read(TR, trAbi, 'mintPrice'), read(TR, trAbi, 'protocolFee'), read(DESK, deskAbi, 'minPrice')]) as bigint[];
if (fee > 1_300_000_000_000_000n || mintPrice > 500_000n || protocolFee > 1_000_000n || minPrice > 1_000_000_000_000_000n) stop('a TapeOut fee or the minimum price is higher than agreed');

const onchain: { rid: Hex; r: any }[] = [];
const n = Number(await read(REG, registryAbi, 'ruleCount'));
for (let i = 0; i < n; i++) { const rid = await read(REG, registryAbi, 'ruleIdAt', [BigInt(i)]); onchain.push({ rid, r: await read(REG, registryAbi, 'getRule', [rid]) }); }
const registeredCircuits = new Set(onchain.filter((x) => same(x.r.processor, PROC)).map((x) => x.r.circuitId));
const free: { id: bigint; netlist: string }[] = [];
const last: bigint = await read(PROC, procAbi, 'nextId');
for (let i = 1n; i <= last; i++) if (!registeredCircuits.has(i) && same(await read(PROC, procAbi, 'ownerOf', [i]), DEP)) free.push({ id: i, netlist: await read(PROC, procAbi, 'netlist', [i]) });

const jobs: any[] = [];
for (const r of rules) {
  const done = onchain.find((x) => same(x.r.ruleHash, r.m.ruleHash) && same(x.r.processor, PROC));
  if (done && (done.r.draft || (!rehearsal && !same(done.r.signer, DEP)))) stop(r.id + ' is registered in an unexpected form');
  const drafts = onchain.filter((x) => { if (!x.r.draft || !same(x.r.processor, PROC)) return false; try { return JSON.parse(readFileSync(`web/dist/docs/${x.r.ruleHash.toLowerCase()}.json`, 'utf8')).id === r.id; } catch { return false; } });
  if (drafts.length !== 1) stop(`${r.id}: found ${drafts.length} live drafts to replace, expected 1`);
  const draft = drafts[0]!;
  if (!NEW_CIRCUIT.has(r.id) && !same(await read(PROC, procAbi, 'netlist', [draft.r.circuitId]), r.m.netlist)) stop(r.id + ': its circuit differs from the draft it replaces');
  if (draft.r.supersededEffective > 0n && (!done || !same(draft.r.successor, done.rid))) stop(r.id + ': its draft was already replaced by something else');
  const i = done ? -1 : free.findIndex((c) => same(c.netlist, r.m.netlist));
  const circuit = done ? done.r.circuitId : i >= 0 ? free.splice(i, 1)[0]!.id : undefined;
  jobs.push({ ...r, rid: done?.rid, circuit, draft: draft.rid, replaced: draft.r.supersededEffective > 0n, priced: done ? await read(DESK, moreAbi, 'priceOf', [done.rid]) > 0n : false });
}
const toTape = jobs.filter((j) => j.circuit === undefined), todo = jobs.filter((j) => !j.rid || !j.priced || !j.replaced);

// --- Site files: the current build plus the reviewed documents
const site = 'build/publish-reviewed-site';
rmSync(site, { recursive: true, force: true }); mkdirSync('build', { recursive: true }); cpSync('web/dist', site, { recursive: true });
for (const r of rules) cpSync(r.dir + '/certified-document.json', `${site}/docs/${r.m.ruleHash.toLowerCase()}.json`);
const deweb = (extra: string[], show = false) => { const s = spawnSync('node', ['scripts/deweb-publish.mjs', '--dir', site, '--container', CONTAINER, '--rpc', rpc, ...extra], { encoding: 'utf8', stdio: ['ignore', show ? 'inherit' : 'pipe', 'inherit'] }); if (s.status !== 0) stop('site upload failed; run again to continue'); return s.stdout ?? ''; };
const siteTxs = Number(deweb(['--dry-run']).match(/, (\d+) transactions/)?.[1] ?? NaN);
if (!Number.isInteger(siteTxs) || siteTxs > 45) stop(`site upload needs ${siteTxs} transactions, more than expected`);

// --- Cost and affordability
let held: bigint = await read(BEM, erc, 'balanceOf', [DEP]); const bemStart = held; let allowanceNeeded = 0n, spare: bigint = await read(TR, trAbi, 'balanceOf', [DEP, 0n]);
const owed0: bigint = await read(TR, trAbi, 'owed', [DEP]); held += owed0;
let short = '';
let fees = 0n, mints = 0, left = toTape.reduce((a, j) => a + j.gates, 0n);
for (const j of toTape) { // each mint buys as much of the remaining need as the balance allows; its price comes back before the next
  while (spare < j.gates) {
    const can = held > protocolFee ? (held - protocolFee) / mintPrice : 0n, part = left - spare < can ? left - spare : can;
    if (part === 0n) { short ||= j.id; break; }
    allowanceNeeded += part * mintPrice + protocolFee; held -= protocolFee; fees += protocolFee; spare += part; mints++;
  }
  if (short) break;
  spare -= j.gates; left -= j.gates;
}
const okbDep = await client.getBalance({ address: DEP }), okbAdm = await client.getBalance({ address: ADMIN });
const depMax = fee * BigInt(toTape.length) + PRICE_GAS.rule * BigInt(todo.length) * gasPrice, admMax = PRICE_GAS.site * BigInt(siteTxs) * gasPrice;
console.log(`Gas price ${gasPrice} wei. Site upload: ${siteTxs} transactions. Bulk mints: ${mints}. Rules: ${jobs.length - todo.length} finished, ${todo.length} to do.\n`);
for (const j of jobs) {
  const steps = [...(j.circuit === undefined ? [j.gates + ' gates', 'tapeout'] : []), ...(j.rid ? [] : ['sign', 'registerRule']), ...(j.priced ? [] : ['setPrice']), ...(j.replaced ? [] : ['supersede draft'])];
  console.log(`  ${j.title}\n    ${j.m.ruleHash}\n    ${steps.length ? steps.join(', ') : 'already published'}${j.circuit !== undefined ? `  (circuit #${j.circuit})` : ''}`);
}
console.log(`\n  Signed note on these rules: "${[...new Set(rules.map((r: any) => r.doc.statusNote))].join('"\n                              "')}"`);
console.log(`\nMost this can cost (planning ceiling):
  deployer  ${formatEther(depMax)} OKB  (${formatEther(fee * BigInt(toTape.length))} tape-out fees + gas)   has ${formatEther(okbDep)}
            ${Number(fees) / 1e8} BEM net                          has ${Number(bemStart) / 1e8}${owed0 ? ` + ${Number(owed0) / 1e8} owed to it` : ''}
  admin     ${formatEther(admMax)} OKB  (site upload)   has ${formatEther(okbAdm)}
Registered rules are permanent. The ${jobs.filter((j) => !j.replaced).length} drafts they replace stop being sold and cannot be restored.`);
if (short) stop('not enough BEM: ' + short);
if (okbDep < depMax) stop('the deployer does not hold enough OKB for the ceiling');
if (okbAdm < admMax) stop('admin does not hold enough OKB for the site upload');
if (cmd === 'plan') { console.log(siteTxs + todo.length ? '\nPLAN OK' : '\nNOTHING TO DO'); process.exit(0); }

// --- Sending
const flags = (who: 'DEP' | 'ADMIN') => rehearsal ? ['--unlocked', '--from', who === 'DEP' ? DEP : ADMIN] : ['--account', who === 'DEP' ? 'deployer' : 'admin', '--from', who === 'DEP' ? DEP : ADMIN, '--password-file', env(who + '_PW_FILE')];
const signFlags = rehearsal ? ['--private-key', keccak256(toBytes('cada-caso local preview publisher'))] : ['--account', 'deployer', '--password-file', env('DEP_PW_FILE')];
const signerAddr = rehearsal ? spawnSync('cast', ['wallet', 'address', ...signFlags], { encoding: 'utf8' }).stdout.trim() : DEP;
let gasUsed = 0n;
let stopAfter = rehearsal ? (process.env.STOP_AFTER ?? '') : ''; // rehearsal only: "supersede:2" simulates a crash after the 2nd supersede
const counts: Record<string, number> = {};
async function send(to: Hex, sig: string, args: string[], value?: bigint) {
  if (await client.getGasPrice() > MAX_GAS_PRICE) stop('gas price rose above the limit; nothing more was sent');
  const s = spawnSync('cast', ['send', to, sig, ...args, ...(value ? ['--value', String(value)] : []), '--rpc-url', rpc, '--json', ...flags('DEP')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const name = sig.split('(')[0]!;
  if (s.status !== 0) stop(`${name} did not complete: ${(s.stderr || s.stdout).trim()}\nRun the script again; it reads the chain and continues.`);
  const receipt = JSON.parse(s.stdout);
  if (BigInt(receipt.status) !== 1n) stop(`${name} failed on chain (${receipt.transactionHash})`);
  gasUsed += BigInt(receipt.gasUsed);
  counts[name] = (counts[name] ?? 0) + 1;
  console.log(`    ${name}  ${receipt.transactionHash}`);
  if (stopAfter === `${name}:${counts[name]}`) stop('simulated crash after ' + stopAfter);
  return receipt;
}

if (siteTxs) {
  console.log('\n== Uploading the site first, so no rule goes live without its page');
  deweb(['--', ...flags('ADMIN')], true);
}
await until('the uploaded site', async () => / 0 transactions/.test(deweb(['--dry-run'])));

const topic = keccak256(toBytes('TapedOut(uint256,address,uint32,uint32)'));
if (owed0 > 0n) { console.log('\n== Collecting proceeds owed'); await send(TR, 'withdraw()', []); }
if (allowanceNeeded > await read(BEM, erc, 'allowance', [DEP, TR])) {
  console.log('\n== Allowing the transistor contract to take the BEM these mints need');
  await send(BEM, 'approve(address,uint256)', [TR, String(allowanceNeeded)]);
  await until('BEM allowance', async () => await read(BEM, erc, 'allowance', [DEP, TR]) >= allowanceNeeded);
}
let k = 0;
for (const j of todo) {
  console.log(`\n[${++k}/${todo.length}] ${j.title}`);
  if (j.circuit === undefined) {
    let have: bigint = await read(TR, trAbi, 'balanceOf', [DEP, 0n]);
    while (have < j.gates) {
      if (await read(TR, trAbi, 'owed', [DEP]) > 0n) { await send(TR, 'withdraw()', []); await until('withdrawal', async () => await read(TR, trAbi, 'owed', [DEP]) === 0n); }
      const bal: bigint = await read(BEM, erc, 'balanceOf', [DEP]), can = bal > protocolFee ? (bal - protocolFee) / mintPrice : 0n;
      const rest = todo.slice(k - 1).reduce((a: bigint, x: any) => a + (x.circuit === undefined ? x.gates : 0n), 0n), part = rest - have < can ? rest - have : can; if (part === 0n) stop('not enough BEM to mint more transistors');
      await send(TR, 'mint(uint256,uint256)', ['0', String(part)]);
      const want = have + part; await until('minted transistors', async () => await read(TR, trAbi, 'balanceOf', [DEP, 0n]) >= want && await read(BEM, erc, 'balanceOf', [DEP]) < bal);
      have = want;
    }
    const rc = await send(PROC, 'tapeout(bytes,uint32,uint32)', [j.m.netlist, String(j.m.nIn), String(j.m.nOut)], fee);
    const ev = rc.logs.find((l: any) => same(l.address, PROC) && l.topics[0] === topic); if (!ev) stop('no circuit number in the receipt');
    j.circuit = BigInt(ev.topics[1]);
    await until('the new circuit', async () => await read(PROC, procAbi, 'nextId') >= j.circuit && await read(TR, trAbi, 'balanceOf', [DEP, 0n]) === have - j.gates);
    if (await read(TR, trAbi, 'owed', [DEP]) > 0n) {
      await send(TR, 'withdraw()', []);
      await until('withdrawal', async () => await read(TR, trAbi, 'owed', [DEP]) === 0n);
    }
  }
  const rid: Hex = await read(REG, moreAbi, 'ruleIdOf', [PROC, j.circuit]);
  if (!j.rid) {
    const eff = (await client.getBlock()).timestamp;
    // The owner typed SIGN for this exact list of rule hashes; signoff-cli still runs every check against the chain first.
    const s = spawnSync('node', ['engine/signoff-cli.ts', 'sign', '--compiled', j.dir + '/compiled.json', '--doc', j.dir + '/certified-document.json', '--circuit', String(j.circuit), '--processor', PROC, '--registry', REG, '--rpc', rpc, '--effective', String(eff), '--as', 'publisher', '--', ...signFlags], { input: 'SIGN\n', encoding: 'utf8' });
    if (s.status !== 0) stop('signing refused: ' + s.stderr + s.stdout);
    writeFileSync(j.dir + (rehearsal ? '/rehearsal' : '/mainnet') + '-signoff.txt', s.stdout);
    const sig = s.stdout.match(/^signature (0x[0-9a-f]+)$/mi)?.[1], tuple = s.stdout.match(/^registerRule tuple (.+)$/m)?.[1], cap = s.stdout.match(/^registerRule gasCap (\d+)$/m)?.[1];
    if (!sig || !tuple || !cap) stop('no checked signature for ' + j.id);
    await send(REG, 'registerRule((address,uint256,bytes32,bytes32,uint64,uint8,bytes,bool,string),address,bytes,uint32)', [tuple!, signerAddr, sig!, cap!]);
    await until('the registered rule', () => read(REG, moreAbi, 'exists', [rid]));
  }
  if (!j.priced) await send(DESK, 'setPrice(bytes32,uint128)', [rid, String(minPrice)]);
  if (!j.replaced) await send(REG, 'supersede(bytes32,uint64,bytes32)', [j.draft, String((await client.getBlock()).timestamp), rid]);
  console.log(`    LIVE: circuit #${j.circuit}, rule ${rid}`);
}

// --- Verify the result from the chain
console.log('\n== Verifying');
for (const j of jobs) {
  const rid: Hex = await read(REG, moreAbi, 'ruleIdOf', [PROC, j.circuit]);
  await until(j.id + ' final state', async () => {
    const r = await read(REG, registryAbi, 'getRule', [rid]), old = await read(REG, registryAbi, 'getRule', [j.draft]);
    return same(r.ruleHash, j.m.ruleHash) && !r.draft && same(r.signer, signerAddr) && await read(REG, registryAbi, 'saleStatus', [rid]) === 0 && await read(DESK, moreAbi, 'priceOf', [rid]) === minPrice && old.supersededEffective > 0n && same(old.successor, rid);
  });
  const v = spawnSync('node', ['engine/signoff-cli.ts', 'verify', '--doc', j.dir + '/certified-document.json', '--processor', PROC, '--circuit', String(j.circuit), '--registry', REG, '--rpc', rpc], { encoding: 'utf8' });
  if (v.status !== 0) stop('public verification failed for ' + j.id + '\n' + v.stdout + v.stderr);
  console.log(`  OK  #${j.circuit}  ${j.title}`);
}
if (!rehearsal) for (const r of rules) cpSync(r.dir + '/certified-document.json', `web/dist/docs/${r.m.ruleHash.toLowerCase()}.json`);
console.log(`\nDeployer used ${gasUsed} gas = ${formatEther(gasUsed * gasPrice)} OKB plus fees. Balances: deployer ${formatEther(await client.getBalance({ address: DEP }))} OKB, ${Number(await read(BEM, erc, 'balanceOf', [DEP])) / 1e8} BEM; admin ${formatEther(await client.getBalance({ address: ADMIN }))} OKB (was ${formatEther(okbAdm)}).`);
console.log('ALL PUBLISHED');
