// Is the mirror the same site as the one on chain? Fetches every file of a local build from the mirror URL and compares SHA-256.
// Run it after publishing to ordinary hosting. Fails on any difference, any missing file, and any file the mirror serves that differs.
//   node scripts/mirror-check.mjs --url https://example.org/ --dir web/dist
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';
const argv = process.argv.slice(2); const opt = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const base = opt('--url'), dir = opt('--dir');
if (!base || !dir) { console.error('usage: mirror-check.mjs --url https://host/ --dir web/dist'); process.exit(2); }
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
let bad = 0;
for (const p of walk(dir)) {
  const rel = relative(dir, p).split('\\').join('/'); const want = createHash('sha256').update(readFileSync(p)).digest('hex');
  let got = 'unreachable';
  try { const r = await fetch(new URL(rel, base.endsWith('/') ? base : base + '/'), { cache: 'no-store' }); got = r.ok ? createHash('sha256').update(Buffer.from(await r.arrayBuffer())).digest('hex') : `HTTP ${r.status}`; } catch (e) { got = String(e.cause?.code ?? e.message); }
  const ok = got === want; if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${rel}  ${ok ? 'identical' : 'got ' + got}`);
}
console.log(bad ? `\n${bad} DIFFER: this is not the same site as the build.` : '\nIDENTICAL: the mirror serves exactly the build, byte for byte.');
process.exit(bad ? 1 : 0);
