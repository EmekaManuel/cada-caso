// Publish a built static site into a TapeOut container's on-chain site store (TapeKit SiteRegistry).
// Every transaction is sent with `cast send`, so YOU sign with your own keystore; this script never sees a key.
//   node scripts/deweb-publish.mjs --dir web/dist --container 0x.. --rpc URL [--dry-run] [--registry 0x..] -- <cast send signing flags>
//   fork:    -- --unlocked --from 0xHolder
//   mainnet: -- --account deployer --from 0xHolder        (cast asks for the keystore password on every transaction)
// Resumable: a file already on chain with the same size and SHA-256 is skipped. config.json and docs/ are published like any file.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, extname } from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const argv = process.argv.slice(2), dd = argv.indexOf('--');
const args = dd >= 0 ? argv.slice(0, dd) : argv, signing = dd >= 0 ? argv.slice(dd + 1) : [];
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const dir = opt('--dir'), container = opt('--container'), rpc = opt('--rpc');
const registry = opt('--registry', '0xd6EFb7adCc9c83dC4924ad56f6a8e4e969b9ADB6');
const dry = args.includes('--dry-run');
if (!dir || !container || !rpc) { console.error('usage: deweb-publish.mjs --dir D --container 0x.. --rpc URL [--registry 0x..] [--dry-run] -- <cast signing flags>'); process.exit(2); }
if (!dry && signing.length === 0) { console.error('REFUSED: give the signing flags after "--" (for example: --account deployer --from 0x..)'); process.exit(2); }

const CHUNK = 24000, MAX_FILE = 8_400_000;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8' };
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk(dir).map((p) => ({ path: relative(dir, p).split('\\').join('/').normalize('NFC'), bytes: readFileSync(p) })).sort((a, b) => a.path.localeCompare(b.path));
for (const f of files) {
  if (f.bytes.length > MAX_FILE) { console.error(`REFUSED: ${f.path} is ${f.bytes.length} bytes, over the ${MAX_FILE} limit`); process.exit(1); }
  if (!/^[A-Za-z0-9._\-\/]+$/.test(f.path)) { console.error(`REFUSED: path "${f.path}" has characters outside A-Z a-z 0-9 . _ - /`); process.exit(1); }
  f.type = TYPES[extname(f.path)] ?? 'application/octet-stream'; f.sha = '0x' + createHash('sha256').update(f.bytes).digest('hex');
  f.chunks = Math.max(1, Math.ceil(f.bytes.length / CHUNK));
}
const cast = (a) => { const r = spawnSync('cast', a, { encoding: 'utf8' }); if (r.status !== 0) throw new Error((r.stderr || r.stdout || 'cast failed').trim()); return r.stdout.trim(); };
const onchain = (f) => { // [size, type, sha, updatedAt, chunkCount] as printed by cast
  try { const o = cast(['call', registry, 'fileInfo(address,string)(uint32,string,bytes32,uint40,uint256)', container, f.path, '--rpc-url', rpc]).split('\n'); return { size: Number(o[0].split(' ')[0]), sha: o[2].trim(), chunks: Number(o[4].split(' ')[0]) }; } catch { return { size: 0, sha: '', chunks: 0 }; }
};
let txs = 0, bytes = 0, skipped = 0;
for (const f of files) {
  const have = onchain(f);
  if (have.chunks > 0 && have.size === f.bytes.length && have.sha.toLowerCase() === f.sha) { skipped++; console.log(`  keep   ${f.path} (already on chain, same hash)`); continue; }
  txs += f.chunks; bytes += f.bytes.length;
  console.log(`  ${dry ? 'would write' : 'write '} ${f.path}  ${f.bytes.length} bytes, ${f.chunks} transaction(s), ${f.type}`);
  if (dry) continue;
  for (let i = 0; i < f.chunks; i++) {
    const part = '0x' + f.bytes.subarray(i * CHUNK, (i + 1) * CHUNK).toString('hex');
    const a = i === 0 ? ['send', registry, 'putFile(address,string,string,bytes32,bytes)', container, f.path, f.type, f.sha, part]
                      : ['send', registry, 'appendChunk(address,string,uint256,bytes)', container, f.path, String(i), part];
    cast([...a, '--rpc-url', rpc, '--json', ...signing]);
  }
}
console.log(`${dry ? 'DRY RUN. ' : ''}${files.length} files, ${skipped} already up to date, ${txs} transactions, ${bytes} bytes to write.`);
// fallback: the app uses hash routes, so no fallback is needed; index.html is served for "/"
