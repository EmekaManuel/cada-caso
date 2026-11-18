![Cada Caso](brand/readme-header.png)


<div align="center">


# Cada Caso ("Every Case")

### Deterministic Legal Logic Circuits & Verifiable Compliance on X Layer

[![X Layer Mainnet](<https://img.shields.io/badge/Network-X_Layer_Mainnet_(196)-black?logo=ethereum>)](https://www.oklink.com/xlayer)
[![TapeOut Processor](<https://img.shields.io/badge/TapeOut-Processor_%23426_(CASO)-blue>)](https://www.oklink.com/xlayer/address/0x804f00c9fdecbf32c38a73d6b304617d292dce0f)
[![Circuits Deployed](https://img.shields.io/badge/Mainnet_Circuits-23_Live-success)](https://www.oklink.com/xlayer/address/0x804f00c9fdecbf32c38a73d6b304617d292dce0f)
[![DeWEB Native](<https://img.shields.io/badge/Hosting-100%25_On--Chain_(DeWEB)-purple>)](https://1-2-426.tapekit.org/)
[![License: MIT](https://img.shields.io/badge/Code_License-MIT-yellow.svg)](LICENSE)
[![License: CC BY 4.0](https://img.shields.io/badge/Rules_License-CC_BY_4.0-lightgrey.svg)](LICENSE-CC-BY-4.0.txt)


**[Live On-Chain App (DeWEB)](https://1-2-426.tapekit.org/)** · **[GitHub Repository](https://github.com/EmekaManuel/rule-certificates)** · **[Demo Video (2m 54s)](artifacts/cada-caso-hackathon.mp4)** · **[Processor #426](https://www.oklink.com/xlayer/address/0x804f00c9fdecbf32c38a73d6b304617d292dce0f)**


---


</div>


## Executive Summary & Elevator Pitch


Ask an AI a legal question twice and you will often get two contradictory answers with hallucinated citations and zero personal accountability. For lawyers, compliance teams, and consumers, probabilistic language models carry unacceptable liability.

  **Cada Caso ("Every Case") is the anti-hallucination legal engine.** We pioneer **Legal Engineering on X Layer**, compiling statutory truth tables into inspectable, immutable NAND logic circuits hosted via **TapeOut**:


1. **100% Deterministic**: The exact same statutory facts _always_ evaluate to the exact same legal outcome and statutory reason code.
2. **Exhaustive Client-Side Verification**: Users can formally prove all possible input combinations (e.g. all 65,536 permutations of Lagos tenancy regulations) locally in their browser against the on-chain circuit netlist.
3. **Accredited On-Chain Legal Sign-Off**: Tied to an EIP-712 `SignoffRegistry` verified by qualified legal practitioners (co-founder **Orafu Benedict, Esq.**, called to the Nigerian Bar).
4. **100% On-Chain dApp (DeWEB)**: No centralized cloud hosting. The complete frontend application, logic circuits, and signed documents live natively inside container `0x2f1AEB1D974C2B5e43c95ab1aC7f2c268613447a` on X Layer (`1.2.426.tape`).
5. **Zero-Barrier Discovery**: Querying rules and verifying circuit logic is 100% free via zero-cost chain reads—no wallet or gas required.



## 🚀 Live Mainnet Deployment (Chain ID: 196)

Cada Caso is **fully deployed and operational on X Layer Mainnet today**:

| Component | Mainnet Address / ID | Verified Function / Status |
| :--- | :--- | :--- |
| **Cada Caso Processor** | [`#426` (`0x804f00c9fdecbf32c38a73d6b304617d292dce0f`)](https://www.oklink.com/xlayer/address/0x804f00c9fdecbf32c38a73d6b304617d292dce0f) | Holds the 23 TapeOut rule circuits (Symbol: `CASO`, Cap: 2,000,000 transistors) |
| **Transistors (ERC-1155)** | [`0x9c85969c44076e1b7932d3bed2af142fa2ccfc72`](https://www.oklink.com/xlayer/address/0x9c85969c44076e1b7932d3bed2af142fa2ccfc72) | Minted NAND transistor pool powering circuit evaluations |
| **Signoff Registry** | [`0xd71cA1837e7323aa6FD9E01dC95Ff53e5AfAf49a`](https://www.oklink.com/xlayer/address/0xd71cA1837e7323aa6FD9E01dC95Ff53e5AfAf49a) | EIP-712 registry holding certified rule hashes and verified legal practitioners |
| **Certificate Desk** | [`0x17D81E1c6c6024FdbB16e362D6fbc3592a59FCA3`](https://www.oklink.com/xlayer/address/0x17D81E1c6c6024FdbB16e362D6fbc3592a59FCA3) | Issues cryptographic certificates of compliance; enforces 90/10 automated fee split |
| **DeWEB Container** | [`0x2f1AEB1D974C2B5e43c95ab1aC7f2c268613447a`](https://www.oklink.com/xlayer/address/0x2f1AEB1D974C2B5e43c95ab1aC7f2c268613447a) | Stores all static dApp code, CSS, JS, and certified documents on-chain |
| **DeWEB Domain Binding** | `1.2.426.tape` | Bound on TapeOut `DomainBinding` (`0x6880...66f9`) for 12 months |
| **TapeKit Web Gateway** | [https://1-2-426.tapekit.org/](https://1-2-426.tapekit.org/) | Active on-chain viewer verifying chunk SHA-256 integrity on load |
| **Host Circuit** | `#1` (6 gates) | Anchors the DeWEB container permissions |
| **NDPC Privacy Rule** | `#2` (47 gates) | Data Protection registration rule under Nigeria NDPA |
| **Lagos Tenancy Rule** | `#3` (84 gates) | Statutory Notice to Quit calculation under Lagos Tenancy Law |
| **Commercial Batch** | `#4` through `#23` (20 rules) | 20 statutory circuits across Consumer Protection, Employment, and CAMA 2020 |


---

## 🏛️ System Architecture

```mermaid

flowchart TD
subgraph Authoring["1. Statutory Synthesis"]
A["Statute / Regulation (Acts & Decrees)"] --> B["Rule YAML Specification"]
B --> C["Exhaustive Truth Table of Every Case"]
end

subgraph Compilation["2. Hardware Synthesis"]
C --> D["TapeSynth (Yosys / ABC)"]
D --> E["Optimized NAND Logic Netlist"]
E --> F["Tape-Out into Processor #426 on X Layer"]
end

subgraph Certification["3. On-Chain Verification"]
F --> G["EIP-712 SignoffRegistry"]
H["Orafu Benedict, Esq. (Legal Practitioner)"] -->|Cryptographic Signature| G
G --> I["CertificateDesk (0x17D8...FCA3)"]
end

    subgraph UserJourney["4. Zero-Barrier User Journey"]
        J["User on 1-2-426.tapekit.org"] -->|Dynamic Form| K["Answers Only Decisive Questions"]
        K -->|Free eth_call Read| F
        K -->|Exhaustive In-Browser Check| L["Proves all 65k+ Inputs Agree with Netlist"]
        K -->|Optional Mint| M["Tamper-Proof Compliance Certificate"]
        M -->|90% Fee| N["Circuit Owner"]
        M -->|10% Fee| O["Platform Treasury"]
    end
```


## 💡 Why TapeOut on X Layer?

TapeOut provides an unprecedented bridge between digital logic and on-chain immutability:

1. **Why not Large Language Models (LLMs)?**  
   LLMs are probabilistic word-predictors. They cannot guarantee determinism, they hallucinate legal precedents, and they cannot be legally certified. NAND circuits are physically deterministic: given inputs $X$, output $Y$ is a mathematical certainty.
2. **Why not standard Solidity Smart Contracts?**  
   Solidity code is opaque to non-programmers, expensive to execute iteratively, and prone to logic re-entrancy and state bugs. TapeOut circuits are inspectable directed acyclic graphs of NAND gates. Anyone can download the netlist and independently verify its truth table in milliseconds without gas.
3. **Transferable Intellectual Property:**  
   Every legal circuit is an on-chain asset (ERC-721/1155). A law firm or practitioner who designs a verified compliance circuit can hold, trade, or transfer the circuit while continuously earning a 90% revenue share from every issued certificate.
4. **Permanent On-Chain DeWEB Hosting:**  
   Traditional Web3 dApps depend on centralized AWS or Cloudflare servers. Cada Caso hosts its entire application and rule documentation inside an X Layer DeWEB container (`1.2.426.tape`), ensuring censorship resistance and zero de-platforming risk.


## ⚙️ Core Technical Innovations

### 1. Dynamic Early-Stopping Questionnaire

Instead of forcing users through dozens of irrelevant questions, Cada Caso’s frontend computes the truth table’s decision boundaries in real time. The moment entered answers make an outcome mathematically inevitable, the questionnaire halts:

- Saves user time and eliminates user error.
- Proves exactly which facts were decisive and which were legally irrelevant.

### 2. Client-Side Exhaustive Formal Verification

In the browser, Cada Caso downloads the raw circuit netlist from the X Layer RPC and runs an exhaustive parallel evaluation across all possible binary inputs:

- Compares every output with the signed document hash.
- Proves mathematically that the on-chain circuit matches the published legal rule across all $2^N$ cases with zero discrepancies.

### 3. Dual-Tier Publisher & Practitioner Sign-Off

Under [SignoffRegistry.sol](contracts/src/SignoffRegistry.sol), signers are formally distinguished:

- **`LegalPractitioner` (`kind = 0`)**: Qualified lawyers with verified jurisdiction and Bar enrolment credentials (e.g. `Orafu Benedict, Esq., Called to the Nigerian Bar`). Produces a legally binding **Certificate**.
- **`Publisher` (`kind = 1`)**: Community builders or researchers publishing experimental rules. Produces a transparent **Record**.


---


## 💼 Business Model & Sustainable Unit Economics


| Interaction                     | Cost to User           | Distribution                                       | Purpose                                               |
| :------------------------------ | :--------------------- | :------------------------------------------------- | :---------------------------------------------------- |
| **Rule Lookup & Search**        | **0 OKB (Free)**       | N/A                                                | Public legal education & frictionless discovery       |
| **Interactive Questionnaire**   | **0 OKB (Free)**       | N/A                                                | Instant statutory guidance for consumers & SMBs       |
| **Circuit Verification**        | **0 OKB (Free)**       | N/A                                                | Client-side math check; zero gas required             |
| **Issued Certificate / Record** | **0.001 OKB (~$0.05)** | **90%** Circuit Owner<br>**10%** Platform Treasury | Permanent cryptographic proof of statutory compliance |

- **B2B Enterprise Integration**: High-volume proptech, HR, and fintech platforms purchase bulk compliance certificates to protect against statutory litigation and dispute claims.
- **Creator Marketplace**: Independent lawyers and boutique firms author, tape out, and monetize their own specialized regulatory circuits across African and Commonwealth jurisdictions.


---


## 👥 The Team


- **Emmanuel Onyewuchi (Lead Engineer)**: Full-stack Web3 engineer and systems architect specializing in zero-knowledge/deterministic logic circuits, EVM smart contracts, and decentralized web infrastructure.
- **Orafu Benedict, Esq. (Legal Engineering & Jurisprudence)**: Law graduate (LL.B, BL) called to the Nigerian Bar, specializing in statutory interpretation, consumer rights, and corporate regulatory compliance. He translates complex statutory legislation into formal, finite Boolean truth tables.


## 🛠️ Local Verification & Development


### Prerequisites

- Node.js 24+
- Foundry (`forge`, `cast`, `anvil`)
- Python 3


### 1. Independent Mainnet Verification

You can independently verify any mainnet circuit against its signed rule document using the CLI without any trust assumptions:

```bash
node engine/signoff-cli.ts verify \
  --doc web/dist/docs/0xb4e69c2203caa41ffb1a0b8a2ef0405697a7b88b8c846484bfca241585634740.json \
  --processor 0x804f00c9fdecbf32c38a73d6b304617d292dce0f \
  --circuit 2 \
  --registry 0xd71cA1837e7323aa6FD9E01dC95Ff53e5AfAf49a \
  --rpc https://rpc.xlayer.tech
```

### 2. Run the Full Test Suite

```bash
# Install dependencies
npm ci --ignore-scripts
git submodule update --init

# Run engine & logic verification tests
npm test

# Run contract tests on X Layer fork (including fee-split fuzzing)
npm run test:contracts

# Build frontend and audit licenses
npm run web:build
```


## 📜 Licences & Provenance

- **Application & Engine Code**: [MIT License](LICENSE)
- **Rule Definitions & Case Documents**: [Creative Commons Attribution 4.0 International (CC BY 4.0)](LICENSE-CC-BY-4.0.txt)
- **Brand Identity & Trade Dress**: Reserved by the Cada Caso team.
- Complete dependency inventory and license notices: [docs/CREDITS-AND-LICENSES.md](docs/CREDITS-AND-LICENSES.md).


---

<div align="center">
<b>Built with conviction for the OKX Xccelerate Hackathon by the Cada Caso Team.</b><br>
<i>Every Case. Your Answer.</i>
</div>
