// Sign-off helpers shared by the signing tool and the web app. Pure functions, no Node APIs.
import { keccak_256 } from '@noble/hashes/sha3';
import { toHex } from './digest.ts';

export const MAX_GAS_CAP = 50_000_000;
export const SIGNOFF_TYPE = 'Signoff(address processor,uint256 circuitId,bytes32 ruleHash,bytes32 jurisdiction,uint64 effectiveDate,uint8 outcomeBits,uint32 gasCap,bytes factWidths)';
const DOMAIN_TYPE = 'EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)';

export type SignoffMessage = {
  processor: string; circuitId: string | number | bigint; ruleHash: string; jurisdiction: string;
  effectiveDate: number | string | bigint; outcomeBits: number; gasCap: number; factWidths: string;
};

const utf8 = (s: string) => new TextEncoder().encode(s);
const k = (b: Uint8Array) => keccak_256(b);
const word = (n: bigint) => { const b = new Uint8Array(32); let x = n; for (let i = 31; i >= 0; i--) { b[i] = Number(x & 255n); x >>= 8n; } return b; };
const hexBytes = (h: string) => { const s = h.replace(/^0x/, ''); const out = new Uint8Array(s.length / 2); for (let i = 0; i < out.length; i++) out[i] = parseInt(s.slice(2 * i, 2 * i + 2), 16); return out; };
const addrWord = (a: string) => { const b = new Uint8Array(32); b.set(hexBytes(a), 12); return b; };
const cat = (...parts: Uint8Array[]) => { const o = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of parts) { o.set(p, i); i += p.length; } return o; };

/** EIP-712 typed data for eth_signTypedData_v4 (wallets) and `cast wallet sign --data` (CLI). */
export function buildTypedData(chainId: number, registry: string, m: SignoffMessage) {
  return {
    types: {
      EIP712Domain: [{ name: 'name', type: 'string' }, { name: 'version', type: 'string' }, { name: 'chainId', type: 'uint256' }, { name: 'verifyingContract', type: 'address' }],
      Signoff: [
        { name: 'processor', type: 'address' }, { name: 'circuitId', type: 'uint256' }, { name: 'ruleHash', type: 'bytes32' }, { name: 'jurisdiction', type: 'bytes32' },
        { name: 'effectiveDate', type: 'uint64' }, { name: 'outcomeBits', type: 'uint8' }, { name: 'gasCap', type: 'uint32' }, { name: 'factWidths', type: 'bytes' },
      ],
    },
    primaryType: 'Signoff' as const,
    domain: { name: 'RuleRegistry', version: '1', chainId, verifyingContract: registry },
    message: { ...m, circuitId: String(m.circuitId), effectiveDate: String(m.effectiveDate) },
  };
}

/** The digest the contract verifies, computed independently here. Must equal `registry.signoffDigest(...)`. */
export function signoffDigest(chainId: number, registry: string, m: SignoffMessage): string {
  const domainSep = k(cat(k(utf8(DOMAIN_TYPE)), k(utf8('RuleRegistry')), k(utf8('1')), word(BigInt(chainId)), addrWord(registry)));
  const structHash = k(cat(k(utf8(SIGNOFF_TYPE)), addrWord(m.processor), word(BigInt(m.circuitId)), hexBytes(m.ruleHash), hexBytes(m.jurisdiction), word(BigInt(m.effectiveDate)), word(BigInt(m.outcomeBits)), word(BigInt(m.gasCap)), k(hexBytes(m.factWidths))));
  return toHex(k(cat(new Uint8Array([0x19, 0x01]), domainSep, structHash)));
}

/** Gas cap = measured cost x 3, under the contract's global ceiling. `measured` is a gas estimate of one evaluation. */
export function gasCapFrom(measured: number): number {
  const cap = Math.ceil(measured * 3);
  if (cap > MAX_GAS_CAP) throw new Error(`measured cost ${measured} x 3 = ${cap} is above the global ceiling ${MAX_GAS_CAP}`);
  return cap;
}

export type Manifest = { status: string; ruleHash: string; jurisdictionHash: string; outcomeBits: number; factWidths: string; signable: { ok: boolean; blockers: string[] } };

/** A rule is signable only if its status is final, no open points remain, and a circuit was built. `testOnly` is for forks. */
export function signableOrReason(m: Manifest, testOnly: boolean): string | null {
  if (m.signable.ok) return null;
  if (testOnly) return null;
  return `this rule is not ready to sign: ${m.signable.blockers.join(' ')}`;
}
