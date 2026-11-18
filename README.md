![Cada Caso](brand/readme-header.png)

<div align="center">

# Cada Caso


### Deterministic legal rules as verifiable logic circuits on X Layer, powered by TapeOut.

[![Network](<https://img.shields.io/badge/Network-X_Layer_Mainnet_(196)-black?logo=ethereum>)](https://www.oklink.com/xlayer)
[![TapeOut](<https://img.shields.io/badge/TapeOut-Processor_%23426_(CASO)-blue>)](https://www.oklink.com/xlayer/address/0x804f00c9fdecbf32c38a73d6b304617d292dce0f)
[![Mainnet Circuits](https://img.shields.io/badge/Mainnet_Circuits-23_Live-success)](https://www.oklink.com/xlayer/address/0x804f00c9fdecbf32c38a73d6b304617d292dce0f)
[![Hosting](<https://img.shields.io/badge/Hosting-100%25_On--Chain_(DeWEB)-purple>)](https://1-2-426.tapekit.org/)
[![Code License](https://img.shields.io/badge/Code_License-MIT-yellow.svg)](LICENSE)
[![Rules License](https://img.shields.io/badge/Rules_License-CC_BY_4.0-lightgrey.svg)](LICENSE-CC-BY-4.0.txt)

<br/>

**[Live On-Chain App (DeWEB)](https://1-2-426.tapekit.org/)** · **[GitHub Repository](https://github.com/EmekaManuel/rule-certificates)** · **[Demo Video (2m 54s)](artifacts/cada-caso-hackathon.mp4)** · **[Processor #426](https://www.oklink.com/xlayer/address/0x804f00c9fdecbf32c38a73d6b304617d292dce0f)**

---

</div>

## Overview

Probabilistic language models are unsuitable for regulatory and statutory determinations: queries yield non-deterministic results, lack legal accountability, and cannot be mathematically verified.

Cada Caso synthesizes statutory law into finite Boolean truth tables, compiled by TapeSynth into immutable NAND logic circuits on X Layer. The architecture guarantees that identical factual inputs consistently yield identical legal outcomes and statutory reasons.

- **Deterministic Evaluation:** Narrow statutory frameworks (consumer rights, labor protections, tenancy procedure, corporate minimums) evaluated via combinational digital logic.
- **Exhaustive Client-Side Verification:** In-browser parallel evaluation tests all input combinations ($2^N$ permutations) directly against the on-chain circuit netlist.
- **Verifiable Legal Sign-Off:** Rules are cryptographically anchored to an EIP-712 `SignoffRegistry` executed by qualified legal practitioners.
- **Native On-Chain Hosting (DeWEB):** Application code, styling, and certified documentation are stored directly within an X Layer container (`1.2.426.tape`), eliminating Web2 cloud dependencies.
- **Zero-Barrier Execution:** Circuit evaluations and consistency checks operate entirely through free chain reads (`eth_call`), requiring no gas or wallet connectivity.

---

## Mainnet Deployment

Cada Caso is deployed on X Layer Mainnet (Chain ID `196`):

| Contract / Asset           | Identifier / Address                                                                                                             | Role                                                                       |
| :------------------------- | :------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------- |
| Processor Contract         | [`0x804f00c9fdecbf32c38a73d6b304617d292dce0f`](https://www.oklink.com/xlayer/address/0x804f00c9fdecbf32c38a73d6b304617d292dce0f) | TapeOut Processor #426 (`CASO`, supply cap 2,000,000 transistors)          |
| Transistors (ERC-1155)     | [`0x9c85969c44076e1b7932d3bed2af142fa2ccfc72`](https://www.oklink.com/xlayer/address/0x9c85969c44076e1b7932d3bed2af142fa2ccfc72) | NAND transistor inventory for processor tape-outs                          |
| Signoff Registry           | [`0xd71cA1837e7323aa6FD9E01dC95Ff53e5AfAf49a`](https://www.oklink.com/xlayer/address/0xd71cA1837e7323aa6FD9E01dC95Ff53e5AfAf49a) | EIP-712 registry binding circuit logic to verified practitioner identities |
| Certificate Desk           | [`0x17D81E1c6c6024FdbB16e362D6fbc3592a59FCA3`](https://www.oklink.com/xlayer/address/0x17D81E1c6c6024FdbB16e362D6fbc3592a59FCA3) | Issues compliance certificates; executes automated 90/10 fee distribution  |
| DeWEB Container            | [`0x2f1AEB1D974C2B5e43c95ab1aC7f2c268613447a`](https://www.oklink.com/xlayer/address/0x2f1AEB1D974C2B5e43c95ab1aC7f2c268613447a) | On-chain file storage under Host Circuit #1                                |
| DeWEB Domain Binding       | `1.2.426.tape`                                                                                                                   | TapeOut DomainBinding (`0x68809fd2fb343aa57d0aeb7f33defe477c9666f9`)       |
| TapeKit Gateway            | [https://1-2-426.tapekit.org/](https://1-2-426.tapekit.org/)                                                                     | Content-addressed on-chain gateway verifying chunk SHA-256 hashes          |
| Host Circuit               | Circuit `#1` (6 gates)                                                                                                           | Authorizes container operators and writes                                  |
| NDPC Privacy Circuit       | Circuit `#2` (47 gates)                                                                                                          | Nigeria Data Protection Act 2023 statutory registration                    |
| Lagos Tenancy Circuit      | Circuit `#3` (84 gates)                                                                                                          | Lagos State Tenancy Law statutory notice duration                          |
| Commercial Statutory Batch | Circuits `#4` through `#23` (20 circuits)                                                                                        | Federal consumer protection, labor standards, and CAMA 2020 rules          |

---
## Architecture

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
        H["Legal Practitioner Credentials"] -->|Cryptographic Signature| G
        G --> I["CertificateDesk"]
    end

    subgraph S4["4. User Flow"]
        J["On-Chain DeWEB App"] --> K["Dynamic Questionnaire"]
        K -->|Zero Cost eth_call| F
        K -->|Client-Side Verification| L["Exhaustive Permutation Check"]
        K -->|Optional Issuance| M["Compliance Certificate"]
        M -->|90 Percent Share| N["Circuit Owner"]
        M -->|10 Percent Share| O["Platform Treasury"]
    end
```

---
## Design Principles and TapeOut Integration
1. **Deterministic Logic vs. Heuristics:**  
   Legal adjudication requires strict reproducibility. By modeling legal provisions as finite state truth tables compiled into directed acyclic NAND graphs, the system guarantees that given an input vector $X$, output $Y$ is invariant.

1. **Decoupled Verification from Execution:**  
   Unlike smart contracts where complex logic validation consumes significant gas on-chain, TapeOut circuits allow anyone to query the logic netlist via `eth_call` without paying transaction fees. Full formal verification is executed client-side across the entire input space.

1. **Transferable Intellectual Property:**  
   Legal circuits are held as processor assets. The owner of a circuit sets the certificate fee and receives 90% of all issuance proceeds, allowing practitioners and institutions to monetize verified legal algorithms on-chain.

1. **Permanent On-Chain Distribution:**  
   Frontend code, metadata, and certified rule schemas are deployed to DeWEB containers. Cryptographic hashes ensure that static site assets cannot be altered without detection.

---

## Key Features

### Dynamic Skip-Logic Questionnaire
The client-side interface parses truth table decision boundaries during input ingestion. When partial factual entries make an outcome mathematically certain, evaluation halts immediately. This prevents redundant questioning and documents the exact decisive statutory elements.

### Exhaustive In-Browser Verification
Users can verify any published rule against the live chain. The client fetches the on-chain circuit netlist, evaluates all valid binary input vectors in memory, and compares the resulting digest against the document hash signed by the practitioner.

### Verified Signer Identities
The registry distinguishes two signer roles:
- **`LegalPractitioner` (`kind = 0`):** Requires verified legal jurisdiction and Bar enrolment credentials (e.g., `Orafu Benedict, Esq., Called to the Nigerian Bar`). Authorizes the issuance of verified legal **Certificates**.
- **`Publisher` (`kind = 1`):** Applied for research or uncredentialed community drafts. Authorizes the issuance of public **Records**.

---
## Economics and Fee Model
| Action                          | Cost            | Allocation                                 | Function                                                |
| :---                            | :---            | :---                                       | :---                                                    |
| Catalog Search & Query          | 0 OKB           | Free                                       | Public accessibility and legal transparency             |
| Interactive Evaluation          | 0 OKB           | Free                                       | Immediate statutory determination via `eth_call`        |
| Full Formal Verification        | 0 OKB           | Free                                       | Client-side exhaustive mathematical check               |
| Compliance Certificate Issuance | 0.001 OKB floor | 90% Circuit Owner<br>10% Platform Treasury | Cryptographically signed, on-chain record of compliance |

---

## Team

- **Emmanuel Onyewuchi:** Lead Systems & Smart Contract Engineer. Background in zero-knowledge systems, deterministic hardware logic, and decentralized infrastructure.
- **Orafu Benedict, Esq.:** Legal Engineering & Jurisprudence. Law graduate (LL.B, BL) called to the Nigerian Bar. Specializes in statutory construction, regulatory compliance, and translating legal provisions into finite Boolean logic.

---

## Local Verification and Reproduction

### Prerequisites

- Node.js 24+
- Foundry (`forge`, `cast`, `anvil`)
- Python 3

### Independent Mainnet Circuit Verification
To independently verify that an on-chain mainnet circuit matches its certified specification without using the web frontend:

```bash
node engine/signoff-cli.ts verify \
  --doc web/dist/docs/0xb4e69c2203caa41ffb1a0b8a2ef0405697a7b88b8c846484bfca241585634740.json \
  --processor 0x804f00c9fdecbf32c38a73d6b304617d292dce0f \
  --circuit 2 \
  --registry 0xd71cA1837e7323aa6FD9E01dC95Ff53e5AfAf49a \
  --rpc https://rpc.xlayer.tech
```

### Running Tests
```bash
# Install dependencies
npm ci --ignore-scripts
git submodule update --init

# Run logic compiler and verifier test suite
npm test

# Run smart contract test suite on local fork
npm run test:contracts

# Build web distribution
npm run web:build
```

---

## Licensing

- **Software Code:** [MIT License](LICENSE)
- **Rule Definitions & Data:** [Creative Commons Attribution 4.0 International](LICENSE-CC-BY-4.0.txt)
- Complete dependencies and component licenses are detailed in [docs/CREDITS-AND-LICENSES.md](docs/CREDITS-AND-LICENSES.md).
