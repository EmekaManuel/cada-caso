# TapeOut on X Layer: what is confirmed

Stage 1 record. Chain checks were run on **2026-11-16**, block **76,021,245**, with read-only `cast call`, `cast storage`, `cast code` and `cast selectors` against `https://rpc.xlayer.tech` (chain ID 196, gas price 0.02 gwei). No transaction was sent.

Status key:
- **CONFIRMED-CHAIN**: read from the live chain today.
- **SOURCE-ONLY**: a repo says it, and I have not been able to check it on chain.
- **OPEN**: not resolved. Needs a decision or more work.

Sources read, cloned at these commits:

| Repo | Commit | Read |
|---|---|---|
| TapeOutProtocol/TAPs | 527477e (2026-11-10) | TAP-02 in full. TAP-10 (108 KB, contract addresses and the processor registry) **not read**. |
| TapeOutProtocol/TapeKit | 37c617e (2026-10-22) | README in full, including the site owner handbook. `kernel/src/config.js` and `selectors.js`. SPEC.md **not read**. |
| Cheeeeez/tapesynth | 020d201 (2026-10-28) | README, `chain/abi.ts`, `chain/constants.ts`. Not built or run. |
| NetLayerLabs/Cerebr | 47f5744 (2026-10-08) | `TAPEOUT.md` in full. It is an anvil-fork spec, so it is evidence of behaviour on 2026-10-04 to 10-06 and not of today. |
| trytotapeout/awesome-tapeout | none | **Repo does not exist at that path.** A GitHub search found nothing. Need the right URL. |

TAP-02 is a **Draft**. Its test cases were measured on BNB Smart Chain. Its X Layer addresses are listed but explicitly "not compared with the text". So everything below about X Layer rests on the live reads here, and on Cerebr's fork tests.

## 1. Addresses (all CONFIRMED-CHAIN unless noted)

| What | Address | How confirmed |
|---|---|---|
| Processor factory (UUPS proxy) | `0x1f09DAeFA827f02CBb40967cc91b259763760761` | Has code. `cpuCount()` = 423. Matches the address in your brief, TAP-02/10, TapeKit and Cerebr. |
| Factory implementation (live) | `0x336e9f0F4c3fEe7c8c803377E4dEa00293F4Ae2a` | ERC-1967 slot `0x3608…2bbc`. **Differs from both TapeKit's pin (`0xb41c1e76…a5293d`) and Cerebr's (`0x74956236…e17b`). See §6.** |
| Factory owner | `0xB3D85b42A045c1A88D800CAD0F55d2566a4D3138` | `owner()`. `isSealed()` = false. |
| Circuit beacon | `0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C` | `factory.circuitBeacon()`. **`owner()` = 0x0.** |
| Circuit implementation | `0x977f217887E085D298Cb3819cDAD5A0ee35F29B2` | `beacon.implementation()`. Matches TapeKit's pin. |
| Transistor beacon | `0x1059Ad62cAbB6a6925bb65aA617300556c60A51B` | `factory.transistorBeacon()`. **`owner()` = 0x0.** Implementation `0x265bf10faB9ddEC0eE0A649C6B9DB845f1b9a06b`. |
| Protocol wallet | `0x571d447f4f24688eC35Ccf07f1D6993655F6aF15` | `factory.protocolWallet()` |
| Processor #0 "OnlyTestXLayer" | `0x839bdD6fa7A66416A609A735e11DE5411B98574e` | `cpuAt(0)`, `isCPU` = true. 103 circuits (`nextId()` = 104). Transistors `0xbe0eeE424C49d44592e4D498740F5B031Ef8e26D`. |
| Container opener | `0x536adD8F30f03b69f6fbF29d425A816A0dC50106` | Has the selectors `open`, `accountOf`, `FEE`. Treasury `0xE2f77062c6060503e0289c6638D1B0A7C76cBB9d`. |
| ERC-6551 registry | `0x000000006551c19487814612e58FE06813775758` | `opener.registry()`. Has code. |
| SiteRegistry (proxy) | `0xd6EFb7adCc9c83dC4924Ad56f6a8E4e969b9ADB6` | Implementation slot = `0xa85c4143…a45f`, matches TapeKit's pin. Owner `0xE4fc10592FA8ad7c408B81e99CfC54Ef4B14283d`. |
| DomainBinding (proxy) | `0x68809Fd2fb343aA57D0aeB7f33Defe477c9666f9` | Implementation slot = `0x5ebf29b8…47df`, matches TapeKit's pin. Same owner as above. |

