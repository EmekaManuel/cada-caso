// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {SignatureChecker} from "@openzeppelin/contracts/utils/cryptography/SignatureChecker.sol";
import {ITapeFactory, ITapeProcessor} from "./ITapeOut.sol";
import {EvalCall} from "./EvalCall.sol";

/// @title SignoffRegistry
/// @notice The only source of truth for "is this circuit a certified rule". Membership of a TapeOut processor proves
/// nothing, because anyone holding transistors can tape out into it. A rule is real only if it is registered here
/// with a signature from a signer who was approved when it was recorded.
///
/// ADMIN POWERS, ALL OF THEM: add an approved signer, revoke a signer, pause sales of a rule (with a reason recorded
/// here), unpause it, and hand the admin role to another address in two steps. The admin cannot alter rules or
/// certificates and cannot reach any balance (this contract holds none). There is no upgrade path, no proxy, no
/// self-destruct, no delegatecall. Superseding a rule is for the signer who signed it or the circuit's owner, never the admin.
///
/// The approved-signer list is controlled by the platform, and each entry carries the lawyer's public professional
/// identity (name, jurisdiction, enrolment number), published with their consent. That is deliberate: the "no names on
/// chain" rule is about users and their clients, not about the certifying lawyer.
contract SignoffRegistry is EIP712 {
    // ---------------------------------------------------------------- types
    /// @dev What kind of signer this is. A publisher is NOT a lawyer, and nothing in the product may call a publisher-signed rule
    /// certified. A legal practitioner has a name, a jurisdiction and an enrolment number; a publisher has a name only.
    enum SignerKind { LegalPractitioner, Publisher }
    struct Identity { string name; string jurisdiction; string enrolment; SignerKind kind; }
    /// @dev Approved from `from` (inclusive) until `to` (exclusive); to == 0 means still approved.
    struct Period { uint64 from; uint64 to; Identity identity; }

    /// @dev What the lawyer signs (EIP-712). The domain adds the chain id and this contract's address.
    struct Signoff {
        address processor;      // the TapeOut processor (circuits contract) holding the circuit
        uint256 circuitId;      // the circuit
        bytes32 ruleHash;       // the rule hash from the compiled rule (covers the table and every wording)
        bytes32 jurisdiction;   // keccak256 of the canonical code, ISO 3166-2 where one exists, e.g. "NG-LA"
        uint64 effectiveDate;   // when the rule takes effect (unix seconds)
        uint8 outcomeBits;      // width of the outcome field in the circuit output; the rest is the reason code
        bytes factWidths;       // bit width of each question, in input order; sums to the circuit's input count
        bool draft;             // a publisher's unreviewed draft, never a lawyer certification
        string draftLabel;      // exact public label, also inside the ruleHash document
    }

    struct Rule {
        address processor;
        uint256 circuitId;
        address signer;
        bytes32 ruleHash;
        bytes32 jurisdiction;
        uint64 effectiveDate;
        uint64 registeredAt;
        uint32 nIn;
        uint32 nOut;
        uint8 outcomeBits;
        uint32 gasCap;
        bytes factWidths;
        uint64 supersededEffective; // 0 = never superseded
        bytes32 successor;          // optional pointer to the successor rule, 0 = none
        bool paused;
        string pauseReason;
        SignerKind signerKind;      // the signer's kind when the rule was registered; fixed for the rule's life
        bool draft;
        string draftLabel;
    }

    /// @dev Why a rule cannot be sold, for the desk and for pages.
    enum SaleStatus { Sellable, UnknownRule, SignerNotApproved, Superseded, Paused }

    struct SellInfo {
        SaleStatus status;
        address processor;
        uint256 circuitId;
        address signer;
        uint32 nIn;
        uint32 nOut;
        uint8 outcomeBits;
        uint32 gasCap;
        bytes factWidths;
    }

    // ---------------------------------------------------------------- constants and storage
    bytes32 public constant SIGNOFF_TYPEHASH = keccak256(
        "Signoff(address processor,uint256 circuitId,bytes32 ruleHash,bytes32 jurisdiction,uint64 effectiveDate,uint8 outcomeBits,bytes factWidths,bool draft,string draftLabel)"
    );
    uint32 public constant MAX_INPUT_BITS = 24;     // the engine refuses larger rules
    uint32 public constant MAX_OUTPUT_BITS = 32;
    uint32 public constant MAX_GAS_CAP = 50_000_000; // generous global ceiling; the real cap is per rule
    uint256 public constant PROBES = 8;             // inputs measured by the gas check
    uint256 public constant MIN_HEADROOM = 2;       // measured cost x 2 must fit under the cap
    uint256 public constant MAX_TEXT = 120;         // identity strings
    uint256 public constant MAX_REASON = 280;       // pause reason
    uint256 public constant MAX_DRAFT_LABEL = 2048; // UTF-8 bytes for the public draft label

    ITapeFactory public immutable factory;
    address public admin;
    address public pendingAdmin;

    mapping(address => Period[]) private _periods;
    address[] private _signers;
    mapping(address => bool) private _knownSigner;

    mapping(bytes32 => Rule) private _rules;
    bytes32[] private _ruleIds;

    // ---------------------------------------------------------------- events and errors
    event AdminProposed(address indexed current, address indexed proposed);
    event AdminChanged(address indexed previous, address indexed current);
    event SignerApproved(address indexed signer, SignerKind kind, string name, string jurisdiction, string enrolment);
    event SignerRevoked(address indexed signer);
    event RuleRegistered(bytes32 indexed ruleId, address indexed processor, uint256 indexed circuitId, address signer, bytes32 ruleHash, bytes32 jurisdiction, uint64 effectiveDate, uint32 gasCap);
    event RuleSuperseded(bytes32 indexed ruleId, uint64 effectiveDate, bytes32 successor, address by);
    event GasCapRaised(bytes32 indexed ruleId, uint32 from, uint32 to, address indexed by);
    event RulePaused(bytes32 indexed ruleId, string reason);
    event RuleUnpaused(bytes32 indexed ruleId);

    error NotAdmin();
    error NotPendingAdmin();
    error ZeroAddress();
    error AlreadyApproved();
    error NotApproved();
    error TextTooLong();
    error PractitionerNeedsEnrolment();   // a legal practitioner must give a jurisdiction and an enrolment number
    error PublisherIsNotEnrolled();       // a publisher must not carry a jurisdiction or enrolment number: it is not a lawyer
    error SignerNotApproved();
    error BadSignature();
    error RuleExists();
    error UnknownRule();
    error NotAProcessor();
    error CircuitMissing();
    error NotCombinational();
    error BadLayout();
    error GasCapAboveCeiling();
    error EvalFailed();
    error GasCapTooTight(uint256 measured, uint256 cap);
    error NotSignerOrCircuitOwner();
    error GasCapNotRaised();
    error AlreadySuperseded();
    error BadEffectiveDate();
    error BadSuccessor();
    error ReasonInvalid();
    error AlreadyPaused();
    error NotPaused();
    error DraftNeedsPublisher();
    error BadDraftLabel();

    modifier onlyAdmin() { if (msg.sender != admin) revert NotAdmin(); _; }

    constructor(address admin_, ITapeFactory factory_) EIP712("RuleRegistry", "1") {
        if (admin_ == address(0) || address(factory_) == address(0)) revert ZeroAddress();
        admin = admin_;
        factory = factory_;
        emit AdminChanged(address(0), admin_);
    }

    // ---------------------------------------------------------------- admin: signers, pausing, two-step handover
    function proposeAdmin(address next) external onlyAdmin {
        if (next == address(0)) revert ZeroAddress();
        pendingAdmin = next;
        emit AdminProposed(admin, next);
    }

    function acceptAdmin() external {
        if (msg.sender != pendingAdmin) revert NotPendingAdmin();
        emit AdminChanged(admin, msg.sender);
        admin = msg.sender;
        pendingAdmin = address(0);
    }

    function approveSigner(address signer, SignerKind kind, string calldata name, string calldata jurisdiction, string calldata enrolment) external onlyAdmin {
        if (signer == address(0)) revert ZeroAddress();
        if (isApproved(signer)) revert AlreadyApproved();
        if (bytes(name).length == 0 || bytes(name).length > MAX_TEXT || bytes(jurisdiction).length > MAX_TEXT || bytes(enrolment).length > MAX_TEXT) revert TextTooLong();
        if (kind == SignerKind.LegalPractitioner) { if (bytes(jurisdiction).length == 0 || bytes(enrolment).length == 0) revert PractitionerNeedsEnrolment(); }
        else if (bytes(jurisdiction).length != 0 || bytes(enrolment).length != 0) revert PublisherIsNotEnrolled();
        if (!_knownSigner[signer]) { _knownSigner[signer] = true; _signers.push(signer); }
        Period storage p = _periods[signer].push();
        p.from = uint64(block.timestamp);
        p.identity = Identity(name, jurisdiction, enrolment, kind);
        emit SignerApproved(signer, kind, name, jurisdiction, enrolment);
    }

    function revokeSigner(address signer) external onlyAdmin {
        Period[] storage ps = _periods[signer];
        if (ps.length == 0 || ps[ps.length - 1].to != 0) revert NotApproved();
        ps[ps.length - 1].to = uint64(block.timestamp);
        emit SignerRevoked(signer);
    }

    /// @notice Stop sales of a rule, with a reason recorded here. Never touches issued certificates.
    function pauseRule(bytes32 ruleId, string calldata reason) external onlyAdmin {
        Rule storage r = _rules[ruleId];
        if (r.registeredAt == 0) revert UnknownRule();
        if (r.paused) revert AlreadyPaused();
        uint256 n = bytes(reason).length;
        if (n == 0 || n > MAX_REASON) revert ReasonInvalid();
        r.paused = true;
        r.pauseReason = reason;
        emit RulePaused(ruleId, reason);
    }

    function unpauseRule(bytes32 ruleId) external onlyAdmin {
        Rule storage r = _rules[ruleId];
        if (r.registeredAt == 0) revert UnknownRule();
        if (!r.paused) revert NotPaused();
        r.paused = false;
        emit RuleUnpaused(ruleId);
    }

    // ---------------------------------------------------------------- rules
    /// @notice Record a sign-off. Anyone may submit it; the signature is what counts. The signer must be approved now.
    /// The circuit must exist on a real TapeOut processor and be combinational. `gasCap` is NOT signed (the law does not
    /// depend on it, and a signed cap would stop the rule working if evaluation costs ever rose): it is checked here instead.
    /// It must leave at least MIN_HEADROOM x the highest cost measured over several inputs, and stay under the global
    /// ceiling. The signer or the circuit's owner may raise it later with `raiseGasCap`, never lower it.
    function registerRule(Signoff calldata s, address signer, bytes calldata signature, uint32 gasCap) external returns (bytes32 ruleId) {
        if (!isApproved(signer)) revert SignerNotApproved();
        if (!SignatureChecker.isValidSignatureNow(signer, _digest(s), signature)) revert BadSignature();
        if (s.draft && _periods[signer][_periods[signer].length - 1].identity.kind != SignerKind.Publisher) revert DraftNeedsPublisher();
        uint256 labelLength = bytes(s.draftLabel).length;
        if (s.draft ? (labelLength == 0 || labelLength > MAX_DRAFT_LABEL) : labelLength != 0) revert BadDraftLabel();

        ruleId = ruleIdOf(s.processor, s.circuitId);
        if (_rules[ruleId].registeredAt != 0) revert RuleExists();
        if (!factory.isCPU(s.processor)) revert NotAProcessor();

        (uint32 nIn, uint32 nOut) = _checkCircuit(s, gasCap);
        _store(ruleId, s, signer, nIn, nOut, gasCap);
    }

    /// @notice The EIP-712 digest a signer signs for `s` on this chain and this contract. Public so signing tools can check it.
    function signoffDigest(Signoff calldata s) external view returns (bytes32) { return _digest(s); }

    function _digest(Signoff calldata s) private view returns (bytes32) {
        return _hashTypedDataV4(keccak256(abi.encode(
            SIGNOFF_TYPEHASH, s.processor, s.circuitId, s.ruleHash, s.jurisdiction, s.effectiveDate, s.outcomeBits, keccak256(s.factWidths), s.draft, keccak256(bytes(s.draftLabel))
        )));
    }

    function _store(bytes32 ruleId, Signoff calldata s, address signer, uint32 nIn, uint32 nOut, uint32 gasCap) private {
        Rule storage r = _rules[ruleId];
        r.processor = s.processor;
        r.circuitId = s.circuitId;
        r.signer = signer;
        r.ruleHash = s.ruleHash;
        r.jurisdiction = s.jurisdiction;
        r.effectiveDate = s.effectiveDate;
        r.registeredAt = uint64(block.timestamp);
        r.nIn = nIn;
        r.nOut = nOut;
        r.outcomeBits = s.outcomeBits;
        r.factWidths = s.factWidths;
        r.gasCap = gasCap;
        r.signerKind = _periods[signer][_periods[signer].length - 1].identity.kind; // the signer is approved now, so the last period is the open one
        r.draft = s.draft;
        r.draftLabel = s.draftLabel;
        _ruleIds.push(ruleId);
        _emitRegistered(ruleId, s, signer, gasCap);
    }

    function _emitRegistered(bytes32 ruleId, Signoff calldata s, address signer, uint32 gasCap) private {
        emit RuleRegistered(ruleId, s.processor, s.circuitId, signer, s.ruleHash, s.jurisdiction, s.effectiveDate, gasCap);
    }

    function _checkCircuit(Signoff calldata s, uint32 gasCap) private view returns (uint32 nIn, uint32 nOut) {
        uint32 nState;
        try ITapeProcessor(s.processor).circuitInfo(s.circuitId) returns (uint32 a, uint32 b, uint32 c, uint32) { nIn = a; nOut = b; nState = c; }
        catch { revert CircuitMissing(); }
        if (nState != 0) revert NotCombinational();
        if (nIn == 0 || nIn > MAX_INPUT_BITS || nOut < 2 || nOut > MAX_OUTPUT_BITS) revert BadLayout();
        if (s.outcomeBits == 0 || s.outcomeBits >= nOut) revert BadLayout();
        uint256 len = s.factWidths.length;
        if (len == 0 || len > MAX_INPUT_BITS) revert BadLayout();
        uint256 sum;
        for (uint256 i; i < len; i++) {
            uint8 w = uint8(s.factWidths[i]);
            if (w == 0 || w > MAX_INPUT_BITS) revert BadLayout();
            sum += w;
        }
        if (sum != nIn) revert BadLayout();
        _checkGasCap(s.processor, s.circuitId, nIn, nOut, gasCap);
    }

    /// @dev The cost of one evaluation DOES depend on the input (measured: about 3% between cheapest and dearest inputs on
    /// the two test rules), so the check probes eight inputs, the two extremes and six derived ones, and takes the highest.
    function _checkGasCap(address processor, uint256 circuitId, uint32 nIn, uint32 nOut, uint32 gasCap) private view {
        if (gasCap > MAX_GAS_CAP) revert GasCapAboveCeiling();
        uint256 space = uint256(1) << nIn;
        uint256 worst;
        for (uint256 i; i < PROBES; i++) {
            uint32 input = i == 0 ? 0 : i == 1 ? uint32(space - 1) : uint32(uint256(keccak256(abi.encode(processor, circuitId, i))) % space);
            uint256 g0 = gasleft();
            (bool ok,) = EvalCall.run(processor, circuitId, nIn, nOut, input, gasCap);
            uint256 used = g0 - gasleft();
            if (!ok) revert EvalFailed();
            if (used > worst) worst = used;
        }
        if (worst * MIN_HEADROOM > gasCap) revert GasCapTooTight(worst, gasCap);
    }

    /// @notice Raise a rule's gas cap, never lower it. For the case where evaluation costs rise. Only the signer who signed
    /// the rule or the circuit's current owner may do this, never the admin. The new cap is checked the same way.
    function raiseGasCap(bytes32 ruleId, uint32 newCap) external {
        Rule storage r = _rules[ruleId];
        if (r.registeredAt == 0) revert UnknownRule();
        if (msg.sender != r.signer && msg.sender != ITapeProcessor(r.processor).ownerOf(r.circuitId)) revert NotSignerOrCircuitOwner();
        if (newCap <= r.gasCap) revert GasCapNotRaised();
        _checkGasCap(r.processor, r.circuitId, r.nIn, r.nOut, newCap);
        emit GasCapRaised(ruleId, r.gasCap, newCap, msg.sender);
        r.gasCap = newCap;
    }

    /// @notice Mark a rule superseded from `effectiveDate`, optionally pointing at its successor. Only the signer who signed
    /// it or the circuit's current owner may do this, never the admin. Irreversible: a date in the future is binding.
    function supersede(bytes32 ruleId, uint64 effectiveDate, bytes32 successor) external {
        Rule storage r = _rules[ruleId];
        if (r.registeredAt == 0) revert UnknownRule();
        if (msg.sender != r.signer && msg.sender != ITapeProcessor(r.processor).ownerOf(r.circuitId)) revert NotSignerOrCircuitOwner();
        if (r.supersededEffective != 0) revert AlreadySuperseded();
        if (effectiveDate == 0 || effectiveDate < r.effectiveDate) revert BadEffectiveDate();
        if (successor != bytes32(0) && (successor == ruleId || _rules[successor].registeredAt == 0)) revert BadSuccessor();
        r.supersededEffective = effectiveDate;
        r.successor = successor;
        emit RuleSuperseded(ruleId, effectiveDate, successor, msg.sender);
    }

    // ---------------------------------------------------------------- views: signers
    function isApprovedAt(address signer, uint64 t) public view returns (bool) {
        Period[] storage ps = _periods[signer];
        for (uint256 i = ps.length; i > 0; i--) {
            Period storage p = ps[i - 1];
            if (t >= p.from && (p.to == 0 || t < p.to)) return true;
        }
        return false;
    }
    function isApproved(address signer) public view returns (bool) { return isApprovedAt(signer, uint64(block.timestamp)); }
    function signerCount() external view returns (uint256) { return _signers.length; }
    function signerAt(uint256 i) external view returns (address) { return _signers[i]; }
    function periodsOf(address signer) external view returns (Period[] memory) { return _periods[signer]; }
    /// @notice The identity from the signer's most recent approval.
    function identityOf(address signer) external view returns (Identity memory) {
        Period[] storage ps = _periods[signer];
        if (ps.length == 0) revert NotApproved();
        return ps[ps.length - 1].identity;
    }

    // ---------------------------------------------------------------- views: rules
    function ruleIdOf(address processor, uint256 circuitId) public pure returns (bytes32) { return keccak256(abi.encode(processor, circuitId)); }
    function ruleCount() external view returns (uint256) { return _ruleIds.length; }
    function ruleIdAt(uint256 i) external view returns (bytes32) { return _ruleIds[i]; }
    function getRule(bytes32 ruleId) external view returns (Rule memory) {
        if (_rules[ruleId].registeredAt == 0) revert UnknownRule();
        return _rules[ruleId];
    }
    function exists(bytes32 ruleId) external view returns (bool) { return _rules[ruleId].registeredAt != 0; }

    function isSuperseded(bytes32 ruleId) public view returns (bool) {
        uint64 e = _rules[ruleId].supersededEffective;
        return e != 0 && block.timestamp >= e;
    }

    function saleStatus(bytes32 ruleId) public view returns (SaleStatus) {
        Rule storage r = _rules[ruleId];
        if (r.registeredAt == 0) return SaleStatus.UnknownRule;
        if (!isApproved(r.signer)) return SaleStatus.SignerNotApproved;
        if (isSuperseded(ruleId)) return SaleStatus.Superseded;
        if (r.paused) return SaleStatus.Paused;
        return SaleStatus.Sellable;
    }
    function isSellable(bytes32 ruleId) external view returns (bool) { return saleStatus(ruleId) == SaleStatus.Sellable; }

    /// @notice Everything the desk needs in one call.
    function sellInfo(bytes32 ruleId) external view returns (SellInfo memory i) {
        Rule storage r = _rules[ruleId];
        i.status = saleStatus(ruleId);
        i.processor = r.processor; i.circuitId = r.circuitId; i.signer = r.signer;
        i.nIn = r.nIn; i.nOut = r.nOut; i.outcomeBits = r.outcomeBits; i.gasCap = r.gasCap; i.factWidths = r.factWidths;
    }

    /// @notice What a certificate consumer needs to interpret a certificate's rule today.
    function checkInfo(bytes32 ruleId) external view returns (uint8 outcomeBits, bool superseded, bool signerApproved, SignerKind signerKind, bool draft, string memory draftLabel) {
        Rule storage r = _rules[ruleId];
        return (r.outcomeBits, isSuperseded(ruleId), isApproved(r.signer), r.signerKind, r.draft, r.draftLabel);
    }

    /// @notice The current owner of the rule's circuit. Earnings and the price follow it.
    function circuitOwner(bytes32 ruleId) external view returns (address) {
        Rule storage r = _rules[ruleId];
        if (r.registeredAt == 0) revert UnknownRule();
        return ITapeProcessor(r.processor).ownerOf(r.circuitId);
    }
}
