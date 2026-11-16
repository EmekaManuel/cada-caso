// Independent TAP-02 netlist tools (combinational, NAND-only subset). Written from TAP-02 sections 2-5,
// deliberately NOT sharing code with TapeSynth so that "synthesizer output == truth table" is a real check.
export class NetlistError extends Error {}

export type CompiledNetlist = {
  nIn: number; nOut: number; nGates: number; nSignals: number;
  a: Uint32Array; b: Uint32Array;
  /** One beat: input bits packed LSB-first into an integer, output bits packed the same way. */
  run: (input: number) => number;
};

export function hexToBytes(hex: string): Uint8Array {
  const h = hex.startsWith('0x') ? hex.slice(2) : hex;
  if (h.length % 2 || /[^0-9a-fA-F]/.test(h)) throw new NetlistError('not hex');
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(2 * i, 2 * i + 2), 16);
  return out;
}
export function bytesToHex(b: Uint8Array): string {
  return '0x' + Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

/** Encode NAND records: opcode 0x00, a:u24, b:u24 (TAP-02 section 2). */
export function encodeNand(gates: [number, number][]): string {
  const out = new Uint8Array(gates.length * 7);
  gates.forEach(([a, b], i) => {
    out[i * 7] = 0;
    for (let k = 0; k < 3; k++) { out[i * 7 + 1 + k] = (a >> (16 - 8 * k)) & 255; out[i * 7 + 4 + k] = (b >> (16 - 8 * k)) & 255; }
  });
  return bytesToHex(out);
}

/**
 * Parse and validate a netlist that must be pure NAND (rules are combinational: no LATCH, no REF).
 * Enforces TAP-02 section 3 conditions 1-4 for this subset.
 */
export function compileNetlist(hex: string, nIn: number, nOut: number): CompiledNetlist {
  const bytes = hexToBytes(hex);
  if (nOut < 1) throw new NetlistError('nOut must be at least 1');
  if (bytes.length % 7 !== 0) throw new NetlistError('netlist length is not a whole number of 7-byte NAND records (LATCH/REF records or a truncated record)');
  const nGates = bytes.length / 7;
  const a = new Uint32Array(nGates), b = new Uint32Array(nGates);
  for (let g = 0; g < nGates; g++) {
    const p = g * 7;
    if (bytes[p] !== 0) throw new NetlistError(`record ${g}: opcode 0x${bytes[p]!.toString(16)} is not NAND; rules may not use LATCH or REF`);
    a[g] = (bytes[p + 1]! << 16) | (bytes[p + 2]! << 8) | bytes[p + 3]!;
    b[g] = (bytes[p + 4]! << 16) | (bytes[p + 5]! << 8) | bytes[p + 6]!;
    const own = 2 + nIn + g; // index of the signal this gate produces
    if (a[g]! >= own || b[g]! >= own) throw new NetlistError(`record ${g}: NAND reads a signal that does not exist yet (future signal)`);
  }
  if (nGates < nOut) throw new NetlistError('too few signals for outputs (outputs must be element outputs, never inputs or constants)');
  const nSignals = 2 + nIn + nGates;
  const s = new Uint8Array(nSignals);
  s[1] = 1;
  const base = nSignals - nOut;
  const run = (input: number): number => {
    for (let i = 0; i < nIn; i++) s[2 + i] = (input >>> i) & 1;
    for (let g = 0; g < nGates; g++) s[2 + nIn + g] = 1 - (s[a[g]!]! & s[b[g]!]!);
    let out = 0;
    for (let i = 0; i < nOut; i++) out |= s[base + i]! << i;
    return out >>> 0;
  };
  return { nIn, nOut, nGates, nSignals, a, b, run };
}

/** Longest NAND path from an input or constant to any output (levels of logic). */
export function depth(c: CompiledNetlist): number {
  const d = new Uint32Array(c.nSignals);
  for (let g = 0; g < c.nGates; g++) d[2 + c.nIn + g] = 1 + Math.max(d[c.a[g]!]!, d[c.b[g]!]!);
  let m = 0;
  for (let i = 0; i < c.nOut; i++) m = Math.max(m, d[c.nSignals - c.nOut + i]!);
  return m;
}

const LANE = [0xaaaaaaaa, 0xcccccccc, 0xf0f0f0f0, 0xff00ff00, 0xffff0000];

/**
 * Evaluate EVERY input, 32 at a time (bit-parallel: one machine word carries 32 inputs through each gate).
 * visit(base, words, count): words[j] is the output word for input base + j, for j < count. Exhaustive, never sampled.
 * 24 input bits (16.7M cases) takes about a second for a few hundred gates.
 */
export function evalAll(c: CompiledNetlist, visit: (base: number, words: Uint32Array, count: number) => void, start = 0, end = 2 ** c.nIn): void {
  const { nIn, nOut, nGates, nSignals, a, b } = c;
  const size = Math.min(end, 2 ** nIn);
  const s = new Int32Array(nSignals);
  s[1] = -1;
  const out = new Uint32Array(32);
  const base0 = nSignals - nOut;
  for (let base = start; base < size; base += 32) {
    for (let i = 0; i < nIn; i++) s[2 + i] = i < 5 ? LANE[i]! : ((base >>> i) & 1 ? -1 : 0);
    for (let g = 0; g < nGates; g++) s[2 + nIn + g] = ~(s[a[g]!]! & s[b[g]!]!);
    const count = Math.min(32, size - base);
    out.fill(0, 0, count);
    for (let i = 0; i < nOut; i++) { const w = s[base0 + i]!; for (let j = 0; j < count; j++) out[j]! |= ((w >>> j) & 1) << i; }
    visit(base, out, count);
  }
}
