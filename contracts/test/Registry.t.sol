// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
import {Base, console, ICircuits, ITransistors, Vectors} from "./Base.t.sol";
import {SignoffRegistry} from "../src/SignoffRegistry.sol";
import {ITapeFactory} from "../src/ITapeOut.sol";

/// @dev A smart-contract signer (ERC-1271), e.g. a Safe: valid if the owner signed the digest.
contract Wallet1271 {
    address public owner;
    constructor(address o) { owner = o; }
    function isValidSignature(bytes32 h, bytes calldata sig) external view returns (bytes4) {
        if (sig.length != 65) return 0xffffffff;
        bytes32 r = bytes32(sig[0:32]); bytes32 s = bytes32(sig[32:64]); uint8 vv = uint8(sig[64]);
        return ecrecover(h, vv, r, s) == owner ? bytes4(0x1626ba7e) : bytes4(0xffffffff);
    }
}

contract RegistryTest is Base {
    // ------------------------------------------------------------ admin: only the listed powers, two-step handover
    function test_onlyAdminCanUseAdminPowers() public {
        vm.startPrank(stranger);
        vm.expectRevert(SignoffRegistry.NotAdmin.selector); registry.approveSigner(stranger, SignoffRegistry.SignerKind.LegalPractitioner, "x", "y", "z");
        vm.expectRevert(SignoffRegistry.NotAdmin.selector); registry.revokeSigner(lawyer);
        vm.expectRevert(SignoffRegistry.NotAdmin.selector); registry.pauseRule(ruleId, "r");
        vm.expectRevert(SignoffRegistry.NotAdmin.selector); registry.unpauseRule(ruleId);
        vm.expectRevert(SignoffRegistry.NotAdmin.selector); registry.proposeAdmin(stranger);
        vm.stopPrank();
        // the lawyer, the circuit's owner and the deployer of the fixture are not admins either
        vm.prank(lawyer); vm.expectRevert(SignoffRegistry.NotAdmin.selector); registry.revokeSigner(lawyer);
        vm.prank(tapeOwner); vm.expectRevert(SignoffRegistry.NotAdmin.selector); registry.pauseRule(ruleId, "r");
    }

    function test_adminHandoverIsTwoStep() public {
        address next = makeAddr("next");
        vm.prank(admin); registry.proposeAdmin(next);
        assertEq(registry.admin(), admin, "proposing changes nothing yet");
        vm.prank(stranger); vm.expectRevert(SignoffRegistry.NotPendingAdmin.selector); registry.acceptAdmin();
        vm.prank(admin); vm.expectRevert(SignoffRegistry.NotPendingAdmin.selector); registry.acceptAdmin();
        vm.prank(next); registry.acceptAdmin();
        assertEq(registry.admin(), next); assertEq(registry.pendingAdmin(), address(0));
        vm.prank(admin); vm.expectRevert(SignoffRegistry.NotAdmin.selector); registry.revokeSigner(lawyer);
        vm.prank(next); registry.revokeSigner(lawyer);
    }

    function test_cannotHandAdminToZero() public {
        vm.prank(admin); vm.expectRevert(SignoffRegistry.ZeroAddress.selector); registry.proposeAdmin(address(0));
        vm.expectRevert(SignoffRegistry.ZeroAddress.selector); new SignoffRegistry(address(0), ITapeFactory(FACTORY));
    }

    // ------------------------------------------------------------ approved signers and their history
    function test_signerHistoryIsRecordedAndQueryableByTime() public {
        address s = makeAddr("s");
        uint64 t0 = uint64(block.timestamp);
        assertFalse(registry.isApprovedAt(s, t0));
        vm.warp(t0 + 100); vm.prank(admin); registry.approveSigner(s, SignoffRegistry.SignerKind.LegalPractitioner, "A Lawyer", "NG-LA", "SCN-1");
        vm.warp(t0 + 200); vm.prank(admin); registry.revokeSigner(s);
        vm.warp(t0 + 300); vm.prank(admin); registry.approveSigner(s, SignoffRegistry.SignerKind.LegalPractitioner, "A Lawyer", "NG-LA", "SCN-2");
        assertFalse(registry.isApprovedAt(s, t0 + 99));
        assertTrue(registry.isApprovedAt(s, t0 + 100));
        assertTrue(registry.isApprovedAt(s, t0 + 199));
        assertFalse(registry.isApprovedAt(s, t0 + 200), "revoked at 200");
        assertFalse(registry.isApprovedAt(s, t0 + 299));
        assertTrue(registry.isApprovedAt(s, t0 + 300));
        assertEq(registry.periodsOf(s).length, 2);
        assertEq(registry.identityOf(s).enrolment, "SCN-2", "latest identity");
        assertEq(registry.periodsOf(s)[0].identity.enrolment, "SCN-1", "history keeps the old identity");
    }

    function test_approveAndRevokeGuards() public {
        vm.startPrank(admin);
        vm.expectRevert(SignoffRegistry.AlreadyApproved.selector); registry.approveSigner(lawyer, SignoffRegistry.SignerKind.LegalPractitioner, "x", "y", "z");
        vm.expectRevert(SignoffRegistry.NotApproved.selector); registry.revokeSigner(stranger);
        vm.expectRevert(SignoffRegistry.ZeroAddress.selector); registry.approveSigner(address(0), SignoffRegistry.SignerKind.LegalPractitioner, "x", "y", "z");
        vm.expectRevert(SignoffRegistry.TextTooLong.selector); registry.approveSigner(stranger, SignoffRegistry.SignerKind.LegalPractitioner, "", "y", "z");
        vm.expectRevert(SignoffRegistry.TextTooLong.selector); registry.approveSigner(stranger, SignoffRegistry.SignerKind.LegalPractitioner, new string(121), "y", "z");
        registry.revokeSigner(lawyer);
        vm.expectRevert(SignoffRegistry.NotApproved.selector); registry.revokeSigner(lawyer);
        vm.stopPrank();
        assertEq(registry.signerCount(), 1);
        assertEq(registry.signerAt(0), lawyer);
    }

    // ------------------------------------------------------------ registering a rule
    function test_registeredRuleHoldsWhatWasSigned() public view {
        SignoffRegistry.Rule memory r = registry.getRule(ruleId);
        assertEq(r.processor, address(circuits)); assertEq(r.circuitId, circuitId); assertEq(r.signer, lawyer);
        assertEq(r.ruleHash, v.ruleHash); assertEq(r.jurisdiction, v.jurisdictionHash);
        assertEq(r.nIn, v.nIn); assertEq(r.nOut, v.nOut); assertEq(r.outcomeBits, v.outcomeBits); assertEq(r.gasCap, gasCap);
        assertEq(r.factWidths, v.factWidths);
        assertEq(registry.ruleIdAt(0), ruleId); assertEq(ruleId, registry.ruleIdOf(address(circuits), circuitId));
    }

    function test_register_rejectsUnapprovedSigner() public {
        uint256 pk = uint256(keccak256("unapproved"));
        uint256 id = _tapeOut(v);
        SignoffRegistry.Signoff memory s = _signoff(id, v);
        bytes memory sig = _sign(s, pk);
        vm.expectRevert(SignoffRegistry.SignerNotApproved.selector); registry.registerRule(s, vm.addr(pk), sig, gasCap);
    }

    function test_register_rejectsASignatureFromTheWrongKeyOrForOtherContents() public {
        uint256 id = _tapeOut(v);
        SignoffRegistry.Signoff memory s = _signoff(id, v);
        bytes memory wrongKey = _sign(s, uint256(keccak256("someone else")));
        vm.expectRevert(SignoffRegistry.BadSignature.selector); registry.registerRule(s, lawyer, wrongKey, gasCap);
        bytes memory good = _sign(s, lawyerPk);
        // every signed field matters: change each one and the signature stops matching
        SignoffRegistry.Signoff memory t = _signoff(id, v); t.ruleHash = bytes32(uint256(1));
        vm.expectRevert(SignoffRegistry.BadSignature.selector); registry.registerRule(t, lawyer, good, gasCap);
        t = _signoff(id, v); t.jurisdiction = keccak256("NG-LA");
        vm.expectRevert(SignoffRegistry.BadSignature.selector); registry.registerRule(t, lawyer, good, gasCap);
        t = _signoff(id, v); t.effectiveDate += 1;
        vm.expectRevert(SignoffRegistry.BadSignature.selector); registry.registerRule(t, lawyer, good, gasCap);
        t = _signoff(id, v); t.outcomeBits += 1;
        vm.expectRevert(SignoffRegistry.BadSignature.selector); registry.registerRule(t, lawyer, good, gasCap);
        t = _signoff(id, v); t.factWidths = hex"0b";
        vm.expectRevert(SignoffRegistry.BadSignature.selector); registry.registerRule(t, lawyer, good, gasCap);
        t = _signoff(id, v); t.circuitId = id + 1;
        vm.expectRevert(SignoffRegistry.BadSignature.selector); registry.registerRule(t, lawyer, good, gasCap);
        registry.registerRule(s, lawyer, good, gasCap); // the untouched one works
    }

    function test_register_signatureIsBoundToThisChainAndThisContract() public {
        uint256 id = _tapeOut(v);
        SignoffRegistry.Signoff memory s = _signoff(id, v);
        bytes memory sig = _sign(s, lawyerPk);
        vm.chainId(block.chainid + 1);
        vm.expectRevert(SignoffRegistry.BadSignature.selector); registry.registerRule(s, lawyer, sig, gasCap);
        vm.chainId(196);
        // a second registry at another address does not accept it either
        SignoffRegistry other = new SignoffRegistry(admin, ITapeFactory(FACTORY));
        vm.prank(admin); other.approveSigner(lawyer, SignoffRegistry.SignerKind.LegalPractitioner, "L", "Z", "1");
        vm.expectRevert(SignoffRegistry.BadSignature.selector); other.registerRule(s, lawyer, sig, gasCap);
    }

    function test_register_signerMustBeApprovedWhenRecorded() public {
        uint256 id = _tapeOut(v);
        SignoffRegistry.Signoff memory s = _signoff(id, v);
        bytes memory sig = _sign(s, lawyerPk);
        vm.prank(admin); registry.revokeSigner(lawyer);
        vm.expectRevert(SignoffRegistry.SignerNotApproved.selector); registry.registerRule(s, lawyer, sig, gasCap);
    }

    function test_register_oncePerCircuit() public {
        SignoffRegistry.Signoff memory s = _signoff(circuitId, v);
        bytes memory sig = _sign(s, lawyerPk);
        vm.expectRevert(SignoffRegistry.RuleExists.selector); registry.registerRule(s, lawyer, sig, gasCap);
    }

    function test_register_circuitMustExistOnARealProcessor() public {
        SignoffRegistry.Signoff memory s = _signoff(9999, v);
        { bytes memory sg = _sign(s, lawyerPk); vm.expectRevert(SignoffRegistry.CircuitMissing.selector); registry.registerRule(s, lawyer, sg, gasCap); }
        s = _signoff(circuitId, v); s.processor = makeAddr("fake processor");
        { bytes memory sg = _sign(s, lawyerPk); vm.expectRevert(SignoffRegistry.NotAProcessor.selector); registry.registerRule(s, lawyer, sg, gasCap); }
    }

    function test_register_rejectsACircuitWithState() public {
        // a LATCH circuit: one latch whose d is its own output (a counter bit); outputs must be NAND-produced, so add a NOT
        vm.startPrank(tapeOwner);
        transistors.mint(1, 1); transistors.mint(0, 1);
        // nIn = 1: signals 0,1,2(in), 3 = latch out, 4 = nand(3,3)
        bytes memory latchNl = hex"01000004" hex"00000003000003";
        uint256 id = circuits.tapeout{value: circuits.TAPEOUT_FEE()}(latchNl, 1, 1);
        vm.stopPrank();
        SignoffRegistry.Signoff memory s = _signoff(id, v);
        s.factWidths = hex"01";
        { bytes memory sg = _sign(s, lawyerPk); vm.expectRevert(SignoffRegistry.NotCombinational.selector); registry.registerRule(s, lawyer, sg, gasCap); }
    }

    function test_register_rejectsInconsistentLayout() public {
        uint256 id = _tapeOut(v);
        SignoffRegistry.Signoff memory s = _signoff(id, v);
        s.factWidths = hex"0202030101010101010100"; // zero width
        { bytes memory sg = _sign(s, lawyerPk); vm.expectRevert(SignoffRegistry.BadLayout.selector); registry.registerRule(s, lawyer, sg, gasCap); }
        s = _signoff(id, v); s.factWidths = hex"020203010101010101"; // sums to 14, circuit has 15 inputs
        { bytes memory sg = _sign(s, lawyerPk); vm.expectRevert(SignoffRegistry.BadLayout.selector); registry.registerRule(s, lawyer, sg, gasCap); }
        s = _signoff(id, v); s.outcomeBits = 0;
        { bytes memory sg = _sign(s, lawyerPk); vm.expectRevert(SignoffRegistry.BadLayout.selector); registry.registerRule(s, lawyer, sg, gasCap); }
        s = _signoff(id, v); s.outcomeBits = uint8(v.nOut); // no bits left for the reason
        { bytes memory sg = _sign(s, lawyerPk); vm.expectRevert(SignoffRegistry.BadLayout.selector); registry.registerRule(s, lawyer, sg, gasCap); }
        s = _signoff(id, v); s.factWidths = "";
        { bytes memory sg = _sign(s, lawyerPk); vm.expectRevert(SignoffRegistry.BadLayout.selector); registry.registerRule(s, lawyer, sg, gasCap); }
    }

    function test_register_gasCapIsCheckedNotSigned() public {
        uint256 id = _tapeOut(v);
        uint256 measured = gasCap / 3;
        SignoffRegistry.Signoff memory s = _signoff(id, v);
        bytes memory sg = _sign(s, lawyerPk);
        // above the global ceiling
        uint32 over = registry.MAX_GAS_CAP() + 1;
        vm.expectRevert(SignoffRegistry.GasCapAboveCeiling.selector); registry.registerRule(s, lawyer, sg, over);
        // too tight: less than twice the real cost
        vm.expectPartialRevert(SignoffRegistry.GasCapTooTight.selector); registry.registerRule(s, lawyer, sg, uint32(measured * 3 / 2));
        // far too small: the evaluation itself runs out of gas
        vm.expectRevert(SignoffRegistry.EvalFailed.selector); registry.registerRule(s, lawyer, sg, 50_000);
        // the SAME signature is valid whatever cap is chosen (the cap is not signed): the ceiling itself is accepted
        bytes32 rid = registry.registerRule(s, lawyer, sg, registry.MAX_GAS_CAP());
        assertEq(registry.getRule(rid).gasCap, registry.MAX_GAS_CAP());
    }

    function test_gasCap_raiseOnly_bySignerOrCircuitOwner_neverTheAdmin() public {
        uint32 up = gasCap + 100_000;
        vm.prank(admin); vm.expectRevert(SignoffRegistry.NotSignerOrCircuitOwner.selector); registry.raiseGasCap(ruleId, up);
        vm.prank(stranger); vm.expectRevert(SignoffRegistry.NotSignerOrCircuitOwner.selector); registry.raiseGasCap(ruleId, up);
        vm.prank(lawyer); registry.raiseGasCap(ruleId, up); // the lawyer is the signer and, in this fixture, the circuit's owner
        assertEq(registry.getRule(ruleId).gasCap, up);
        // never lowered, never repeated at the same value
        uint32 over = registry.MAX_GAS_CAP() + 1; // computed first: an external call would swallow the expectRevert
        vm.startPrank(lawyer);
        vm.expectRevert(SignoffRegistry.GasCapNotRaised.selector); registry.raiseGasCap(ruleId, gasCap); // lower than the current cap
        vm.expectRevert(SignoffRegistry.GasCapNotRaised.selector); registry.raiseGasCap(ruleId, up);
        vm.expectRevert(SignoffRegistry.GasCapAboveCeiling.selector); registry.raiseGasCap(ruleId, over);
        vm.stopPrank();
    }

    function test_gasCap_circuitOwnerCanRaiseAfterTheCircuitIsSold() public {
        address buyer = makeAddr("buyer");
        vm.prank(lawyer); circuits.transferFrom(lawyer, buyer, circuitId);
        vm.prank(buyer); registry.raiseGasCap(ruleId, gasCap + 1);
    }

    function test_gasCap_theDeskUsesTheRaisedCap() public {
        // a rule registered with the minimum allowed cap sells; after a raise it still sells (the desk reads the current cap)
        uint256 id = _tapeOut(v);
        bytes32 rid = _register(id, v, lawyerPk, uint32(gasCap / 3 * 2 + 20_000));
        vm.prank(tapeOwner); circuits.transferFrom(tapeOwner, lawyer, id);
        vm.prank(lawyer); desk.setPrice(rid, uint128(PRICE));
        vm.prank(lawyer); registry.raiseGasCap(rid, gasCap);
        assertEq(registry.getRule(rid).gasCap, gasCap);
        uint256 i = _firstOfKind("plain");
        vm.prank(issuer); desk.issue{value: PRICE}(rid, uint32(v.inputs[i]), uint32(v.masks[i]), 0, bytes32(0), PRICE);
    }

    function test_register_acceptsASmartContractSigner_ERC1271() public {
        uint256 ownerPk = uint256(keccak256("safe owner"));
        Wallet1271 w = new Wallet1271(vm.addr(ownerPk));
        vm.prank(admin); registry.approveSigner(address(w), SignoffRegistry.SignerKind.LegalPractitioner, "A Firm", "ZZ", "FIRM-1");
        uint256 id = _tapeOut(v);
        SignoffRegistry.Signoff memory s = _signoff(id, v);
        { bytes memory sg = _sign(s, uint256(keccak256("not the owner"))); vm.expectRevert(SignoffRegistry.BadSignature.selector); registry.registerRule(s, address(w), sg, gasCap); }
        bytes32 rid = registry.registerRule(s, address(w), _sign(s, ownerPk), gasCap);
        assertEq(registry.getRule(rid).signer, address(w));
    }

    function test_anyoneMaySubmitASignedSignoff() public {
        uint256 id = _tapeOut(v);
        SignoffRegistry.Signoff memory s = _signoff(id, v);
        bytes memory sig = _sign(s, lawyerPk);
        vm.prank(stranger);
        registry.registerRule(s, lawyer, sig, gasCap);
        assertEq(registry.ruleCount(), 2);
    }

    // ------------------------------------------------------------ supersede: signer and circuit owner only, never the admin
    function test_supersede_signerOrCircuitOwnerOnly() public {
        vm.prank(admin); vm.expectRevert(SignoffRegistry.NotSignerOrCircuitOwner.selector); registry.supersede(ruleId, uint64(block.timestamp), 0);
        vm.prank(stranger); vm.expectRevert(SignoffRegistry.NotSignerOrCircuitOwner.selector); registry.supersede(ruleId, uint64(block.timestamp), 0);
        vm.prank(tapeOwner); vm.expectRevert(SignoffRegistry.NotSignerOrCircuitOwner.selector); registry.supersede(ruleId, uint64(block.timestamp), 0); // sold the circuit
        vm.prank(lawyer); registry.supersede(ruleId, uint64(block.timestamp), 0); // lawyer is both signer and owner here
        assertTrue(registry.isSuperseded(ruleId));
    }

    function test_supersede_byTheCircuitOwnerWhenTheyAreNotTheSigner() public {
        address buyer = makeAddr("buyer");
        vm.prank(lawyer); circuits.transferFrom(lawyer, buyer, circuitId);
        vm.prank(lawyer); registry.supersede(ruleId, uint64(block.timestamp), 0); // the signer can still do it
        assertTrue(registry.isSuperseded(ruleId));
    }

    function test_supersede_owner() public {
        address buyer = makeAddr("buyer");
        vm.prank(lawyer); circuits.transferFrom(lawyer, buyer, circuitId);
        vm.prank(buyer); registry.supersede(ruleId, uint64(block.timestamp), 0);
        assertTrue(registry.isSuperseded(ruleId));
    }

    function test_supersede_dateSuccessorAndIrreversibility() public {
        uint64 eff = registry.getRule(ruleId).effectiveDate;
        vm.startPrank(lawyer);
        vm.expectRevert(SignoffRegistry.BadEffectiveDate.selector); registry.supersede(ruleId, 0, 0);
        vm.expectRevert(SignoffRegistry.BadEffectiveDate.selector); registry.supersede(ruleId, eff - 1, 0);
        vm.expectRevert(SignoffRegistry.BadSuccessor.selector); registry.supersede(ruleId, eff, ruleId);
        vm.expectRevert(SignoffRegistry.BadSuccessor.selector); registry.supersede(ruleId, eff, keccak256("no such rule"));
        vm.expectRevert(SignoffRegistry.UnknownRule.selector); registry.supersede(keccak256("nope"), eff, 0);
        vm.stopPrank();
        // a successor that exists
        uint256 id2 = _tapeOut(v); bytes32 succ = _register(id2, v, lawyerPk, gasCap);
        uint64 future = uint64(block.timestamp + 30 days);
        vm.prank(lawyer); registry.supersede(ruleId, future, succ);
        assertEq(registry.getRule(ruleId).successor, succ);
        assertFalse(registry.isSuperseded(ruleId), "future-dated: not yet in force");
        assertEq(uint8(registry.saleStatus(ruleId)), uint8(SignoffRegistry.SaleStatus.Sellable));
        vm.warp(future);
        assertTrue(registry.isSuperseded(ruleId));
        assertEq(uint8(registry.saleStatus(ruleId)), uint8(SignoffRegistry.SaleStatus.Superseded));
        vm.prank(lawyer); vm.expectRevert(SignoffRegistry.AlreadySuperseded.selector); registry.supersede(ruleId, future, 0);
    }

    // ------------------------------------------------------------ pausing: admin only, reason on chain, certificates untouched
    function test_pause_reasonIsRecordedAndUnpauseRestores() public {
        vm.startPrank(admin);
        vm.expectRevert(SignoffRegistry.ReasonInvalid.selector); registry.pauseRule(ruleId, "");
        vm.expectRevert(SignoffRegistry.ReasonInvalid.selector); registry.pauseRule(ruleId, new string(281));
        vm.expectRevert(SignoffRegistry.UnknownRule.selector); registry.pauseRule(keccak256("nope"), "why");
        vm.expectRevert(SignoffRegistry.NotPaused.selector); registry.unpauseRule(ruleId);
        registry.pauseRule(ruleId, "Law amended; signer not responding");
        vm.expectRevert(SignoffRegistry.AlreadyPaused.selector); registry.pauseRule(ruleId, "again");
        vm.stopPrank();
        SignoffRegistry.Rule memory r = registry.getRule(ruleId);
        assertTrue(r.paused); assertEq(r.pauseReason, "Law amended; signer not responding");
        assertFalse(registry.isSellable(ruleId));
        assertEq(uint8(registry.saleStatus(ruleId)), uint8(SignoffRegistry.SaleStatus.Paused));
        vm.prank(admin); registry.unpauseRule(ruleId);
        assertTrue(registry.isSellable(ruleId));
    }

    function test_revokingASignerStopsEveryRuleTheySigned() public {
        uint256 id2 = _tapeOut(v); bytes32 r2 = _register(id2, v, lawyerPk, gasCap);
        assertTrue(registry.isSellable(ruleId)); assertTrue(registry.isSellable(r2));
        vm.prank(admin); registry.revokeSigner(lawyer);
        assertEq(uint8(registry.saleStatus(ruleId)), uint8(SignoffRegistry.SaleStatus.SignerNotApproved));
        assertEq(uint8(registry.saleStatus(r2)), uint8(SignoffRegistry.SaleStatus.SignerNotApproved));
    }

    function test_unknownRuleViews() public view {
        assertEq(uint8(registry.saleStatus(keccak256("nope"))), uint8(SignoffRegistry.SaleStatus.UnknownRule));
        assertFalse(registry.exists(keccak256("nope")));
    }

    // ------------------------------------------------------------ signer kinds: a publisher is not a lawyer
    function test_draftRequiresPublisherAndExactLabelReachesCheckForever() public {
        uint256 pubPk = uint256(keccak256("draft publisher")); address pub = vm.addr(pubPk);
        vm.prank(admin); registry.approveSigner(pub, SignoffRegistry.SignerKind.Publisher, "Draft Publisher", "", "");
        Vectors memory x = _load("draft-notice-to-quit-lagos");
        uint256 id = _tapeOut(x); uint32 cap = _capFor(id, x);
        SignoffRegistry.Signoff memory s = _signoff(id, x);
        {
            bytes memory lawyerSig = _sign(s, lawyerPk);
            vm.expectRevert(SignoffRegistry.DraftNeedsPublisher.selector);
            registry.registerRule(s, lawyer, lawyerSig, cap);
        }
        bytes memory signature = _sign(s, pubPk);
        string memory label = s.draftLabel;
        s.draftLabel = "Changed label";
        vm.expectRevert(SignoffRegistry.BadSignature.selector);
        registry.registerRule(s, pub, signature, cap);
        s.draftLabel = label; s.draft = false;
        vm.expectRevert(SignoffRegistry.BadSignature.selector);
        registry.registerRule(s, pub, signature, cap);
        s.draft = true; s.draftLabel = "";
        {
            bytes memory emptySig = _sign(s, pubPk);
            vm.expectRevert(SignoffRegistry.BadDraftLabel.selector);
            registry.registerRule(s, pub, emptySig, cap);
        }
        s.draftLabel = label;
        bytes32 rid = registry.registerRule(s, pub, signature, cap);
        assertTrue(registry.getRule(rid).draft); assertEq(registry.getRule(rid).draftLabel, label);
        vm.prank(tapeOwner); desk.setPrice(rid, uint128(PRICE));
        vm.prank(issuer); uint256 certId = desk.issue{value: PRICE}(rid, uint32(x.inputs[0]), uint32(x.masks[0]), 0, 0, PRICE);
        _assertDraftRecord(certId, rid, label);
        vm.prank(admin); registry.revokeSigner(pub);
        _assertDraftRecord(certId, rid, label);
    }

    function _assertDraftRecord(uint256 certId, bytes32 rid, string memory label) internal view {
        {
            (bool exists,,,,,,, uint8 kind, bool draft, string memory publicLabel) = desk.check(certId, rid);
            assertTrue(exists); assertEq(kind, 1); assertTrue(draft); assertEq(publicLabel, label);
        }
        {
            (,,,,,, bool recordDraft, string memory recordLabel) = desk.certificate(certId);
            assertTrue(recordDraft); assertEq(recordLabel, label);
        }
        {
            (bool missing,,,,,,,, bool missingDraft, string memory missingLabel) = desk.check(certId, ruleId);
            assertFalse(missing); assertFalse(missingDraft); assertEq(missingLabel, "");
        }
    }

    function test_signerKind_practitionerNeedsJurisdictionAndEnrolment_publisherMustHaveNone() public {
        address s = makeAddr("kind signer");
        vm.startPrank(admin);
        vm.expectRevert(SignoffRegistry.PractitionerNeedsEnrolment.selector); registry.approveSigner(s, SignoffRegistry.SignerKind.LegalPractitioner, "A Name", "", "");
        vm.expectRevert(SignoffRegistry.PractitionerNeedsEnrolment.selector); registry.approveSigner(s, SignoffRegistry.SignerKind.LegalPractitioner, "A Name", "NG", "");
        vm.expectRevert(SignoffRegistry.PractitionerNeedsEnrolment.selector); registry.approveSigner(s, SignoffRegistry.SignerKind.LegalPractitioner, "A Name", "", "SCN-1");
        // a publisher cannot be given a bar number or a jurisdiction: that would dress a non-lawyer as one
        vm.expectRevert(SignoffRegistry.PublisherIsNotEnrolled.selector); registry.approveSigner(s, SignoffRegistry.SignerKind.Publisher, "A Name", "NG", "");
        vm.expectRevert(SignoffRegistry.PublisherIsNotEnrolled.selector); registry.approveSigner(s, SignoffRegistry.SignerKind.Publisher, "A Name", "", "SCN-1");
        registry.approveSigner(s, SignoffRegistry.SignerKind.Publisher, "A Publisher", "", "");
        vm.stopPrank();
        SignoffRegistry.Identity memory id = registry.identityOf(s);
        assertEq(uint8(id.kind), uint8(SignoffRegistry.SignerKind.Publisher));
        assertEq(id.enrolment, ""); assertEq(id.jurisdiction, "");
    }

    function test_signerKind_isFixedPerRuleAndReachesTheConsumerInterface() public {
        uint256 pubPk = uint256(keccak256("a publisher")); address pub = vm.addr(pubPk);
        vm.prank(admin); registry.approveSigner(pub, SignoffRegistry.SignerKind.Publisher, "A Publisher", "", "");
        uint256 id = _tapeOut(v);
        bytes32 rid = _register(id, v, pubPk, gasCap);
        assertEq(uint8(registry.getRule(rid).signerKind), 1);
        assertEq(uint8(registry.getRule(ruleId).signerKind), 0, "the lawyer's rule is a practitioner's");
        // the kind comes back from the consumer interface on a certificate of each rule
        vm.prank(tapeOwner); circuits.transferFrom(tapeOwner, lawyer, id);
        vm.prank(lawyer); desk.setPrice(rid, uint128(PRICE));
        uint256 i = _firstOfKind("plain");
        vm.startPrank(issuer);
        uint256 cPub = desk.issue{value: PRICE}(rid, uint32(v.inputs[i]), uint32(v.masks[i]), 0, bytes32(0), PRICE);
        uint256 cLaw = desk.issue{value: PRICE}(ruleId, uint32(v.inputs[i]), uint32(v.masks[i]), 0, bytes32(0), PRICE);
        vm.stopPrank();
        (bool ok1,,,,,,, uint8 k1,,) = desk.check(cPub, rid); assertTrue(ok1); assertEq(k1, 1);
        (bool ok2,,,,,,, uint8 k2,,) = desk.check(cLaw, ruleId); assertTrue(ok2); assertEq(k2, 0);
        (,,,,, uint8 k3,,) = desk.certificate(cPub); assertEq(k3, 1);
        // re-approving the same wallet later as a practitioner does not rewrite the rule's kind
        vm.startPrank(admin);
        registry.revokeSigner(pub);
        registry.approveSigner(pub, SignoffRegistry.SignerKind.LegalPractitioner, "Now Enrolled", "NG", "SCN-9");
        vm.stopPrank();
        assertEq(uint8(registry.getRule(rid).signerKind), 1, "a rule signed as a publisher stays a publisher's");
        (,,,,,,, uint8 k4,,) = desk.check(cPub, rid); assertEq(k4, 1);
    }
}
