# Product decisions and constraints (read this at the start of every stage)

Recorded 2026-11-16 from the owner's instructions. Later stages must follow these. If a stage cannot, stop and ask.

## From the original brief
- Never send a mainnet transaction or spend funds without showing the call and cost and getting a go-ahead. Never ask for a private key; signing is by the owner's own Foundry keystore, in their own terminal.
- Record no names or contact details on chain. Say so plainly before payment.
- Label anything simulated, mocked or unfinished in the UI and README. Legal content in any rule is a labelled placeholder until a lawyer supplies it. Never write legal content and present it as real.
- No REF in any rule. Copy says the **rule** is immutable, never that the platform is. The README carries the upgradeable-factory caveat (the TapeOut factory is a UUPS proxy; circuits and transistors are frozen).
- Certificates are readable through view functions, indexed by rule and by issuer (the RPC caps `eth_getLogs` at 100 blocks, so no event scans).
- Take the circuit ID from the tape-out receipt (`TapedOut` event), never from `nextId()`.
- Read every fee live and show the total before the user pays.
- Leave the factory-implementation mismatch and `DomainBinding.monthlyFee() = 0` for stage 6. Do not assume activation is free.

## Stage 2 decisions
- Throwaway processor first (obvious test name); the real processor waits for the product name (permanent). Before proposing real parameters, the three on-chain facts are recorded in `docs/TAPEOUT.md` §9.
- Our processor's membership proves nothing: anyone holding transistors can tape out into it. **A rule is real only if the sign-off registry says so.** Every page and every contract check goes through the registry.
- Payouts: a desk balance keyed by **circuit ID**, not by lawyer address. Whoever is `ownerOf` the circuit at withdrawal time can pull it to any address (including the container, if opened). We tape out, then transfer the circuit to the lawyer. Selling the circuit passes on future earnings. Nobody pays the 0.08 OKB container fee unless they choose to.

