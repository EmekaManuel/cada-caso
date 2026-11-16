// Static build for DeWEB: one HTML page, one JS bundle, one CSS file, config and published rule documents. No server.
//   node web/build.mjs            bundles into web/dist (leaves config.json and docs/ alone)
import { build } from 'esbuild';
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), dist = resolve(here, 'dist');
mkdirSync(dist, { recursive: true });
await build({ entryPoints: [resolve(here, 'src/main.ts')], bundle: true, format: 'esm', target: 'es2022', outfile: resolve(dist, 'app.js'), minify: true, sourcemap: false, logLevel: 'info' });
for (const f of ['index.html', 'style.css']) copyFileSync(resolve(here, f), resolve(dist, f));
