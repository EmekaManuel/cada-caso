// Build the Cada Caso bounty (shrink circuit #6, "displayed price") from the circuit on chain. Sends nothing.
//   node scripts/bounty-cada-caso.mjs   -> prints shell variables for scripts/bounty-cada-caso.sh
import { createPublicClient, http, parseAbi } from 'viem';
import { compileNetlist } from '../engine/src/netlist.ts';
import { readFileSync } from 'node:fs';
const rpc = process.env.RPC ?? 'https://rpc.xlayer.tech', c = createPublicClient({ transport: http(rpc) });
const PROC = '0x804f00c9fdecbf32c38a73d6b304617d292dce0f', BOARD = '0xF7Fb86f9A35b4c8de9cC3E7dc7496B0f1cd6465C', DEP = '0xefC401011f9F52aBea61540D887411E497F394DF', CID = 6n;
const abi = parseAbi(['function circuitInfo(uint256) view returns (uint32,uint32,uint32,uint32)', 'function netlist(uint256) view returns (bytes)', 'function bountyCount() view returns (uint256)', 'function getTable(uint256) view returns (bytes)',
  'struct B { address requester; address token; uint96 reward; uint8 nIn; uint8 nOut; uint8 win; bool settled; uint32 maxGates; uint32 revealWindow; uint64 deadline; address table; uint32 commitCount; uint16 feeBps; uint32 best; string metadataURI; }', 'function getBounty(uint256) view returns (B)']);
const r = (address, functionName, args = []) => c.readContract({ address, abi, functionName, args });
const [nIn, nOut, , gates] = await r(PROC, 'circuitInfo', [CID]), hex = await r(PROC, 'netlist', [CID]);
const rule = JSON.parse(readFileSync('build/reviewed-ng-2026-12/consumer-displayed-price-nigeria/compiled.json', 'utf8'));
if (hex.toLowerCase() !== rule.netlist.toLowerCase() || nIn !== 6 || nOut !== 6 || gates !== 48) throw new Error('circuit #6 is not the expected displayed-price circuit');
const net = compileNetlist(hex, nIn, nOut), rows = Array.from({ length: 64 }, (_, x) => net.run(x)), table = '0x' + rows.map((v) => v.toString(16).padStart(2, '0')).join('');
const meta = { title: 'Cada Caso: shrink a consumer price rule',
  description: 'From Cada Caso, posted by its publisher wallet. Cada Caso turns Nigerian legal rules into NAND circuits on X Layer. This is the logic of "Does the checkout price exceed the displayed price?" (FCCPA 2018, s115). Its circuit, #6 on processor 0x804f00c9fdecbf32c38a73d6b304617d292dce0f, uses 48 gates. Match all 64 rows in 47 gates or fewer; the smallest wins. Each pair of input bits is one answer: 0, 1 or 2, low bit first. 3 is unused and must return 63, which means invalid input. Scope: 0 within, 1 outside, 2 uncertain. Display: 0 adequate, 1 missing, 2 uncertain. Charge: 0 above, 1 not above, 2 uncertain. Outputs: a 3-bit result code, then a 3-bit reason code. Winning does not change or certify the published rule and is not legal advice. Cada Caso and TapeBounty are run by the same team.',
  inputLabels: ['scope bit 0', 'scope bit 1', 'display bit 0', 'display bit 1', 'charge bit 0', 'charge bit 1'], outputLabels: ['result 0', 'result 1', 'result 2', 'reason 0', 'reason 1', 'reason 2'], spec: { kind: 'table', source: '' } };
// The description above must match the rule's own encoding.
const doc = JSON.parse(readFileSync('build/reviewed-ng-2026-12/consumer-displayed-price-nigeria/certified-document.json', 'utf8'));
const want = [['consumer_transaction', ['within', 'outside', 'uncertain']], ['adequate_display', null], ['charge_comparison', ['above', null, 'uncertain']]];
doc.facts.forEach((f, i) => { if (f.id !== want[i][0] || f.values.length !== 3) throw new Error('fact order changed: ' + f.id); });
if (meta.description.length > 2000) throw new Error('description too long');
console.error(JSON.stringify(doc.facts.map((f) => [f.id, f.values.map((v) => v.id)])), 'outcomeBits', rule.outcomeBits, 'row 3 ->', rows[3]);
for (let x = 0; x < 64; x++) { const bad = [x & 3, (x >> 2) & 3, x >> 4].includes(3); if (bad !== (rows[x] === 63)) throw new Error('row ' + x + ' does not match the invalid-input description'); }
const n = await r(BOARD, 'bountyCount'); let dup = '';
for (let i = 0n; i < n; i++) if ((await r(BOARD, 'getBounty', [i])).requester.toLowerCase() === DEP.toLowerCase() && (await r(BOARD, 'getTable', [i])) === table) dup = String(i);
console.log(`TABLE=${table}\nMETA='data:application/json;base64,${Buffer.from(JSON.stringify(meta)).toString('base64')}'\nDUP=${dup}`);
