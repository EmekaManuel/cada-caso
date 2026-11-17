![Cada Caso](brand/readme-header.png)

Cada Caso publishes narrow legal rules as logic circuits, with a public table of every case, a named publisher or certifier, and results anyone can check.

## The problem

Ask an AI the same legal question twice and you can get two different answers.
Neither answer necessarily identifies a person who reviewed it and stands behind it.
A professional needs a repeatable answer to a defined question, its stated limits, and a record that someone else can check.

## What it does

1. Filter by rule type, then choose a rule; its jurisdiction, publisher or certifying lawyer, case count and price appear together.
2. Answer one question at a time; the questionnaire stops when both the outcome and reason are settled.
3. Read the result and its limits, then re-run every input against the rule's on-chain circuit for free.
4. If needed, pay for a certificate from a lawyer-certified rule, or a **record** from a publisher's rule; anyone can re-check it later.

![Result from the local fork demo: fictional library policy, test lawyer only](docs/screenshots/result-desktop.png)

**This screenshot is a local fork demonstration, not a deployed legal service.**
The test lawyer, publisher and library policy are labelled fixtures.

## Check it yourself

- **DeWEB access: not yet deployed.** The eventual X Layer URL is `https://<host circuit ID>-2-<processor number>.tapekit.org/`; fill in the actual receipt-derived IDs after publication.
- **Mirror, Cloudflare Pages: not yet deployed.** No project URL exists yet. The mirror will serve the same bytes and identify the DeWEB copy as the reference.
- Today: build and open the local demo using the commands below. On a rule, select **Check this rule yourself → Verify this rule**. It reads the netlist and signed hash from the chain, evaluates every input locally, and compares the exhaustive digest. No wallet or paid transaction is needed.

For a deployed rule, the equivalent independent command is:

```sh
node engine/signoff-cli.ts verify --doc RULE.json --processor PROCESSOR --circuit ID --registry REGISTRY --rpc https://rpc.xlayer.tech
```

`RULE.json`, `PROCESSOR`, `ID` and `REGISTRY` are parameters, not deployed values.
The grid counts actual evaluated inputs, including unused encodings; it does not establish that the underlying legal interpretation is correct.

## Why TapeOut

A rule is published as an inspectable, immutable NAND circuit on a TapeOut processor.
After tape-out, its logic cannot be edited; a legal change requires a new rule and a publicly recorded replacement date.
Anyone can read its netlist and re-run every input without paying an evaluation transaction fee.
The circuit is also a transferable asset: its current owner sets the record/certificate price and can withdraw its earnings, including earnings not yet withdrawn when ownership changes.

An ordinary application contract would need its own publication, evaluation and ownership conventions.
TapeOut provides these shared interfaces, along with circuit containers and DeWEB hosting; Cada Caso adds sign-off, case tables and certificates.
Our rules use no REF instructions, so evaluation does not depend on looking up another processor through the upgradeable factory.

## What we use

| TapeOut feature | What it does for Cada Caso | Status today |
|---|---|---|
| Processor | Holds the rule circuits under the approved **Cada Caso / CASO** collection; 2,000,000-transistor cap, mint price 0.005 BEM | Fork rehearsal passed; **not yet deployed** |
| Circuits | One NAND-only circuit per rule; full input table checked before sign-off | Compiled and tested on forks; legal rules **not yet deployed** |
| `eval` | Free chain read confirms a result; certificate issuance evaluates the same circuit | Tested against the live implementation on forks |
| Containers | Host-circuit holder controls the static files; a time-limited operator can publish updates | Open/write/read-back/transfer rehearsed on a fork; our container **not yet deployed** |
| DeWEB | Stores site files and rule documents on chain, with hashes checked by the viewer | Publish and read-back rehearsed; Cada Caso site **not yet deployed** |
| TapeKit | Planned gateway/viewer for the DeWEB copy, using its CSP and file verification rules | Reference implementation is **unaudited**; real gateway rendering and wallet connection not yet tested |

**Cada Caso mainnet deployment record** — no fork address below is presented as a production address:

