# Every Case

Work in progress. A lawyer writes a small rule for one legal question as a decision table; the rule is compiled to a logic circuit, reviewed case by case, signed off, and published on X Layer. Anyone can check an answer for free. A professional can pay for a certificate that names the certifying lawyer and can be re-checked by anyone. A rule published by someone who is not a lawyer is clearly labelled and never called certified (see below).

**Nothing here is legal content or legal advice.** `rules/fixtures/` holds invented test rules. `rules/drafts/` holds an AI draft that no lawyer has reviewed.

- Product decisions and ground rules: [docs/DECISIONS.md](docs/DECISIONS.md)
- Confirmed on-chain facts and how each was confirmed: [docs/TAPEOUT.md](docs/TAPEOUT.md)
- Rule file format: [docs/RULE-FORMAT.md](docs/RULE-FORMAT.md), canonical table digest: [docs/TABLE-DIGEST.md](docs/TABLE-DIGEST.md)
- Contracts, the signed fields, and how another contract consumes a certificate: [docs/CONTRACTS.md](docs/CONTRACTS.md)

## Who controls what

- **The platform's admin.** One key, held by the founder, controls the approved-signer list. The admin can add and revoke signers and pause sales of a rule (with a reason recorded on chain); it cannot alter rules, certificates or balances. The plan is to move this key to a multi-signature wallet. The admin role changes hands in two steps, so it cannot be sent to a wrong address by mistake. The list of approved signers is controlled by the platform: a lawyer counts only while the platform has approved them, and a rule is real only if the sign-off registry says so.
- **Two kinds of signer, always labelled.** An approved signer is either a **legal practitioner** (name, jurisdiction, enrolment number) or a **publisher**, who is not a lawyer (name only; the contract refuses to give a publisher a jurisdiction or enrolment number). A rule signed by a practitioner reads "Certified by <name>, <enrolment>." A rule signed by a publisher reads "Published by <name>. Not certified by a lawyer." in the same place and size, on every rule page, result, certificate, every-case page and in the `check()` result a consumer contract reads. A publisher's rule sells a *record*, never a *certificate*. The kind is fixed for a rule when it is registered.
- **The certifying lawyer.** Each approved practitioner's name, jurisdiction and enrolment number are public on the chain, by design and with the lawyer's consent. The "no names on chain" rule is about users and their clients: a certificate records no names or contact details. It records the answers given, the result, and an optional reference the issuer chooses.
- **A reference is a salted hash, never a bare one.** A hash of a case number or a name can be guessed by trying candidates. The app generates a random salt, hashes salt plus reference on the issuer's own device, and gives the salt to the issuer to keep. Only the issuer can later prove what a reference was.
- **The circuit's owner** sets the price of a rule's certificates and collects its earnings. The platform's cut is a fixed 10%, set at deployment and unchangeable. Selling the circuit sells the future earnings.

## What is immutable, and what is not

- **Immutable:** a rule's circuit once taped out (TapeOut's circuit code has no owner and no setter), and our two contracts, which have no proxy, no upgrade path, no pause of the whole system, and no way for anyone to reach another party's balance.
- **Not immutable:** the TapeOut **factory** that creates processors is an upgradeable proxy owned by TapeOut, and its processor registry can change. A rule built from one circuit with no REF does not depend on it: evaluating it reads only the circuit and its stored netlist. Each rule is therefore built without REF. The only place our contracts ask the factory anything is the processor check (`isCPU`) when a rule is registered. Issuing a certificate calls `eval` on the circuit, and withdrawing and setting a price call `ownerOf` on the circuit; both go to the processor contract, whose code is frozen, and never touch the factory. A test (`engine/test/contracts.test.ts`) fails if that ever stops being true.
- **Unaudited.** The contracts have not been independently audited. They are not deployed.

## Run it

```
npm install --ignore-scripts
npm run setup:synth                 # fetches and builds TapeSynth at a pinned commit (needs git, node 24)
git submodule update --init         # OpenZeppelin v5.4.0 and forge-std, pinned
npm test                            # engine and tool tests (Node)
(cd contracts && forge test)        # contract tests on a fork of live X Layer (needs network)
bash scripts/fork-e2e.sh            # the sign-off flow end to end on a fork, 9 checks
node engine/cli.ts compile rules/fixtures/library-late-fee.rule.yaml --out build
```

Status: stage 1 (protocol check), stage 3 (rule engine) and stage 4 (contracts, signing tool) built and tested. Stage 2 (mainnet spike, `spike/`) is prepared and waiting to be signed. The web app and DeWEB publishing are not started. Nothing is deployed to mainnet.
