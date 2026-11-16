// Runs the page's own encoder/decoder (chain.js) against a chain and compares with the local simulator in toy.mjs.
// usage: node check-page-logic.mjs <rpc> <circuit> <id>
import { encodeEval, decodeBytes, packBits, unpackBits, ethCall } from './chain.js';
import { netlist, simulate, NIN, NOUT } from './toy.mjs';
const [rpc, circuit, id] = process.argv.slice(2);
let bad = 0;
for (let x = 0; x < 8; x++) {
  const bits = [x & 1, (x >> 1) & 1, (x >> 2) & 1];
  const { result } = await ethCall({ rpc, chainId: 196 }, circuit, encodeEval(id, packBits(bits)));
  const got = unpackBits(decodeBytes(result), NOUT)[0], want = simulate(netlist, NIN, NOUT, x);
  if (got !== want) bad++;
  console.log(bits.join(''), 'chain', got, 'local', want, got === want ? 'ok' : 'MISMATCH');
}
console.log(bad ? `${bad} mismatches` : 'page encoder/decoder agrees with the local simulator on all 8 inputs');
process.exit(bad ? 1 : 0);
