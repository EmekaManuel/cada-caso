// An independent viewer check for an on-chain site, written from TapeKit's SPEC.md (sections 3, 4, 5, 8), sharing no code with it.
// Read-only. Says what a compliant viewer would say: status, every file's size and SHA-256, and whether the site is "pure".
//   node scripts/deweb-check.mjs --processor-number N --token-id ID --rpc URL [--dir web/dist]   (name <ID>.2.<N>.tape on X Layer)
// With --dir, also requires that the chain holds EXACTLY the files of that local build: same paths, same bytes, nothing added.
// Run it after every publish, in particular after anyone other than the holder (an operator) has written to the site.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const argv = process.argv.slice(2); const opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const N = opt('--processor-number'), ID = opt('--token-id'), rpc = opt('--rpc'), DIR = opt('--dir');
if (N === undefined || !ID || !rpc) { console.error('usage: deweb-check.mjs --processor-number N --token-id ID --rpc URL'); process.exit(2); }
const C = { factory: '0x1f09DAeFA827f02CBb40967cc91b259763760761', opener: '0x536add8f30f03b69f6fbf29d425a816a0dc50106', registry: '0xd6efb7adcc9c83dc4924ad56f6a8e4e969b9adb6', binding: '0x68809fd2fb343aa57d0aeb7f33defe477c9666f9' };
const PIN = { [C.registry]: ['0xa85c4143d1d4a77f54b8e4ecc9e6d1418afea45f'], [C.binding]: ['0x5ebf29b80789e548907c707530c3c7607c4347df'] };
const SLOT = '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc';
const run = (a) => { const r = spawnSync('cast', a, { encoding: 'utf8' }); if (r.status !== 0) throw new Error((r.stderr || r.stdout).trim().split('\n')[0]); return r.stdout.trim(); };
const call = (to, sig, ...a) => run(['call', to, sig, ...a, '--rpc-url', rpc]);
let bad = 0; const line = (ok, t) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${t}`); if (!ok) bad++; };
const name = `${ID}.2.${N}.tape`; console.log(`name ${name}  (gateway host ${ID}-2-${N}.<gateway domain>)`);

// 4.3 pinned implementations: a viewer refuses to read if a store contract's implementation is not one it has pinned
for (const [proxy, ok] of Object.entries(PIN)) { const impl = '0x' + run(['storage', proxy, SLOT, '--rpc-url', rpc]).slice(-40); line(ok.includes(impl.toLowerCase()), `store/payment implementation at ${proxy.slice(0, 10)}… is a pinned one (${impl.slice(0, 10)}…)`); }
// 3.2 name -> container
const count = Number(call(C.factory, 'cpuCount()(uint256)').split(' ')[0]); line(Number(N) < count, `processor number ${N} exists (count ${count})`);
const cpu = call(C.factory, 'cpuAt(uint256)(address)', N);
const container = call(C.opener, 'accountOf(address,uint256)(address)', cpu, ID);
let holder = ''; try { holder = call(cpu, 'ownerOf(uint256)(address)', ID); } catch { /* no such token */ }
line(holder !== '', `circuit #${ID} exists on processor ${N} (${cpu}); holder ${holder || 'none'}`);
const opened = call(C.opener, 'isOpened(address,uint256)(bool)', cpu, ID) === 'true'; line(opened, `container ${container} is opened`);
// 3.4 activation: either the name or the container has paid, and has not expired
let live = false, cLive = false;
try { live = call(C.binding, 'isLive(string,address)(bool)', name, container) === 'true'; } catch {}
try { cLive = call(C.binding, 'isContainerLive(address)(bool)', container) === 'true'; } catch {}
line(live || cLive, `activated (name live: ${live}, container live: ${cLive})`);
// 5 reading and verification, 8 purity
const callJson = (to, sig, ...a) => JSON.parse(run(['call', to, sig, ...a, '--rpc-url', rpc, '--json']));
const paths = (() => { const n = Number(callJson(C.registry, 'pathCount(address)(uint256)', container)[0]); const out = []; for (let i = 0; i < n; i += 50) out.push(...callJson(C.registry, 'pathsRange(address,uint256,uint256)(string[])', container, String(i), '50')[0]); return out; })();
console.log(`${paths.length} files on chain`);
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
if (DIR) {
  const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
  const local = new Map(walk(DIR).map((p) => [relative(DIR, p).split('\\').join('/').normalize('NFC'), '0x' + createHash('sha256').update(readFileSync(p)).digest('hex')]));
  const extra = paths.filter((p) => !local.has(p)), missing = [...local.keys()].filter((p) => !paths.includes(p));
  line(extra.length === 0, extra.length ? `files on chain that are NOT in the local build: ${extra.join(', ')}` : 'no file on chain beyond the local build');
  line(missing.length === 0, missing.length ? `files of the local build missing on chain: ${missing.join(', ')}` : 'every file of the local build is on chain');
  for (const p of paths.filter((x) => local.has(x))) { const on = String(callJson(C.registry, 'fileInfo(address,string)(uint32,string,bytes32,uint40,uint256)', container, p)[2]).toLowerCase(); line(on === local.get(p), `${p} equals the local build byte for byte`); }
}
const external = /(?:\b(?:src|href|action|poster|data|formaction|background)\s*=\s*["']?\s*(?:https?:|wss?:|ftp:|\/\/))|url\(\s*["']?(?:https?:|\/\/)|@import\s+["'](?:https?:|\/\/)/i;
for (const p of paths) {
  const info = callJson(C.registry, 'fileInfo(address,string)(uint32,string,bytes32,uint40,uint256)', container, p);
  const size = Number(info[0]), type = String(info[1]), sha = String(info[2]), chunks = Number(info[4]);
  let buf = Buffer.alloc(0);
  for (let off = 0; off < size; off += 96 * 1024) buf = Buffer.concat([buf, Buffer.from(call(C.registry, 'readRange(address,string,uint256,uint256)(bytes)', container, p, String(off), String(Math.min(96 * 1024, size - off))).slice(2), 'hex')]);
  const got = '0x' + createHash('sha256').update(buf).digest('hex');
  line(buf.length === size && (sha === '0x' + '0'.repeat(64) ? false : got === sha.toLowerCase()), `${p}  ${size} bytes, ${chunks} chunk(s), ${type.replace(/"/g, '')}, sha256 ${got === sha.toLowerCase() ? 'matches the chain' : 'MISMATCH'}`);
  if (/\.(html?|css)$/i.test(p) && external.test(buf.toString('utf8'))) line(false, `${p} references an off-chain resource (fails the "100% on-chain" static scan)`);
}
console.log(bad ? `\n${bad} FAILED: a compliant viewer would not show this site as ok.` : '\nOK: a compliant viewer would show this site, verified and fully on-chain by the static scan.');
process.exit(bad ? 1 : 0);
