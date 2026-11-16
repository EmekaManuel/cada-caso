// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script, console} from "forge-std/Script.sol";
import {SignoffRegistry} from "../src/SignoffRegistry.sol";
import {CertificateDesk} from "../src/CertificateDesk.sol";
import {ITapeFactory} from "../src/ITapeOut.sol";
import {AddressGuard} from "./AddressGuard.sol";

/// @notice Deploys the registry and the desk. Reads everything from the environment (see .env.example).
///
/// SAFETY
///  - Refuses any Anvil or Hardhat default address, the zero address and other known-bad addresses for the admin, the
///    treasury and the deployer, and requires the three to be different.
///  - Prints all three, the chain and the settings, and a CONFIRMATION CODE. Nothing is deployed until you run it again with
///    CONFIRM=<that code>. Change any setting or address and the code changes, so a stale confirmation cannot be reused.
///  - Refuses any chain but X Layer (196) unless ALLOW_OTHER_CHAIN=1 (for forks and tests).
///
///  Step 1 (shows what would happen, sends nothing):
///      forge script script/Deploy.s.sol --rpc-url $RPC_URL --account <keystore> --sender <deployer address>
///  Step 2 (after you have read the output and agree):
///      CONFIRM=0x...... forge script script/Deploy.s.sol --rpc-url $RPC_URL --account <keystore> --sender <deployer address> --broadcast
contract Deploy is Script {
    address constant TAPEOUT_FACTORY = 0x1f09DAeFA827f02CBb40967cc91b259763760761;

    struct Config { address admin; address treasury; address deployer; address factory; uint16 bps; uint256 minPrice; uint256 chainId; }

    function run() external returns (SignoffRegistry registry, CertificateDesk desk) {
        vm.startBroadcast();
        (, address deployer,) = vm.readCallers();
        (registry, desk) = _execute(deployer);
        vm.stopBroadcast();
        if (address(registry) != address(0)) {
            console.log("");
            console.log("DEPLOYED");
            console.log("  SignoffRegistry:", address(registry));
            console.log("  CertificateDesk:", address(desk));
        }
    }

    /// @dev The whole decision path, separate from broadcasting so tests can exercise exactly this code.
    function execute(address deployer) external returns (SignoffRegistry, CertificateDesk) { return _execute(deployer); }

    function _execute(address deployer) internal returns (SignoffRegistry registry, CertificateDesk desk) {
        Config memory c = _config(deployer);
        _guard(c);
        string memory code = _code(c);
        _print(c, code);

        string memory given = vm.envOr("CONFIRM", string(""));
        if (keccak256(bytes(given)) != keccak256(bytes(code))) {
            console.log("");
            console.log("NOT CONFIRMED: nothing was deployed. Check the three addresses above are the ones you mean, then re-run with");
            console.log("CONFIRM=%s", code);
            return (SignoffRegistry(address(0)), CertificateDesk(address(0)));
        }
        registry = new SignoffRegistry(c.admin, ITapeFactory(c.factory));
        desk = new CertificateDesk(registry, c.treasury, c.bps, c.minPrice);
        require(registry.admin() == c.admin && address(desk.registry()) == address(registry) && desk.platformTreasury() == c.treasury, "post-deploy check failed");
    }

    function _config(address deployer) internal view returns (Config memory c) {
        c.admin = vm.envAddress("ADMIN");
        c.treasury = vm.envAddress("TREASURY");
        c.deployer = deployer;
        c.factory = vm.envOr("FACTORY", TAPEOUT_FACTORY);
        c.bps = uint16(vm.envOr("PLATFORM_BPS", uint256(1000)));
        c.minPrice = vm.envOr("MIN_PRICE", uint256(1e15));
        c.chainId = block.chainid;
    }

    function _guard(Config memory c) internal view {
        AddressGuard.checkAll(c.admin, c.treasury, c.deployer);
        if (c.chainId != 196 && vm.envOr("ALLOW_OTHER_CHAIN", uint256(0)) != 1) revert("not X Layer (196); set ALLOW_OTHER_CHAIN=1 only for a fork or test");
        if (c.factory != TAPEOUT_FACTORY && vm.envOr("ALLOW_OTHER_CHAIN", uint256(0)) != 1) revert("FACTORY is not the TapeOut factory recorded in docs/TAPEOUT.md");
    }

    function _code(Config memory c) internal pure returns (string memory) {
        bytes32 h = keccak256(abi.encode(c.admin, c.treasury, c.deployer, c.factory, c.bps, c.minPrice, c.chainId));
        return _prefix(vm.toString(h), 8); // "0x" and six hex digits: short enough to read and copy
    }

    function _prefix(string memory s, uint256 n) internal pure returns (string memory) {
        bytes memory b = bytes(s); bytes memory o = new bytes(n);
        for (uint256 i; i < n; i++) o[i] = b[i];
        return string(o);
    }

    function _print(Config memory c, string memory code) internal view {
        console.log("==== DEPLOYMENT PLAN: please read ====");
        console.log("chain id        :", c.chainId);
        console.log("ADMIN           :", c.admin);
        console.log("  (controls only the approved-signer list, and pausing sales of a rule)");
        console.log("TREASURY        :", c.treasury);
        console.log("  (receives the platform's share of every price; fixed forever)");
        console.log("DEPLOYER        :", c.deployer);
        console.log("  (pays gas; has no power afterwards)");
        console.log("TapeOut factory :", c.factory);
        console.log("platform cut bps:", c.bps);
        console.log("min price (wei) :", c.minPrice);
        if (c.treasury.code.length > 0) console.log("NOTE: the treasury is a contract; it must accept plain OKB transfers or the platform share cannot be withdrawn");
        console.log("confirmation    :", code);
    }
}
