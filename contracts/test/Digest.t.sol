// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
import {Test} from "forge-std/Test.sol";
import {SignoffRegistry} from "../src/SignoffRegistry.sol";

/// @notice Known-answer test: the contract and the TypeScript tool (engine/src/signoff.ts) must compute the same EIP-712
/// digest. The expected value below was produced by the TypeScript implementation, independently of this contract.
contract DigestTest is Test {
    function test_digestMatchesTheTypeScriptToolForAKnownInput() public {
        vm.chainId(196);
        address registryAddr = 0x1111111111111111111111111111111111111111;
        deployCodeTo("SignoffRegistry.sol:SignoffRegistry", abi.encode(makeAddr("admin"), address(0xFAc7)), registryAddr);
        SignoffRegistry r = SignoffRegistry(registryAddr);
        SignoffRegistry.Signoff memory s = SignoffRegistry.Signoff({
            processor: 0x2222222222222222222222222222222222222222, circuitId: 1,
            ruleHash: bytes32(hex"3333333333333333333333333333333333333333333333333333333333333333"),
            jurisdiction: bytes32(hex"4444444444444444444444444444444444444444444444444444444444444444"),
            effectiveDate: 1700000000, outcomeBits: 3, factWidths: hex"0202"
        });
        assertEq(r.signoffDigest(s), 0x0c94b3183a95fd7bc2e3d2bf5c9fe247e057181621bd2478a832aa6a7f37fa21);
    }
}
