// Minimal read-only chain access for the tools and the web app: eth_call over JSON-RPC, and the few TapeOut/registry calls we use.
// Selectors confirmed against live bytecode: see docs/TAPEOUT.md.
export type Rpc = (method: string, params: unknown[]) => Promise<any>;

export function httpRpc(url: string): Rpc {
  return async (method, params) => {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
    const j = await res.json();
    if (j.error) throw new Error(`${method}: ${j.error.message}`);
    return j.result;
  };
}

const pad = (h: string) => h.padStart(64, '0');
const num = (n: number | bigint) => pad(BigInt(n).toString(16));
const strip = (h: string) => h.replace(/^0x/, '');

export const SEL = { netlist: '0x3fc4be56', circuitInfo: '0x084d60f1', eval: '0x934d06ea', getRule: '' };

export async function readNetlist(rpc: Rpc, processor: string, id: number | bigint): Promise<string> {
  const r = strip(await rpc('eth_call', [{ to: processor, data: SEL.netlist + num(id) }, 'latest']));
  const off = parseInt(r.slice(0, 64), 16) * 2, len = parseInt(r.slice(off, off + 64), 16);
  return '0x' + r.slice(off + 64, off + 64 + len * 2);
}
export async function readCircuitInfo(rpc: Rpc, processor: string, id: number | bigint) {
  const r = strip(await rpc('eth_call', [{ to: processor, data: SEL.circuitInfo + num(id) }, 'latest']));
  const w = (i: number) => parseInt(r.slice(64 * i, 64 * i + 64), 16);
  return { nIn: w(0), nOut: w(1), nState: w(2), gateCount: w(3) };
}
/** Gas estimate for one evaluation of the circuit on one input, from a dummy caller. */
export async function estimateEvalGas(rpc: Rpc, processor: string, id: number | bigint, nIn: number, input = 0): Promise<number> {
  const bytes = Math.ceil(nIn / 8);
  let packed = ''; for (let i = 0; i < bytes; i++) packed += ((input >>> (8 * i)) & 255).toString(16).padStart(2, '0');
  const data = SEL.eval + num(id) + num(64) + num(bytes) + packed.padEnd(Math.ceil(bytes / 32) * 64, '0');
  return parseInt(await rpc('eth_estimateGas', [{ to: processor, data }]), 16);
}
/** Evaluation cost depends on the input (measured: about 3% between inputs), so measure several and take the highest. */
export async function measureEvalGas(rpc: Rpc, processor: string, id: number | bigint, nIn: number, probes = 8): Promise<number> {
  const space = 2 ** nIn; let worst = 0;
  for (let i = 0; i < probes; i++) {
    const input = i === 0 ? 0 : i === 1 ? space - 1 : Math.floor(((i * 2654435761) >>> 0) % space);
    worst = Math.max(worst, await estimateEvalGas(rpc, processor, id, nIn, input));
  }
  return worst;
}
/** The rule hash the registry holds for a rule: word 4 of the returned Rule struct (processor, circuitId, signer, ruleHash). */
export async function readSignedRuleHash(rpc: Rpc, registry: string, ruleId: string): Promise<string> {
  const sel = '0x' + (await import('@noble/hashes/sha3')).keccak_256(new TextEncoder().encode('getRule(bytes32)')).slice(0, 4).reduce((s, b) => s + b.toString(16).padStart(2, '0'), '');
  const r = strip(await rpc('eth_call', [{ to: registry, data: sel + strip(ruleId) }, 'latest']));
  return '0x' + r.slice(64 * (1 + 3), 64 * (1 + 4));
}