## Product decisions (2026-11-16)
1. **A platform, many rules.** Any lawyer, jurisdiction and area of law; one circuit per rule. Nothing in the engine, contracts, app or copy may assume tenancy or Lagos. The Lagos notice-to-quit rule (Tenancy Law of Lagos State 2011, an AI draft awaiting a lawyer's review, so a labelled placeholder) is only the worked example. A second, unrelated rule for crypto companies will follow (not yet chosen). The app needs a **rule index page** and **per-rule pages**. **The product name must not be tenancy-specific.**
2. **Who pays: professionals and companies, not the public.** A law firm issuing certificates for clients, or a crypto company buying one for itself.
   - The free check works with **no wallet at all**, reading the chain through a public RPC.
   - The certificate desk lets **one funded wallet issue many certificates**, each with an **optional issuer-chosen reference: a hash, never a name** (bytes32; zero means none).
   - Show the fee total before payment.
3. **One rule, several wordings.** The same logic can be asked from different sides (e.g. the person serving a notice and the person receiving it). The rule format allows **several question sets over the same inputs**, and **the lawyer's sign-off hash covers every wording**. The certificate records which wording was used.
4. **Certificates are readable by other contracts.** The desk exposes a view that lets any contract check, for a given rule: a certificate exists, what its outcome was, and (see Additions 2) whether its rule has been superseded since. There is no "valid at issue" flag: the desk cannot issue for an uncertified rule, so that is always true. Crypto-company rules will be consumed this way. Design the certificate record and the interface (a small `ICertificateDesk`) for on-chain consumers: stable, cheap to call, no strings in the hot path.
5. BEM is the fee token for creating a processor and for minting transistors on a new processor (see `docs/TAPEOUT.md` §9, §9.1).

## Consequences to carry into design
- Rule file format: inputs defined once (bit layout), then one or more `wordings` mapping each question to the same inputs; outcomes and reason codes are rule-level. Rule hash = hash over table + every wording.
- Registry is keyed by (processor, circuit ID); sign-off covers chain, processor, circuit ID, rule hash, jurisdiction and effective date; supersede never touches issued certificates.
- Desk records: rule, answers, outcome, reason code, wording id, reference, issuer, time, price paid. Index by rule and by issuer; view functions for pages and for other contracts.
- Gas for a consumer contract's check must be tiny and bounded; the circuit evaluation happens at issue time (under a gas cap), never at check time.
- UI copy is generic ("rule", "certificate"), with the rule's own jurisdiction and area coming from data. No tenancy words in shared components.

## Additions (2026-11-16, second batch)

1. **Who counts as a lawyer: a platform-maintained approved-signer list.**
   - The sign-off registry holds a list of approved signer addresses. Each entry carries the lawyer's **public professional identity: name, jurisdiction, enrolment or bar number**.
   - A sign-off counts only if the signer **was approved at the time** it was signed. The registry therefore keeps approval history (approved-from and revoked-at timestamps), not a single boolean.
   - **The list is controlled by the platform.** The README says so plainly, including who holds the admin key and how it changes hands.
   - The "no names on chain" rule is about users and their clients. The certifying lawyer's name is public by design and with their consent: collect that consent explicitly before an entry is written.
   - Open for stage 4: if a signer is later removed (struck off, say), should their rules stop selling? Recommendation: yes. The desk also checks the signer's approval at issue time, and certificates already issued stay as they are. Confirm with the owner before building.
2. **No certificate for an uncertified rule.** The desk **reverts** if the rule is not signed off by an approved signer, or has been superseded. The "valid at issue" flag is dropped. A separate view reports whether a certificate's rule has been **superseded since issue**, for consumers who need to know the law has moved on.
3. **The reference must be salted.** A bare hash of a case number or name can be guessed by trying candidates. The app generates a **random 32-byte salt client-side**, computes the stored `bytes32` as the hash of the salt and the reference, and hands the salt to the issuer to keep. Only the issuer, holding the salt, can later prove what a reference was. Without the salt nobody can, including us. Document this next to the `bytes32` field in the contract comments, the README and the UI. Define the exact hash input encoding once, in the shared library, and test it. The desk never sees the salt or the reference.
4. **Pricing.** The **circuit's owner sets the certificate price** for their rule (owner meaning `ownerOf(circuit)` at the time). The **platform cut is a fixed share set at deployment**, immutable. Both are readable from chain, and **the fee total shown before payment is computed from chain data**, never from the page. Design notes to confirm in stage 4: the cut is a share of the price (the payer pays the price; the circuit's balance is credited price minus cut); the issue call passes a maximum price the payer accepts, so an owner changing the price cannot catch a payer mid-transaction; the price paid is stored on the certificate.
5. **Terminology: "issuer"** everywhere (the wallet that issues a certificate), never "buyer". Index certificates by rule and by issuer.

## Stage 4 answers (2026-11-16)

Approved by the owner: approval history with timestamps, salted reference handling, and the cut carved out of the price.

1. **Struck-off signer: their rules stop selling.** The desk checks the signer's approval **at issue time**. Certificates already issued stay as they are. Add a view, and show on the certificate page, **whether the certifying lawyer is still approved today** (separate from "rule superseded since issue"; a reader sees both).
2. **The cut comes out of the price.** The circuit's owner sets one all-in price; the payer sees one number; the circuit is credited price minus cut. **Platform cut = 10% (1000 bps), immutable, set at deployment**, unless the owner says otherwise before deployment.
3. **The issue call carries a maximum price** and reverts if the current price exceeds it.
4. **Admin key.** A separate Foundry keystore held by the founder, **not the deployer key**. Ownership uses a **two-step transfer** (propose, then accept from the new address), so it cannot be handed to a wrong address by mistake. The README states plainly:
   - one key, held by the founder, controls the approved-signer list;
   - it cannot alter rules, certificates or balances;
   - the plan is to move it to a multi-signature wallet.

   **The second sentence must be true of the contracts, and a test must prove it: the admin's only powers are adding and revoking approved signers (and the two-step handover of the admin role itself).** No upgrade path, no pause, no fee change, no rule edit, no certificate edit, no balance access. The platform's share of fees goes to a treasury address fixed at deployment, separate from the admin role. Who may mark a rule superseded is the signer who signed it and the circuit's owner, never the admin; confirm this in stage 4.

### Still needed before the stage 4 deployment
- The **platform treasury address** that receives the 10% cut (immutable). Can be a different keystore from both the deployer and the admin.
- The admin keystore's address.

