# Contracts

Two small contracts, no upgrade path, no proxy, in `contracts/src/`. Solidity 0.8.28, Cancun, OpenZeppelin v5.4.0 (EIP-712, signature checking, reentrancy guard). **Unaudited and not deployed.**

## SignoffRegistry: the only source of truth for "is this a certified rule"

Membership of a TapeOut processor proves nothing (anyone holding transistors can tape out into it), so every page and every contract check goes through this registry.

**Admin (one address, two-step handover).** `approveSigner(address, kind, name, jurisdiction, enrolment)` (kind 0 = legal practitioner: jurisdiction and enrolment required; kind 1 = publisher, not a lawyer: jurisdiction and enrolment must be empty), `revokeSigner`, `pauseRule(ruleId, reason)`, `unpauseRule`, `proposeAdmin` / `acceptAdmin`. Nothing else. The registry holds no funds.

**Signer kinds and drafts.** A rule permanently stores its signer's kind (`Rule.signerKind`), draft flag and exact draft label. Re-approving a wallet later never rewrites those fields. `ICertificateDesk.check` and `certificate()` return `signerKind` (0 practitioner, 1 publisher), `draft` and `draftLabel`. **A consumer that needs lawyer certification must require kind 0 and draft false.**

**Approved signers** carry the lawyer's public professional identity and a history of approval periods, so "was approved at that time" is answerable (`isApprovedAt`).

**`registerRule(Signoff, signer, signature)`**, callable by anyone. The signature is EIP-712 over:

| Field | Meaning |
|---|---|
| domain | name `RuleRegistry`, version `1`, **chain id**, this contract's address |
| `processor`, `circuitId` | which circuit |
| `ruleHash` | the rule hash (covers the table and every wording) |
| `jurisdiction` | keccak256 of the canonical code, e.g. `NG-LA` |
| `effectiveDate` | when the rule takes effect |
| `outcomeBits` | width of the outcome field; the rest of the output is the reason code |
| `factWidths` | bit width of each question in input order |
| `draft` | whether this is an unreviewed publisher draft |
| `draftLabel` | exact public draft label, also included in the rule-hash/2 document |

Draft registration requires an approved publisher, a nonempty label of at most 2048 UTF-8 bytes and a signature covering both fields. Non-drafts must have an empty draft label. The signing tool additionally requires `--publish-draft --as publisher`, verifies the label against the document and manifest, and checks the actual wallet's approved role before signing. A hosted copy that drops the label fails public verification; the app still displays the label stored on-chain.

`registerRule(signoff, signer, signature, gasCap)`. The gas cap is a fourth argument and is **not signed**: it is a technical limit, not part of the law, and a signed cap would stop a rule working if evaluation costs ever rose, until the lawyer signed again. Checks: signer approved now (EOA or ERC-1271); processor is registered with the TapeOut factory; circuit exists, is combinational, has at most 24 input bits and 32 output bits; widths add up; one registration per circuit; the cap is under the 50M ceiling and at least twice the **highest** evaluation cost the contract measures over 8 inputs (the two extremes and six derived). Evaluation cost is NOT constant per input: on the two test rules it varied by about 3% (library rule 197,426 to 203,689 gas; Lagos draft 224,755 to 232,161, over 600 inputs; `test/GasVariance.t.sol`), which is why one probe is not enough.

**`raiseGasCap(ruleId, newCap)`**: the signer or the circuit's owner, never the admin. Raises only, never lowers, under the same ceiling and the same 2x check. Known limit: registration is open to anyone holding a valid signature, so a front-runner could register with the lowest cap the check allows; the signer or owner can then raise it. It cannot change the rule.

**Domain.** The EIP-712 domain is name `RuleRegistry`, version `1`, the chain ID and the registry's address, so a signature cannot be replayed on another chain or against another registry (tested both ways).

**`supersede(ruleId, effectiveDate, successor)`**: the signer or the circuit's owner, never the admin. Irreversible. **Pause** is separate and admin-only. `saleStatus(ruleId)` says why a rule cannot be sold: unknown, signer no longer approved, superseded, or paused.

## CertificateDesk: sells certificates

- `issue(ruleId, input, askedMask, wording, issuerRef, maxPrice)` payable with **exactly** the price. It refuses unless the rule is sellable, then checks the answers (see below), evaluates the circuit under the rule's gas cap (one bounded call, strictly validated), refuses **INVALID-INPUT**, records the certificate, and credits the rule's balance with price minus the 10% cut.
- `setPrice(ruleId, price)`: the circuit's current owner. `0` takes the rule off sale; otherwise at least the minimum price.
- `withdraw(ruleId, to)`: the circuit's owner at that moment pulls the rule's balance to any address, including a container. `withdrawPlatform()`: anyone may trigger it; it pays only the treasury fixed at deployment. No admin, no owner, no pause, no fee setter.
- **Answer checks:** input and mask fit within the rule's input bits; at least one question asked; unasked bits are zero; the mask covers whole questions. A certificate asserts only what was asked.
- **`issuerRef`** is an opaque 32-byte value. Never a bare hash of a name or case number: generate a random 32-byte salt, store `keccak256(abi.encodePacked(salt, reference text))`, keep the salt. Only the issuer can later prove it.
- Certificates are indexed by rule and by issuer with paged views (`certsOfRule`, `certsOfIssuer`); nothing depends on event logs (the public RPC caps `eth_getLogs` at 100 blocks).
- `quote(ruleId)` gives the price, the platform's share and the rule's share, from chain data, for the fee total shown before payment.

## Consuming a certificate from another contract: `ICertificateDesk`

```solidity
function check(uint256 certId, bytes32 ruleId) external view returns (
    bool exists, uint32 outcome, uint32 reason, uint64 issuedAt, address issuer,
    bool superseded, bool signerApproved, uint8 signerKind, bool draft, string memory draftLabel);
```
`exists` is true only if the certificate exists **and is for that rule**. A certificate can only be issued for a rule that was signed off by an approved signer and not superseded, so "valid at issue" is always true and is not returned. What can change later is: `superseded` (the law has moved on) and `signerApproved` (the lawyer is no longer approved). Pausing and revocation never remove a certificate. About 24k gas cold. `outcome` and `reason` codes mean what the rule's certified document says. `ruleId = keccak256(abi.encode(processor, circuitId))`. See `Consumer` in `contracts/test/Desk.t.sol` for a worked example.

## Deploying

1. Fill `.env` from `.env.example`: `ADMIN`, `TREASURY` (fresh wallets, not the deployer). The script refuses every Anvil/Hardhat default address, requires the three addresses to differ, and prints them.
2. `forge script script/Deploy.s.sol --rpc-url $RPC_URL --account <keystore> --sender <deployer>` shows the plan and a confirmation code, and sends nothing.
3. Re-run with `CONFIRM=<code> ... --broadcast` after reading the plan.

## Testing

`cd contracts && forge test`: runs on a fork of live X Layer with the real TapeOut factory and circuit implementation. Tests create a processor, mint, tape out the rule circuits from `engine`, sign with fresh keys and issue certificates, comparing every result with the **table**, not the circuit. `bash scripts/fork-e2e.sh` runs the signing tool against a fork. `npm test` reads the contracts' ABIs to prove the admin-powers claim.
