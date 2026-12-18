# Cada Caso

**Free answers to narrow Nigerian legal questions, computed by logic circuits on X Layer, with every possible case worked out in advance and checkable by anyone.**

Cada Caso ("every case") turns a narrow legal rule into a truth table, compiles the table into a NAND circuit with TapeSynth and tapes it out on a TapeOut processor on X Layer. Anyone can ask the circuit a question for free with a read call. Anyone can re-run every input of the circuit against the signed rule document, in the browser or from the command line. The web app itself is stored on chain (TapeOut DeWEB).

**Status:** 21 rules reviewed by a Nigerian lawyer are live on **X Layer mainnet** (chain 196), with real OKB. Records cost 0.001 OKB each. **One record has been issued, by our own test wallet** (`certCount() = 1`, 18 Dec 2026, [tx](https://www.oklink.com/xlayer/tx/0x8244593d8d828237b7c671183c91bfc97ea8fa879b8ea004c4dda12657012a33)); no outside user has bought one yet. The rules are signed by Cada Caso as a **publisher**, so a purchase gives a record, not a lawyer's certificate.

| | |
|---|---|
| Live app (served from chain) | <https://1-2-426.tapekit.org/> |
| Demo video | [On X](https://x.com/CadaCasoxLayer/status/2122851374757032130) |
| Processor and circuits | [Processor #426 `CASO`, `0x804f…ce0f`](https://www.oklink.com/xlayer/address/0x804f00c9fdecbf32c38a73d6b304617d292dce0f), circuits **#24 to #44** |
| Docs | [`docs/CONTRACTS.md`](docs/CONTRACTS.md), [`docs/RULE-FORMAT.md`](docs/RULE-FORMAT.md), [`docs/DECISIONS.md`](docs/DECISIONS.md) |

Built for **X Layer TapeOut Accelerate** (Build X hackathon series). There are no separate tracks; we map each entry requirement to evidence [below](#hackathon-requirements).

**Contents:** [Problem](#the-problem) · [Headline result](#the-headline-result) · [What it does](#what-it-does) · [Check it yourself](#check-it-yourself) · [How it works](#how-it-works) · [Hackathon requirements](#hackathon-requirements) · [Proof](#proof) · [Run it](#run-it) · [Status](#status-what-is-real-and-what-is-not-yet) · [Limitations](#limitations) · [Business](#costs-business-model-traction-next) · [Layout](#layout) · [Disclosure](#disclosure)

Judging? Start at [Check it yourself](#check-it-yourself).

## The problem

A shop owner in Lagos charges more at checkout than the price on the shelf. Is that lawful under the Federal Competition and Consumer Protection Act, s115? Today the customer has two options. A lawyer gives a reliable answer, but it costs too much for a one-off consumer question. A chatbot answers for free, but the answer can't be checked: ask twice and the answer can change, and it may cite a section that does not exist. Neither gives the customer a record that a third party can check later.

## The headline result

**21 reviewed Nigerian rules are live as circuits #24 to #44 on X Layer mainnet**: seven Labour Act questions, two CAMA 2020 questions, seven consumer protection questions and five data protection questions. Their sizes range from 6 to 16 yes/no inputs and from 28 to 190 NAND gates. The largest, circuits #42 and #43, cover 65,536 cases each. Each rule's signed document carries the note *"Reviewed by Orafu Benedict, called to the Nigerian Bar (Supreme Court enrolment pending)"* and the review date.

On 7 Dec 2026 we ran our verifier against circuit #35 (*Does the checkout price exceed the displayed price?*). It fetched the netlist from chain, ran all 64 inputs and printed `VERIFIED: this circuit, on this chain, computes exactly the signed rule document.` The whole run, rebuild included, took 9.7 s. Pointed at the wrong circuit (#36), the same command printed `NOT VERIFIED.` and exited 1. Commands are in [Check it yourself](#check-it-yourself), step 4.

## What it does

| Who | What they can do |
|---|---|
| Someone with a legal question | Answer yes/no questions; the questionnaire stops as soon as the answer is settled. Get the result free from the chain. Re-run every case of the rule in the browser. |
| The same person, optionally | Pay 0.001 OKB for an on-chain **record** of their answers and the result. The record stores only a salted hash of their own reference. |
| A lawyer | Sign a rule with an EIP-712 signature (a standard for typed signatures). Rules signed this way produce **certificates**. No rule is lawyer-signed yet. |
| A publisher (Cada Caso today) | Publish a rule under its own name, with a signed review note. These rules produce **records**, never certificates. |
| A circuit owner | Set the price, receive 90% of each sale, withdraw. |
| Another contract | Check a certificate through [`ICertificateDesk`](contracts/src/ICertificateDesk.sol) before acting on it. |

The live contracts and circuits:

| Name | Role | Address / link |
|---|---|---|
| Processor #426 `CASO` | TapeOut processor (ERC-721 circuits) holding the rule circuits | [`0x804f00c9fdecbf32c38a73d6b304617d292dce0f`](https://www.oklink.com/xlayer/address/0x804f00c9fdecbf32c38a73d6b304617d292dce0f) |
| `SignoffRegistry` | Who signed which circuit, for which rule hash; sale status | [`0xd71cA1837e7323aa6FD9E01dC95Ff53e5AfAf49a`](https://www.oklink.com/xlayer/address/0xd71cA1837e7323aa6FD9E01dC95Ff53e5AfAf49a) |
| `CertificateDesk` | Sells records and certificates; 90/10 split | [`0x17D81E1c6c6024FdbB16e362D6fbc3592a59FCA3`](https://www.oklink.com/xlayer/address/0x17D81E1c6c6024FdbB16e362D6fbc3592a59FCA3) |
| DeWEB container | Holds the web app files | [`0x2f1AEB1D974C2B5e43c95ab1aC7f2c268613447a`](https://www.oklink.com/xlayer/address/0x2f1AEB1D974C2B5e43c95ab1aC7f2c268613447a) |
| Name `1.2.426.tape` | Points the gateway at the container | <https://1-2-426.tapekit.org/> |
| Circuit #1 | Host circuit: controls the site container | processor #426 |
| Circuits #24–#44 | The 21 reviewed rules, on sale | processor #426 |
| Circuits #2–#23 | Earlier drafts: 21 superseded, #3 listed with price 0 (off sale) | processor #426 |

## Check it yourself

Five minutes, no keys, no funds. Steps 2 to 4 need [Foundry](https://getfoundry.sh) (`cast`); step 4 also needs Node 24.

**1. See a finished result.** Open <https://1-2-426.tapekit.org/>, pick *Does the checkout price exceed the displayed price?* and answer the questions. The result comes from a free `eth_call` to circuit #35. Press *Check this rule yourself*: the page downloads the netlist from chain and runs every input against the signed document.

**2. Don't trust our site.** Ask the chain directly:

```bash
export RPC=https://rpc.xlayer.tech
export REG=0xd71cA1837e7323aa6FD9E01dC95Ff53e5AfAf49a DESK=0x17D81E1c6c6024FdbB16e362D6fbc3592a59FCA3 CPU=0x804f00c9fdecbf32c38a73d6b304617d292dce0f

cast call $REG 'ruleCount()(uint256)' -r $RPC                     # 43 (21 live, 22 older drafts)
ID=$(cast call $REG 'ruleIdOf(address,uint256)(bytes32)' $CPU 35 -r $RPC)
cast call $DESK 'quote(bytes32)(uint256,uint256,uint256,uint8)' $ID -r $RPC
#   1000000000000000 / 100000000000000 / 900000000000000 / 0
#   price 0.001 OKB, platform 10%, circuit owner 90%, status 0 = Sellable
cast call $CPU 'eval(uint256,bytes)(bytes)' 35 0x00 -r $RPC        # 0x23: the circuit's answer for input 0, free
cast call $DESK 'certCount()(uint256)' -r $RPC                    # 1: record #1, issued by our own test wallet
```

**3. Watch it refuse.** These calls simulate a purchase without sending anything:

```bash
cast call $DESK 'issue(bytes32,uint32,uint32,uint8,bytes32,uint256)' $ID 0 1 0 \
  0x0000000000000000000000000000000000000000000000000000000000000000 1000000000000000 -r $RPC
# reverts with data 0x0dd32d1c...  =  WrongPayment(1000000000000000, 0): paid 0, price is 0.001 OKB
```

Replace `35` with `3` when computing `ID` and the same call reverts with `0x1d99ddbf` = `NotForSale()` (Lagos draft, price 0). Use `2` and it reverts with `0xbf8af3e0…03` = `NotSellable(3)` (3 = `Superseded`). Decode any of them with `cast decode-error <data> --sig 'WrongPayment(uint256,uint256)'`.

**4. Verify a circuit end to end, then run the tests offline.**

```bash
git clone https://github.com/EmekaManuel/cada-caso && cd cada-caso
npm ci --ignore-scripts                 # 3 runtime deps: viem, yaml, @noble/hashes
npm run setup:synth                     # clones and builds TapeSynth (pinned commit) into tools/
node scripts/build-reviewed-batch.ts rules/reviewed/ng-2026-12 build/reviewed-ng-2026-12
node engine/signoff-cli.ts verify \
  --doc build/reviewed-ng-2026-12/consumer-displayed-price-nigeria/certified-document.json \
  --processor 0x804f00c9fdecbf32c38a73d6b304617d292dce0f --circuit 35 \
  --registry 0xd71cA1837e7323aa6FD9E01dC95Ff53e5AfAf49a --rpc https://rpc.xlayer.tech
```

You should see 10 `PASS` lines, ending with `PASS  the on-chain circuit, run on every input, reproduces the certified table`, then `VERIFIED: this circuit, on this chain, computes exactly the signed rule document.` Change `--circuit 35` to `--circuit 36` and you get three `FAIL` lines and `NOT VERIFIED.`

Then, offline:

```bash
npm test        # you should see "ℹ pass 231" and "ℹ fail 0" (about 20 s)
```

## How it works

```
 rule YAML ──► truth table ──► TapeSynth ──► NAND netlist ──► tape-out on
 (rules/)      (every case)    (synthesis)                    processor #426
                                                                   │
 lawyer or publisher ── EIP-712 signature ──► SignoffRegistry ◄────┘
                                                   │
 DeWEB app ── eth_call (free) ──► circuit ─► answer│
     │                                             ▼
     └── optional 0.001 OKB ──────────────► CertificateDesk ──► record
                                            (90% owner / 10% treasury)
```

1. **A rule is a YAML file** ([`rules/reviewed/`](rules/reviewed/), format in [`docs/RULE-FORMAT.md`](docs/RULE-FORMAT.md)). It lists yes/no facts, outcomes with reason codes, the statute sections relied on and the question wording. [`engine/src/rule.ts`](engine/src/rule.ts) checks that every combination of facts has exactly one outcome.
2. **The engine builds the full truth table and a canonical "certified document"**, then hashes it ([`engine/src/doc.ts`](engine/src/doc.ts), [`engine/src/hash.ts`](engine/src/hash.ts)). [TapeSynth](https://github.com/Cheeeeez/tapesynth) turns the table into a NAND-only netlist ([`engine/src/synth.ts`](engine/src/synth.ts), [`engine/src/compile.ts`](engine/src/compile.ts)).
3. **The netlist is taped out as a TapeOut circuit** on our processor #426 ([`scripts/publish-reviewed.ts`](scripts/publish-reviewed.ts)). Once taped out, a circuit's gates cannot be changed.
4. **The signer signs the rule hash with EIP-712, and [`SignoffRegistry`](contracts/src/SignoffRegistry.sol) records it.** Before recording, the registry runs the circuit on sample inputs to check its gas cost. A signer is either a *practitioner* (name, jurisdiction, enrolment number), whose rules give certificates, or a *publisher*, whose rules give records.
5. **The app ([`web/src/main.ts`](web/src/main.ts)) asks only the questions that can still change the answer** ([`engine/src/questionnaire.ts`](engine/src/questionnaire.ts)) and reads the answer from the circuit with a free `eth_call`. [`engine/src/verify.ts`](engine/src/verify.ts) is the one check shared by the browser and [`engine/signoff-cli.ts`](engine/signoff-cli.ts): document hash equals signed hash, and the on-chain circuit reproduces the table on every input.
6. **[`CertificateDesk`](contracts/src/CertificateDesk.sol) sells a record.** It re-evaluates the circuit, refuses answers that leave a deciding question unanswered, refuses the INVALID-INPUT outcome and splits the fee 90/10. The fee is credited for later withdrawal, never pushed.

**TapeOut terms:** a *processor* is an ERC-721 contract whose tokens are circuits. A *circuit* is a NAND netlist evaluated on chain by `eval(id, inputs)`. *DeWEB* stores a site's files in a container contract and serves them from a `.tape` name through a gateway that checks each file's hash.

## Hackathon requirements

The requirements, in the organiser's own words, from the X Layer TapeOut Accelerate page:

| Requirement (organiser's words) | Evidence | Code |
|---|---|---|
| "use TapeOut circuits, contracts, or onchain data on X Layer, or run on X Layer DeWEB" | Our own processor #426 with 44 circuits, and the app served from DeWEB at `1.2.426.tape` | [`scripts/publish-reviewed.ts`](scripts/publish-reviewed.ts), [`scripts/deweb-mainnet.sh`](scripts/deweb-mainnet.sh) |
| "Circuit projects must submit the processor contract address and circuit ID" | Processor `0x804f00c9fdecbf32c38a73d6b304617d292dce0f`, circuits #24 to #44 (#1 is the host circuit) | [Cast table](#what-it-does) |
| "Websites, apps and tools must provide an access link and explain which TapeOut ecosystem projects or features they use" | <https://1-2-426.tapekit.org/>. Uses TapeOut processors and circuits, DeWEB, TapeKit (gateway and site spec), TapeSynth and TapeBounty | [Ecosystem use](#ecosystem-use) |
| "explain the product or service, target users and how to reach them, the proposed revenue model, and why users would pay and keep using the product" | [What it does](#what-it-does), [Business](#costs-business-model-traction-next) | n/a |
| "Existing projects … must include substantial new development completed during the event" | Not an existing project: first commit `9e1753a`, 16 Nov 2026 | [Disclosure](#disclosure) |
| Demo video, "no more than three minutes" | [Demo on X](https://x.com/CadaCasoxLayer/status/2122851374757032130) | n/a |

### Ecosystem use

| TapeOut feature | How we use it | Evidence |
|---|---|---|
| Processor and circuits | Every rule is a circuit on our processor #426; answers come from `eval` | `cast call $CPU 'eval(uint256,bytes)(bytes)' 35 0x00` |
| DeWEB | The whole app, its styles and the signed rule documents are stored in a container | [`scripts/deweb-check.mjs`](scripts/deweb-check.mjs) found 59 files matching the chain, 7 Dec |
| TapeKit | Our independent site checker is written from TapeKit's spec; we use the tapekit.org gateway | [`scripts/deweb-check.mjs`](scripts/deweb-check.mjs) |
| TapeSynth | Compiles each truth table to NAND gates | [`engine/src/synth.ts`](engine/src/synth.ts) |
| TapeBounty | Bounty #7, posted from our publisher wallet: 0.0035 OKB for a circuit of 47 gates or fewer for the displayed-price rule (ours has 48). No entries yet | `getBounty(7)` on [`0xF7Fb…465C`](https://www.oklink.com/xlayer/address/0xF7Fb86f9A35b4c8de9cC3E7dc7496B0f1cd6465C), [`scripts/bounty-cada-caso.sh`](scripts/bounty-cada-caso.sh) |

What does not run in a circuit: the questionnaire logic, the browser verification and the payment flow run in the browser or in Solidity.

## Proof

Real mainnet transactions and reads. All gas prices were about 0.02 gwei.

| What | Result | Check it |
|---|---|---|
| Deploy `SignoffRegistry` | 17 Nov, block 76,186,963, 3,645,843 gas | [tx](https://www.oklink.com/xlayer/tx/0x8e5a404fdfb57f161a6c0199219075a8b4790b42deeeac423cfeb04e58e95351) |
| Deploy `CertificateDesk` | 17 Nov, block 76,186,964, 1,895,931 gas | [tx](https://www.oklink.com/xlayer/tx/0xe4094874985bdebcbdc3b82623cdd21b5f1667055974473f0e024cd939bfbe13) |
| Register reviewed rule, circuit #24 | 1 Dec, block 77,369,966 | [tx](https://www.oklink.com/xlayer/tx/0x454a47decfd45b5fd3d5491773f404cffad3982276d2b42474efaece36378315) |
| Register reviewed rule, circuit #35 | 1 Dec, block 77,376,184, 1,278,342 gas (about 0.000026 OKB) | [tx](https://www.oklink.com/xlayer/tx/0x004996c6f4b732c5736415001da495135b6e928609602fb49682eb29febe7c39) |
| Live rules on sale | 21 of 43 registered (circuits #24–#44), 0.001 OKB each; read 7 Dec | `saleStatus`, `priceOf` |
| Circuit #35 verified against its signed document | all 64 inputs match, 9.7 s including rebuild, 7 Dec | step 4 above |
| On-chain site matches its hashes | 59 files pass, `OK: a compliant viewer would show this site`; 3 min 49 s over the public RPC, 7 Dec | `node scripts/deweb-check.mjs --processor-number 426 --token-id 1 --rpc https://rpc.xlayer.tech` |
| First record on mainnet | Record #1, circuit #34 (defective-goods return), issued 18 Dec from our own test wallet `0x2fF5…96d2`; 462,009 gas; outcome *Return-remedy route identified*. **Not an outside sale** | [tx](https://www.oklink.com/xlayer/tx/0x8244593d8d828237b7c671183c91bfc97ea8fa879b8ea004c4dda12657012a33), `certificate(1)` |

Refusals: what the system rejects, and where it is shown.

| # | Attempt | What it shows | Stopped by |
|---|---|---|---|
| 1 | Buy a record of circuit #35 without paying | Payment must equal the price exactly | `WrongPayment(1e15, 0)` (mainnet `eth_call`, step 3) |
| 2 | Buy a record of the held Lagos draft (#3) | Price 0 means off sale | `NotForSale()` (mainnet) |
| 3 | Buy a record of a superseded draft (#2) | Replaced rules can't be sold | `NotSellable(3)` (mainnet) |
| 4 | Check a signed document against the wrong circuit (#36) | Hash, size and every-input checks all fail | `NOT VERIFIED.` (mainnet, step 4) |
| 5 | Serve an edited rule document from the site | The page refuses it and offers nothing to buy | `web/test-ui.mjs --tamper` |
| 6 | Remove the draft label from a hosted document | The signed label no longer matches, so verification fails | `web/test-ui.mjs --drop-draft-label` |
| 7 | Buy a record for answers whose outcome is INVALID-INPUT | Never recorded | `test_issue_refusesInvalidInputOutcome_neverCertifiesIt` |
| 8 | Owner raises the price while a buyer's transaction is in flight | Buyer's `maxPrice` caps what they pay | `test_issue_ownerRaisingThePriceCannotCatchAPayerMidFlight` |
| 9 | Re-enter `withdraw` to drain earnings | `nonReentrant`, and the balance is zeroed before the transfer | `test_withdraw_reentrancyCannotDrain` |
| 10 | Register a rule with a signature from the wrong key, or for other contents | Signature must match the signer and the rule | `test_register_rejectsASignatureFromTheWrongKeyOrForOtherContents` |
| 11 | Replay a signature on another chain or contract | EIP-712 domain binds it | `test_register_signatureIsBoundToThisChainAndThisContract` |
| 12 | Admin tries to change rules, fees or balances | Admin can only add or revoke signers, pause sales and hand over admin | `test_onlyAdminCanUseAdminPowers` |

Tests 7 to 12 are in [`contracts/test/`](contracts/test/) and run on a fork of live X Layer.

## Run it

**Prerequisites:** Node 24 (tested on 24.12.0); [Foundry](https://getfoundry.sh) 1.x (tested on 1.10.0); Google Chrome at the default macOS path for the browser tests.

**No keys needed:**

```bash
npm ci --ignore-scripts               # install dependencies
git submodule update --init           # OpenZeppelin v5.4.0 and forge-std, for the contracts
npm test                              # rule engine: 231 tests, offline, ~20 s
npm run test:contracts                # 60 Foundry tests on a fork of live X Layer (needs network), ~40 s
npm run test:web                      # local anvil fork + fixtures, then the app in headless Chrome (~10 min)
npm run web:build                     # builds the static app into web/dist
```

Results on 7 Dec 2026: `ℹ pass 231`, `60 tests passed, 0 failed, 0 skipped`, and for the web suite 145 `PASS` lines plus `ℹ pass 2`, 0 failures, across 8 browser runs (English and Chinese, each normal, no wallet, tampered document, dropped label).

If `npm run test:contracts` says `’test’ is not a Forge command`, another program called `forge` is earlier on your `PATH`; put `~/.foundry/bin` first.

| Do this | See this |
|---|---|
| `npm run web:demo` | A full local demo on a fork, with labelled test fixtures and throwaway keys, to click through |
| `node engine/cli.ts compile <rule.yaml>` | The truth table, gate count and every-case document for a rule |
| `node scripts/deweb-check.mjs --processor-number 426 --token-id 1 --rpc https://rpc.xlayer.tech` | Every file of the live site checked against its on-chain hash |

**Mainnet scripts (need keys).** Deploying, publishing rules, updating the site and posting the bounty need `.env` (copy [`.env.example`](.env.example): `RPC_URL`, `ADMIN`, `TREASURY`, `DEPLOYER`, `PUBLISHER_NAME`) and a Foundry keystore. No private key goes in `.env`. Every mainnet script prints the call and cost first, and sends only when the owner confirms and signs with their own keystore. The deploy script refuses Anvil/Hardhat default addresses and needs `CONFIRM=<code>`.

## Status: what is real and what is not yet

| Part | State |
|---|---|
| Processor #426, 21 reviewed rule circuits, registry, desk | **Live on mainnet**, real OKB |
| Web app on DeWEB | **Live on mainnet** |
| Free answers and in-browser verification | **Live**; works without a wallet |
| Buying a record | **Live, tested once on mainnet by us**: record #1 (18 Dec) was issued from our own test wallet. No outside purchase yet |
| Lawyer-certified rules (practitioner signer, certificates) | **Built and tested, not live**: no practitioner signer is approved yet |
| TapeBounty bounty #7 | **Live**, no entries |
| Chinese interface | **Live**; signed English text is always shown next to the translation. One result line is untranslated on the live site until the next republish (fixed in the repo, 7 Dec) |
| Contract consumption of certificates (`ICertificateDesk`) | **Built and tested on a fork**; no outside contract uses it |
| Screenshots in [`docs/screenshots/`](docs/screenshots/README.md) | Local fork with test signers, 16 Nov, **not mainnet** |

## Limitations

- **Verification proves the circuit matches the signed table, not that the table is correct law.** Legal correctness rests on the signer and the reviewer.
- **The reviewer is not yet enrolled at the Supreme Court**, so the rules are publisher-signed and give records, not certificates. The review notes are not published in this repo. TODO(decide whether to publish the lawyer's review notes)
- **The rules are narrow.** Each covers one question under one statute and leaves out stated exceptions, for example pregnancy loss in the maternity rule. Each rule document lists its scope and sources.
- **One key controls the site.** Whoever holds host circuit #1 (our admin wallet) can rewrite every file of the app, including the payment screen. Visitors can detect a change with `deweb-check`, but nothing prevents it.
- **Centralised roles.** The admin can approve and revoke signers and pause sales. Revoking a signer stops sales of all their rules. The admin cannot edit rules, records, prices, fees or balances (`test_onlyAdminCanUseAdminPowers`).
- **The TapeOut factory is an upgradeable (UUPS) proxy.** Our taped-out circuits are frozen and our two contracts are not upgradeable, but the platform around them can change.
- **No traction yet.** No outside user has bought a record. All mainnet transactions so far, including record #1, are our own.
- **The older demo recording in the repo** ([`artifacts/cada-caso-hackathon.mp4`](artifacts/cada-caso-hackathon.mp4), 16 Nov) predates the legal review and shows the earlier draft rules.
- **Verification in the browser downloads the whole netlist**; the largest rules (65,536 cases) take longer on slow phones. We have not measured this.

## Costs, business model, traction, next

**Costs** (measured on mainnet, gas price about 0.02 gwei):

| Action | Cost | Who pays |
|---|---|---|
| Ask a rule a question | 0 (`eth_call`) | nobody |
| Verify a rule | 0 (reads only) | nobody |
| Deploy registry and desk (17 Nov) | 5,541,774 gas, about 0.00011 OKB | us |
| Register one reviewed rule (1 Dec) | 1,278,342 gas, about 0.000026 OKB | us |
| Republish the site (29 Nov) | 0.00236 OKB ([`docs/DECISIONS.md`](docs/DECISIONS.md)) | us |
| A record | 0.001 OKB plus gas | the buyer |

**Who pays us:** the buyer of a record or certificate. The desk credits 90% of the price to the circuit's owner and 10% to the platform treasury. Both percentages are fixed at deployment (`platformBps() = 1000`). The circuit owner sets the price, with a minimum of 0.001 OKB. Today Cada Caso owns every circuit, so it earns both shares. The model is that lawyers will own their own circuits, sign them as practitioners and keep the 90%.

**Why pay:** answers are free. People pay for a timestamped, tamper-evident record of what they answered and what the signed rule said. They can show it to a landlord, an employer or a regulator, and a contract can check it.

**Target users:** HR and property platforms that need statutory checks at volume (leave, notice, termination), fintech compliance teams (CAMA company formation, NDPC registration thresholds), and Nigerian lawyers who want to publish and price their own rules. **How we reach them:** TODO(the channels and first partners you plan to approach)

**Traction:** none yet. The only record (#1) was issued by our own test wallet; every mainnet transaction so far is ours. TODO(any outside users or feedback from other teams)

**Next:**
1. Approve the reviewer as a practitioner signer once enrolled, so the same rules can give certificates.
2. Invite other Nigerian lawyers to own and price their own rule circuits.
3. Review and republish the Lagos notice-to-quit rule, held since November.
4. Settle TapeBounty #7 and swap in a smaller circuit if someone beats 48 gates.

## Layout

| Folder | What it is |
|---|---|
| [`engine/`](engine/) | Rule format, truth tables, compiler, questionnaire, verifier, signing CLI (TypeScript, run by Node 24 directly) |
| [`contracts/`](contracts/) | Foundry project: `SignoffRegistry`, `CertificateDesk`, fork tests, guarded deploy script |
| [`web/`](web/) | The app (no framework), build script and browser tests |
| [`rules/`](rules/) | `reviewed/` (live rules), `drafts/` (AI drafts, unreviewed), `fixtures/` (test rule) |
| [`scripts/`](scripts/) | Fork rehearsals, mainnet publish scripts (plan first, then confirm), site checker |
| [`docs/`](docs/) | Contracts, rule format, decisions log, confirmed TapeOut facts, licences |
| [`spike/`](spike/) | Stage 2 chain spike, kept for the record |
| [`artifacts/`](artifacts/) | Demo video, script, poster |

## Disclosure

- **Built during the event.** First commit `9e1753a` on 16 Nov 2026. No code in this repo predates it.
- **Reused code:** OpenZeppelin Contracts v5.4.0 and forge-std (git submodules), TapeSynth (cloned at a pinned commit, not vendored), viem, yaml, @noble/hashes. Full list in [`docs/CREDITS-AND-LICENSES.md`](docs/CREDITS-AND-LICENSES.md).
- **AI use.** The code was written with Claude (Anthropic) as a coding agent. 41 of the first 57 commits carry a `Co-Authored-By: Claude` line. The first rule drafts in `rules/drafts/` were AI-drafted, are labelled as such and are not on sale. The 21 live rules were rewritten after a Nigerian lawyer's review on 29 Nov and 1 Dec 2026.
- **Team:** Emeka Manuel (engineering), Orafu Benedict (legal review; LL.B, BL, called to the Nigerian Bar, Supreme Court enrolment pending).

## License

Code: [MIT](LICENSE). Rule files and documentation: [CC BY 4.0](LICENSE-CC-BY-4.0.txt). The Cada Caso name and brand files are not licensed for reuse; see [`LICENSING.md`](LICENSING.md).