## Stage 3 decisions (2026-11-16)
- **INVALID-INPUT is a general engine rule.** Every rule gets an INVALID-INPUT outcome and reason for unused encodings; a malformed input never yields a legal outcome (this corrects the Lagos draft's "treated as DEFECTIVE-input"). It is the all-ones code of each output field. The desk must refuse to issue a certificate for it.
- Nothing may depend on the number of questions, bits or rows. Every size is derived from the rule; a test asserts it.
- The Lagos draft is a labelled placeholder (`status: draft`): never taped out on mainnet as the real rule, never signed off. The library-late-fee rule is the permanent test fixture and is the only rule to use for a mainnet circuit before a lawyer signs.
- The every-case document prints each row's "basis claimed" and the open points; it is what the lawyer reviews.
- Several wordings over the same facts are supported now; the hash covers all of them. Question order is fixed per wording (no conditional or skip logic yet).
- Not supported on purpose: skip logic, free-text answers, REF, LATCH, more than 22 input bits.
- File status: `rules/drafts/rule-01-notice-to-quit-lagos-DRAFT.md` has not arrived in the repo yet. It needs converting to `rule/1` YAML (or the format extended) once it does.

## Stage 3 follow-up decisions (2026-11-16)
1. **Exhaustive checking for every rule, never sampling.** The engine compares the final netlist with the table on every input, for every rule (bit-parallel). TapeSynth's random-sample check is not accepted. **Hard cap: 24 input bits (16.7M cases)**; larger rules are refused. Measured: 24 bits compile and check in about 6 seconds.
2. **Every-case document additions:** each row's "actually decides" count (after higher rows have taken theirs) is in a summary table and under each row; the catch-all row gets its own section 3, with its share of all cases, a per-fact breakdown, and every group of cases that falls into it, plus an explicit warning. Row counts are computed twice (per case, and by set arithmetic) and must agree or the compile fails.
3. **Circuit outside the rule hash is accepted, on condition that** the circuit is checked against what the chain returns, never the local build; the check is public and needs no wallet; and the signing tool refuses to sign unless it passes.
   - The table digest is defined canonically in `docs/TABLE-DIGEST.md`; anyone can recompute it from the netlist alone.
   - `engine/src/verify.ts` is the one check, browser-safe, used by the signing tool (stage 4) and by a **"verify this rule" button on every rule page (stage 5)**: read the netlist and `circuitInfo` from chain, simulate every input, recompute the digest, compare with the certified document, whose hash must equal the signed rule hash. No wallet, no trust in us.
4. **Skip logic is derived, not authored (stage 5, not now).** The questionnaire computes from the full table whether a question can still change the result given the answers so far, shortens itself, and stops when the outcome is settled. **The certificate must record which inputs were actually asked, as a bit mask**, so it never asserts an answer the person did not give. Consequences to carry into stage 4 now: the desk stores an `askedMask` with each certificate and the issue call takes it; unasked input bits are evaluated at a fixed default and must not change the outcome. The check "outcome is settled by the asked inputs" is done by the desk, or at least by the verifier, over all values of the unasked bits (cheap: at most 2^unasked evaluations off-chain; on-chain the desk can re-evaluate with the unasked bits flipped only if gas allows, to decide in stage 4). Open question for stage 5: "settled" should mean the outcome **and** the reason code can no longer vary, so the certificate's reason is also fully determined; confirm with the owner.
5. **Lagos draft:** the owner asked for conversion now as the labelled placeholder (status `draft`, 13 open points carried into the every-case document, INVALID-INPUT fix applied, receiving-side wording only for now). The file is not on this machine and nothing pasted so far contains it, so this is **not done**. It is the next thing to do the moment the file is in `rules/drafts/`.

## Lagos draft converted (2026-11-16)
- `rules/drafts/notice-to-quit-lagos.rule.yaml` is the mechanical conversion of `rules/drafts/rule-01-notice-to-quit-lagos-DRAFT.md` (the .md stays the source). Status `draft`, receiving-side wording only. It compiles: 16 input bits, 19,200 real cases, 84 NAND gates, verified on all 65,536 inputs.
- The draft lists **14** open points (the brief said 13); all 14 are carried over as OP1 to OP14, plus three converter notes C1 to C3 for things the draft did not contain: reason labels (the draft gave only codes and a Basis column), the cumulative Q6 answers, and the missing basis for row 12.
- INVALID-INPUT is supplied by the engine, not authored. Its reason code is the all-ones code of the reason field (15 here), not a literal "R0".
- Never taped out on mainnet as the real rule and never signed off. A mainnet circuit for testing before a lawyer signs is the library-late-fee fixture only.

## Derived questionnaire (2026-11-16, engine part built; the web app comes in stage 5)
- **"Settled" means the outcome and the reason code can no longer change.** The reason is part of what the lawyer certified and what the certificate shows, so it must be fully determined by the answers given.
- **Unasked questions range over valid encodings only.** Otherwise an unasked multiple-choice question always has an INVALID-INPUT completion and nothing settles (a test proves the naive version fails).
- **Storage:** unasked input bits are stored as 0, a valid value of every fact. `askedMask` has one bit per input bit, 1 where the person answered. The desk stores both, and rejects an input with a non-zero unasked bit.
- `engine/src/questionnaire.ts` (browser-safe): `status` (settled? which open questions are relevant), `next` (follows the wording's order), `finish` (input, mask, result), `checkCertificateInputs` (a public check of a certificate's stored input and mask: whole facts, default unasked bits, valid asked values, and settled).
- **Settledness is not checked on chain.** It needs a scan over all valid completions (up to 2^unasked evaluations). The desk checks the cheap parts (unasked bits are 0, mask covers whole questions, asked values valid) and evaluates the circuit once. `checkCertificateInputs`, run by anyone against the on-chain netlist, is what proves a certificate was fully determined by the answers given. Certificate pages must show this check's result. Open for stage 4: whether the desk should also store a flag set by the issuer's tool, or leave it to the public check. Recommendation: leave it to the public check.

## Stage 4 decisions (2026-11-16)
From the owner:
- **Admin gets one more power: pause sales of a rule, with a reason recorded on chain, and unpause it.** The admin's powers are exactly: add a signer, revoke a signer, pause a rule's sales, unpause it, and the two-step handover of the admin role. Pausing never touches issued certificates. Without it the only lever when the law changes and a lawyer is unresponsive would be revoking the signer, which stops every rule they signed. The README says this plainly, and a test reads the contracts' ABIs to prove nothing else exists.
- **Superseding a rule:** the signer who signed it or the circuit's current owner, never the admin. It carries an effective date (which may be in the future) and an optional successor rule. It is irreversible.
- **Jurisdiction in the sign-off is the hash of a canonical code**, ISO 3166-2 where one exists (`NG-LA`), else ISO 3166-1; `ZZ` for test data. A required `jurisdiction_code` field was added to the rule format and is part of the certified document.
- **Gas cap is per rule and is NOT signed (owner decision, 2026-11-16).** It is an argument to `registerRule`, checked by the contract: under the global ceiling of 50,000,000 and at least 2x the highest cost the contract measures over 8 inputs (cost varies about 3% with the input, measured, so one probe was not enough). The signer or the circuit's owner may raise it later with `raiseGasCap`, never lower it; the admin cannot. Reason: if evaluation costs ever rise, a signed cap would stop a rule working until the lawyer re-signed, for a reason unrelated to the law. The signing tool suggests highest measured x 3.
- **Price:** set by the circuit's owner; the minimum is 0.001 OKB (a deployment parameter); 0 takes a rule off sale. The cut is 10% (1000 bps), a deployment parameter, immutable afterwards. Contracts are non-upgradeable.
- The three deployment addresses come from the environment (`.env`, git-ignored). The deploy script refuses every Anvil/Hardhat default account, the zero address and other known-bad addresses for the admin, the treasury and the deployer; requires the three to be different; prints them with a short confirmation code; and deploys nothing until re-run with `CONFIRM=<code>`. Any change to an address or setting changes the code.

Decisions I made and the owner should confirm (each is easy to change before deployment):
- **Two signed fields were added to the sign-off** (confirmed by the owner), beyond chain, processor, circuit id, rule hash, jurisdiction and effective date: `outcomeBits` (so the desk can tell INVALID-INPUT apart from a real outcome) and `factWidths` (bit width of each question, so the desk can refuse a mask that cuts a multiple-choice question in half). Both are part of what the rule means. A third, `gasCap`, was added and then removed at the owner's instruction (see above).
- **INVALID-INPUT** is the all-ones code of the outcome field, set by the engine and never by the rule author; the desk refuses it (`InvalidInputOutcome`). It is not zero: zero is a real outcome (the first one listed). Its width follows the rule's `outcomeBits`, which is signed.
- **The lawyer signs after reading a plain-language summary**, not hex: rule name, place, effective date, number of cases, document hash, and what the signature means, then must type SIGN. The raw fields come after, labelled as technical.
- The registry requires the processor to be registered with the TapeOut factory at registration (`isCPU`), and the circuit to be combinational, so a lawyer's signature cannot be attached to an arbitrary contract.
- **Certificates record `wording`** (which wording of the rule was shown, as an index in the certified document's wordings sorted by id), the answers (`input`) and `askedMask`, the result word, the issuer, the time, the price paid and the issuer's optional salted reference. The fee must equal the price exactly; the caller also passes `maxPrice`.
- The desk checks what it cheaply can: input and mask fit the rule's input bits, at least one question asked, unasked bits are zero, the mask covers whole questions, and the circuit does not return INVALID-INPUT. **Whether the asked questions settle the result is checked publicly off chain** (`checkCertificateInputs`), as decided earlier.
- **An approved signer who is revoked stops sales of all their rules**, and certificates already issued say so via `check(...)`: `signerApproved` is false. A superseded rule reads `superseded` true from its effective date.
- The registry's `registerRule` can be submitted by anyone; the signature is what counts. A lawyer who is a smart contract (a Safe, say) is supported through ERC-1271.

## Stage 5 web app (2026-11-16, first chunk built)
- Static site, no server: `web/` (vanilla TypeScript, bundled by esbuild, viem for ABI and wallet). Hash routes (`#/rule/<id>`), so DeWEB needs no rewrite rules. Config in `config.json`; certified documents published as `docs/<ruleHash>.json`.
- Trust order: chain first. A rule page is usable only if its published document reproduces the signed hash and the on-chain circuit (the same `verify.ts` as the signing tool). The questionnaire's table is computed from the verified circuit, not from hosted data. A failing rule shows no questions and no purchase.
- Built: rule list, derived questionnaire with back button, free chain-confirmed result (no wallet), fee total with split before payment, salted reference with salt shown once, certificate page that re-checks itself (shows asked vs not asked, superseded, signer still approved), verify button, "mine" page (certificates issued, owner balance and withdraw).
- Tests: `npm run web:fixture` (fork world with a throwaway lawyer), then `npm run test:web` (Node model test, and a headless-Chrome run with a test wallet forwarding to the fork). Includes a tampered-document refusal. Not tested: a real wallet (MetaMask, OKX) in a real browser.
- Every-case page built: rebuilt in the browser from the signed document, compared with the verified circuit on every input, rows in order with basis, catch-all flagged.
- Not yet built: lawyer price-setting UI (the call exists in wallet.ts), pagination of long rule lists, supersede flow, DeWEB publish (stage 6).

## Owner decisions, 2026-11-16 (second batch)

- **Product name: Cada Caso.** For the product and the real processor. The name of the processor is permanent and contains none of "Tape", "Circuit" or "NAND". (Applies to the names; the page copy also now says "checker" where it used to say "circuit".) The throwaway stage 2 processor keeps its test name and is deleted from the plan afterwards. The processor's symbol, supply cap and mint price are still to be proposed and confirmed before the real processor is created.
- **Platform cut: 10%, final.**
- **Second rule: NDPC registration (Nigeria), converted as a labelled draft** (`rules/drafts/ndpc-registration-nigeria.rule.yaml`): 9 input bits, 512 cases, 5 outcomes plus the reserved INVALID-INPUT, 8 reasons plus the reserved R0, 15 open points plus 2 converter notes. It has no unused encodings, so INVALID-INPUT decides nothing, and the code stays reserved. **Q8 changes no result by design**: the every-case document and page report "questions that change no result" instead of refusing the rule, and the derived questionnaire never asks such a question (it cannot matter), so a certificate records Q8 as not asked.
- **Lagos rule: second wording (serving side)** added over the same inputs, with its own outcome text. **Outcome text can differ per wording** (`outcome_text` in a wording); it is part of the certified document and therefore of the rule hash. Rules without it keep their old hash (tested). The wording index stored in a certificate is the wording's position when sorted by id.
- **Signer types.** Each approved signer is a legal practitioner or a publisher (not a lawyer). A publisher-signed rule reads "Published by <name>. Not certified by a lawyer." in the same place and size a practitioner's name takes, on every rule page, result, certificate, every-case page, and in `check()`. Nothing may call a publisher-signed rule certified. **My reading, to confirm:** because "certificate" would itself overstate a publisher's rule, a purchase from a publisher's rule is called a *record* in the app, and the record page says it is not a certificate. The owner is registering as a publisher. The signing tool needs `--as practitioner|publisher` and tells a publisher they are publishing, not certifying.
- **Supersede screen back to normal priority** and built: the signer or the circuit's owner can replace a rule from a date (today means now; never before the rule's own start), with a successor, behind an "I understand this cannot be undone" tick.
- **Order from here:** every-case page (done), then mainnet (toy circuit, real processor, registry, desk, one real-wallet run with small sums), then DeWEB.

## DeWEB (stage 6, early findings, 2026-11-16)

- Settled by a fork rehearsal and by reading TapeKit's spec and source (details in docs/TAPEOUT.md section 11): the site URL form, free activation at the current fee, the factory mismatch not affecting sites, and the CSP and static-scan rules the site must respect. The production `config.json` will list only the two X Layer nodes a site may use.
- **The site needs a host circuit.** My proposal, to confirm: after the real "Cada Caso" processor exists, tape out a tiny 3-input toy circuit as its **circuit #1** and use its container to host the site, so the judges' URL is `https://1-2-<processor number>.tapekit.org/`. Rule circuits are #2 onward. (Alternative: host on the throwaway processor, which would put "SPIKE-TEST-DELETE-ME" in the viewer's processor-name display. I recommend against it.) Cost: 0.08 OKB to open the container, 0.0013 OKB for the circuit, gas about 0.0015 OKB, activation free at the current fee.
- The official gateway has not been tested with our site. It can only be tested after the real publish, so publish a first version early (when the processor exists) and iterate.

## Owner decisions, 2026-11-16 (third batch): hosting and the site's control

- **Host the site on the real Cada Caso processor.** The URL is built from whatever circuit id the tape-out receipt returns: `https://<id>-2-<processor number>.tapekit.org/`. Nothing assumes #1.
- **Who can rewrite the site.** The holder of the host circuit controls every byte, including the payment screen. It must not be the deployer key on the development machine. **Tested on a fork** (`bash scripts/deweb-fork.sh`, 16 checks; `MODE=b bash scripts/deweb-fork.sh`, 8 checks): `setOperator(container, operator, ttl)`: the third argument is **ttl in seconds from now** (the event records `until = block time + ttl`, verified exactly). It works: an operator can write files until the ttl ends, then loses access by itself; a holder can revoke early with ttl 0. An operator **cannot** appoint another operator, **cannot** `bind`, and **cannot** take or move the circuit; a stranger or the old holder cannot write at all.
  - **Plan B (recommended, least friction):** the deployer opens the container, publishes and binds while it holds the host circuit, then **transfers the circuit to the admin account**. Tested: the site stays valid after the transfer (activation follows the container) and the deployer then has no access. The admin signs nothing until the site needs an update.
  - **Updates:** the admin appoints the deployer operator for a short window (an hour), the deployer publishes, `deweb-check --dir web/dist` confirms the chain holds exactly the build with nothing added, and the window closes by itself.
  - **Plan A** (the admin does open, operator and bind) also works but needs the admin to sign three transactions.
  - **Open question for the owner:** the admin account is described as a MetaMask account, and `cast` here cannot sign with MetaMask. The `admin` address I have (0x7930...d0c6) came from a Foundry keystore. If the MetaMask account is a different address, I need that address for the transfer, and any later admin transaction (appoint an operator, `bind` renewal) is signed in MetaMask, for example through the explorer's "write contract" tab, with the call data from `scripts/deweb-mainnet.sh operator`.
  - The holder can always rewrite the site; that is inherent. Anyone can detect a change: `deweb-check --dir` and the mirror check compare it with the published build.
- **A second way in.** The identical static build is also served from ordinary hosting. The submission lists the on-chain link first and the mirror as a fallback. The page shows a one-line note on the mirror ("This is a mirror. The copy stored on X Layer is the reference") and none on a gateway host. It is the same bytes in both places: the page decides from its own address (`<digits>-<digits>[-<digits>].<host>` means gateway), using `onChainUrl` in `config.json`. `node scripts/mirror-check.mjs --url <mirror> --dir web/dist` proves the mirror is byte-for-byte identical (tested, including a one-byte change and a missing file). **Not chosen yet: which hosting.** It needs an account of yours (for example Cloudflare Pages, Netlify or GitHub Pages; the repo is private, which rules out free GitHub Pages).
- **Publish early.** As soon as the real processor exists: tape out the host circuit, publish a first version, and test the wallet connection through the gateway. The free check needs no wallet, so the core journey works even if wallet connection through the gateway has problems.
- **`monthlyFee()` is re-read immediately before `bind` and shown.** `scripts/deweb-mainnet.sh bind` prints it, asks you to type the fee in wei exactly as shown, re-reads it, aborts if it changed while you typed, and only then shows the usual call, value and gas for a final yes. Tested on a fork, including a wrong entry. It reads 0 today (activation free); the contract's owner can change that.
- **The processor proposal** is in docs/PROCESSOR-PROPOSAL.md.

## Owner decisions, 2026-11-16 (fourth batch)

- **App name: Cada Caso** (the page title, header, README and package). This replaces "Cada Caso" for the app. **The earlier name question is resolved by the fifth batch below.**
- Site control approved as recommended (plan B: deployer opens, publishes and binds, then transfers the host circuit to the admin; updates by a one-hour operator appointment followed by `deweb-check --dir`). `monthlyFee()` handling approved. Mirror: **Cloudflare Pages**, account to be created by the owner. **Transfer nothing to the admin address until the owner confirms which account it is.**
- **Processor parameters (owner, replacing the earlier proposal):** price 0.005 BEM, supply 2,000,000, mint per circuit (mint what one circuit needs, tape out, withdraw, repeat). Measured: a larger cap costs nothing extra to create (706,201 gas and 0.1 BEM at 1M, 2M and 100M). Gate counts: site host 6, data-protection rule 47, Lagos rule 84. BEM to hold at the peak: **0.55 BEM** (hold 0.7 for slack, about 0.08 OKB); net spent for the three circuits 0.13 BEM. Details in docs/PROCESSOR-PROPOSAL.md.

## Owner decisions, 2026-11-16 (fifth batch; current)

- One name across app, processor, collection and registry: **Cada Caso**. Processor symbol **CASO**, supply **2,000,000**, mint price **0.005 BEM**. Canonical parameters and exact story: `scripts/processor-params.env`.
- The exact story is **318 UTF-8 bytes**. The fork rehearsal accepted it, and its bytes were read back identically from the transistors contract's storage at slot 10. Larger story probes also passed; this is fork evidence, not a mainnet deployment. See `docs/PROCESSOR-PROPOSAL.md`.
- Accepted funding figures: about **0.8 BEM and 0.12 OKB** on the deployer; the measured low point is **0.55 BEM**, replacing the earlier 0.53 estimate. These are accepted planning figures, not a new balance read.
- **Nothing goes to the admin address until the owner confirms it.** This restyle and documentation work authorizes no mainnet transaction.
- `brand/BRAND.md` is the design system. Publisher statements and placeholder labels keep their wording, placement and prominence. A publisher's purchase remains a **record**, never a certificate.
- Restyled: document-style rule index, one-question flow, outcome with explicit verification and purchase actions, exhaustive progress grid, A4 certificate/record with print styling. Price setting, pagination and superseding are already implemented; earlier stage-5 omissions above are historical.
- Local browser suite: `npm run test:web:local -- --screenshots`; keeps the fork and tests in one session and captures phone and desktop views. Production gateway, mirror and real wallets remain not yet tested.
