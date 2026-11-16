// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {EvalCall} from "./EvalCall.sol";
import {SignoffRegistry} from "./SignoffRegistry.sol";
import {ICertificateDesk} from "./ICertificateDesk.sol";

/// @title CertificateDesk
/// @notice Sells certificates for rules that the SignoffRegistry says are signed off. It evaluates the rule's circuit on
/// the person's answers under the rule's own gas cap, records the answers and the result, and credits the fee to the
/// rule's balance, keyed by circuit id. Pull payments only.
///
/// No admin, no owner, no upgrade path, no pause here. The platform's cut is fixed at deployment and goes to a treasury
/// address fixed at deployment. Whoever owns the circuit at withdrawal time may pull the rule's balance to any address.
///
/// PRIVACY: a certificate puts the issuer's answers on a public chain. It records no names or contact details.
/// `reference` is an opaque 32-byte value the issuer chooses; see the note on it below.
contract CertificateDesk is ICertificateDesk, ReentrancyGuard {
    struct Certificate {
        bytes32 ruleId;
        address issuer;
        uint64 issuedAt;
        uint32 input;       // input bits; bits the person did not answer are 0, a valid value of every question
        bytes32 issuerRef;  // see `issue`
        uint32 askedMask;   // 1 = this input bit was answered by the person; the certificate asserts only those
        uint32 result;      // circuit output word: outcome code, then reason code above it
        uint8 wording;      // which wording of the rule was shown (index in the rule's certified document, sorted by id)
        uint128 price;      // what the issuer paid
    }

    SignoffRegistry public immutable registry;
    address public immutable platformTreasury;
    uint16 public immutable platformBps;   // the platform's share of each price, in basis points, fixed at deployment
    uint256 public immutable minPrice;     // a price must be 0 (not for sale) or at least this

    mapping(bytes32 => uint128) public priceOf;    // ruleId => all-in price in wei, set by the circuit's owner
    mapping(bytes32 => uint256) public balanceOf;  // ruleId => credited earnings, price minus the cut
    uint256 public platformOwed;

    uint256 public certCount;
    mapping(uint256 => Certificate) private _certs;
    mapping(bytes32 => uint256[]) private _byRule;
    mapping(address => uint256[]) private _byIssuer;

    event PriceSet(bytes32 indexed ruleId, uint256 price, address indexed by);
    event CertificateIssued(uint256 indexed certId, bytes32 indexed ruleId, address indexed issuer, uint32 outcome, uint32 reason, bytes32 issuerRef, uint256 price);
    event Withdrawn(bytes32 indexed ruleId, address indexed by, address indexed to, uint256 amount);
    event PlatformWithdrawn(address indexed treasury, uint256 amount);

    error ZeroAddress();
    error BadParameter();
    error NotSellable(SignoffRegistry.SaleStatus status);
    error NotForSale();
    error PriceAboveMax(uint256 price, uint256 max);
    error WrongPayment(uint256 price, uint256 sent);
    error InputOutOfRange();
    error UnaskedBitsSet();
    error MaskCutsAQuestion();
    error NothingAsked();
    error EvalFailed();
    error InvalidInputOutcome();
    error NotCircuitOwner();
    error PriceTooLow(uint256 price, uint256 minimum);
    error NothingToWithdraw();
    error TransferFailed();

    constructor(SignoffRegistry registry_, address treasury_, uint16 platformBps_, uint256 minPrice_) {
        if (address(registry_) == address(0) || treasury_ == address(0)) revert ZeroAddress();
        if (platformBps_ == 0 || platformBps_ > 5000 || minPrice_ == 0) revert BadParameter();
        registry = registry_;
        platformTreasury = treasury_;
        platformBps = platformBps_;
        minPrice = minPrice_;
    }

    // ---------------------------------------------------------------- price
    /// @notice The circuit's owner sets one all-in price in wei. 0 takes the rule off sale.
    function setPrice(bytes32 ruleId, uint128 price) external {
        if (registry.circuitOwner(ruleId) != msg.sender) revert NotCircuitOwner();
        if (price != 0 && price < minPrice) revert PriceTooLow(price, minPrice);
        priceOf[ruleId] = price;
        emit PriceSet(ruleId, price, msg.sender);
    }

    // ---------------------------------------------------------------- issue
    /// @notice Buy a certificate. The fee is exactly the rule's price: send that and nothing else.
    /// @param input      the answers packed into input bits (least significant bit first). Unanswered bits must be 0.
    /// @param askedMask  1 for every input bit the person actually answered. Must cover whole questions, no partial ones.
    /// @param wording    which wording of the rule the person was shown
    /// @param issuerRef  an opaque 32-byte value of the issuer's choosing, or 0 for none. NEVER a bare hash of a name or case
    ///                   number: a hash of a guessable value can be reversed by trying candidates. Generate a random 32-byte
    ///                   salt, store `keccak256(abi.encodePacked(salt, reference text))` here, and keep the salt. Only the issuer,
    ///                   holding the salt, can later prove what the reference was. Nobody else, including the platform, can.
    /// @param maxPrice   the most the payer accepts; reverts if the price has risen above it
    function issue(bytes32 ruleId, uint32 input, uint32 askedMask, uint8 wording, bytes32 issuerRef, uint256 maxPrice)
        external
        payable
        returns (uint256 certId)
    {
        SignoffRegistry.SellInfo memory info = registry.sellInfo(ruleId);
        if (info.status != SignoffRegistry.SaleStatus.Sellable) revert NotSellable(info.status);
        uint256 price = _takePayment(ruleId, maxPrice);

        _checkAnswers(info, input, askedMask);

        Certificate memory c;
        c.ruleId = ruleId;
        c.issuer = msg.sender;
        c.issuedAt = uint64(block.timestamp);
        c.input = input;
        c.issuerRef = issuerRef;
        c.askedMask = askedMask;
        c.result = _evaluate(info, input);
        c.wording = wording;
        c.price = uint128(price);
        return _record(c, info.outcomeBits);
    }

    function _takePayment(bytes32 ruleId, uint256 maxPrice) private view returns (uint256 price) {
        price = priceOf[ruleId];
        if (price == 0) revert NotForSale();
        if (price > maxPrice) revert PriceAboveMax(price, maxPrice);
        if (msg.value != price) revert WrongPayment(price, msg.value);
    }

    function _record(Certificate memory c, uint8 outcomeBits) private returns (uint256 certId) {
        uint32 omask = uint32((uint256(1) << outcomeBits) - 1);
        uint32 outcome = c.result & omask;
        if (outcome == omask) revert InvalidInputOutcome(); // all ones in the outcome field is INVALID-INPUT, never certified

        certId = ++certCount;
        _certs[certId] = c;
        _byRule[c.ruleId].push(certId);
        _byIssuer[c.issuer].push(certId);

        uint256 cut = (uint256(c.price) * platformBps) / 10_000;
        platformOwed += cut;
        balanceOf[c.ruleId] += c.price - cut;
        emit CertificateIssued(certId, c.ruleId, c.issuer, outcome, c.result >> outcomeBits, c.issuerRef, c.price);
    }

    function _checkAnswers(SignoffRegistry.SellInfo memory info, uint32 input, uint32 askedMask) private pure {
        if ((input >> info.nIn) != 0 || (askedMask >> info.nIn) != 0) revert InputOutOfRange();
        if (askedMask == 0) revert NothingAsked();
        if ((input & ~askedMask) != 0) revert UnaskedBitsSet();
        uint256 off;
        bytes memory w = info.factWidths;
        for (uint256 i; i < w.length; i++) {
            uint256 bits = uint8(w[i]);
            uint32 m = uint32(((uint256(1) << bits) - 1) << off);
            uint32 got = askedMask & m;
            if (got != 0 && got != m) revert MaskCutsAQuestion();
            off += bits;
        }
    }

    function _evaluate(SignoffRegistry.SellInfo memory info, uint32 input) private view returns (uint32 word) {
        bool ok;
        (ok, word) = EvalCall.run(info.processor, info.circuitId, info.nIn, info.nOut, input, info.gasCap);
        if (!ok) revert EvalFailed();
    }

    // ---------------------------------------------------------------- money: pull only
    /// @notice The owner of the rule's circuit, at this moment, pulls the rule's balance to any address.
    /// Selling the circuit therefore passes on future earnings and anything not yet withdrawn.
    function withdraw(bytes32 ruleId, address payable to) external nonReentrant {
        if (registry.circuitOwner(ruleId) != msg.sender) revert NotCircuitOwner();
        if (to == address(0)) revert ZeroAddress();
        uint256 amount = balanceOf[ruleId];
        if (amount == 0) revert NothingToWithdraw();
        balanceOf[ruleId] = 0;
        emit Withdrawn(ruleId, msg.sender, to, amount);
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    /// @notice Pay the platform's accrued share to the treasury fixed at deployment. Anyone may call it.
    function withdrawPlatform() external nonReentrant {
        uint256 amount = platformOwed;
        if (amount == 0) revert NothingToWithdraw();
        platformOwed = 0;
        emit PlatformWithdrawn(platformTreasury, amount);
        (bool ok,) = platformTreasury.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    // ---------------------------------------------------------------- views
    function check(uint256 certId, bytes32 ruleId)
        external
        view
        returns (bool exists, uint32 outcome, uint32 reason, uint64 issuedAt, address issuer, bool superseded, bool signerApproved, uint8 signerKind, bool draft, string memory draftLabel)
    {
        Certificate storage c = _certs[certId];
        if (c.issuedAt == 0 || c.ruleId != ruleId) return (false, 0, 0, 0, address(0), false, false, 0, false, "");
        uint8 ob; SignoffRegistry.SignerKind kind;
        (ob, superseded, signerApproved, kind, draft, draftLabel) = registry.checkInfo(ruleId);
        exists = true; outcome = c.result & uint32((uint256(1) << ob) - 1); reason = c.result >> ob;
        issuedAt = c.issuedAt; issuer = c.issuer; signerKind = uint8(kind);
    }

    /// @notice The full record of a certificate, with its outcome and reason split out.
    function certificate(uint256 certId) external view returns (Certificate memory c, uint32 outcome, uint32 reason, bool ruleSuperseded, bool signerApproved, uint8 signerKind, bool draft, string memory draftLabel) {
        c = _certs[certId];
        if (c.issuedAt == 0) return (c, 0, 0, false, false, 0, false, "");
        uint8 ob; SignoffRegistry.SignerKind kind;
        (ob, ruleSuperseded, signerApproved, kind, draft, draftLabel) = registry.checkInfo(c.ruleId);
        outcome = c.result & uint32((uint256(1) << ob) - 1); reason = c.result >> ob; signerKind = uint8(kind);
    }

    function certCountOfRule(bytes32 ruleId) external view returns (uint256) { return _byRule[ruleId].length; }
    function certCountOfIssuer(address issuer) external view returns (uint256) { return _byIssuer[issuer].length; }
    function certsOfRule(bytes32 ruleId, uint256 start, uint256 count) external view returns (uint256[] memory) { return _page(_byRule[ruleId], start, count); }
    function certsOfIssuer(address issuer, uint256 start, uint256 count) external view returns (uint256[] memory) { return _page(_byIssuer[issuer], start, count); }

    function _page(uint256[] storage all, uint256 start, uint256 count) private view returns (uint256[] memory out) {
        if (start >= all.length) return new uint256[](0);
        uint256 end = start + count > all.length ? all.length : start + count;
        out = new uint256[](end - start);
        for (uint256 i = start; i < end; i++) out[i - start] = all[i];
    }

    /// @notice The fee the payer will be asked for: the price, all in. Computed from chain data.
    function quote(bytes32 ruleId) external view returns (uint256 price, uint256 platformShare, uint256 toRule, SignoffRegistry.SaleStatus status) {
        price = priceOf[ruleId];
        platformShare = (price * platformBps) / 10_000;
        toRule = price - platformShare;
        status = registry.saleStatus(ruleId);
    }
}
