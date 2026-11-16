// "Verify this rule": everything a browser (or the signing tool) does to check a rule against the CHAIN.
// Pure functions, no Node APIs, so the same file runs in the web app. Inputs come from the chain and from the
// published certified document; nothing is read from a local build.
import { keccak_256 } from '@noble/hashes/sha3';
import { canonicalJson, HASH_SCHEMA } from './hash.ts';
import { validPublication } from './publication.ts';
import { compileNetlist, NetlistError, type CompiledNetlist } from './netlist.ts';
import { tableDigestOfNetlist, tableDigestWithProgress, toHex } from './digest.ts';
import { MAX_INPUT_BITS } from './table.ts';

export type VerifyInput = {
  certifiedJson: string;          // the published certified-document.json, exactly as published
  netlistHex: string;             // circuits.netlist(id), read back from the chain
  nInChain: number; nOutChain: number; // circuits.circuitInfo(id)
  signedRuleHash: string;         // the rule hash the lawyer signed, from the registry
  signedDraft?: boolean; signedDraftLabel?: string; // registry fields, when verifying a registered rule
};
export type Check = { name: string; ok: boolean; detail: string };
export type VerifyResult = { ok: boolean; checks: Check[]; tableDigest?: string; circuitDigest?: string };

function* verification(i: VerifyInput): Generator<CompiledNetlist, VerifyResult, string> {
  const checks: Check[] = [];
  const add = (name: string, ok: boolean, detail: string) => { checks.push({ name, ok, detail }); return ok; };
  const done = (): VerifyResult => ({ ok: checks.every((c) => c.ok), checks });

  let doc: any;
  try { doc = JSON.parse(i.certifiedJson); } catch { add('certified document parses', false, 'not valid JSON'); return done(); }
  if (!add('certified document has the expected schema', doc?.schema === HASH_SCHEMA, `schema = ${doc?.schema}`)) return done();
  if (!add('signed publication status and draft label are complete', validPublication(doc), doc?.draftLabel || `status = ${doc?.status}`)) return done();
  if (i.signedDraft !== undefined || i.signedDraftLabel !== undefined) {
    add('draft flag and exact label match the registry', doc.draft === i.signedDraft && doc.draftLabel === i.signedDraftLabel, doc.draftLabel || 'final or test content');
  }

  const canonical = canonicalJson(doc);
  add('certified document is in canonical form', canonical === i.certifiedJson.trim(), canonical === i.certifiedJson.trim() ? 'yes' : 'the published text differs from its canonical form');
  const hash = toHex(keccak_256(new TextEncoder().encode(canonical)));
  const hashOk = add('hash of the certified document equals the signed rule hash', hash.toLowerCase() === i.signedRuleHash.toLowerCase(), `computed ${hash}, signed ${i.signedRuleHash}`);

  const nIn = doc.layout?.nIn, nOut = doc.layout?.nOut;
  add('input and output counts match the chain', nIn === i.nInChain && nOut === i.nOutChain, `document ${nIn}/${nOut}, chain ${i.nInChain}/${i.nOutChain}`);
  if (!add('rule is within the size limit', Number.isInteger(nIn) && nIn >= 0 && nIn <= MAX_INPUT_BITS, `${nIn} input bits, limit ${MAX_INPUT_BITS}`)) return done();

  let net;
  try { net = compileNetlist(i.netlistHex, i.nInChain, i.nOutChain); add('netlist from the chain is well-formed (NAND only)', true, `${net.nGates} gates`); }
  catch (e) { add('netlist from the chain is well-formed (NAND only)', false, e instanceof NetlistError ? e.message : String(e)); return done(); }

  const circuitDigest = yield net;
  add('document lists every input', doc.table?.cases === 2 ** nIn, `${doc.table?.cases} cases, expected ${2 ** nIn}`);
  const same = add('the on-chain circuit, run on every input, reproduces the certified table', circuitDigest === doc.table?.digest, `circuit ${circuitDigest}, certified ${doc.table?.digest}`);
  return { ok: hashOk && same && checks.every((c) => c.ok), checks, tableDigest: doc.table?.digest, circuitDigest };
}

export function verifyRule(i: VerifyInput): VerifyResult {
  const steps = verification(i), first = steps.next();
  return first.done ? first.value : steps.next(tableDigestOfNetlist(first.value)).value as VerifyResult;
}

export async function verifyRuleWithProgress(i: VerifyInput, progress: (checked: number, total: number) => Promise<void>): Promise<VerifyResult> {
  const steps = verification(i), first = steps.next();
  return first.done ? first.value : steps.next(await tableDigestWithProgress(first.value, progress)).value as VerifyResult;
}
