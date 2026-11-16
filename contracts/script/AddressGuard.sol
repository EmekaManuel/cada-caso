// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @notice Refuses the addresses a real deployment must never use: Anvil and Hardhat share one default mnemonic, so every
/// private key behind these twenty addresses is public. Anything sent to them, or controlled by them, is lost or stolen.
library AddressGuard {
    error Forbidden(string role, address who, string why);
    error NotDistinct();

    function defaultAccounts() internal pure returns (address[20] memory a) {
        a[0] = 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266;
        a[1] = 0x70997970C51812dc3A010C7d01b50e0d17dc79C8;
        a[2] = 0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC;
        a[3] = 0x90F79bf6EB2c4f870365E785982E1f101E93b906;
        a[4] = 0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65;
        a[5] = 0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc;
        a[6] = 0x976EA74026E726554dB657fA54763abd0C3a0aa9;
        a[7] = 0x14dC79964da2C08b23698B3D3cc7Ca32193d9955;
        a[8] = 0x23618e81E3f5cdF7f54C3d65f7FBc0aBf5B21E8f;
        a[9] = 0xa0Ee7A142d267C1f36714E4a8F75612F20a79720;
        a[10] = 0xBcd4042DE499D14e55001CcbB24a551F3b954096;
        a[11] = 0x71bE63f3384f5fb98995898A86B02Fb2426c5788;
        a[12] = 0xFABB0ac9d68B0B445fB7357272Ff202C5651694a;
        a[13] = 0x1CBd3b2770909D4e10f157cABC84C7264073C9Ec;
        a[14] = 0xdF3e18d64BC6A983f673Ab319CCaE4f1a57C7097;
        a[15] = 0xcd3B766CCDd6AE721141F452C550Ca635964ce71;
        a[16] = 0x2546BcD3c84621e976D8185a91A922aE77ECEc30;
        a[17] = 0xbDA5747bFD65F08deb54cb465eB87D40e51B197E;
        a[18] = 0xdD2FD4581271e230360230F9337D5c0430Bf44C0;
        a[19] = 0x8626f6940E2eb28930eFb4CeF49B2d1F2C9C1199;
    }

    /// @dev Other addresses with a known private key or a special meaning in Foundry.
    function isKnownBad(address who) internal pure returns (bool, string memory) {
        if (who == address(0)) return (true, "the zero address");
        if (uint160(who) < 0x10000) return (true, "a precompile or reserved low address");
        if (who == 0x000000000000000000000000000000000000dEaD) return (true, "the burn address");
        if (who == 0x1804c8AB1F12E6bbf3894d4083f33e07309d1f38) return (true, "Foundry's default script sender");
        if (who == 0x7FA9385bE102ac3EAc297483Dd6233D62b3e1496) return (true, "Foundry's default test contract");
        if (who == 0x7109709ECfa91a80626fF3989D68f67F5b1DD12D) return (true, "the Foundry cheatcode address");
        address[20] memory d = defaultAccounts();
        for (uint256 i; i < 20; i++) if (who == d[i]) return (true, "an Anvil/Hardhat default account: its private key is public");
        return (false, "");
    }

    function require_(string memory role, address who) internal pure {
        (bool bad, string memory why) = isKnownBad(who);
        if (bad) revert Forbidden(role, who, why);
    }

    /// @notice Admin, treasury and deployer must all be real, and all different from each other.
    function checkAll(address admin, address treasury, address deployer) internal pure {
        require_("admin", admin);
        require_("treasury", treasury);
        require_("deployer", deployer);
        if (admin == treasury || admin == deployer || treasury == deployer) revert NotDistinct();
    }
}
