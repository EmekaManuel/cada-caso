import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, symlinkSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { serveBuild } from './test-server.mjs';

test('browser fixture server binds loopback and blocks traversal and symlink escapes', async () => {
  const temporary = mkdtempSync(join(tmpdir(), 'cada-caso-server-'));
  const build = join(temporary, 'dist'); mkdirSync(build);
  writeFileSync(join(build, 'index.html'), '<p>Local fixture</p>');
  writeFileSync(join(temporary, '.env'), 'DUMMY_TEST_ONLY=not-a-credential');
  symlinkSync(join(temporary, '.env'), join(build, 'escape.txt'));
  const server = await serveBuild(build);
  try {
    assert.equal(server.address().address, '127.0.0.1');
    const base = `http://127.0.0.1:${server.address().port}`;
    assert.equal(await (await fetch(base + '/')).text(), '<p>Local fixture</p>');
    for (const path of ['/..%2f.env', '/%2e%2e%2f.env', '/escape.txt', '/.env']) {
      const response = await fetch(base + path);
      assert.ok(response.status >= 400, path);
      assert.ok(!(await response.text()).includes('DUMMY_TEST_ONLY'));
    }
  } finally { await new Promise((resolve) => server.close(resolve)); rmSync(temporary, { recursive: true, force: true }); }
});

test('regression config is served separately without creating or overwriting the browsing config', async () => {
  const temporary = mkdtempSync(join(tmpdir(), 'cada-caso-config-'));
  const build = join(temporary, 'dist'); mkdirSync(build);
  writeFileSync(join(build, 'index.html'), '<p>Local fixture</p>');
  const fixture = join(temporary, 'fixture.json');
  const config = { chainId: 196, working: 'Local test fixture', rpcs: ['http://127.0.0.1:8582'] };
  writeFileSync(fixture, JSON.stringify(config));
  const server = await serveBuild(build, undefined, { fixtureConfig: fixture });
  try {
    const url = `http://127.0.0.1:${server.address().port}/config.json`;
    assert.deepEqual(await (await fetch(url)).json(), config);
    assert.equal(existsSync(join(build, 'config.json')), false);
    const browsing = JSON.stringify({ ...config, rpcs: ['http://127.0.0.1:8590'] });
    writeFileSync(join(build, 'config.json'), browsing);
    assert.deepEqual(await (await fetch(url)).json(), config);
    assert.equal(readFileSync(join(build, 'config.json'), 'utf8'), browsing);
  } finally { await new Promise((resolve) => server.close(resolve)); rmSync(temporary, { recursive: true, force: true }); }
});
