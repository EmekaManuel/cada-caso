# Table digest: canonical definition

The table digest identifies what a circuit computes. It can be recomputed from the circuit alone, with no rule file, no local build and no trust in us.

**Inputs:** the netlist (`circuits.netlist(id)`), `nIn` and `nOut` (`circuits.circuitInfo(id)`). The netlist must be NAND-only (rules never use LATCH or REF).

**Definition**

```
bytes = empty
for x = 0, 1, 2, ..., 2^nIn - 1:                 # fixed input order
    # input word x: bit i of x is input i (least significant bit first, as eval() packs inputs)
    w = output word of the circuit on x           # TAP-02 section 4: bit i of w is output i, i.e. signal S - nOut + i
    append w as ceil(nOut / 8) bytes, least significant byte first
digest = keccak256(bytes)
```

- Every input is included, so invalid-input patterns are part of the digest.
- Outputs are the raw output word: for a rule, the **outcome code** is the low `outcomeBits` bits and the **reason code** is the next `reasonBits` bits. The digest needs neither number: it hashes the whole word.
- No header, length prefix or padding.
- keccak256 is the original Keccak (the one Solidity's `keccak256` and `cast keccak` use), not NIST SHA3-256.

**Three independent implementations agree** and are tested: `engine/src/digest.ts` (bit-parallel, streaming), the plain scalar loop in `engine/test/verify.test.ts`, and `scripts/check-digest.py` with Foundry's `cast keccak`.

**Pinned example:** the 3-input majority circuit of the stage 2 spike (6 NAND, netlist `0x000000020000030000000300000400000002000004000000050000060000000800000800000009000007`) has the eight output bytes `00 00 00 01 00 01 01 01` for inputs 0..7, and its digest is the keccak-256 of those 8 bytes.

**Where it is used:** the rule hash covers the digest (via `certified-document.json`). The "verify this rule" check recomputes it from the on-chain netlist and compares it with the certified document, whose own hash must equal the signed rule hash. Cost: 2^nIn evaluations, about one second at 24 bits in a modern browser using the bit-parallel method of `evalAll` in `engine/src/netlist.ts`.
