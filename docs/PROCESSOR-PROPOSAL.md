# The real processor (owner's decision, 2026-11-16; name and story approved)

Nothing here is sent. Every number was measured on a fork of live X Layer by `bash scripts/processor-sequence-fork.sh` (the whole launch sequence) and `bash scripts/processor-fork.sh` (one creation and mint, and the three facts). **PERMANENT** means there is no setter after `createCPU`.

## Parameters

| | Value | |
|---|---|---|
| Name | **Cada Caso** | **PERMANENT**, approved by the owner. |
| Symbol | **CASO** | **PERMANENT**, approved by the owner. |
| Supply cap | **2,000,000**, one cap shared by NAND and LATCH | **PERMANENT** |
| Mint price | **0.005 BEM** (500,000 base units) per transistor | **PERMANENT** |
| Creator (receives all mint proceeds) | the wallet that signs `createCPU`: the deployer | **PERMANENT** |
| Story | the owner's text, below | **PERMANENT** |

Story (the owner's approved text, **318 UTF-8 bytes**, accepted by the factory on a fork):
> Cada Caso means 'every case'. It publishes legal rules as small logic circuits. For each rule, the full table of cases is public and anyone can check it. Anyone can add a circuit to this collection, so a circuit here is a recognised rule only if the Cada Caso registry lists it. Check the registry, not the collection.

The exact story was accepted on a fork and read back byte for byte from the **transistors contract, storage slot 10**. The factory also accepted probe stories of 1,000, 5,000, 20,000 and 100,000 bytes; this does not establish an unlimited length. The exact story creation used **933,122 gas**. The rehearsal now exits with failure if the stored bytes differ or cannot be found. No mainnet transaction has been proposed or signed by this work.


## A larger cap costs nothing extra (confirmed)

`createCPU` with supply 1,000,000, 2,000,000 and 100,000,000: **706,201 gas each and 0.1 BEM each**. The deploy fee is flat and the supply is just a stored number.

## Gate counts and the BEM to hold (mint per circuit, tape out, withdraw, repeat)

| Circuit | Gates | Mint cost (gates x 0.005 + 0.01 fee) | Refunded on `withdraw()` |
|---|---:|---:|---:|
| Site host (3-input toy) | 6 | 0.04 BEM | 0.03 BEM |
| Data-protection rule (NDPC draft) | 47 | 0.245 BEM | 0.235 BEM |
| Lagos notice-to-quit rule (with both wordings) | 84 | 0.43 BEM | 0.42 BEM |
| (library fixture, tests only, not for mainnet) | 72 | | |

Measured on the fork, in that order: the deployer's BEM balance never fell below **0.55 BEM under its starting balance**. So:

- **BEM you must hold before creating the processor: 0.55 BEM** (0.10 deploy fee, 0.43 for the largest mint, and 0.02 of protocol fees from the two earlier mints, which are not refunded). I would hold **0.7 BEM** for slack. At the spot price (about 0.1187 OKB per BEM) that is about **0.08 OKB**.
- **Net BEM spent for the three circuits: 0.13 BEM** (0.10 deploy fee + 3 protocol fees of 0.01), about **0.015 OKB**.
- **OKB:** the tape-out fee is 0.0013 per circuit (0.0039 for three), plus gas, which is tiny.
- **Per further rule:** mint its gate count at 0.005 BEM, tape out, withdraw. A 300-gate rule is 1.51 BEM temporarily and costs 0.01 BEM.
- This is on top of the stage 2 spike on a throwaway processor (about 0.116 BEM).

## Why these numbers (the owner's reasoning, with one check)

- The registry is keyed by processor and circuit, and the registry accepts a circuit on **any** processor, so if someone ever exhausted this supply we would create a second processor and carry on. Protection only has to make griefing pointless. **Confirmed true of the contracts:** `ruleIdOf(processor, circuitId)`, and `registerRule` checks `factory.isCPU(processor)`, nothing about which processor.
- Buying everything not yet minted costs about **9,993 BEM** (2,000,000 minus 137 minted, times 0.005). All BEM in existence was 16,129 when I read it (2026-11-16): about 62%. The only market I found holds about 2,596 BEM. If BEM's supply grows a lot this shrinks, and nothing can be changed afterwards, but it does not matter much given the second-processor remedy.
- Anyone taping junk into the collection pays us 0.005 BEM per gate: the proceeds go to the creator.

## The three facts (re-checked)

1. **Mint proceeds go to the creator** (`owed(creator)`, pulled with `withdraw()`); the protocol takes 0.01 BEM per mint call.
2. **Minting cannot be restricted, and nothing can change after creation**: none of 14 restriction, ownership, price, cap or upgrade functions exist in the live transistor code, whose beacon has no owner. A stranger minted without permission.
3. **NAND and LATCH share one cap** (minting 5 LATCH raised `minted()` by 5).

## Current decisions and remaining deployment work

Name **Cada Caso**, symbol **CASO**, supply **2,000,000**, mint price **0.005 BEM**, and the story above are approved and live in `scripts/processor-params.env`. Both rehearsal scripts read that file. The full 318-byte story was accepted before any real transaction proposal.

Accepted funding figures are about **0.8 BEM and 0.12 OKB** on the deployer. **Update (2026-11-16): the deployer can be funded with OKB only.** The BEM is bought from the terminal with `scripts/swap-bem.sh` (see docs/TAPEOUT.md section 9.3). At the price read that day, 0.0954 OKB buys about 0.84 BEM, so the deployer needs roughly **0.0954 + 0.12 = about 0.22 OKB**; fund **0.25 OKB** for slack, then read the quote again before swapping. The measured low point is **0.55 BEM**, not 0.53. Balances and fees must be read again immediately before a real launch.

The real processor, its circuits, Cada Caso registry, desk, site container and DeWEB publication are **not yet deployed**. **Nothing is transferred to the admin until the owner confirms that address.** Mainnet calls still need the owner's review of the exact call and current cost, and the owner's signature.
