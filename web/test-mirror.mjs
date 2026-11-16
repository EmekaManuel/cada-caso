// Tests scripts/mirror-check.mjs: an identical mirror passes; a mirror with one changed byte, or a missing file, fails.
import { createServer } from 'node:http'; import { readFileSync, existsSync } from 'node:fs'; import { join } from 'node:path'; import { spawn } from 'node:child_process';
const DIST = new URL('./dist/', import.meta.url).pathname;
const serve = (mutate) => new Promise((res) => { const s = createServer((q, r) => { const rel = q.url.split('?')[0].slice(1); const p = join(DIST, rel || 'index.html'); if (!existsSync(p) || mutate.hide === rel) { r.writeHead(404); return r.end(); } let b = readFileSync(p); if (mutate.change === rel) b = Buffer.concat([b, Buffer.from(' ')]); r.writeHead(200); r.end(b); }).listen(0, () => res(s)); });
let bad = 0; const ok = (n, c) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${n}`); if (!c) bad++; };
// async on purpose: a blocking spawn would freeze the very server the checker is fetching from
const run = (s) => new Promise((res) => { const c = spawn('node', ['scripts/mirror-check.mjs', '--url', `http://127.0.0.1:${s.address().port}/`, '--dir', 'web/dist']); let out = ''; c.stdout.on('data', (d) => (out += d)); c.on('close', (status) => res({ status, stdout: out })); });
let s = await serve({}); let r = await run(s); ok('an identical mirror passes', r.status === 0 && r.stdout.includes('IDENTICAL')); s.close();
s = await serve({ change: 'app.js' }); r = await run(s); ok('one extra byte in app.js is caught, and named', r.status === 1 && /FAIL  app\.js/.test(r.stdout)); s.close();
s = await serve({ hide: 'style.css' }); r = await run(s); ok('a missing file is caught', r.status === 1 && /FAIL  style\.css  got HTTP 404/.test(r.stdout)); s.close();
console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
