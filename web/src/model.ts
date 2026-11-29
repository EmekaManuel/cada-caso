// Everything the page knows comes from here, and none of it touches the DOM so it can be tested in Node.
// Trust order: the CHAIN (registry, circuit) first; the published certified document is believed only after it
// reproduces the signed hash and the on-chain circuit; the questionnaire's table is computed from the circuit itself.
import { createPublicClient, http, type PublicClient } from 'viem';
import { registryAbi, deskAbi, SALE_STATUS } from './abi.ts';
import { readNetlist, readCircuitInfo, SEL, type Rpc } from '../../engine/src/chain.ts';
import { verifyRule, verifyRuleWithProgress, type VerifyResult } from '../../engine/src/verify.ts';
import { compileNetlist, evalAll, type CompiledNetlist } from '../../engine/src/netlist.ts';
import { layoutFromSizes, analyze, type Layout } from '../../engine/src/table.ts';
import { parseExpr } from '../../engine/src/expr.ts';
import { buildEveryCase, type EveryCase } from '../../engine/src/doc.ts';
import type { Rule } from '../../engine/src/rule.ts';
import { Questionnaire } from '../../engine/src/questionnaire.ts';
import type { Publication } from '../../engine/src/publication.ts';

export type Config = {
  chainId: number; chainName: string; rpcs: string[]; explorer?: string;
  registry: `0x${string}`; desk: `0x${string}`;
  docsBase: string;            // where the certified documents are published, relative to the page
  working?: string;            // set on test deployments, shown as a banner
  onChainUrl?: string;         // where the reference copy (stored on X Layer) is served; a mirror points visitors at it
};

export type Doc = Publication & {
  schema: string; title: string; description?: string; area?: string; jurisdiction: string; jurisdictionCode: string;
  facts: { id: string; kind: string; label: string; values: { id: string; label: string }[] }[];
  outcomes: { id: string; label: string; summary?: string }[];
  reasons: { id: string; label: string; explanation?: string }[];
  rows: { id: string; when: string; outcome: string; reason: string; basis: string; note?: string }[];
  wordings: { id: string; title: string; audience: string; intro?: string; outcomeText?: Record<string, string>; questions: { fact: string; text: string; help?: string; answers: { value: string; text: string }[] }[] }[];
  sources: string[]; layout: Record<string, number>; table: { cases: number; digest: string };
};

/** 'practitioner' = a lawyer signed the rule off. 'publisher' = a non-lawyer published it. Nothing may call a publisher's rule certified. */
export type SignerKind = 'practitioner' | 'publisher';

export type RuleOnChain = {
  ruleId: `0x${string}`; processor: `0x${string}`; circuitId: bigint; signer: `0x${string}`; ruleHash: `0x${string}`;
  jurisdiction: string; effectiveDate: bigint; registeredAt: bigint; nIn: number; nOut: number; outcomeBits: number;
  supersededEffective: bigint; successor: `0x${string}`; paused: boolean; pauseReason: string;
  saleStatus: string; price: bigint; platformShare: bigint; signerApproved: boolean; signerName: string; signerEnrolment: string;
  signerKind: SignerKind;
  draft: boolean; draftLabel: string;
};

export type LoadedRule = {
  chain: RuleOnChain; docText: string | null; doc: Doc | null; verify: VerifyResult | null; problem?: string;
  layout?: Layout; q?: Questionnaire; netlist?: CompiledNetlist;
};

export class Chain {
  client: PublicClient;
  cfg: Config;
  constructor(cfg: Config) {
    this.cfg = cfg;
    // fallback: first RPC, then the rest. A single operator being down should not take the page down.
    this.client = createPublicClient({ transport: http(cfg.rpcs[0]) });
  }
  rpc: Rpc = async (method, params) => (this.client as any).request({ method, params });
  async withFallback<T>(f: (c: PublicClient) => Promise<T>): Promise<T> {
    let last: unknown;
    for (const url of this.cfg.rpcs) {
      try { return await f(createPublicClient({ transport: http(url) })); } catch (e) { last = e; }
    }
    throw last;
  }

  async ruleIds(): Promise<`0x${string}`[]> {
    const n = Number(await this.client.readContract({ address: this.cfg.registry, abi: registryAbi, functionName: 'ruleCount' }));
    const out: `0x${string}`[] = [];
    for (let i = 0; i < n; i++) out.push(await this.client.readContract({ address: this.cfg.registry, abi: registryAbi, functionName: 'ruleIdAt', args: [BigInt(i)] }));
    return out;
  }

  async ruleCount(): Promise<number> { return Number(await this.client.readContract({ address: this.cfg.registry, abi: registryAbi, functionName: 'ruleCount' })); }
  async ruleIdAtIndex(i: number): Promise<`0x${string}`> { return this.client.readContract({ address: this.cfg.registry, abi: registryAbi, functionName: 'ruleIdAt', args: [BigInt(i)] }); }
  async minPrice(): Promise<bigint> { return this.client.readContract({ address: this.cfg.desk, abi: deskAbi, functionName: 'minPrice' }); }

