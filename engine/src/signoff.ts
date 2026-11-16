// Sign-off helpers shared by the signing tool and the web app. Pure functions, no Node APIs.
import { keccak_256 } from '@noble/hashes/sha3';
import { toHex } from './digest.ts';
import { validPublication, type Publication } from './publication.ts';

export const MAX_GAS_CAP = 50_000_000;
export const SIGNOFF_TYPE = 'Signoff(address processor,uint256 circuitId,bytes32 ruleHash,bytes32 jurisdiction,uint64 effectiveDate,uint8 outcomeBits,bytes factWidths,bool draft,string draftLabel)';
const DOMAIN_TYPE = 'EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)';

export type SignoffMessage = {
  processor: string; circuitId: string | number | bigint; ruleHash: string; jurisdiction: string;
  effectiveDate: number | string | bigint; outcomeBits: number; factWidths: string; draft: boolean; draftLabel: string;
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
        { name: 'effectiveDate', type: 'uint64' }, { name: 'outcomeBits', type: 'uint8' }, { name: 'factWidths', type: 'bytes' },
        { name: 'draft', type: 'bool' }, { name: 'draftLabel', type: 'string' },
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
  const structHash = k(cat(k(utf8(SIGNOFF_TYPE)), addrWord(m.processor), word(BigInt(m.circuitId)), hexBytes(m.ruleHash), hexBytes(m.jurisdiction), word(BigInt(m.effectiveDate)), word(BigInt(m.outcomeBits)), k(hexBytes(m.factWidths)), word(m.draft ? 1n : 0n), k(utf8(m.draftLabel))));
  return toHex(k(cat(new Uint8Array([0x19, 0x01]), domainSep, structHash)));
}

/**
 * The gas cap is NOT signed (it is checked by the registry at registration and can be raised later by the signer or the circuit's
 * owner). This suggests one: the highest cost measured over several inputs, times 3, under the global ceiling. The registry demands
 * at least 2x its own measurement, so 3x leaves room.
 */
export function gasCapFrom(measured: number): number {
  const cap = Math.ceil(measured * 3);
  if (cap > MAX_GAS_CAP) throw new Error(`measured cost ${measured} x 3 = ${cap} is above the global ceiling ${MAX_GAS_CAP}`);
  return cap;
}

export type Manifest = { status: string; ruleHash: string; jurisdictionHash: string; outcomeBits: number; factWidths: string; signable: { ok: boolean; blockers: string[] } };

/** A rule is signable only if its status is final, no open points remain, and a circuit was built. `testOnly` is for forks. */
export function signableOrReason(m: Manifest, testOnly: boolean): string | null {
  if (testOnly) return null;
  if (m.status === 'final' && m.signable.ok && m.signable.blockers.length === 0) return null;
  return `this rule is not ready to sign: ${m.signable.blockers.join(' ')}`;
}

/** Only explicitly requested publisher drafts can bypass final-status/open-point blockers. Never bypass synthesis. */
export function publisherDraftOrReason(m: Manifest & Publication & { verification?: { exhaustive: boolean; mismatches?: number }; netlist?: string }, doc: Publication, as: string): string | null {
  if (as !== 'publisher') return '--publish-draft requires --as publisher; a draft cannot be certified by a lawyer';
  if (!validPublication(doc) || !doc.draft || m.status !== 'draft' || m.draft !== doc.draft || m.draftLabel !== doc.draftLabel || m.statusNote !== doc.statusNote) return '--publish-draft requires a draft with its complete signed label matching the compiled manifest';
  if (!m.netlist || !m.verification?.exhaustive || m.verification.mismatches !== 0) return '--publish-draft requires a built circuit exhaustively verified on every input';
  return null;
}

const dateOf = (t: number | string | bigint) => new Date(Number(t) * 1000).toISOString().slice(0, 10);

/**
 * What the lawyer is told they are signing, in plain words, shown ABOVE any raw field. Built from the certified document the
 * public page also shows, never from the raw hex, so what is read is what is signed. Nobody should approve a screen of hex.
 */
export function plainSummary(doc: { title: string; jurisdiction: string; jurisdictionCode: string; draft?: boolean; draftLabel?: string; statusNote?: string; table: { cases: number }; rows: unknown[]; wordings: unknown[] },
  m: SignoffMessage, ruleHash: string, chainId: number, as: 'practitioner' | 'publisher' = 'practitioner'): string[] {
  const stand = as === 'publisher'
    ? ['  You are PUBLISHING this rule. You are not certifying it as a lawyer. It will be shown everywhere as', '  "Published by <your name>. Not certified by a lawyer." Nothing may call it certified.',
       '  Your signature is public and permanent. You can replace the rule later; you cannot withdraw the signature.']
    : ['  By signing you state that this rule correctly applies the law above, as it stands on the date shown, to every answer combination', '  it covers. Your signature is public and permanent. You can replace the rule later; you cannot withdraw the signature.'];
  return [
    as === 'publisher' ? 'YOU ARE ABOUT TO PUBLISH THIS RULE (NOT AS A LAWYER)' : 'YOU ARE ABOUT TO SIGN OFF THIS RULE',
    '',
    ...(doc.draft ? [`  ${doc.draftLabel}`, `  ${doc.statusNote ?? ''}`, ''] : []),
    `  Rule:            ${doc.title}`,
    `  Law / place:     ${doc.jurisdiction} (${doc.jurisdictionCode})`,
    `  In force from:   ${dateOf(m.effectiveDate)}`,
    `  Cases covered:   ${doc.table.cases.toLocaleString('en-GB')} possible answer combinations, every one checked against the circuit on the chain`,
    `  Decision rows:   ${doc.rows.length}, in ${doc.wordings.length} wording${doc.wordings.length === 1 ? '' : 's'}`,
    `  Document hash:   ${ruleHash}`,
    '',
    ...stand,
    `  The document hash is a fingerprint of the full rule text. Anyone can check it against the published document.`,
    `  This signature works only for chain ${chainId} and the one registry named below. It cannot be reused elsewhere.`,
  ];
}