## 2. Circuits (processor contract, ERC-721)

Selectors below were matched against the live circuit implementation bytecode with `cast selectors`.

| Function | Selector | Confirmed |
|---|---|---|
| `tapeout(bytes nl, uint32 nIn, uint32 nOut) payable returns (uint256)` | `0x7bd3ac1d` | Selector present. Not called (it writes). |
| `eval(uint256 id, bytes inputs) view returns (bytes)` | `0x934d06ea` | **Called.** Processor #0, circuit 1 (netlist `0x00000002000003000000020000040000000300000400000005000006`, 4 NANDs, 2 in, 1 out): inputs 0,1,2,3 returned 0,1,1,0, which is XOR. This also confirms LSB-first packing and the netlist encoding in TAP-02 §2. |
| `step(uint256, bytes state, bytes inputs)` | `0xe8281a1a` | Selector present. |
| `circuitInfo(uint256) → (nIn, nOut, nState, gateCount)` | `0x084d60f1` | Called. Circuit 1 returns (2, 1, 0, 4). |
| `netlist(uint256) → bytes` | `0x3fc4be56` | Called. |
| `nextId()` | `0x61b8ce8c` | Called. **Returns the last assigned id, not the next one** (a fresh processor returns 0). TAP-02 §6 says "the id the next circuit will get". The chain agrees with Cerebr, not TAP-02. |
| `TAPEOUT_FEE()` | `0xadfb2b69` | Called on #0: **0.0013 OKB**. |
| `TREASURY()` | `0x2d2c5565` | Called on #0: `0xEBeceDeA36e598b64E17f8d519EB77441C539F76`. |
| `ownerOf(id)` | — | Called. Circuit 1 owner is the protocol wallet. |

