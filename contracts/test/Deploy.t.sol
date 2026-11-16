// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
import {Test} from "forge-std/Test.sol";
import {Deploy} from "../script/Deploy.s.sol";
import {AddressGuard} from "../script/AddressGuard.sol";
import {SignoffRegistry} from "../src/SignoffRegistry.sol";
import {CertificateDesk} from "../src/CertificateDesk.sol";

contract GuardHarness { function checkAll(address a, address t, address d) external pure { AddressGuard.checkAll(a, t, d); } function req(address a) external pure { AddressGuard.require_("x", a); } }

contract DeployTest is Test {
    GuardHarness h = new GuardHarness();
    address admin = makeAddr("fresh admin");
    address treasury = makeAddr("fresh treasury");
    address deployer = makeAddr("fresh deployer");

    function test_everyAnvilAndHardhatDefaultAddressIsRefused() public {
        // derive the real list from the shared default mnemonic, so our hardcoded list is cross-checked, not trusted
        string memory mnemonic = "test test test test test test test test test test test junk";
        for (uint32 i; i < 20; i++) {
            address a = vm.addr(vm.deriveKey(mnemonic, i));
            vm.expectPartialRevert(AddressGuard.Forbidden.selector); h.req(a);
        }
        assertEq(AddressGuard.defaultAccounts()[0], vm.addr(vm.deriveKey(mnemonic, 0)));
    }

    function test_refusedInEachRole() public {
        address bad = AddressGuard.defaultAccounts()[3];
        vm.expectPartialRevert(AddressGuard.Forbidden.selector); h.checkAll(bad, treasury, deployer);
        vm.expectPartialRevert(AddressGuard.Forbidden.selector); h.checkAll(admin, bad, deployer);
        vm.expectPartialRevert(AddressGuard.Forbidden.selector); h.checkAll(admin, treasury, bad);
        vm.expectPartialRevert(AddressGuard.Forbidden.selector); h.checkAll(address(0), treasury, deployer);
        vm.expectPartialRevert(AddressGuard.Forbidden.selector); h.checkAll(admin, treasury, 0x1804c8AB1F12E6bbf3894d4083f33e07309d1f38);
        vm.expectPartialRevert(AddressGuard.Forbidden.selector); h.checkAll(admin, address(0xdEaD), deployer);
    }

    function test_theThreeMustBeDifferent() public {
        vm.expectRevert(AddressGuard.NotDistinct.selector); h.checkAll(admin, admin, deployer);
        vm.expectRevert(AddressGuard.NotDistinct.selector); h.checkAll(admin, treasury, admin);
        vm.expectRevert(AddressGuard.NotDistinct.selector); h.checkAll(admin, treasury, treasury);
        h.checkAll(admin, treasury, deployer); // fine
    }

    function _env(address a, address t) internal {
        vm.setEnv("ADMIN", vm.toString(a)); vm.setEnv("TREASURY", vm.toString(t)); vm.setEnv("ALLOW_OTHER_CHAIN", "1");
        vm.setEnv("CONFIRM", ""); vm.setEnv("PLATFORM_BPS", "1000"); vm.setEnv("MIN_PRICE", "1000000000000000");
    }

    /// @dev One sequential test on purpose: it sets process-wide environment variables, and Foundry runs tests in parallel.
    function test_deployScript_allScenarios() public {
        Deploy d = new Deploy();

        // 1. no confirmation: prints the plan, deploys nothing
        _env(admin, treasury);
        (SignoffRegistry r, CertificateDesk k) = d.execute(deployer);
        assertEq(address(r), address(0)); assertEq(address(k), address(0));

        // 2. default addresses are refused in every role, confirmation or not
        _env(AddressGuard.defaultAccounts()[1], treasury);
        vm.expectPartialRevert(AddressGuard.Forbidden.selector); d.execute(deployer);
        _env(admin, AddressGuard.defaultAccounts()[2]);
        vm.expectPartialRevert(AddressGuard.Forbidden.selector); d.execute(deployer);
        _env(admin, treasury);
        vm.expectPartialRevert(AddressGuard.Forbidden.selector); d.execute(AddressGuard.defaultAccounts()[0]);
        vm.expectRevert(AddressGuard.NotDistinct.selector); d.execute(admin); // admin == deployer

        // 3. another chain is refused without the explicit override
        vm.setEnv("ALLOW_OTHER_CHAIN", "0");
        vm.expectRevert(bytes("not X Layer (196); set ALLOW_OTHER_CHAIN=1 only for a fork or test")); d.execute(deployer);

        // 4. only the exact code deploys
        _env(admin, treasury);
        string memory full = vm.toString(keccak256(abi.encode(admin, treasury, deployer, address(0x1f09DAeFA827f02CBb40967cc91b259763760761), uint16(1000), uint256(1e15), block.chainid)));
        bytes memory cb = new bytes(8); for (uint256 i; i < 8; i++) cb[i] = bytes(full)[i];
        string memory code = string(cb);
        assertEq(cb.length, 8);
        vm.setEnv("CONFIRM", "0x000000");
        (r,) = d.execute(deployer); assertEq(address(r), address(0), "a wrong code deploys nothing");
        vm.setEnv("CONFIRM", code);
        (r, k) = d.execute(deployer);
        assertEq(r.admin(), admin); assertEq(k.platformTreasury(), treasury); assertEq(k.platformBps(), 1000); assertEq(k.minPrice(), 1e15);

        // 5. a changed setting changes the code, so an old confirmation cannot be reused
        vm.setEnv("PLATFORM_BPS", "2000");
        (r,) = d.execute(deployer); assertEq(address(r), address(0));
        vm.setEnv("PLATFORM_BPS", "1000"); vm.setEnv("MIN_PRICE", "1");
        (r,) = d.execute(deployer); assertEq(address(r), address(0));
    }
}
