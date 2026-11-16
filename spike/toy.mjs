// Toy circuit for the chain spike: majority(a,b,c), built from 6 NAND gates.
// Signals: 0=const0 1=const1 2=a 3=b 4=c, then one signal per gate in record order.
// The output is the last signal, as TAP-02 requires.
const u24 = (n) => n.toString(16).padStart(6, '0');
export const NIN = 3, NOUT = 1;
export const gates = [
  [2, 3], // 5  x = NAND(a,b)
  [3, 4], // 6  y = NAND(b,c)
  [2, 4], // 7  z = NAND(a,c)
  [5, 6], // 8  n1 = NAND(x,y)
  [8, 8], // 9  u = NOT n1 = x AND y
  [9, 7], // 10 out = NAND(u,z) = NOT(x AND y AND z) = majority
];
export const netlist = '0x' + gates.map(([a, b]) => '00' + u24(a) + u24(b)).join('');

// Independent local simulator following TAP-02 section 4 (combinational case).
export function simulate(nl, nIn, nOut, inputs) {
  const b = Buffer.from(nl.slice(2), 'hex');
  const s = [0, 1];
  for (let i = 0; i < nIn; i++) s.push((inputs >> i) & 1);
  for (let p = 0; p < b.length; p += 7) {
    if (b[p] !== 0) throw new Error('toy simulator handles NAND only');
    const a = b.readUIntBE(p + 1, 3), c = b.readUIntBE(p + 4, 3);
    if (a >= s.length || c >= s.length) throw new Error('forward reference');
    s.push(1 - (s[a] & s[c]));
  }
  let out = 0;
  for (let i = 0; i < nOut; i++) out |= s[s.length - nOut + i] << i;
  return out;
}

if (process.argv[1].endsWith('toy.mjs')) {
  const maj = (x) => ((x & 1) + ((x >> 1) & 1) + ((x >> 2) & 1) >= 2 ? 1 : 0);
  let ok = true;
  for (let x = 0; x < 8; x++) { const g = simulate(netlist, NIN, NOUT, x); if (g !== maj(x)) ok = false; console.log(x.toString(2).padStart(3, '0'), '->', g); }
  console.log(ok ? 'toy netlist matches majority on all 8 inputs' : 'MISMATCH');
  console.log('netlist', netlist, 'bytes', (netlist.length - 2) / 2, 'NAND', gates.length);
  if (!ok) process.exit(1);
}
