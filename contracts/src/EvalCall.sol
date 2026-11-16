// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ITapeProcessor} from "./ITapeOut.sol";

/// @notice One bounded, strictly validated call to a processor's `eval`. The return data is copied into 96 bytes at most
/// (an ABI-encoded `bytes` of up to 32 bytes is exactly 96), so a misbehaving callee cannot make us copy unbounded data,
/// and anything that is not exactly the expected shape counts as a failure.
library EvalCall {
    struct Raw { bool ok; uint256 size; bytes32 w0; bytes32 w1; bytes32 w2; }

    /// @param input  the input bits packed least significant bit first, as TAP-02 section 5 packs them
    /// @return ok    false if the call failed or returned anything but a well-formed result of `nOut` bits
    /// @return word  the output word: bit i is output i
    function run(address processor, uint256 circuitId, uint256 nIn, uint256 nOut, uint32 input, uint256 gasCap)
        internal
        view
        returns (bool ok, uint32 word)
    {
        Raw memory r = _raw(processor, _encode(circuitId, nIn, input), gasCap);
        return _decode(r, nOut);
    }

    function _encode(uint256 circuitId, uint256 nIn, uint32 input) private pure returns (bytes memory) {
        uint256 nbIn = (nIn + 7) / 8;
        bytes memory packed = new bytes(nbIn);
        for (uint256 i; i < nbIn; i++) packed[i] = bytes1(uint8(input >> (8 * i)));
        return abi.encodeCall(ITapeProcessor.eval, (circuitId, packed));
    }

    function _raw(address processor, bytes memory data, uint256 gasCap) private view returns (Raw memory r) {
        bool ok;
        uint256 size;
        bytes32 w0;
        bytes32 w1;
        bytes32 w2;
        assembly ("memory-safe") {
            let ptr := mload(0x40)
            ok := staticcall(gasCap, processor, add(data, 0x20), mload(data), ptr, 96)
            size := returndatasize()
            w0 := mload(ptr)
            w1 := mload(add(ptr, 0x20))
            w2 := mload(add(ptr, 0x40))
        }
        r = Raw(ok, size, w0, w1, w2);
    }

    function _decode(Raw memory r, uint256 nOut) private pure returns (bool, uint32) {
        uint256 nbOut = (nOut + 7) / 8;
        if (!r.ok || r.size != 96 || uint256(r.w0) != 32 || uint256(r.w1) != nbOut || nbOut == 0 || nbOut > 4) return (false, 0);
        uint256 w2 = uint256(r.w2);
        if ((w2 << (8 * nbOut)) != 0) return (false, 0); // padding must be zero
        uint256 acc;
        for (uint256 i; i < nbOut; i++) acc |= ((w2 >> (248 - 8 * i)) & 0xff) << (8 * i);
        if (acc >> nOut != 0) return (false, 0); // bits beyond nOut must be zero (TAP-02 section 5)
        return (true, uint32(acc));
    }
}
