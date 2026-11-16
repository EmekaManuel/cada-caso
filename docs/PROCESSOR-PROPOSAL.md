# Proposal: the real "Every Case" processor (DRAFT for the owner's decision)

Nothing here is sent. Every number below was measured by `bash scripts/processor-fork.sh`, which runs the exact creation and first mint on a fork of live X Layer. Permanent items are marked **PERMANENT**: there is no setter for them after `createCPU`.

## Parameters

| | Proposal | Permanent? |
|---|---|---|
| Name | **Every Case** (as instructed; change it before you sign the creation if you want another) | **PERMANENT** |
| Symbol | **CASE** | **PERMANENT** |
| Story (description string) | "Small legal rules for specific questions. Each rule is public, can be checked case by case by anyone, and is either certified by a named lawyer or clearly labelled as published by someone who is not a lawyer." (no "Tape", "Circuit" or "NAND") | **PERMANENT** |
| Supply cap | **1,000,000** transistors, one cap shared by NAND and LATCH | **PERMANENT** |
| Mint price | **0.02 BEM** per transistor (2,000,000 base units; the factory's ceiling is 10,000 BEM) | **PERMANENT** |
| Creator (receives all mint proceeds, forever) | the wallet that signs `createCPU`: the **deployer** | **PERMANENT** |

## Why these numbers

- **Need.** The existing drafts are 72, 84 and 47 gates, plus a 6-gate host circuit for the site: about 209. A rule of up to roughly 300 gates times hundreds of rules is under 100,000. A cap of 1,000,000 is ten times that.
- **Exhaustion.** The only attack on a processor is buying every remaining transistor, after which nobody can tape out again. At 0.02 BEM each, the remaining supply costs about **19,994 BEM**. All BEM in existence was **16,129** when I read it (2026-11-16), and the only market I found holds about 2,596. So it cannot be bought out while BEM's supply stays near that. If BEM's supply grows a lot, this protection shrinks with it, and nothing can be changed afterwards. The proceeds of such a purchase would come to us, so the attack costs us nothing but the denial.
- **It costs us almost nothing.** We are the creator, so what we pay to mint comes back to us when we call `withdraw()`. Only the protocol's 0.01 BEM fee per mint call is spent. Measured below.
- **It does not lock rules in.** The sign-off registry accepts a circuit on **any** TapeOut processor (it checks `isCPU`), so a lawyer who thinks our price is high can tape out elsewhere. Someone else tapeing out on our processor pays us 0.02 BEM per gate: a 100-gate rule is 2 BEM, about 0.24 OKB.
- **Alternatives.** 0.01 BEM with the same supply would put the buy-out at 9,997 BEM (62% of all BEM). Cheaper for outsiders, weaker protection. A larger supply with the same price strengthens it but changes nothing practical.

## The three facts you asked for (re-confirmed with these parameters on a fork)

1. **Who receives mint proceeds: the creator.** `mint(id, amount)` takes `amount x price + protocol fee` in BEM; `owed(creator)` rises by `amount x price`, `owed(protocolWallet)` by the fee, and the creator pulls with `withdraw()`. A stranger's 10-NAND mint paid 0.21 BEM, of which 0.20 became owed to us.
2. **Minting cannot be restricted, and nothing can change after creation.** A stranger minted without permission. None of 14 restriction, ownership, price, cap or upgrade functions (`pause`, `setMinter`, `setAllowlist`, `grantRole`, `transferOwnership`, `setMintPrice`, `setSupplyCap`, `upgradeTo`, ...) exists in the live transistor code, and its beacon has no owner. So we cannot raise the price or close the supply, and nobody can stop a stranger minting.
3. **NAND and LATCH share one supply cap.** `minted()` counts both: minting 5 LATCH raised it by 5. We never mint LATCH. Burns at tape-out do not free capacity.

## Cost of creation plus the first mint (first mint: 300 NAND)

| Step | BEM out of the wallet | BEM back | OKB |
|---|---:|---:|---:|
| `approve` + `createCPU` (deploy fee) | 0.10000000 | 0 | about 0.00002 gas |
| `approve` + `mint(300 NAND)` = 300 x 0.02 + 0.01 protocol fee | 6.01000000 | 0 | gas, tiny |
| `withdraw()` our own proceeds | 0 | **6.00000000** | gas, tiny |
| **Net spent** | **0.11000000 BEM** | | |

- **Money you must hold at the start:** about **6.11 BEM** in the deployer (0.10 + 6.01), plus a little OKB for gas. At the spot price (about 0.1187 OKB per BEM) that is about **0.73 OKB**; buying that much on the thin pool costs a bit more (1% fee plus price impact), so budget about 0.8 OKB. All but 0.11 BEM (about **0.013 OKB**) comes back at once.
- **Per further rule:** mint about its gate count at 0.02 BEM each, temporarily (100 gates = 2.01 BEM), and the 2.00 returns on `withdraw()`.
- This is separate from the stage 2 spike on a throwaway processor (about 0.116 BEM).
- The creating wallet should be the deployer and must hold BEM in an ordinary wallet (no contract code), because transistors are ERC-1155 and the receiver must accept them.

## What I need from you

1. Confirm or change **name, symbol, story**. They are permanent and public.
2. Confirm **supply 1,000,000** and **price 0.02 BEM**, or say which alternative.
3. Accept that the **creator is the deployer** and proceeds from strangers' mints accrue to it; I will sweep them with `withdraw()`.
