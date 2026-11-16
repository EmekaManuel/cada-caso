#!/usr/bin/env python3
"""Independent re-computation of a rule's table digest. Shares no code with the engine.

Reads compiled.json, simulates the NAND netlist on every input in plain Python (TAP-02 section 4),
writes the output words as little-endian bytes in input order, and hashes them with Foundry's `cast keccak`.
Usage: python3 -I scripts/check-digest.py build/<rule>/compiled.json
"""
import json, subprocess, sys

m = json.load(open(sys.argv[1]))
nl = bytes.fromhex(m["netlist"][2:])
n_in, n_out = m["nIn"], m["nOut"]
gates = [(int.from_bytes(nl[p+1:p+4], "big"), int.from_bytes(nl[p+4:p+7], "big")) for p in range(0, len(nl), 7)]
assert all(nl[p] == 0 for p in range(0, len(nl), 7)), "only NAND records are allowed"
nb = (n_out + 7) // 8
out = bytearray()
for x in range(1 << n_in):
    s = [0, 1] + [(x >> i) & 1 for i in range(n_in)]
    for a, b in gates:
        s.append(1 - (s[a] & s[b]))
    w = sum(s[len(s) - n_out + i] << i for i in range(n_out))
    out += w.to_bytes(nb, "little")
digest = subprocess.check_output(["cast", "keccak", "0x" + out.hex()]).decode().strip()
print("python digest :", digest)
print("manifest digest:", m["tableDigest"])
sys.exit(0 if digest == m["tableDigest"] else 1)
