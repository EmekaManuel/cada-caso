// The canonical TABLE DIGEST, computable from a netlist alone (plus nIn and nOut, which the chain also stores).
//
//   for x = 0, 1, ..., 2^nIn - 1:                    (fixed input order: x is the input word, bit i of x = input i,
//                                                      exactly as eval() packs it)
//       w = the output word eval gives for x          (bit i of w = output i; the rule's outcome code is the low
//                                                      outcomeBits bits and the reason code is above it)
//       append w as ceil(nOut / 8) bytes, little-endian
//   digest = keccak256(all appended bytes)
//
// Invalid-input patterns are included. Nothing else goes in: no header, no length, no padding.
import { keccak_256 } from '@noble/hashes/sha3';
import { evalAll, type CompiledNetlist } from './netlist.ts';

export const toHex = (b: Uint8Array) => '0x' + Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

export function tableDigestOfNetlist(c: CompiledNetlist): string {
  const nb = Math.ceil(c.nOut / 8);
  const h = keccak_256.create();
  const buf = new Uint8Array(32 * nb * 2048); // 64 blocks of 32 inputs... flushed whenever full
  let used = 0;
  evalAll(c, (_base, words, count) => {
    for (let j = 0; j < count; j++) { const w = words[j]!; for (let k = 0; k < nb; k++) buf[used++] = (w >>> (8 * k)) & 255; }
    if (used + 32 * nb > buf.length) { h.update(buf.subarray(0, used)); used = 0; }
  });
  if (used) h.update(buf.subarray(0, used));
  return toHex(h.digest());
}
