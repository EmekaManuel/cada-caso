# The real processor (owner's decision, 2026-11-16; name and story pending)

Nothing here is sent. Every number was measured on a fork of live X Layer by `bash scripts/processor-sequence-fork.sh` (the whole launch sequence) and `bash scripts/processor-fork.sh` (one creation and mint, and the three facts). **PERMANENT** means there is no setter after `createCPU`.

## Parameters

| | Value | |
|---|---|---|
| Name | **Every Case** | **PERMANENT. Still open:** the app is now called Cada Caso. See "Decision needed" below. |
| Symbol | **CASE** | **PERMANENT**, stands unless the owner says otherwise before signing |
| Supply cap | **2,000,000**, one cap shared by NAND and LATCH | **PERMANENT** |
| Mint price | **0.005 BEM** (500,000 base units) per transistor | **PERMANENT** |
| Creator (receives all mint proceeds) | the wallet that signs `createCPU`: the deployer | **PERMANENT** |
| Story | the owner's text, below | **PERMANENT** |

Story (the owner's text, 297 bytes, accepted by the factory in the simulation):
> Every Case publishes legal rules as small logic circuits. For each rule, the full table of cases is public and anyone can check it. Anyone can add a circuit to this collection, so a circuit here is a recognised rule only if the Every Case registry lists it. Check the registry, not the collection.

I see no problem with its content: it is accurate (the registry is keyed by processor and circuit, and membership of the collection proves nothing, which the contracts and the tests already assume). **The one problem is the name inside it**: it says "Every Case" twice, and the app is now "Cada Caso".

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

## Decision needed

**What is the processor called?** The app is "Cada Caso". The processor's name and story are permanent and public, and the story says "Every Case". Options: (a) processor "Cada Caso", story rewritten with "Cada Caso" (my suggestion, so the app, the collection and the registry share one name); (b) keep "Every Case" for the processor and story, and accept that the on-chain collection and the app have different names; (c) something else. Symbol "CASE" works for both.
