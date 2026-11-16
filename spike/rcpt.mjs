// tiny receipt helper: node rcpt.mjs <gas|created|tapedout> < receipt.json
import { readFileSync } from 'node:fs';
const r = JSON.parse(readFileSync(0, 'utf8'));
const mode = process.argv[2];
if (r.status && r.status !== '0x1') { console.log('FAILED'); process.exit(1); }
if (mode === 'gas') console.log(parseInt(r.gasUsed, 16));
// CPUCreated(address indexed circuits, address indexed transistors, address indexed creator, ...): 4 topics, emitted by the factory
if (mode === 'created') { const l = r.logs.find((x) => x.topics.length === 4 && x.address.toLowerCase() === process.argv[3].toLowerCase()); console.log('0x' + l.topics[1].slice(-40), '0x' + l.topics[2].slice(-40)); }
// TapedOut(uint256 indexed circuitId, address indexed author, uint32 gateCount, uint32 nState)
if (mode === 'tapedout') { const l = r.logs.find((x) => x.topics[0] === process.argv[3]); console.log(parseInt(l.topics[1], 16)); }