Other confirmed behaviour:
- `eval` on a nonexistent id reverts with `no circuit`.
- `eth_estimateGas` for `eval` on the 4-gate circuit: **55,924 gas**. Cerebr measured about 2.3k to 2.5k per gate. That is consistent with your "about 2,317 per gate" (a TAP-02 BNB measurement).
- Netlist rules and revert strings (SOURCE-ONLY, Cerebr's fork tests): outputs must be the last `nOut` element-produced signals, never inputs or constants; NAND and REF inputs must point backwards; a REF burns no transistors; `tapeout` burns one transistor per NAND or LATCH; `tapeout` needs `msg.value` equal to the fee exactly (underpay and overpay both revert `tapeout fee`).

## 3. Transistors (ERC-1155, not ERC-721)

Your brief says transistors are tokens and circuits are ERC-721. That is right, but the transistors are **ERC-1155** (id 0 = NAND, id 1 = LATCH), one contract per processor. Selectors CONFIRMED-CHAIN: `mint(uint256,uint256)`, `mintPrice()`, `protocolFee()`, `supplyCap()`, `minted()`, `withdraw()`, `owed(address)`, `burnFrom(...)`.

Behaviour (SOURCE-ONLY, Cerebr): `mint` needs `msg.value >= amount × mintPrice + protocolFee` and the protocol fee is **per mint call, not per transistor**. Excess is stranded. The supply cap is shared by NAND and LATCH and burns do not free capacity.

Processor #0 read live: `mintPrice` 0, `protocolFee` 0.00066 OKB, `supplyCap` 100,000, `minted` 100,000. **It is sold out, so it cannot be used to mint.**

## 4. Fees, read live today

| Fee | Value now | Cerebr's value (2026-10-04) | Note |
|---|---|---|---|
| `factory.deployFee()` (create a processor) | **1e7 BEM base units = 0.1 BEM** (BEM has 8 decimals). **Stage 1 wrongly said 0.01 OKB.** | 0.0066 OKB | **Changed in kind, not just size: it is now charged in the BEM ERC-20, and `createCPU` is no longer payable.** See §9. |
| `factory.protocolFee()` (copied into each new processor's transistors) | 1e6 base units = **0.01 BEM per mint call** on a new processor. **Stage 1 wrongly said 0.001 OKB.** | 0.00066 OKB | Old processors (#0 to about #400) still charge 0.00066 OKB. |
| `TAPEOUT_FEE()` | 0.0013 OKB, on processor #0, on recent processors, and on a brand-new one (CONFIRMED on a fork of the live factory) | 0.0013 | Same, still OKB. Goes to `TREASURY` `0xEBec…9F76`. |
| `opener.FEE()` (open a container) | **0.08 OKB** | 0.08 | Same. |
| Container `EXEC_FEE()` (any `execute` call) | **0.0013 OKB** | 0.0013 | Same. |
| Container `BATCH_FEE()` | 0.0033 OKB | 0.0033 | Same. |
| `DomainBinding.monthlyFee()` | **0** | 0.08 BNB on BSC | OPEN. Read as zero. See §5. |
| Gas | about 0.02 gwei | same | Gas is negligible next to the protocol fees. |

Fees are owner-settable. The two that moved in six weeks are the proof. Every cost I quote you has to be read live at the time.

## 5. Containers and DeWEB

**Container = the ERC-6551 account of the circuit NFT.**
- `opener.accountOf(cpu, id)` is deterministic and works before the container is opened. CONFIRMED-CHAIN (processor #0 circuit 1 → `0xE2E5FfD861C8a0b50Ce21A7bcbDD6Bb5aaC250aB`, opened, `owner()` = the circuit owner, `token()` = (196, processor, 1)).
- An unopened container address has no code. A simulated plain OKB transfer to it does not revert (it is an empty address). The opened account also accepted a simulated plain transfer. So **a certificate desk can credit a container with an ordinary value transfer, opened or not.**
- **Spending from a container needs it opened (0.08 OKB) and costs 0.0013 OKB per `execute`.** The lawyer pays about 0.0813 OKB once, then 0.0013 per withdrawal. This belongs in the revenue model and in the lawyer's onboarding. I also want your view on whether the desk pays this out some other way (see §7).
- Owner follows the NFT. Selling the circuit sells the container and its balance (Cerebr tested this). For a lawyer's rule, that is a feature and a risk.

**DeWEB (SiteRegistry), CONFIRMED-CHAIN selectors:** `putFile(address,string,string,bytes32,bytes)`, `appendChunk(address,string,uint256,bytes)`, `removeFile(address,string)`, `setFallback(address,string)`, `fileInfo`, `readRange`, `pathCount`. Matches tapesynth's ABI. `setOperator` is live as `(address,address,uint256 ttl)` (see §11); the `(address,address,bool)` form I first looked for does not exist.
- Handbook limits (SOURCE-ONLY): 24,000-byte chunks, 8,400,000 bytes per file, cost roughly proportional to bytes (about 200 gas per deployed byte), whole-site cap for the viewer 32 MB / 2,000 files, relative paths only, NFC file names, correct content types, no `https://` references, no runtime fetches off chain. Reading the chain through `window.ethereum` or the configured public nodes is allowed.
- Name on X Layer is `<id>.2.<processor-number>.tape`, where the processor number is the factory's `cpuAt` index. The gateway URL form for X Layer names is OPEN (TapeKit's example is `https://4246-0.tapekit.org/` for BSC; I have not checked the L2 form). So is which URL the hackathon judges will open.
- **Activation.** TapeKit says clients show a site only if the name is activated through `DomainBinding.bind(name, container, months)` with `value = months × monthlyFee`. On X Layer today `monthlyFee()` reads **0**. **Settled in §11: `bind` with value 0 succeeds and activates.** `isContainerLive(account 1)` = false for the one container I checked, which is consistent with either reading.
- TapeKit reads through at least two unrelated RPC operators and requires agreement. On X Layer only OKX and dRPC are independent, so a site read fails if either is down.

## 6. Mutability: what "frozen" actually covers

- CONFIRMED-CHAIN: both beacons have **no owner** (`owner()` = 0x0). The code behind every existing processor and its transistors cannot be changed. TapeKit's changelog (2026-10-22) says this was done on purpose. This is better than Cerebr's 2026-10 note ("upgradeable beacons"), which is out of date.
- CONFIRMED-CHAIN: netlists are stored in the processor and have no setter (TAP-02 §3).
- **The factory is still an upgradeable UUPS proxy with an owner and `isSealed()` = false.** TapeKit says it can still change the processor registry and processor-number table. For a circuit with no REF, `eval` depends only on the circuit implementation and the stored netlist, so a factory upgrade cannot change an answer. **I recommend rules never use REF.** A REF to a circuit on another processor would reintroduce a dependency we do not control, and the registry check (`isCPU`) lives in the factory.
- **SETTLED in §11 (does not affect sites):** the live factory implementation (`0x336e…4ae2a`) is not the one TapeKit's kernel pins for X Layer (`0xb41c1e76…a5293d`). Both have code. Either the factory was upgraded after 2026-10-22, or the pin is stale. I do not know which, and it could make TapeKit's "frozen" status check fail for X Layer. I do not need the factory for evaluation. I will check it when I get to stage 6 and tell you. It is also a fair point to put in the README honestly.
- The words "frozen" and "can't be changed" must be exact on the product page: the **rule and the circuit** are immutable. The **platform** (our own desk and registry, the TapeOut factory) is not all immutable. I will not write copy that suggests otherwise.

## 7. Consequences for the design

1. **One processor of our own.** A processor has a fixed transistor supply and mint price, set at `createCPU`. Cost today: 0.1 BEM to create (not OKB, see §9), plus 0.01 BEM per mint call, plus the mint price in BEM, plus 0.0013 OKB per tape-out. Supply, name and mint price are expensive to reverse.
2. **Logs cannot be scanned from the browser.** The RPC rejects `eth_getLogs` over 100 blocks (CONFIRMED-CHAIN: `block range greater than 100 max`). The certificate desk must store certificates by id and expose view functions. The "my certificates" page can't depend on event scans. The lawyer earnings page needs the same view functions.
3. **`nextId()` returns the last id.** Any code that predicts a circuit ID from it must add one, and must not rely on it across concurrent tape-outs. Read the id from the `TapedOut` event in the receipt.
4. **Container payouts.** Crediting the container is easy (a plain transfer). Withdrawing needs the container opened and 0.0013 OKB per `execute`. Your "pull payments" design gives the lawyer a desk-side balance as well as the container, or credits the container directly. I will propose this in stage 4. It is a product choice for you.
5. **Eval cost is tiny.** A 10 to 12 fact table compiles to roughly 100 to 400 gates, around 0.3 to 1M gas on the desk. That is well inside any gas cap. I will measure it in stage 2.

## 8. Not confirmed, and what I need

| Item | State |
|---|---|
| `tapeout(...)` and `mint(...)` calls actually succeed from a fresh account | OPEN. Writes. Settled by the stage 2 transaction (which you sign). |
| Fee on a brand new processor (`TAPEOUT_FEE`, transistor `protocolFee`) | OPEN until I read one created after the fee change, or until we create ours. |
| `DomainBinding.monthlyFee()` = 0 meaning | OPEN (§5) |
| Factory implementation mismatch | OPEN (§6) |
| TAP-10 (registry/area codes) and TapeKit SPEC.md | Not read. Say if you want me to read them before stage 2. |
| TapeSynth builds and produces a verified netlist on this machine | Not run. First thing in stage 3, and I will not write a synthesizer. |
| awesome-tapeout | Repo not found. Need the URL. |
| Anything about the hackathon rules beyond your brief (judging, "fully on-chain" check, self-trading rules) | Not read. Cerebr notes the hackathon voids self-trading. Check your rules page. |

## 9. Stage 2 findings: processor economics (BEM)

Evidence: the live factory implementation `0x336e…4ae2a` read on chain, and a full rehearsal on an anvil fork of X Layer at block 76,021,786 (`spike/fork-rehearsal.sh`, output reproducible). Nothing was sent to mainnet.

**Correction to stage 1.** I read `deployFee() = 10000000` as 0.01 OKB. It is 1e7 base units of **BEM**, 8 decimals, so 0.1 BEM. The factory's `bem()` returns `0x60e62Efa9405d6873C5deaBD4E6CC91c25363952` (name/symbol "BEM", 8 decimals, LayerZero OFT, total supply 16,129 BEM, owner = factory owner `0xB3D8…3138`). Cerebr's `TAPEOUT.md` (2026-10-04) describes the old OKB regime and is stale on this point.

| Fact | Result | How confirmed |
|---|---|---|
| `createCPU(string,string,string,uint256,uint256)` | **Non-payable.** Sending OKB reverts. Pulls `deployFee()` in BEM with `transferFrom`, so `approve(factory, deployFee)` on BEM comes first. Without it: `ERC20InsufficientAllowance`. | fork + live `eth_call` |
| Bounds | `mintPrice <= MAX_MINT_PRICE = 1e12` base units (10,000 BEM), else `price too high`. `MAX_DEPLOY_FEE` 1e10, `MAX_PROTOCOL_FEE` 1e9 (so the owner can raise the deploy fee to at most 100 BEM). No supply bounds found: 0 up to 1e20 all passed. | live `eth_call` |
| `createCPU` gas | 751k to 774k | fork |
| **Who receives mint proceeds** | **The creator.** `mint(id, amount)` takes `amount x mintPrice + protocolFee` in BEM from the minter into the transistor contract. `owed(creator) += amount x mintPrice`, `owed(protocolWallet) += protocolFee` (per call). The creator pulls with `withdraw()`. Fork: stranger minted 5 NAND at price 1e5, paid 1.5e6; `owed(creator)` 5e5, `owed(protocolWallet)` 1e6; creator's `withdraw()` paid out exactly 5e5 BEM base units. | fork |
| **Can minting be restricted to us** | **No.** A stranger address minted without any permission. The transistor implementation (frozen, beacon ownerless) exposes no allowlist, pause, role or signer function: its full selector list is `mint, withdraw, owed, burnFrom, mintPrice, protocolFee, supplyCap, minted, creator, circuits, protocolWallet`, standard ERC-1155 functions and `initialize`. `burnFrom` is callable only by the circuits contract. | fork + `cast selectors` on the live implementation |
| **NAND and LATCH supply separate** | **No, one shared `supplyCap`.** `minted()` counts both. Fork: with 11 minted of cap 1,000, minting 990 LATCH reverted `supply cap`. Burns at tape-out do not free capacity. A rule needs no LATCH, so we never mint any. | fork |
| `mint` pays in | BEM only. Attaching OKB reverts. Needs `approve(transistorsContract, amount x price + protocolFee)` on BEM first. | fork |
| Anyone can tape out into our processor | Yes. A holder of NAND calls `tapeout` on it. Tape-out needs only transistors and 0.0013 OKB. So membership proves nothing; the sign-off registry is the only source of truth (your decision, confirmed). | fork |
| Tape-out | `TAPEOUT_FEE` 0.0013 OKB exact, over/under both revert `tapeout fee`. Burns 1 NAND per gate. `nextId()` after the first tape-out returned 1 (the last id), and the receipt `TapedOut` event gave id 1. 6-gate circuit: **253,140 gas**. | fork |
| Revert strings on tape-out | `bad opcode`, `NAND: future signal`, `no outputs`, truncated record = `panic 0x32` (array out of bounds, no reason string), missing transistors = `ERC1155InsufficientBalance (0x03dee4c5)`. | fork |
| `eval` | 6-gate circuit, 60,649 gas estimate. Extra input bytes are ignored (`0xff07` same as `0x07`). Empty input reads as all zero. Nonexistent id reverts `no circuit`. `step` also works on a combinational circuit (returns empty state). | fork |
| ERC-1155 receivers | **A transistor holder must be an EOA with no code or a contract with the ERC-1155 receiver hook.** The anvil default dev accounts carry EIP-7702 delegation code on X Layer mainnet and were refused (`ERC1155InvalidReceiver 0x57f447ce`). A lawyer using a smart-account wallet needs the circuit NFT (ERC-721) only, not transistors, so this affects us (who mint) and not them. | fork |

**What this means for your mint-price and supply asks (decision for later, with the real processor):**
- The price ceiling is **10,000 BEM per transistor**. Whether "high enough" is cheap or expensive depends entirely on what BEM costs, which I cannot see from the chain.
- Proceeds return to us, so a stranger who buys up the supply pays us. The risk is not our loss but a denial of service: once `minted == supplyCap`, nobody can tape out new rules, ever. The only defence is a supply large enough that exhausting it is uneconomic, plus a price that makes each transistor cost real BEM. A rule of at most about 300 gates, times hundreds of rules, is under 100,000 NAND. A supply of 1,000,000 would give 10x headroom; at 0.001 BEM each, a stranger needs 1,000 BEM to take it all.
- **The supply cap is permanent and the BEM price is unknown.** I need you to tell me what BEM costs and how you get it before I propose real parameters.
- Tape-out is cheap in transistors only. The OKB fee per rule is a flat 0.0013 whatever the size.

**Not confirmed yet:** where the 0.1 BEM deploy fee goes (not needed for the design); how a user acquires BEM on X Layer (no faucet in the BEM bytecode: it is a plain OFT with `transfer`, `approve` and LayerZero `send`). Stage 2 on mainnet will prove the createCPU path with real BEM.

### 9.1 BEM price and where to buy it (read 2026-11-16, block about 76.02M)

- DexScreener lists no BEM pairs. Found on chain instead: a Uniswap v3-style pool on X Layer, **BEM/WOKB, 1% fee, `0x2CcF8aa17F5DF9Fb5D51C9de12135a913fF29f7A`**, found through factory `0x4b2ab38dbf28d31d467aa8993f6c2585981d6804` with `getPool`. Token0 is BEM, token1 is WOKB (OKB wrapped, `0xe538905cf8410324e03A5A23C1c177a474D59b2b`).
- It holds about 2,596 BEM and 201.4 WOKB. From `slot0` the **spot price is about 0.1105 OKB per BEM**. Rough average cost of buying 1 BEM, ignoring concentration: about 0.078 to 0.08 WOKB plus the 1% fee; treat 0.11 to 0.12 OKB as the working price.
- Total BEM supply is 16,129. The pool is the only market I found. I did not check other chains. The router is identified in section 9.3 (added 2026-11-16, after the owner asked for a swap script).
- So the spike's 0.116 BEM is about 0.013 OKB, and creating a processor (0.1 BEM) is about 0.011 OKB.

### 9.2 Where the BEM address comes from (provenance)

The BEM token address is **read from the TapeOut factory**, not inferred from a pool or a token name. Reproduce with a read-only call:

```
cast call 0x1f09DAeFA827f02CBb40967cc91b259763760761 'bem()(address)' --rpc-url https://rpc.xlayer.tech
# 0x60e62Efa9405d6873C5deaBD4E6CC91c25363952    (read 2026-11-16)
```

- `bem()` has selector `0x8765cf7b` (`cast sig 'bem()'`), and that selector is in the live factory implementation `0x336e…4ae2a` (`cast selectors`).
- The same address is what `createCPU` actually charges: with no approval it reverted `ERC20InsufficientAllowance(factory, 0, 1e7)`, and on the fork a successful `createCPU` took exactly 1e7 base units from that token (`spike/fork-rehearsal.sh`, "BEM left").
- The factory's `deployFee()`, `protocolFee()`, `MAX_DEPLOY_FEE()`, `MAX_PROTOCOL_FEE()` and `MAX_MINT_PRICE()` are all read from the same contract.
- The address also appears as "BEM token" in Cerebr's `TAPEOUT.md`. That was a lead only. The BEM/WOKB pool in §9.1 was found afterwards, by searching a DEX factory for this address.
- Residual risk: the factory is an upgradeable proxy, so `bem()` can change. `spike/mainnet.sh` now checks `factory.bem()` equals the pinned address before every step and refuses to continue otherwise.

Stage 2 wrote the address in §9 without these commands. This section is the evidence.

### 9.3 The router for the BEM/WOKB pool, and how it was identified (2026-11-16)

**Router: `0x4f0C28f5926AFDA16bf2506D5D9e57Ea190f9bcA`** (a Uniswap v3 `SwapRouter02`). Quoter: `0xd1b797D92d87B688193A2B976eFc8D577D204343` (`QuoterV2`). I am confident in the router, for four reasons, each reproducible with `cast`:

1. **The pool's own factory is the one the router is wired to.** The pool's `factory()` is `0x4B2ab38DBF28D31D467aA8993f6c2585981D6804`. The router's `factory()` returns that same address, its `WETH9()` returns WOKB (`0xe538…9b2b`, the pool's token1), and the quoter's `factory()` is the same factory. A router wired to a different factory could not swap in this pool. `bash scripts/swap-bem.sh check` re-derives all of this from the chain on every run and stops if any link is broken.
2. **Real swaps in this pool come from it.** A Uniswap v3 pool's `Swap` event records `sender`, the contract that called the pool. I read the pool's `Swap` logs for the most recent 3,000 blocks (about 50 minutes; the node caps `eth_getLogs` at 100 blocks per call, and a few windows were rate-limited, so the count is a lower bound). I found 5 swaps; **2 had `sender` = the router above**. One of them, tx `0xc5fc32c1abb2d8a2ad3c72bbe6ffb74cbb04fc4281434f1266faa0364bd4cf9d` (block 76,067,097), is an ordinary wallet (`0x58d3…f26B`) calling the router directly with selector `0xb858183f`, which is `exactInput((bytes,address,uint256,uint256))` of SwapRouter02.
3. **Its code is SwapRouter02's shape.** It has 24,497 bytes of code, answers `factory()`, `WETH9()` and `positionManager()` (`0x315e413A11AB0df498eF83873012430ca36638Ae`) and accepts `multicall(uint256,bytes[])` and `exactInputSingle`, all of which my fork run below exercised and which behaved exactly as SwapRouter02 should.
4. **It works.** On a fork, a wallet holding OKB only bought BEM through it, received exactly the quoted amount, and used that BEM to pay the `createCPU` fee (`bash scripts/swap-bem-fork.sh`, results below).

What I did **not** establish: the other three callers in the sample (`0x84bd…d196`, 752 bytes; `0xcc96…95d2`, 3,065 bytes; `0xe9d4…3b40`, 4,446 bytes) are small contracts, probably aggregators or bots; I did not identify them and do not use them. I could not corroborate the addresses against the DEX operator's own published list: the Uniswap docs page for X Layer redirected to a generic overview when fetched. The addresses are consistent with what I remember of that list, which is not evidence. I did not verify source code on the explorer.

**How the script protects the owner** (`scripts/swap-bem.sh`): it pins every address above; `check` re-derives the router, quoter, pool, BEM and WOKB links from the chain before each command; the amount to receive is quoted from the live pool with `QuoterV2`, and the call's `amountOutMinimum` is that quote less `SLIPPAGE_BPS` (default 1%), so the router reverts the whole swap below it; the call is wrapped in `multicall(deadline, ...)` (30 minutes); the BEM goes straight to the signing wallet; OKB is sent as the call's value and wrapped by the router itself, so no separate wrap step is needed; the script refuses to spend more than `MAX_OKB` (default 1), and refuses if the effective price is more than 10% above the pool's spot price. It shows the call, the value, the gas and the expected and minimum BEM, then waits for "yes". The owner signs with their own keystore.

**Fork proof** (`bash scripts/swap-bem-fork.sh`, 2026-11-16, fork of live X Layer; all checks passed):
- A wallet with 0.5 OKB and no BEM: `need 0.8` said 0.09089 OKB; swapping 0.095438 OKB (5% headroom) delivered **0.83998576 BEM**, exactly the quote shown, to the wallet itself, and the router kept no OKB. Gas used 142,172 (estimate 167,191). The swapped BEM then paid the 0.1 BEM `createCPU` fee.
- **The minimum-output check bites:** a call was prepared at the then-current quote, a front-runner bought with 20 OKB (the quote for 0.1 OKB fell from 0.8793 to 0.7355 BEM), and sending the stale call reverted with no BEM moved and no OKB spent. A fresh run at the new price quoted the lower figure and succeeded.
- Guards refused: 5 OKB (over `MAX_OKB`), a wrong pinned factory, and a chain id other than 196.

**Mainnet quote when this was written** (block about 76.07M): 0.0954 OKB buys about **0.8397 BEM** (minimum accepted 0.8313); 0.8 BEM costs about 0.0909 OKB. Spot 0.1124 OKB per BEM; the effective price is about 1.06% above spot (the 1% pool fee plus impact). The pool holds about 2,583 BEM and 201.9 WOKB, so a purchase this size moves the price by well under 1%, but a pool this thin can move fast. Gas at 0.02 gwei is about 0.0000034 OKB.

## 10. Stage 4 findings

- **EVM support on X Layer (read 2026-11-16, client `reth/v2.3.0 xlayer/v0.0.7`).** Probed with `eth_call` running init code that executes each opcode, with an invalid-opcode control that correctly errors: PUSH0, MCOPY, TSTORE/TLOAD (round trip returned 1) and BLOBBASEFEE all execute. Contracts are therefore compiled for Cancun (solc 0.8.28).
- **Gas, measured on a fork of live X Layer:** `eval` of the 72-gate fixture rule about 217k (the signing tool's estimate, includes 21k intrinsic); `registerRule` about 463k (now with 8 gas probes, a little more); `issue` about 512k to 528k including the evaluation (84-gate Lagos draft: 528k); a consumer's `check()` about 24k cold. At 0.02 gwei, `issue` is about 0.00001 OKB.
- A processor's `eval` returns exactly 96 bytes for outputs of up to 32 bits (an ABI-encoded `bytes` of one word). The desk copies at most 96 bytes and rejects any other shape.
- Anvil's default dev accounts carry EIP-7702 delegation code on X Layer mainnet. A fork test that uses them as the recipient of ERC-1155 transistors reverts. Tests use label-derived addresses instead.

## 11. DeWEB publish rehearsal (stage 6, early, 2026-11-16)

Evidence: TapeKit's source at commit 37c617e read (`SPEC.md` sections 2 to 9 and Appendix B, `kernel/src/config.js`, `purity.js`, the Service Worker gateway README), plus a full rehearsal on an anvil fork of live X Layer (`scripts/deweb-fork.sh`): throwaway processor, a 3-input toy circuit as the site host, open its container, publish the built site, activate it, read it back. Nothing was sent to mainnet. The rehearsal cannot show how the official gateway (tapekit.org) renders the site: its nodes read mainnet, not a fork. That check can only happen after the real publish.

**Answers to the open items**
- **Gateway URL form on X Layer:** `https://<id>-2-<processor number>.tapekit.org/` (area code 2). Example: circuit #1 on processor 424 is name `1.2.424.tape` and host `1-2-424.tapekit.org`. The processor number is the factory's `cpuCount()` before the processor is created. tapekit.org answers HTTP 200 today. The README there says it is a reference implementation, unaudited.
- **Activation is free today.** `DomainBinding.monthlyFee()` is 0 and `bind(name, container, 1)` with `value = 0` succeeds and flips both `isLive` and `isContainerLive` to true. The owner of that contract can change the fee, so re-check `monthlyFee()` immediately before publishing, and budget for the 0.08 OKB/month if it has been set.
- **Factory implementation mismatch: settled, and it does not matter for sites.** TapeKit's config pins X Layer's `factorySeal.implementation` to `0xb41c1e76…a5293d`; the live one is `0x336e…4ae2a`, so the factory was upgraded after TapeKit's pin (or the pin is stale). `factorySeal` is not used by site display (name resolution, activation, reading): it is only for TapeSend's "frozen" check. The two store contracts' implementations (SiteRegistry `0xa85c4143…`, DomainBinding `0x5ebf29b8…`) DO match the pins, which is what site display requires (`store-changed` otherwise). The README should say the factory was upgraded after TapeKit's pin, in one honest line.
- **Correction:** `setOperator` is live, as `setOperator(address container, address operator, uint256 ttl)` (`0xc88cb026`). The earlier note (bool) was the wrong signature.

**What a site needs**
1. A circuit NFT to host it (any circuit; the toy circuit does). Its holder is the only one who can write (or an operator with a ttl).
2. Its container opened: `opener.open(address,uint256)` payable, `FEE()` = **0.08 OKB**, once.
3. Files written with `putFile` then `appendChunk` (24,000 bytes per chunk, 8,400,000 per file, relative paths, NFC names, content type, SHA-256 on chain).
4. Activation: `bind(name, container, months)`, `value = months x monthlyFee` (0 now).

**Measured for the current build (306,395 bytes, 6 files):** 17 transactions (the 283 KB bundle is 12 chunks of about 5.4M gas each), about 76M gas in total, which is about 0.0015 OKB at X Layer's 0.02 gwei. Plus the one-time 0.08 OKB to open the container and 0.0013 OKB to tape out the host circuit. Re-publishing skips files whose hash is unchanged.

**Rules our site must follow (SPEC sections 7.5 and 8)**
- The viewer's runtime CSP allows only `blob:`, `data:` and the shell's configured RPC nodes. Our app reads the chain only from RPC nodes and loads its own files by relative path. For X Layer the nodes a site may use are `https://rpc.xlayer.tech` and `https://xlayerrpc.okx.com`; the dRPC and thirdweb nodes are excluded for sites because they accept caller keys in the URL. **The production `config.json` must list only those two.**
- "100% on-chain" badge: the HTML and CSS must contain no `http(s)://` or `//host` references (checked by `scripts/deweb-check.mjs`; passes), and no off-chain request may be blocked at runtime. This needs the real gateway to confirm.
- Hash routes (`#/rule/...`) need no fallback path.
- Wallet: the gateway gives each site its own origin and passes the user's installed wallet extension through. Not tested here.
- Reads are pinned two blocks behind the latest, so a just-published site takes a few seconds to appear.

**Tools:** `scripts/deweb-publish.mjs` (resumable, `--dry-run`, signs with your keystore via `cast`; each transaction prompts for the keystore password), `scripts/deweb-check.mjs` (a viewer-equivalent read-back written from the spec, shares no code with TapeKit), `scripts/deweb-fork.sh` (the whole rehearsal).

**Still open:** the real gateway's rendering of the site (after the real publish); the wallet connection through the gateway's origin; whether the hackathon judges open tapekit.org or another viewer.
