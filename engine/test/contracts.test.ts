import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { ROOT } from './helpers.ts';

const OUT = resolve(ROOT, 'contracts/out');
const abi = (name: string) => JSON.parse(readFileSync(resolve(OUT, `${name}.sol/${name}.json`), 'utf8')).abi as { type: string; name?: string; stateMutability?: string }[];
const writes = (name: string) => abi(name).filter((x) => x.type === 'function' && (x.stateMutability === 'nonpayable' || x.stateMutability === 'payable')).map((x) => x.name!).sort();
const built = existsSync(resolve(OUT, 'SignoffRegistry.sol/SignoffRegistry.json')) && existsSync(resolve(OUT, 'CertificateDesk.sol/CertificateDesk.json'));
const opt = built ? {} : { skip: 'run `forge build` in contracts/ first' };

test('SignoffRegistry: the only state-changing functions are the documented ones', opt, () => {
  assert.deepEqual(writes('SignoffRegistry'), ['acceptAdmin', 'approveSigner', 'pauseRule', 'proposeAdmin', 'registerRule', 'revokeSigner', 'supersede', 'unpauseRule']);
});

test('CertificateDesk: no admin functions at all', opt, () => {
  assert.deepEqual(writes('CertificateDesk'), ['issue', 'setPrice', 'withdraw', 'withdrawPlatform']);
});

test('no upgrade, ownership, pause-everything, fee-change or fund-sweeping function exists on either contract', opt, () => {
  const names = [...abi('SignoffRegistry'), ...abi('CertificateDesk')].filter((x) => x.type === 'function').map((x) => x.name!.toLowerCase());
  for (const bad of ['upgradeto', 'upgradetoandcall', 'initialize', 'transferownership', 'renounceownership', 'owner', 'setfee', 'setplatformbps', 'settreasury', 'sweep', 'rescue', 'emergencywithdraw', 'selfdestruct', 'setadmin'])
    assert.ok(!names.includes(bad), `unexpected function ${bad}`);
  const desk = abi('CertificateDesk').filter((x) => x.type === 'function').map((x) => x.name);
  assert.ok(!desk.includes('admin'), 'the desk has no admin');
});

test('contract source has no delegatecall, callcode, selfdestruct or proxy machinery', () => {
  const src = readdirSync(resolve(ROOT, 'contracts/src')).filter((f) => f.endsWith('.sol')).map((f) => readFileSync(resolve(ROOT, 'contracts/src', f), 'utf8')).join('\n');
  const code = src.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');   // comments are allowed to mention them
  for (const bad of [/delegatecall/i, /callcode/i, /selfdestruct/i, /\bUUPS/i, /\bProxy\b/, /ERC1967/i, /Initializable/])
    assert.doesNotMatch(code, bad);
  // the desk may call out only to: the registry, TapeOut processors (eval, bounded), and the recipient of a withdrawal
  assert.equal((code.match(/\.call\{value/g) ?? []).length, 2, 'exactly two ETH sends: withdraw and withdrawPlatform');
});

test('the desk never references the registry admin, and the registry never sends ETH', () => {
  const read = (f: string) => readFileSync(resolve(ROOT, 'contracts/src', f), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(read('CertificateDesk.sol'), /\.admin\b|pendingAdmin/);
  assert.doesNotMatch(read('SignoffRegistry.sol'), /\.call\{|\.transfer\(|\.send\(|payable/);
});
