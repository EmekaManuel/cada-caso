// Minimal chain reader. No libraries, no outside hosts except the chain itself.
// eval(uint256,bytes) selector 0x934d06ea (confirmed in docs/TAPEOUT.md).
const pad32 = (hex) => hex.padStart(64, '0');
export function encodeEval(id, inputBytesHex) {
  const data = inputBytesHex.replace(/^0x/, '');
  const len = data.length / 2;
  const padded = data.padEnd(Math.ceil(data.length / 64) * 64, '0');
  return '0x934d06ea' + pad32(BigInt(id).toString(16)) + pad32('40') + pad32(len.toString(16)) + padded;
}
export function decodeBytes(ret) {
  const h = ret.replace(/^0x/, '');
  const off = parseInt(h.slice(0, 64), 16) * 2;
  const len = parseInt(h.slice(off, off + 64), 16);
  return h.slice(off + 64, off + 64 + len * 2);
}
// Pack input bits LSB-first into bytes (TAP-02 section 5).
export function packBits(bits) {
  const out = new Array(Math.ceil(bits.length / 8)).fill(0);
  bits.forEach((b, i) => { if (b) out[i >> 3] |= 1 << (i & 7); });
  return out.map((x) => x.toString(16).padStart(2, '0')).join('');
}
export function unpackBits(hex, n) {
  const bytes = hex.match(/../g) || [];
  return Array.from({ length: n }, (_, i) => ((parseInt(bytes[i >> 3] || '00', 16) >> (i & 7)) & 1));
}
// Read through the visitor's wallet if there is one, otherwise the public RPC.
export async function ethCall(cfg, to, data) {
  const req = { method: 'eth_call', params: [{ to, data }, 'latest'] };
  if (typeof window !== 'undefined' && window.ethereum && !cfg.forceRpc) {
    const chainId = await window.ethereum.request({ method: 'eth_chainId' });
    if (parseInt(chainId, 16) === cfg.chainId) return { result: await window.ethereum.request(req), via: 'wallet' };
  }
  const res = await fetch(cfg.rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, ...req }) });
  const j = await res.json();
  if (j.error) throw new Error(j.error.message);
  return { result: j.result, via: 'public RPC' };
}