  async ruleOnChain(ruleId: `0x${string}`): Promise<RuleOnChain> {
    const r = await this.client.readContract({ address: this.cfg.registry, abi: registryAbi, functionName: 'getRule', args: [ruleId] });
    if (r.registeredAt === 0n) throw new Error('This rule is not in the registry.');
    const [quote, signerApproved, current, periods] = await Promise.all([
      this.client.readContract({ address: this.cfg.desk, abi: deskAbi, functionName: 'quote', args: [ruleId] }),
      this.client.readContract({ address: this.cfg.registry, abi: registryAbi, functionName: 'isApproved', args: [r.signer] }),
      this.client.readContract({ address: this.cfg.registry, abi: registryAbi, functionName: 'identityOf', args: [r.signer] }),
      this.client.readContract({ address: this.cfg.registry, abi: registryAbi, functionName: 'periodsOf', args: [r.signer] }),
    ]);
    // The kind always comes from the signed rule. A certified rule names the lawyer as approved when it was
    // registered, so a later identity change never alters which lawyer a certificate names. A publisher's rule
    // shows the publisher wallet's current name (the operator may rename its publisher label).
    const at = periods.find((p) => p.from <= r.registeredAt && (p.to === 0n || r.registeredAt < p.to));
    const ident = r.signerKind === 1 ? current : (at?.identity ?? current);
    return {
      ruleId, processor: r.processor, circuitId: r.circuitId, signer: r.signer, ruleHash: r.ruleHash, jurisdiction: r.jurisdiction,
      effectiveDate: r.effectiveDate, registeredAt: r.registeredAt, nIn: r.nIn, nOut: r.nOut, outcomeBits: r.outcomeBits,
      supersededEffective: r.supersededEffective, successor: r.successor, paused: r.paused, pauseReason: r.pauseReason,
      saleStatus: SALE_STATUS[Number(quote[3])] ?? 'Unknown', price: quote[0], platformShare: quote[1],
      signerApproved, signerName: ident.name, signerEnrolment: ident.enrolment, signerKind: (r.signerKind === 1 ? 'publisher' : 'practitioner') as SignerKind, // the kind the rule was signed with
      draft: r.draft, draftLabel: r.draftLabel,
    };
  }

  async fetchDoc(ruleHash: string): Promise<string | null> {
    try {
      const res = await fetch(`${this.cfg.docsBase}/${ruleHash.toLowerCase()}.json`, { cache: 'no-store' });
      return res.ok ? (await res.text()).trim() : null;
    } catch { return null; }
  }

  /** Load a rule and run the full public check. Never throws for a bad rule: it reports the problem instead. */
  async loadRule(ruleId: `0x${string}`, progress?: (checked: number, total: number) => Promise<void>): Promise<LoadedRule> {
    const chain = await this.ruleOnChain(ruleId);
    const docText = await this.fetchDoc(chain.ruleHash);
    if (!docText) return { chain, docText: null, doc: null, verify: null, problem: 'The published rule document for this rule could not be loaded, so it cannot be checked or used here.' };
    const [netlistHex, info] = await Promise.all([readNetlist(this.rpc, chain.processor, chain.circuitId), readCircuitInfo(this.rpc, chain.processor, chain.circuitId)]);
    const input = { certifiedJson: docText, netlistHex, nInChain: info.nIn, nOutChain: info.nOut, signedRuleHash: chain.ruleHash, signedDraft: chain.draft, signedDraftLabel: chain.draftLabel };
    const verify = progress ? await verifyRuleWithProgress(input, progress) : verifyRule(input);
    if (!verify.ok) return { chain, docText, doc: null, verify, problem: 'This rule failed the public check. Do not rely on it.' };
    const doc = JSON.parse(docText) as Doc;
    const layout = layoutFromSizes(doc.facts.map((f) => f.id), doc.facts.map((f) => f.values.length), doc.outcomes.length, doc.reasons.length);
    // The questionnaire's table is computed from the verified on-chain circuit, not from anything we host.
    const netlist = compileNetlist(netlistHex, info.nIn, info.nOut);
    const words = new Uint32Array(2 ** info.nIn);
    evalAll(netlist, (base, w, count) => { for (let j = 0; j < count; j++) words[base + j] = w[j]!; });
    return { chain, docText, doc, verify, layout, q: new Questionnaire(layout, words), netlist };
  }

