![Cada Caso](brand/readme-header.png)

<div align="center">

# Cada Caso

### Deterministic Legal Rule Circuits & Verifiable Records on X Layer

[![Network](<https://img.shields.io/badge/Network-X_Layer_Mainnet_(196)-black?logo=ethereum>)](https://www.oklink.com/xlayer)
[![TapeOut](<https://img.shields.io/badge/TapeOut-Processor_%23426_(CASO)-blue>)](https://www.oklink.com/xlayer/address/0x804f00c9fdecbf32c38a73d6b304617d292dce0f)
[![Mainnet Circuits](https://img.shields.io/badge/Reviewed_Rules-21_Live-success)](https://www.oklink.com/xlayer/address/0x804f00c9fdecbf32c38a73d6b304617d292dce0f)
[![Hosting](<https://img.shields.io/badge/Hosting-100%25_On--Chain_(DeWEB)-purple>)](https://1-2-426.tapekit.org/)
[![Code License](https://img.shields.io/badge/Code_License-MIT-yellow.svg)](LICENSE)
[![Rules License](https://img.shields.io/badge/Rules_License-CC_BY_4.0-lightgrey.svg)](LICENSE-CC-BY-4.0.txt)

<br/>

**[Live On-Chain App (DeWEB)](https://1-2-426.tapekit.org/)** · **[GitHub Repository](https://github.com/EmekaManuel/cada-caso)** · **[Demo Video (2m 54s, recorded before the legal review)](artifacts/cada-caso-hackathon.mp4)** · **[Processor #426 Contract](https://www.oklink.com/xlayer/address/0x804f00c9fdecbf32c38a73d6b304617d292dce0f)**

---

</div>

> **Status, honestly stated.** 21 reviewed rules are live and on sale on mainnet (circuits `#24` to `#44`). Each reads: _"Published by Cada Caso. Reviewed by Orafu Benedict, called to the Nigerian Bar (Supreme Court enrolment pending)"_, followed by the review date. They are signed by a **publisher**, so a purchase gives a **record**, not a lawyer's certificate. No record has been sold yet. The earlier drafts they replace can no longer be bought; one older draft (Lagos notice to quit, circuit `#3`) is still listed but off sale. Exhaustive verification proves a circuit matches its signed table. It does not prove the table is correct law; that is what legal review is for.

## Executive Pitch

### The Problem: AI Hallucinates. The Law Cannot.

Generative AI is attempting to automate legal advice, but probabilistic Large Language Models (LLMs) are fundamentally flawed for statutory law. An LLM asked the same legal question twice can produce contradictory answers, invent legal citations, and bears zero legal liability. For law firms, fintech compliance officers, and consumers, this stochastic uncertainty creates catastrophic financial and regulatory exposure.

Furthermore, statutory law remains locked in dense, expensive legalese that ordinary individuals and businesses cannot evaluate without paying substantial legal retainer fees.


### The Solution: Deterministic Statutory Hardware on X Layer

**Cada Caso ("Every Case") is the anti-hallucination legal engine.**

We discard probabilistic guesswork and treat statutory law as what it fundamentally is: **formal Boolean logic**.

Using **TapeOut on X Layer**, Cada Caso synthesizes statutory provisions into finite Boolean truth tables and compiles them with TapeSynth into immutable, combinational NAND circuits.

- **100% Deterministic:** Given an input state $X$, the output $Y$ (outcome and specific reason code) is always the same. The circuit cannot hallucinate, diverge or drift. Determinism is not legal correctness: whether the rule states the law correctly is the signer's responsibility.
- **Client-Side Exhaustive Verification:** Users do not need to take our word for it. In under two seconds, the browser downloads the raw on-chain netlist and checks all $2^N$ input combinations (the largest rules have 65,536 cases) against the signed rule document.
- **Named, Accountable Sign-Off:** Every rule is bound by an EIP-712 signature to a named signer in the on-chain registry. A **legal practitioner** certifies a rule. A **publisher** publishes it under its own name, with a signed note of any legal review; without that note the page says "Not certified by a lawyer." Every rule live today is publisher-signed.
- **100% On-Chain Infrastructure (DeWEB):** Zero AWS, zero Vercel, zero central servers. The dApp, styling, circuits and signed documents live inside a DeWEB container on X Layer (`1.2.426.tape`).
- **Zero-Barrier Friction:** Querying rules and verifying circuit logic is free via chain reads (`eth_call`). Users pay only for an on-chain record of their answers and result: a certificate when the rule is practitioner-certified, a record otherwise.

---

## Live Traction: Deployed on X Layer Mainnet Today

Cada Caso is not a concept or testnet prototype. It is **live in production on X Layer Mainnet (Chain ID 196)**:

| Layer                      | Contract / Identifier                                                                                                            | Role & Production Status                                                        |
| :---                       | :---                                                                                                                             | :---                                                                            |
| **Processor Asset**        | [`0x804f00c9fdecbf32c38a73d6b304617d292dce0f`](https://www.oklink.com/xlayer/address/0x804f00c9fdecbf32c38a73d6b304617d292dce0f) | TapeOut Processor #426 (`CASO`, 2,000,000 transistor cap)                       |
| **Transistor Pool**        | [`0x9c85969c44076e1b7932d3bed2af142fa2ccfc72`](https://www.oklink.com/xlayer/address/0x9c85969c44076e1b7932d3bed2af142fa2ccfc72) | ERC-1155 transistors minted and locked for circuit execution                    |
| **Signoff Registry**       | [`0xd71cA1837e7323aa6FD9E01dC95Ff53e5AfAf49a`](https://www.oklink.com/xlayer/address/0xd71cA1837e7323aa6FD9E01dC95Ff53e5AfAf49a) | EIP-712 registry of signer identities (practitioner or publisher) & document digests |
| **Certificate Desk**       | [`0x17D81E1c6c6024FdbB16e362D6fbc3592a59FCA3`](https://www.oklink.com/xlayer/address/0x17D81E1c6c6024FdbB16e362D6fbc3592a59FCA3) | Issues certificates (records for publisher-signed rules); automated 90/10 fee split |
| **DeWEB Container**        | [`0x2f1AEB1D974C2B5e43c95ab1aC7f2c268613447a`](https://www.oklink.com/xlayer/address/0x2f1AEB1D974C2B5e43c95ab1aC7f2c268613447a) | Stores the entire static web app, assets, and JSON docs on-chain                |
| **DeWEB Domain**           | `1.2.426.tape`                                                                                                                   | Bound on TapeOut `DomainBinding` (`0x68809fd2fb343aa57d0aeb7f33defe477c9666f9`) |
| **Live Web Gateway**       | [https://1-2-426.tapekit.org/](https://1-2-426.tapekit.org/)                                                                     | On-chain gateway verifying chunk SHA-256 integrity on load                      |
| **Host Circuit**           | Circuit `#1` (6 gates)                                                                                                           | Governs container ownership, file uploads, and operator delegations             |
| **Employment Rules**       | Circuits `#24` to `#30`                                                                                                          | Reviewed: seven Labour Act questions                                            |
| **Company and Consumer Rules** | Circuits `#31` to `#39`                                                                                                      | Reviewed: two CAMA 2020 and seven consumer protection questions                  |
| **Data Protection Rules**  | Circuits `#40` to `#44`                                                                                                          | Reviewed: five Nigeria Data Protection Act and GAID questions                    |
| **Superseded and Held Drafts** | Circuits `#2` to `#23`                                                                                                       | 21 replaced and not for sale; `#3` (Lagos tenancy) held, off sale                |

The TapeOut factory is an upgradeable (UUPS) proxy. Our circuits and transistors are frozen once taped out, so a published **rule** cannot change, but the platform around it can.

---


## Architecture: From Statute to Silicon

```mermaid
flowchart TD
    subgraph S1["1. Statutory Analysis"]
        A["Statutory Source Text"] --> B["Rule Definition YAML"]
        B --> C["Truth Table of Every Case"]
    end

    subgraph S2["2. Hardware Synthesis"]
        C --> D["TapeSynth Yosys and ABC"]
        D --> E["Combinational NAND Netlist"]
        E --> F["TapeOut Processor 426 on X Layer"]
    end

    subgraph S3["3. Cryptographic Verification"]
        F --> G["SignoffRegistry EIP-712"]
        H["Named Signer: Practitioner or Publisher"] -->|EIP-712 Signature| G
        G --> I["CertificateDesk"]
    end

    subgraph S4["4. User Flow"]
        J["On-Chain DeWEB App"] --> K["Dynamic Questionnaire"]
        K -->|Zero Cost eth_call| F
        K -->|Client-Side Verification| L["Exhaustive Permutation Check"]
        K -->|Optional Issuance| M["Certificate or Record"]
        M -->|90 Percent Share| N["Circuit Owner"]
        M -->|10 Percent Share| O["Platform Treasury"]
    end
```

---



## Why TapeOut on X Layer? (The Unfair Advantage)

   Hackathon projects often ask: _"Why build on an esoteric primitive when an ordinary smart contract or database works?"_

   Cada Caso represents the purest demonstration of TapeOut’s foundational thesis:

1. **Law is Combinational Logic:**  
   Statutory rules are decision trees of conditions, exceptions, and outcomes. By compiling them directly into NAND logic, we transform legal prose into verifiable digital circuits.
1. **Infinite Free Reads via `eth_call`:**  
   Unlike executing complex Solidity contract functions that require paying gas or submitting state transactions, querying a TapeOut circuit requires only an `eth_call` read. This completely eliminates the economic barrier for public legal access.
1. **Circuits as Monetizable Intellectual Property:**  
   Every legal circuit is an on-chain asset (ERC-721/1155). The lawyer or institution that designs and verifies a circuit owns that NFT, controls its certificate pricing, and is credited with 90% of the revenue from that rule. Today Cada Caso owns the published circuits.
1. **Censorship-Resistant DeWEB Infrastructure:**  
   By packaging the application into a TapeOut container (`0x2f1A...447a`), the interface is served from X Layer rather than a cloud host, and every file can be checked against its on-chain hash. A DNS takedown or a lapsed hosting subscription cannot remove it.

---

## Product Innovations

### 1. Dynamic Skip-Logic Questionnaire

The client-side engine computes truth table boundaries in real time. The moment a user answers enough factual questions to make a legal conclusion mathematically inevitable, the questionnaire dynamically halts.

- Users answer only what is legally decisive.
- The issued record or certificate keeps both what was asked and what was intentionally skipped.

### 2. Client-Side Exhaustive Mathematical Proof

In the browser, Cada Caso loads the circuit netlist and evaluates all input combinations against the signed rule document. If a single input diverges, the verification fails. You no longer have to trust that the circuit matches the signed rule. Whether the rule matches the law rests with its named signer.

### 3. Dual-Tier Sign-Off Architecture

Under `SignoffRegistry.sol`:

- **`LegalPractitioner` (`kind = 0`):** A lawyer approved with their name, jurisdiction and enrolment number. Each sign-off is made by the lawyer or, on the lawyer's written instruction for that specific rule, by the platform operator. Their rules produce **Certificates**.
- **`Publisher` (`kind = 1`):** A named non-lawyer author. Their rules produce **Records**. A rule shows the signed review note where it has one, and "Not certified by a lawyer" where it does not. Every rule live today is publisher-signed.

---



## Business Model & Commercial Potential


| Tier                       | Cost            | Revenue Allocation                                       | Value Delivered                                                           |
| :------------------------- | :-------------- | :------------------------------------------------------- | :------------------------------------------------------------------------ |
| **Statutory Exploration**  | Free (0 OKB)    | N/A                                                      | Frictionless public legal literacy and transparent rule lookup            |
| **Dynamic Evaluation**     | Free (0 OKB)    | N/A                                                      | Immediate statutory determination with zero gas fees                      |
| **Formal Circuit Audit**   | Free (0 OKB)    | N/A                                                      | Client-side exhaustive verification of all input permutations             |
| **Certificate / Record**   | 0.001 OKB floor | **90%** to Circuit Owner<br>**10%** to Platform Treasury | Permanent on-chain record of the answers given and the result the signed rule produced |

### Target Markets & Growth Trajectory

1. **PropTech & HR Platforms:** High-volume automated issuance of statutory notice certificates (e.g. Lagos tenancy notice-to-quit compliance, statutory maternity leave eligibility).
2. **Fintech Compliance:** Automated KYC/KYB statutory threshold checks (e.g. CAMA 2020 single-founder corporate minimums, NDPC data controller registration thresholds).
3. **Legal Practitioner Marketplace:** Boutique firms and independent lawyers publish and monetize specialized regulatory circuits across African and Commonwealth jurisdictions.

---

## The Team

- **Emeka Manuel:** Lead Systems & Smart Contract Engineer. Specializes in deterministic hardware circuits, zero-knowledge logic, and decentralized web infrastructure.
- **Orafu Benedict:** Legal Engineering & Jurisprudence. Law graduate (LL.B, BL) called to the Nigerian Bar (Supreme Court enrolment pending). Specializes in statutory interpretation, consumer protection, and formalizing statutory legislation into Boolean logic truth tables.

---

## Local Verification & Development

### Independent Mainnet Verification

To check that mainnet circuit #35 (checkout price against displayed price) computes its signed rule document, without the web interface. It needs Node 24, Foundry and the TapeSynth setup:

```bash
npm ci --ignore-scripts
npm run setup:synth
node scripts/build-reviewed-batch.ts rules/reviewed/ng-2026-12 build/reviewed-ng-2026-12
node engine/signoff-cli.ts verify \
  --doc build/reviewed-ng-2026-12/consumer-displayed-price-nigeria/certified-document.json \
  --processor 0x804f00c9fdecbf32c38a73d6b304617d292dce0f \
  --circuit 35 \
  --registry 0xd71cA1837e7323aa6FD9E01dC95Ff53e5AfAf49a \
  --rpc https://rpc.xlayer.tech
```

### Full Test Suite

```bash
# Install dependencies
npm ci --ignore-scripts
git submodule update --init

# Run logic compiler and exhaustive 24-bit input coverage tests
npm test

# Run smart contract test suite on local fork (includes fee-split fuzzing)
npm run test:contracts

# Build web distribution and audit licenses
npm run web:build
```

---

## Licensing

- **Software Code:** [MIT License](LICENSE)
- **Rule Definitions & Case Tables:** [Creative Commons Attribution 4.0 International](LICENSE-CC-BY-4.0.txt)
- Complete dependency inventory and license notices are detailed in [docs/CREDITS-AND-LICENSES.md](docs/CREDITS-AND-LICENSES.md).

---

<div align="center">
<b>Cada Caso: Every Case. Your Answer.</b><br>
Built for the OKX X Layer TapeOut Accelerate Hackathon.
</div>