| Item | Mainnet address / ID | Explorer |
|---|---|---|
| Cada Caso processor | **not yet deployed** | Add after the creation receipt |
| Site-host circuit ID | **not yet deployed** | Add after the tape-out receipt |
| NDPC rule circuit ID | **not yet deployed** | Publisher draft publication authorized; wallets confirmed, funding and call/cost review pending |
| Lagos rule circuit ID | **not yet deployed** | Publisher draft publication authorized; wallets confirmed, funding and call/cost review pending |
| Twenty new Nigerian rule circuit IDs | **not yet deployed** | Complete batch published and verified only on a local fork; human review pending |
| Sign-off registry | **not yet deployed** | Add after deployment |
| Certificate desk | **not yet deployed** | Add after deployment |
| Site container | **not yet deployed** | Add after opening |

Existing X Layer infrastructure used by the fork tests:

| Contract | Address / explorer |
|---|---|
| TapeOut factory | [0x1f09DAeFA827f02CBb40967cc91b259763760761](https://www.oklink.com/xlayer/address/0x1f09DAeFA827f02CBb40967cc91b259763760761) |
| Container opener | [0x536add8f30f03b69f6fbF29d425A816A0dC50106](https://www.oklink.com/xlayer/address/0x536add8f30f03b69f6fbF29d425A816A0dC50106) |
| DeWEB SiteRegistry | [0xd6EFb7adCc9c83dC4924ad56f6a8e4e969b9ADB6](https://www.oklink.com/xlayer/address/0xd6EFb7adCc9c83dC4924ad56f6a8e4e969b9ADB6) |
| DomainBinding | [0x68809fd2fb343aa57d0aeb7f33defe477c9666f9](https://www.oklink.com/xlayer/address/0x68809fd2fb343aa57d0aeb7f33defe477c9666f9) |

[Protocol findings and reproduction steps](docs/TAPEOUT.md) document the fees, implementations and interfaces read on 16 November 2026.
These are external infrastructure addresses, not Cada Caso deployments.

## Who it is for, who pays, and why they return

The intended paying users are **law firms and crypto companies issuing certificates** for repeated, defined questions; the public checks answers and issued records free.
A lawyer-certified rule gives a certificate. A non-lawyer's rule gives a record and must never be represented as lawyer-certified.
The circuit owner receives 90% of the quoted price in the tested configuration; the platform receives 10%, with network gas shown separately by the wallet.
Each new matter can need its own record; a replacement rule gives users a way to check a changed legal position while preserving earlier records.

The proposed route to users is direct pilots with practitioners and compliance teams, followed by sharing their public rule and verification links with clients.
**No pilot, paying customer or distribution partnership is claimed today.**
The platform share and treasury are fixed at desk deployment; the production desk is not yet deployed.

## Honest status

- **Live today:** the external TapeOut/DeWEB infrastructure on X Layer. Cada Caso's engine, contracts and frontend are built and tested locally and on forks; the Cada Caso service is **not yet deployed** on mainnet.
- **Legal drafts:** Lagos notice-to-quit, NDPC registration and the **20 new Nigerian drafts** are AI-drafted and pending legal review. The owner is a non-lawyer publisher. Local draft demos use **Test Publisher (fork only)**; the library rule is an invented test policy signed by **Test Lawyer (fork only)**. No real lawyer certification is claimed. All drafts keep the signed label “Draft rule, not reviewed by a lawyer. Do not rely on it.” on every rule/result/record view and in `check()`. The production signing path is `--publish-draft --as publisher`.
- **Labels stay explicit:** a publisher's statement is **“Published by <name>. Not certified by a lawyer.”** A practitioner’s is **“Certified by <name>, <enrolment>.”** They occupy the same place and size. Publisher purchases are **records**, including on the printed document.
- **Immutable scope:** taped-out rule logic and our registry/desk contract code have no upgrade path. The **TapeOut factory is upgradeable**. The registry asks it whether a processor is valid at registration; evaluation, issuance and withdrawal use the processor. TapeKit's pinned factory implementation differs from the implementation read on chain; site display uses separate store pins.
- **Admin powers:** approve/revoke signers, pause/unpause sales of an individual rule with a recorded reason, and hand over the admin role in two steps. The admin cannot edit rules or certificates, change the platform share, or take another party's balance. A multisignature handover is a plan, not a completed safeguard.
- **Other powers:** the signer or current circuit owner may irreversibly supersede a rule and raise its evaluation gas cap; the owner controls pricing and withdrawal. The host-circuit holder can rewrite site files and appoint a temporary operator. Hash read-back detects changes but does not prevent an authorized rewrite.
- **Trust limits:** TapeKit and our contracts are **unaudited**. Verifying all cases proves the published logic matches the signed table, not that it accurately states the law. Certificate settledness is checked by the public verifier; the desk checks masks/values and evaluates once, rather than scanning all completions on chain.
- **Privacy:** answers, outcome, issuing wallet and optional salted reference hash are public. No user/client names or contact details are requested for chain storage. Salt and reference text stay with the issuer; loss of the salt prevents later proof.
- **Deployment still needs:** funding and concrete call/cost review, owner keystore/signing checks, real-wallet/gateway checks, actual access URLs and receipt-derived addresses. On 17 November the owner confirmed all three deployment wallets and the public publisher name **Dabelu Orazulike**. Cloudflare OAuth login is verified; the mirror has not been published. The latest deployer balance read was 0 OKB and 0 BEM.

## How it works

```mermaid
flowchart LR
    A[Rule file and question wordings] --> B[Full table of cases]
    B --> C[TapeSynth NAND circuit]
    C --> D[Named sign-off in registry]
    D --> E[Certificate or publisher record]
    B -. exhaustive comparison .-> C
```

The sign-off covers the rule, sources, wordings, table digest, publication status and exact draft label. Registration binds it to the chain, processor and circuit and preserves the draft flag and label for `check()` consumers.
The questionnaire derives skip logic from the verified circuit table and stores which answers were actually asked.
The certificate page re-evaluates the result and checks that the asked answers settle both outcome and reason.

For depth: [rule format](docs/RULE-FORMAT.md), [table digest](docs/TABLE-DIGEST.md), [contracts and consumer checks](docs/CONTRACTS.md), [protocol evidence](docs/TAPEOUT.md), [decisions](docs/DECISIONS.md), [processor parameters and story](docs/PROCESSOR-PROPOSAL.md).

## Twenty Nigerian drafts for human review

The [new draft catalog](rules/drafts/ng-common-2026/) adds seven consumer matters (prices, used goods, receipts, cancellation, returns and risk terms), seven employment matters (particulars, notice, holidays, sick leave, wages, deductions and maternity pay), and six business/privacy matters (company formation/capital, marketing objections, consent, DPIAs and breach notices). These are narrow federal checks, with disputed facts and excluded matters routed to review. They are additional to the Lagos and NDPC-registration drafts.

The [lawyer review guide](reports/Common%20Nigerian%20legal%20rule%20drafts.md) links all 20 sources and identifies the statute provisions, scope limits and unresolved questions. Each YAML has open points; each compiled every-case document exposes the priority table and claimed basis. Chinese display translations cover all new questions and result explanations. English remains the signed original.

```sh
npm run rules:build                 # compile all 20; compare every circuit input with its draft table
npm run rules:fork                  # publish/sign/register and issue records ONLY on a local fork
npm run rules:pack                  # shareable lawyer pack under build/ng-common-2026/
```

The build checks all **139,328 input encodings** across **1,385 NAND gates**. The independent examples cover 161 boundary/exception cases, including all valid completions of omitted facts. These are implementation checks, not legal validation. Mainnet publication remains pending.

The complete local fork rehearsal passed for all 20 signatures, registrations, public verifications, record issues and rechecks. Browser checks cover all 20 English/Chinese index titles, phone/desktop fit, and sample scope notes, questionnaire introductions, result/record explanations and printed draft warnings.

At the planned 0.005 BEM mint price and the fork-read 0.01 BEM protocol fee per mint, this batch alone needed **0.695 BEM held at the peak**, spent **0.20 BEM net**, and paid **0.026 OKB in tape-out fees before gas**. Adding the existing host/NDPC/Lagos sequence gives a calculated **0.825 BEM peak** and **0.0299 OKB tape-out fees**, excluding hosting, contract deployment and all gas. Funding must be re-quoted and approved before mainnet signing; the earlier 0.8 BEM planning figure covered the original three-circuit sequence.

For the persistent full-catalog local demo, run `npm run web:demo` and keep that terminal open, then visit `http://localhost:8080`. It uses a dedicated fork on port8590 and includes the 20 new drafts plus the two original test fixtures. The usual `web:fixture` command creates only the two regression fixtures. `test:web:local` uses an isolated fixture configuration, so it never overwrites the browsing demo's connection.

The full demo uses the baseline fixture's zero transistor mint price and throwaway accounts; the economic rehearsal with the proposed 0.005 BEM mint price remains `npm run rules:fork`. All draft records retain their explicit warnings.

## How a lawyer creates a rule today

Authoring currently uses the [rule file format](docs/RULE-FORMAT.md) and [signing tool](engine/signoff-cli.ts); the frontend manages published rules and issued records. It has no browser authoring wizard yet.

1. Define one narrow legal question, its jurisdiction, current sources, scope/exclusions, factual choices (including uncertainty), outcomes and decision rows in a rule YAML file.
2. Compile it with `node engine/cli.ts compile PATH.rule.yaml --out build`. Review the generated `every-case.md`, questionnaire wording, result explanations and all open points. Exhaustive checking confirms table/circuit agreement; the practitioner supplies the legal review.
3. Resolve open points before final certification. The platform admin must approve the responsible practitioner's public identity, enrolment and signing wallet with their consent.
4. The technical publisher tapes out the reviewed circuit, taking its ID from the receipt. The practitioner uses the signing tool to verify that circuit against the final document and sign the exact version. The signature is registered and the canonical document hosted.
5. The circuit owner sets the price and receives earnings. A law firm can own the circuit while an approved practitioner signs its legal content. Later signed-content changes require a new version and replacement of the predecessor.

Connecting a wallet on “My records and earnings” provides management access for existing rules; it does not create a rule or approve a new practitioner.

## Run locally and run the tests

Needs Node 24+, npm, Git, Bash, Python 3, Foundry (`forge`, `cast`, `anvil`) and network access to X Layer RPC. The browser test defaults to installed Google Chrome on macOS.

```sh
npm ci --ignore-scripts
npm run setup:synth                 # pinned TapeSynth; installs with scripts disabled
git submodule update --init         # pinned OpenZeppelin 5.4.0 and forge-std
npm run web:build                   # static build, inlined logo, local favicon and licence notices
npm test                           # engine suite
npm run test:contracts             # contract suite, forks X Layer
npm run test:web:local -- --screenshots  # fresh fork, model, tamper/no-wallet/payment browser runs
npm run web:test-mirror             # byte-identical mirror and negative checks
npm run test:e2e                    # signing/registration/verifier fork rehearsal
```

To browse manually, keep the fixture alive in one terminal and serve the static files in another:

```sh
npm run web:fixture; read -r keep_fixture_open       # keep this terminal/session open after the fixture completes
python3 -m http.server 8080 --directory web/dist
```

Open `http://localhost:8080`. The demo says **“Test deployment on a local fork. Nothing here is real.”**
It uses throwaway test accounts. It does not spend real funds or sign with a real wallet.

The frontend supports English and Simplified Chinese (简体中文), selectable in the header. English is the default; an explicit choice is saved in this browser when storage is available. Switching preserves answers, results, verification progress and any entered reference. Translations ship with the static app; no translation service receives user data.

The rule index has an **All types** dropdown with category counts. It filters the entire registered catalog, including older rules beyond the first page, and keeps the selection when switching languages or returning from a rule. Current display groups include consumer protection, employment, company formation, data protection and the library demo. New areas keep their own name; missing area metadata is grouped under Other. These display groups do not change signed rule documents.

Chinese rule wording is an unsigned auxiliary translation of the current examples and the 20 new drafts. Verification always uses the original signed English document. Every Chinese rule/record view states this; draft views and printouts retain the exact signed English warning alongside its Chinese translation. Unknown rule content, original source citations and research notes remain in English. Add display translations in `web/src/rules-zh.ts` or the imported draft dictionary; do not edit signed documents to localize them.

`node web/test-i18n.ts` checks current questionnaire coverage and translation boundaries. `node web/test-i18n-ui.mjs --screenshots` exercises language switching, payment arguments, records, printing and phone/desktop layout against the local fixture; Chinese screenshots are saved under `/private/tmp/cada-caso-zh/`. The complete local suite also tests Chinese tamper refusal and the no-wallet path.

Verified on 16 November 2026:

| Check | Passed |
|---|---:|
| Node engine/tool tests, including the 20-rule batch and exhaustive 24-bit input coverage | 231 |
| Foundry contract tests, including a 256-run fee-split fuzz test (prior contract verification) | 60 |
| Web model checks | 9 |
| Browser: tampered document / no-wallet / full payment journey with screenshots | 10 / 25 / 52 |
| Mirror equality and negative checks | 3 |
| End-to-end signing, registration and public verification | 13 |
| New Nigerian batch: signature, registration, public verification, record and recheck journeys | 20 |

All listed checks passed with no skipped engine/contract tests and no errors in the full browser journey.
[Phone and desktop screenshots](docs/screenshots/README.md) cover home, a question, a result, verification in progress, payment and a certificate.
The certificate print stylesheet preserves the test label and fits the fixture on one A4 page.

Current minified JavaScript: **526,524 bytes** (**158,067 bytes gzip**). HTML: 16,694 bytes; CSS: 10,847 bytes.
Licence notices, local SVGs, configuration and published rule documents are separate static files. Sizes are reported by `npm run web:build`.

## Licence

- **Code:** MIT ([LICENSE](LICENSE)).
- **Rule files and documentation:** CC BY 4.0 ([text](LICENSE-CC-BY-4.0.txt)). That covers `rules/`, `docs/`, `reports/`, `research_notes/` and the rule documents the site publishes. It does not make a rule correct or reviewed by a lawyer; the AI-drafted rules here are drafts, not reviewed by a lawyer, and not legal advice.
- **The name "Cada Caso", "CASO" and the brand assets in `brand/`: not licensed for reuse.** If you fork the site, give it your own name and artwork.

What is covered and what is not, in full: [LICENSING.md](LICENSING.md).

## Built during the event, credits and licences

The event work in this repository includes the rule format and compiler bridge, independent netlist/digest verifier, derived questionnaire, sign-off registry, certificate desk, signing CLI, frontend and print layout, fork rehearsals, DeWEB publishing/read-back tools and mirror checks.
The commit history records that work; **no mainnet launch is claimed**.

TapeOut provides the processor/evaluation/container interfaces; TapeKit provides the DeWEB reference viewer and specifications; TapeSynth supplies synthesis using YoWASP Yosys/ABC.
The contracts use OpenZeppelin and forge-std; the frontend uses viem, noble hashes/curves, abitype and YAML. Brand assets were supplied in `brand/`; the wordmark uses outlined Newsreader, whose OFL permits use in artwork. The site loads system fonts only.

[Credits, licence conditions and unresolved provenance](docs/CREDITS-AND-LICENSES.md) and the [complete dependency inventory](docs/DEPENDENCIES.md) distinguish shipped code from build/test tools. `npm run audit:licenses` regenerates the npm inventory; the build includes full notices for all seven shipped npm package instances.
Permissive npm licences permit our use with notices retained. The upstream YoWASP binary's complete bundled-component provenance remains flagged; it is a local synthesis tool and is not shipped in the site.

GitHub social preview: in the repository, open **Settings → General → Social preview → Edit → Upload an image**, then select [`brand/github-banner.png`](brand/github-banner.png) (1280 × 640).
The image is stored at that path in this repository; GitHub does not select it automatically from a README or filename.
