// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test, console} from "forge-std/Test.sol";
import {SignoffRegistry} from "../src/SignoffRegistry.sol";
import {CertificateDesk} from "../src/CertificateDesk.sol";
import {ITapeProcessor, ITapeFactory} from "../src/ITapeOut.sol";

interface IERC20Min {
    function transfer(address, uint256) external returns (bool);
    function approve(address, uint256) external returns (bool);
    function balanceOf(address) external view returns (uint256);
}
interface IFactoryFull is ITapeFactory {
    function createCPU(string calldata, string calldata, string calldata, uint256, uint256) external returns (address, address);
    function deployFee() external view returns (uint256);
    function bem() external view returns (address);
}
interface ICircuits is ITapeProcessor {
    function tapeout(bytes calldata nl, uint32 nIn, uint32 nOut) external payable returns (uint256);
    function TAPEOUT_FEE() external view returns (uint256);
    function transferFrom(address from, address to, uint256 id) external;
}
interface ITransistors {
    function mint(uint256 id, uint256 amount) external;
    function protocolFee() external view returns (uint256);
}

/// @dev A rule's test vectors, produced by `node engine/export-test-data.ts` from the compiled rule (the TABLE's results).
struct Vectors {
    bytes netlist; uint32 nIn; uint32 nOut; uint8 outcomeBits; bytes factWidths; bytes32 ruleHash; bytes32 jurisdictionHash;
    uint32 fullMask; uint256[] inputs; uint256[] masks; uint256[] words; string[] kinds;
    bool draft; string draftLabel;
}

