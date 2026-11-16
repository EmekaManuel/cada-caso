import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { compileNetlist, NetlistError, encodeNand } from '../src/netlist.ts';
import { ROOT } from './helpers.ts';

const V = JSON.parse(readFileSync(resolve(ROOT, 'engine/test/vectors/tap-02-vectors.json'), 'utf8'));
const hexByte = (h: string) => parseInt(h || '00', 16);

test('simulator agrees with every combinational valid vector in TAP-02 (full truth tables)', () => {
  let checked = 0;
  for (const v of V.valid) {
    if (v.nState !== 0 || v.refs.length > 0 || !v.truthTable) continue; // LATCH / REF vectors are outside the rule subset
    const c = compileNetlist(v.netlist, v.nIn, v.nOut);
    for (const row of v.truthTable) { assert.equal(c.run(hexByte(row.inputs)), hexByte(row.outputs), `${v.name} input ${row.inputs}`); checked++; }
  }
  assert.ok(checked >= 256, `only ${checked} rows checked`);
});

test('rejects every ill-formed vector that falls inside the NAND-only subset', () => {
  const inSubset = ['unknown_opcode', 'truncated_record', 'nand_forward_reference', 'nOut_zero', 'output_is_an_input', 'more_outputs_than_elements'];
  const seen: string[] = [];
  for (const v of V.illFormed) {
    if (!inSubset.includes(v.name)) continue; // the two REF vectors are outside the rule subset
    assert.throws(() => compileNetlist(v.netlist, v.nIn, v.nOut), NetlistError, v.name); seen.push(v.name);
  }
  assert.deepEqual(seen.sort(), [...inSubset].sort());
});

test('rules may not use LATCH or REF records', () => {
  assert.throws(() => compileNetlist('0x01000002', 1, 1), NetlistError);
  assert.throws(() => compileNetlist('0x' + '02' + '00'.repeat(30), 1, 1), NetlistError);
});

test('encodeNand + compileNetlist: majority of three, all 8 inputs, LSB-first packing', () => {
  const nl = encodeNand([[2, 3], [3, 4], [2, 4], [5, 6], [8, 8], [9, 7]]);
  const c = compileNetlist(nl, 3, 1);
  for (let x = 0; x < 8; x++) assert.equal(c.run(x), ((x & 1) + ((x >> 1) & 1) + ((x >> 2) & 1)) >= 2 ? 1 : 0);
});
