// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
import {Base, console, Vectors} from "./Base.t.sol";
import {SignoffRegistry} from "../src/SignoffRegistry.sol";
import {CertificateDesk} from "../src/CertificateDesk.sol";
import {ICertificateDesk} from "../src/ICertificateDesk.sol";

/// @dev What a crypto company's contract would look like: gate an action on a certificate for a rule.
contract Consumer {
    ICertificateDesk public immutable desk;
    constructor(ICertificateDesk d) { desk = d; }
    function allowed(uint256 certId, bytes32 ruleId, uint32 wantOutcome, uint64 maxAge) external view returns (bool) {
        (bool ok, uint32 outcome,, uint64 at,, bool superseded, bool signerOk,,,) = desk.check(certId, ruleId);
        return ok && outcome == wantOutcome && !superseded && signerOk && block.timestamp - at <= maxAge;
    }
}

contract Attacker {
    CertificateDesk public desk; bytes32 public ruleId; uint256 public reentered;
    constructor(CertificateDesk d, bytes32 r) { desk = d; ruleId = r; }
    receive() external payable { reentered++; try desk.withdraw(ruleId, payable(address(this))) {} catch {} }
}
contract Rejecter { receive() external payable { revert("no"); } }

contract DeskTest is Base {
    // ------------------------------------------------------------ deployment guards
    function test_constructorGuards() public {
        vm.expectRevert(CertificateDesk.ZeroAddress.selector); new CertificateDesk(registry, address(0), BPS, MIN_PRICE);
        vm.expectRevert(CertificateDesk.BadParameter.selector); new CertificateDesk(registry, treasury, 0, MIN_PRICE);
        vm.expectRevert(CertificateDesk.BadParameter.selector); new CertificateDesk(registry, treasury, 5001, MIN_PRICE);
        vm.expectRevert(CertificateDesk.BadParameter.selector); new CertificateDesk(registry, treasury, BPS, 0);
        assertEq(desk.platformBps(), 1000); assertEq(desk.platformTreasury(), treasury);
    }

    // ------------------------------------------------------------ price: the circuit's owner
    function test_price_onlyTheCircuitOwnerSetsItAndMinimumApplies() public {
        vm.prank(stranger); vm.expectRevert(CertificateDesk.NotCircuitOwner.selector); desk.setPrice(ruleId, 1 ether);
        vm.prank(admin); vm.expectRevert(CertificateDesk.NotCircuitOwner.selector); desk.setPrice(ruleId, 1 ether);
        vm.prank(tapeOwner); vm.expectRevert(CertificateDesk.NotCircuitOwner.selector); desk.setPrice(ruleId, 1 ether); // sold the circuit
        vm.startPrank(lawyer);
        vm.expectRevert(abi.encodeWithSelector(CertificateDesk.PriceTooLow.selector, MIN_PRICE - 1, MIN_PRICE)); desk.setPrice(ruleId, uint128(MIN_PRICE - 1));
        desk.setPrice(ruleId, uint128(MIN_PRICE)); assertEq(desk.priceOf(ruleId), MIN_PRICE);
        desk.setPrice(ruleId, 0); assertEq(desk.priceOf(ruleId), 0, "0 takes the rule off sale");
        vm.stopPrank();
        vm.prank(lawyer); vm.expectRevert(SignoffRegistry.UnknownRule.selector); desk.setPrice(keccak256("nope"), 1 ether);
    }

    function test_price_followsTheCircuitWhenItIsSold() public {
        address buyer = makeAddr("buyer");
        vm.prank(lawyer); circuits.transferFrom(lawyer, buyer, circuitId);
        vm.prank(lawyer); vm.expectRevert(CertificateDesk.NotCircuitOwner.selector); desk.setPrice(ruleId, 2e16);
        vm.prank(buyer); desk.setPrice(ruleId, 2e16);
        assertEq(desk.priceOf(ruleId), 2e16);
    }

    // ------------------------------------------------------------ issuing: results come from the circuit and match the TABLE
    function test_issue_everyVectorMatchesTheTable() public {
        uint256 count; uint256 skipped;
        for (uint256 i; i < v.kinds.length; i++) {
            if (keccak256(bytes(v.kinds[i])) == keccak256("invalid")) { skipped++; continue; }
            uint256 id = _issue(i);
            (CertificateDesk.Certificate memory c, uint32 outcome, uint32 reason,,,,,) = desk.certificate(id);
            assertEq(c.result, uint32(v.words[i]), v.kinds[i]);
            assertEq(outcome, uint32(v.words[i]) & _omask());
            assertEq(reason, uint32(v.words[i]) >> v.outcomeBits);
            assertEq(c.input, uint32(v.inputs[i])); assertEq(c.askedMask, uint32(v.masks[i]));
            assertEq(c.issuer, issuer); assertEq(c.ruleId, ruleId); assertEq(c.price, PRICE); assertEq(c.issuedAt, block.timestamp);
            count++;
        }
        assertGt(count, 20); assertEq(skipped, 4);
        assertEq(desk.certCount(), count);
    }

    function test_issue_settledPartialAnswersAreAccepted() public {
        uint256 settled;
        for (uint256 i; i < v.kinds.length; i++) {
            if (keccak256(bytes(v.kinds[i])) != keccak256("settled")) continue;
            assertTrue(v.masks[i] != v.fullMask, "a partial mask");
            _issue(i); settled++;
        }
        assertGt(settled, 5);
    }

    function test_issue_refusesInvalidInputOutcome_neverCertifiesIt() public {
        uint256 refused;
        for (uint256 i; i < v.kinds.length; i++) {
            if (keccak256(bytes(v.kinds[i])) != keccak256("invalid")) continue;
            // the circuit really does return INVALID-INPUT for this pattern: all ones in the outcome field
            assertEq(uint32(v.words[i]) & _omask(), _omask());
            vm.prank(issuer); vm.expectRevert(CertificateDesk.InvalidInputOutcome.selector);
            desk.issue{value: PRICE}(ruleId, uint32(v.inputs[i]), uint32(v.masks[i]), 0, bytes32(0), PRICE);
            refused++;
        }
        assertEq(refused, 4);
        assertEq(desk.certCount(), 0);
        assertEq(address(desk).balance, 0, "a refused call takes no money");
    }

    // ------------------------------------------------------------ issuing: payment and sale checks
    function test_issue_payment_exactAndBounded() public {
        uint256 i = _firstOfKind("plain");
        vm.startPrank(issuer);
        vm.expectRevert(abi.encodeWithSelector(CertificateDesk.WrongPayment.selector, PRICE, PRICE - 1));
        desk.issue{value: PRICE - 1}(ruleId, uint32(v.inputs[i]), uint32(v.masks[i]), 0, 0, PRICE);
        vm.expectRevert(abi.encodeWithSelector(CertificateDesk.WrongPayment.selector, PRICE, PRICE + 1));
        desk.issue{value: PRICE + 1}(ruleId, uint32(v.inputs[i]), uint32(v.masks[i]), 0, 0, PRICE);
        vm.expectRevert(abi.encodeWithSelector(CertificateDesk.PriceAboveMax.selector, PRICE, PRICE - 1));
        desk.issue{value: PRICE}(ruleId, uint32(v.inputs[i]), uint32(v.masks[i]), 0, 0, PRICE - 1);
        vm.stopPrank();
    }

    function test_issue_ownerRaisingThePriceCannotCatchAPayerMidFlight() public {
        uint256 i = _firstOfKind("plain");
        vm.prank(lawyer); desk.setPrice(ruleId, uint128(PRICE * 10)); // raised after the payer read PRICE
        vm.prank(issuer); vm.expectRevert(abi.encodeWithSelector(CertificateDesk.PriceAboveMax.selector, PRICE * 10, PRICE));
        desk.issue{value: PRICE}(ruleId, uint32(v.inputs[i]), uint32(v.masks[i]), 0, 0, PRICE);
    }

    function test_issue_notForSaleUntilAPriceIsSet() public {
        vm.prank(lawyer); desk.setPrice(ruleId, 0);
        uint256 i = _firstOfKind("plain");
        vm.prank(issuer); vm.expectRevert(CertificateDesk.NotForSale.selector);
        desk.issue{value: 0}(ruleId, uint32(v.inputs[i]), uint32(v.masks[i]), 0, 0, PRICE);
    }

    function test_issue_unknownRuleSignerRevokedSupersededPaused() public {
        uint256 i = _firstOfKind("plain");
        bytes32 none = keccak256("nope");
        vm.prank(issuer); vm.expectRevert(abi.encodeWithSelector(CertificateDesk.NotSellable.selector, SignoffRegistry.SaleStatus.UnknownRule));
        desk.issue{value: PRICE}(none, uint32(v.inputs[i]), uint32(v.masks[i]), 0, 0, PRICE);

        vm.prank(admin); registry.pauseRule(ruleId, "pausing for a test");
        vm.prank(issuer); vm.expectRevert(abi.encodeWithSelector(CertificateDesk.NotSellable.selector, SignoffRegistry.SaleStatus.Paused));
        desk.issue{value: PRICE}(ruleId, uint32(v.inputs[i]), uint32(v.masks[i]), 0, 0, PRICE);
        vm.prank(admin); registry.unpauseRule(ruleId);

        vm.prank(lawyer); registry.supersede(ruleId, uint64(block.timestamp), 0);
        vm.prank(issuer); vm.expectRevert(abi.encodeWithSelector(CertificateDesk.NotSellable.selector, SignoffRegistry.SaleStatus.Superseded));
        desk.issue{value: PRICE}(ruleId, uint32(v.inputs[i]), uint32(v.masks[i]), 0, 0, PRICE);
    }

    function test_issue_revokedSignerStopsSalesButNotExistingCertificates() public {
        uint256 id = _issue(_firstOfKind("plain"));
        vm.prank(admin); registry.revokeSigner(lawyer);
        uint256 i = _firstOfKind("row:R1");
        vm.prank(issuer); vm.expectRevert(abi.encodeWithSelector(CertificateDesk.NotSellable.selector, SignoffRegistry.SaleStatus.SignerNotApproved));
        desk.issue{value: PRICE}(ruleId, uint32(v.inputs[i]), uint32(v.masks[i]), 0, 0, PRICE);
        (bool exists,,,,, bool superseded, bool signerOk,,,) = desk.check(id, ruleId);
        assertTrue(exists); assertFalse(superseded); assertFalse(signerOk, "a reader is told the lawyer is no longer approved");
    }

    // ------------------------------------------------------------ issuing: the answers must be honest and well-formed
    function test_issue_answerChecks() public {
        uint32 full = v.fullMask;
        vm.startPrank(issuer);
        vm.expectRevert(CertificateDesk.InputOutOfRange.selector); desk.issue{value: PRICE}(ruleId, uint32(1) << v.nIn, full, 0, 0, PRICE);
        vm.expectRevert(CertificateDesk.InputOutOfRange.selector); desk.issue{value: PRICE}(ruleId, 0, uint32(1) << v.nIn, 0, 0, PRICE);
        vm.expectRevert(CertificateDesk.NothingAsked.selector); desk.issue{value: PRICE}(ruleId, 0, 0, 0, 0, PRICE);
        // bit 7 (a yes/no question) holds an answer but the mask says it was not asked
        vm.expectRevert(CertificateDesk.UnaskedBitsSet.selector); desk.issue{value: PRICE}(ruleId, 0x80, 3, 0, 0, PRICE);
        // the first question is 2 bits wide: marking only one of its bits is a question cut in half
        vm.expectRevert(CertificateDesk.MaskCutsAQuestion.selector); desk.issue{value: PRICE}(ruleId, 1, 1, 0, 0, PRICE);
        vm.expectRevert(CertificateDesk.MaskCutsAQuestion.selector); desk.issue{value: PRICE}(ruleId, 0, 2, 0, 0, PRICE);
        vm.stopPrank();
        assertEq(desk.certCount(), 0);
    }

    // ------------------------------------------------------------ one funded wallet, many certificates, with references
    function test_issue_oneWalletManyCertificatesAndIndexes() public {
        bytes32[] memory refs = new bytes32[](5);
        for (uint256 n; n < 5; n++) {
            uint256 i = _firstOfKind("plain") + n % 3;
            refs[n] = keccak256(abi.encodePacked(keccak256("a random 32-byte salt kept by the issuer"), "client file ", n)); // salted, as documented
            vm.prank(issuer);
            desk.issue{value: PRICE}(ruleId, uint32(v.inputs[i]), uint32(v.masks[i]), 1, refs[n], PRICE);
        }
        assertEq(desk.certCountOfRule(ruleId), 5); assertEq(desk.certCountOfIssuer(issuer), 5);
        uint256[] memory page = desk.certsOfIssuer(issuer, 1, 3);
        assertEq(page.length, 3); assertEq(page[0], 2); assertEq(page[2], 4);
        assertEq(desk.certsOfRule(ruleId, 4, 10).length, 1, "pages clamp");
        assertEq(desk.certsOfRule(ruleId, 9, 10).length, 0);
        for (uint256 n; n < 5; n++) { (CertificateDesk.Certificate memory c,,,,,,,) = desk.certificate(n + 1); assertEq(c.issuerRef, refs[n]); assertEq(c.wording, 1); }
        assertEq(desk.certCountOfIssuer(stranger), 0);
    }

    // ------------------------------------------------------------ money: price minus cut, pull payments, follows the circuit
    function test_money_splitIsExactAndNothingIsPushed() public {
        uint256 treasuryBefore = treasury.balance;
        _issue(_firstOfKind("plain"));
        uint256 cut = PRICE * BPS / 10_000;
        assertEq(desk.platformOwed(), cut); assertEq(desk.balanceOf(ruleId), PRICE - cut);
        assertEq(address(desk).balance, PRICE); assertEq(treasury.balance, treasuryBefore, "nothing is pushed to anyone");
        (uint256 price, uint256 share, uint256 toRule, SignoffRegistry.SaleStatus st) = desk.quote(ruleId);
        assertEq(price, PRICE); assertEq(share, cut); assertEq(toRule, PRICE - cut); assertEq(uint8(st), 0);
    }

    function testFuzz_money_splitAlwaysAddsUp(uint128 price) public {
        price = uint128(bound(price, MIN_PRICE, 10 ether));
        vm.prank(lawyer); desk.setPrice(ruleId, price);
        uint256 i = _firstOfKind("plain");
        vm.prank(issuer); desk.issue{value: price}(ruleId, uint32(v.inputs[i]), uint32(v.masks[i]), 0, 0, price);
        assertEq(desk.platformOwed() + desk.balanceOf(ruleId), price);
        assertEq(desk.platformOwed(), uint256(price) * BPS / 10_000);
    }

    function test_withdraw_circuitOwnerPullsToAnyAddress() public {
        _issue(_firstOfKind("plain")); _issue(_firstOfKind("row:R1"));
        uint256 earned = desk.balanceOf(ruleId);
        address container = makeAddr("a container account");
        vm.prank(stranger); vm.expectRevert(CertificateDesk.NotCircuitOwner.selector); desk.withdraw(ruleId, payable(stranger));
        vm.prank(admin); vm.expectRevert(CertificateDesk.NotCircuitOwner.selector); desk.withdraw(ruleId, payable(admin));
        vm.prank(tapeOwner); vm.expectRevert(CertificateDesk.NotCircuitOwner.selector); desk.withdraw(ruleId, payable(tapeOwner));
        vm.prank(lawyer); vm.expectRevert(CertificateDesk.ZeroAddress.selector); desk.withdraw(ruleId, payable(address(0)));
        vm.prank(lawyer); desk.withdraw(ruleId, payable(container));
        assertEq(container.balance, earned); assertEq(desk.balanceOf(ruleId), 0);
        vm.prank(lawyer); vm.expectRevert(CertificateDesk.NothingToWithdraw.selector); desk.withdraw(ruleId, payable(container));
    }

    function test_withdraw_sellingTheCircuitPassesOnEarningsNotYetWithdrawn() public {
        _issue(_firstOfKind("plain"));
        uint256 earned = desk.balanceOf(ruleId);
        address buyer = makeAddr("buyer"); address payout = makeAddr("payout");
        vm.prank(lawyer); circuits.transferFrom(lawyer, buyer, circuitId);
        vm.prank(lawyer); vm.expectRevert(CertificateDesk.NotCircuitOwner.selector); desk.withdraw(ruleId, payable(lawyer));
        vm.prank(buyer); desk.withdraw(ruleId, payable(payout));
        assertEq(payout.balance, earned);
    }

    function test_withdraw_reentrancyCannotDrain() public {
        _issue(_firstOfKind("plain")); _issue(_firstOfKind("row:R1")); _issue(_firstOfKind("row:R2"));
        uint256 earned = desk.balanceOf(ruleId); uint256 others = address(desk).balance - earned;
        Attacker a = new Attacker(desk, ruleId);
        vm.prank(lawyer); desk.withdraw(ruleId, payable(address(a)));
        assertEq(address(a).balance, earned, "paid exactly once");
        assertEq(a.reentered(), 1, "it tried to re-enter");
        assertEq(address(desk).balance, others, "the platform's share is untouched");
    }

    function test_withdraw_aRejectingRecipientRevertsAndKeepsTheBalance() public {
        _issue(_firstOfKind("plain"));
        uint256 earned = desk.balanceOf(ruleId);
        Rejecter r = new Rejecter();
        vm.prank(lawyer); vm.expectRevert(CertificateDesk.TransferFailed.selector); desk.withdraw(ruleId, payable(address(r)));
        assertEq(desk.balanceOf(ruleId), earned);
    }

    function test_platform_shareGoesOnlyToTheTreasuryAndAnyoneMayTriggerIt() public {
        vm.expectRevert(CertificateDesk.NothingToWithdraw.selector); desk.withdrawPlatform();
        _issue(_firstOfKind("plain")); _issue(_firstOfKind("row:R1"));
        uint256 owed = desk.platformOwed();
        vm.prank(stranger); desk.withdrawPlatform();
        assertEq(treasury.balance, owed); assertEq(desk.platformOwed(), 0);
        assertEq(address(desk).balance, desk.balanceOf(ruleId), "only the rule's own balance remains");
    }

    // ------------------------------------------------------------ certificates survive everything that happens to a rule
    struct Chk { bool exists; uint32 outcome; uint32 reason; uint64 at; address issuer; bool superseded; bool signerOk; }
    function _chk(uint256 id) internal view returns (Chk memory c) {
        (c.exists, c.outcome, c.reason, c.at, c.issuer, c.superseded, c.signerOk,,,) = desk.check(id, ruleId);
    }

    function test_certificatesSurviveSupersedePauseAndRevocation_andShowWhatChanged() public {
        uint256 id = _issue(_firstOfKind("plain"));
        Chk memory before_ = _chk(id);
        assertFalse(before_.superseded); assertTrue(before_.signerOk);

        vm.prank(admin); registry.pauseRule(ruleId, "pause");
        Chk memory paused = _chk(id);
        assertTrue(paused.exists); assertEq(paused.outcome, before_.outcome); assertEq(paused.reason, before_.reason);
        assertFalse(paused.superseded); assertTrue(paused.signerOk);

        vm.prank(lawyer); registry.supersede(ruleId, uint64(block.timestamp), 0);
        assertTrue(_chk(id).superseded); // the law has moved on, and the certificate says so

        vm.prank(admin); registry.revokeSigner(lawyer);
        Chk memory last = _chk(id);
        assertTrue(last.exists); assertEq(last.outcome, before_.outcome); assertEq(last.reason, before_.reason);
        assertEq(last.at, before_.at); assertTrue(last.superseded); assertFalse(last.signerOk);
        (CertificateDesk.Certificate memory c,,,,,,,) = desk.certificate(id);
        assertEq(c.issuer, issuer); // and it still reads in full
    }

    // ------------------------------------------------------------ the interface other contracts use
    function test_consumerContractsCanGateOnACertificate() public {
        Consumer con = new Consumer(ICertificateDesk(address(desk)));
        uint256 i = _firstOfKind("plain");
        uint256 id = _issue(i);
        uint32 want = uint32(v.words[i]) & _omask();
        assertTrue(con.allowed(id, ruleId, want, 1 days));
        assertFalse(con.allowed(id, ruleId, want + 1, 1 days), "wrong outcome");
        assertFalse(con.allowed(id, keccak256("another rule"), want, 1 days), "a certificate for a different rule never matches");
        assertFalse(con.allowed(id + 1, ruleId, want, 1 days), "no such certificate");
        vm.warp(block.timestamp + 2 days);
        assertFalse(con.allowed(id, ruleId, want, 1 days), "too old for this consumer");
        (bool ok,,,,,,,,,) = desk.check(0, ruleId); assertFalse(ok);
    }

    function test_checkIsCheapForConsumers() public {
        uint256 id = _issue(_firstOfKind("plain"));
        uint256 g = gasleft();
        desk.check(id, ruleId);
        uint256 used = g - gasleft();
        console.log("check() gas (cold):", used);
        assertLt(used, 60_000);
    }

    // ------------------------------------------------------------ the draft Lagos rule on the same machinery (fork only, never mainnet)
    function test_gas_largerRule_draftNoticeToQuit() public {
        Vectors memory x = _load("draft-notice-to-quit-lagos");
        uint256 id = _tapeOut(x);
        uint32 cap = _capFor(id, x);
        uint256 pubPk = uint256(keccak256("draft gas publisher"));
        vm.prank(admin); registry.approveSigner(vm.addr(pubPk), SignoffRegistry.SignerKind.Publisher, "Draft Publisher", "", "");
        bytes32 rid = _register(id, x, pubPk, cap);
        vm.prank(tapeOwner); circuits.transferFrom(tapeOwner, lawyer, id);
        vm.prank(lawyer); desk.setPrice(rid, uint128(PRICE));
        uint256 i = _firstOfKindIn(x, "plain");
        uint256 g = gasleft();
        vm.prank(issuer); desk.issue{value: PRICE}(rid, uint32(x.inputs[i]), uint32(x.masks[i]), 0, 0, PRICE);
        console.log("draft rule: gates", x.netlist.length / 7); console.log("draft rule: cap", cap); console.log("draft rule: issue() gas", g - gasleft());
    }
    function _firstOfKindIn(Vectors memory x, string memory kind) internal pure returns (uint256) {
        for (uint256 i; i < x.kinds.length; i++) if (keccak256(bytes(x.kinds[i])) == keccak256(bytes(kind))) return i;
        revert("no such vector kind");
    }
}