/// @notice Shared fixture. Runs on a fork of live X Layer: the real TapeOut factory, the real circuit implementation.
abstract contract Base is Test {
    address constant FACTORY = 0x1f09DAeFA827f02CBb40967cc91b259763760761;
    address constant BEM_HOLDER = 0x571d447f4f24688eC35Ccf07f1D6993655F6aF15; // protocol wallet, holds BEM on mainnet

    // Fresh keys derived from a label, so no well-known (and possibly 7702-delegated) test address is used.
    uint256 internal lawyerPk = uint256(keccak256("rule-certificates test lawyer"));
    address internal lawyer = vm.addr(lawyerPk);
    address internal admin = makeAddr("admin");
    address internal treasury = makeAddr("treasury");
    address internal tapeOwner = makeAddr("tapeOwner");
    address internal issuer = makeAddr("issuer");
    address internal stranger = makeAddr("stranger");

    uint16 constant BPS = 1000;          // 10%
    uint256 constant MIN_PRICE = 1e15;   // 0.001 OKB
    uint256 constant PRICE = 5e15;       // 0.005 OKB

    ICircuits internal circuits;
    ITransistors internal transistors;
    SignoffRegistry internal registry;
    CertificateDesk internal desk;

    uint256 internal circuitId;
    bytes32 internal ruleId;
    Vectors internal v;
    uint32 internal gasCap;

    function setUp() public virtual {
        vm.createSelectFork("xlayer");
        _newProcessor();
        registry = new SignoffRegistry(admin, ITapeFactory(FACTORY));
        desk = new CertificateDesk(registry, treasury, BPS, MIN_PRICE);
        vm.prank(admin);
        registry.approveSigner(lawyer, SignoffRegistry.SignerKind.LegalPractitioner, "Test Lawyer", "ZZ", "TEST-0001");

        v = _load("library-late-fee");
        circuitId = _tapeOut(v);
        gasCap = _capFor(circuitId, v);
        ruleId = _register(circuitId, v, lawyerPk, gasCap);
        // we tape out, then transfer the circuit to the lawyer: earnings and the price follow the circuit's owner
        vm.prank(tapeOwner);
        circuits.transferFrom(tapeOwner, lawyer, circuitId);
        vm.prank(lawyer);
        desk.setPrice(ruleId, uint128(PRICE));
        vm.deal(issuer, 100 ether);
    }

    // ---------------------------------------------------------------- processor and circuits
    function _newProcessor() internal {
        IFactoryFull f = IFactoryFull(FACTORY);
        IERC20Min bem = IERC20Min(f.bem());
        uint256 fee = f.deployFee();
        vm.prank(BEM_HOLDER);
        bem.transfer(tapeOwner, fee + 1e8); // BEM for the deploy fee and the mint calls
        vm.deal(tapeOwner, 10 ether);
        vm.startPrank(tapeOwner);
        bem.approve(FACTORY, fee);
        (address tr, address ci) = f.createCPU("RULE-TEST-DELETE-ME", "RT", "test processor on a fork", 1_000_000, 0);
        bem.approve(tr, type(uint256).max);
        vm.stopPrank();
        circuits = ICircuits(ci);
        transistors = ITransistors(tr);
    }

    function _load(string memory name) internal view returns (Vectors memory x) {
        string memory j = vm.readFile(string.concat("test/data/", name, ".json"));
        x.netlist = vm.parseJsonBytes(j, ".netlist");
        x.nIn = uint32(vm.parseJsonUint(j, ".nIn"));
        x.nOut = uint32(vm.parseJsonUint(j, ".nOut"));
        x.outcomeBits = uint8(vm.parseJsonUint(j, ".outcomeBits"));
        x.factWidths = vm.parseJsonBytes(j, ".factWidths");
        x.ruleHash = vm.parseJsonBytes32(j, ".ruleHash");
        x.jurisdictionHash = vm.parseJsonBytes32(j, ".jurisdictionHash");
        x.draft = vm.parseJsonBool(j, ".draft");
        x.draftLabel = vm.parseJsonString(j, ".draftLabel");
        x.fullMask = uint32(vm.parseJsonUint(j, ".fullMask"));
        x.inputs = vm.parseJsonUintArray(j, ".caseInputs");
        x.masks = vm.parseJsonUintArray(j, ".caseMasks");
        x.words = vm.parseJsonUintArray(j, ".caseWords");
        x.kinds = vm.parseJsonStringArray(j, ".caseKinds");
    }

    function _tapeOut(Vectors memory x) internal returns (uint256 id) {
        uint256 gates = x.netlist.length / 7;
        vm.startPrank(tapeOwner);
        transistors.mint(0, gates);
        id = circuits.tapeout{value: circuits.TAPEOUT_FEE()}(x.netlist, x.nIn, x.nOut);
        vm.stopPrank();
    }

    /// @dev measured cost of one evaluation, times three, as the signing tool does
    function _capFor(uint256 id, Vectors memory x) internal view returns (uint32) {
        uint256 g = gasleft();
        circuits.eval(id, new bytes((x.nIn + 7) / 8));
        uint256 used = g - gasleft();
        return uint32(used * 3);
    }

    // ---------------------------------------------------------------- sign-off
    function _signoff(uint256 id, Vectors memory x) internal view returns (SignoffRegistry.Signoff memory s) {
        s = SignoffRegistry.Signoff({
            processor: address(circuits), circuitId: id, ruleHash: x.ruleHash, jurisdiction: x.jurisdictionHash,
            effectiveDate: uint64(block.timestamp), outcomeBits: x.outcomeBits, factWidths: x.factWidths, draft: x.draft, draftLabel: x.draftLabel
        });
    }
    function _sign(SignoffRegistry.Signoff memory s, uint256 pk) internal view returns (bytes memory) {
        (uint8 vv, bytes32 r, bytes32 ss) = vm.sign(pk, registry.signoffDigest(s));
        return abi.encodePacked(r, ss, vv);
    }
    function _register(uint256 id, Vectors memory x, uint256 pk, uint32 cap) internal returns (bytes32) {
        SignoffRegistry.Signoff memory s = _signoff(id, x);
        return registry.registerRule(s, vm.addr(pk), _sign(s, pk), cap);
    }

    // ---------------------------------------------------------------- helpers
    function _issue(uint256 i) internal returns (uint256) {
        vm.prank(issuer);
        return desk.issue{value: PRICE}(ruleId, uint32(v.inputs[i]), uint32(v.masks[i]), 0, bytes32(0), PRICE);
    }
    function _firstOfKind(string memory kind) internal view returns (uint256) {
        for (uint256 i; i < v.kinds.length; i++) if (keccak256(bytes(v.kinds[i])) == keccak256(bytes(kind))) return i;
        revert("no such vector kind");
    }
    function _omask() internal view returns (uint32) { return uint32((1 << v.outcomeBits) - 1); }
}