  /** Free evaluation on the chain, no wallet, no fee. Returns the output word. */
  async evalOnChain(processor: string, circuitId: bigint, nIn: number, input: number): Promise<number> {
    const bytes = Math.ceil(nIn / 8);
    let hex = ''; for (let i = 0; i < bytes; i++) hex += ((input >>> (8 * i)) & 255).toString(16).padStart(2, '0');
    const pad = (h: string) => h.padStart(64, '0');
    const data = SEL.eval + pad(circuitId.toString(16)) + pad('40') + pad(bytes.toString(16)) + hex.padEnd(Math.ceil(hex.length / 64) * 64, '0');
    const r = (await this.rpc('eth_call', [{ to: processor, data }, 'latest']) as string).slice(2);
    const len = parseInt(r.slice(64, 128), 16), out = r.slice(128, 128 + len * 2);
    let w = 0; for (let i = 0; i < len; i++) w |= parseInt(out.slice(2 * i, 2 * i + 2), 16) << (8 * i);
    return w >>> 0;
  }

  async certificate(id: bigint) {
    const [c, outcome, reason, ruleSuperseded, signerApproved, kind, draft, draftLabel] = await this.client.readContract({ address: this.cfg.desk, abi: deskAbi, functionName: 'certificate', args: [id] });
    return { c, outcome, reason, ruleSuperseded, signerApproved, signerKind: (kind === 1 ? 'publisher' : 'practitioner') as SignerKind, draft, draftLabel };
  }
  async certCount(): Promise<bigint> { return this.client.readContract({ address: this.cfg.desk, abi: deskAbi, functionName: 'certCount' }); }
}

/** Fee shown to the payer before they sign. Computed from chain data; there are no other fees on top of it but gas. */
export function describeFee(price: bigint, platformShare: bigint) {
  return { total: price, platform: platformShare, toRule: price - platformShare };
}

export const formatOkb = (wei: bigint): string => {
  const whole = wei / 10n ** 18n, frac = (wei % 10n ** 18n).toString().padStart(18, '0').replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : `${whole}`;
};

/**
 * The every-case view, rebuilt in the browser from the signed document, then checked against the circuit that was verified from
 * the chain. Nothing here is taken on trust from our hosting: if the rebuilt table differs from the circuit on any input, `agrees`
 * is false and the page says so instead of showing the rows.
 */
export function everyCaseOf(r: LoadedRule): { ec: EveryCase; agrees: boolean; mismatches: number } {
  const doc = r.doc!, q = r.q!;
  const facts = doc.facts.map((f) => ({ id: f.id, label: f.label, kind: f.kind as 'yes_no' | 'choice', values: f.values }));
  const rule = {
    format: 'rule/1', id: 'published', status: doc.status, statusNote: doc.statusNote, title: doc.title, area: doc.area ?? '', jurisdiction: doc.jurisdiction, jurisdictionCode: doc.jurisdictionCode,
    sources: doc.sources, facts, outcomes: doc.outcomes, reasons: doc.reasons, wordings: [], openPoints: [],
    rows: doc.rows.map((row) => ({ ...row, ast: parseExpr(row.when, facts) })),
  } as unknown as Rule;
  const a = analyze(rule);
  let mismatches = 0;
  for (let i = 0; i < a.words.length; i++) if (a.words[i] !== q.words[i]) mismatches++;
  return { ec: buildEveryCase(rule, a), agrees: mismatches === 0 && a.uncovered === 0, mismatches };
}

/** The signed review line of a final (non-draft) rule, e.g. "Reviewed by <lawyer>, ...". Never shown for a draft. */
export const reviewNoteOf = (draft: boolean, doc?: { statusNote?: string } | null): string =>
  !draft && doc?.statusNote?.startsWith('Reviewed by ') ? doc.statusNote : '';

/** What the rule's signer is called, in words that never overstate: a publisher is not a lawyer. Same place and size for both kinds. */
export function signerStatement(kind: SignerKind, name: string, enrolment: string, reviewNote = ''): string {
  const n = name.replace(/\.+$/, ''); // "Esq." must not produce "Esq.."
  if (kind === 'publisher') return reviewNote ? `Published by ${n}. ${reviewNote}` : `Published by ${n}. Not certified by a lawyer.`;
  return `Certified by ${n}${enrolment ? `, ${enrolment}` : ''}.`;
}
/** The noun for what a buyer receives: a lawyer-certified rule gives a certificate; a publisher's rule gives a record. */
export const recordNoun = (kind: SignerKind): string => (kind === 'publisher' ? 'record' : 'certificate');
/** The sentence a wording shows for an outcome: its own text if it has one, otherwise the rule's. */
export function outcomeSummary(doc: Doc, wordingIndex: number, outcomeIndex: number): string | undefined {
  const w = [...doc.wordings].sort((a, b) => a.id.localeCompare(b.id))[wordingIndex];
  const o = doc.outcomes[outcomeIndex];
  return (o && w?.outcomeText?.[o.id]) ?? o?.summary;
}
