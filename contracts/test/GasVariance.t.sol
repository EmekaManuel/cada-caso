// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
import {Base, Vectors} from "./Base.t.sol";
import {EvalCall} from "../src/EvalCall.sol";

/// Does the cost of one evaluation depend on the input? The registry's gas check relies on the answer, so it is measured, not assumed.
contract GasVarianceTest is Base {
    function _spread(string memory name) internal returns (uint256 lo, uint256 hi) {
        Vectors memory x = _load(name);
        uint256 id = _tapeOut(x);
        lo = type(uint256).max;
        uint256 space = uint256(1) << x.nIn;
        for (uint256 i; i < 600; i++) {
            uint32 inp = uint32(uint256(keccak256(abi.encode(name, i))) % space);
            if (i == 0) inp = 0;
            if (i == 1) inp = uint32(space - 1);
            uint256 g = gasleft();
            (bool ok,) = EvalCall.run(address(circuits), id, x.nIn, x.nOut, inp, 30_000_000);
            uint256 used = g - gasleft();
            assertTrue(ok);
            if (used < lo) lo = used;
            if (used > hi) hi = used;
        }
        emit log_named_uint(string.concat(name, " gates"), x.netlist.length / 7);
        emit log_named_uint(string.concat(name, " min gas over 600 inputs"), lo);
        emit log_named_uint(string.concat(name, " max gas over 600 inputs"), hi);
    }

    function test_costAcrossInputs() public {
        (uint256 a, uint256 b) = _spread("library-late-fee");
        (uint256 c, uint256 d) = _spread("draft-notice-to-quit-lagos");
        emit log_named_uint("library spread", b - a);
        emit log_named_uint("lagos spread", d - c);
    }
}
