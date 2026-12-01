// Static build for DeWEB: one HTML page, one JS bundle, one CSS file, config and published rule documents. No server.
//   node web/build.mjs            bundles into web/dist (leaves config.json and docs/ alone)
import { build } from 'esbuild';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), dist = resolve(here, 'dist');
mkdirSync(dist, { recursive: true });
mkdirSync(resolve(here, '../build'), { recursive: true });
const result = await build({ entryPoints: [resolve(here, 'src/main.ts')], bundle: true, format: 'esm', target: 'es2022', outfile: resolve(dist, 'app.js'), minify: true, sourcemap: false, legalComments: 'eof', charset: 'utf8', metafile: true, logLevel: 'info' });
const brand = resolve(here, '../brand');
writeFileSync(resolve(dist, 'index.html'), readFileSync(resolve(here, 'index.html'), 'utf8').replace('<!-- brand-logo -->', readFileSync(resolve(brand, 'logo.svg'), 'utf8')));
copyFileSync(resolve(here, 'style.css'), resolve(dist, 'style.css'));
for (const f of ['favicon.svg', 'logo-mark.svg']) copyFileSync(resolve(brand, f), resolve(dist, f));
writeFileSync(resolve(here, '../build/web-metafile.json'), JSON.stringify(result.metafile, null, 2));
await import('../scripts/license-audit.mjs');
copyFileSync(resolve(here, '../docs/licenses/shipped-npm.txt'), resolve(dist, 'third-party-licenses.txt'));
for (const f of ['app.js', 'style.css', 'index.html']) { const bytes = readFileSync(resolve(dist, f)); console.log(`${f}: ${bytes.length} bytes (${gzipSync(bytes).length} gzip)`); }
