// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @notice The parts of a TapeOut processor and factory that this system reads. Signatures confirmed on X Layer:
/// see docs/TAPEOUT.md.
interface ITapeFactory {
    function isCPU(address processor) external view returns (bool);
}

interface ITapeProcessor {
    function circuitInfo(uint256 id) external view returns (uint32 nIn, uint32 nOut, uint32 nState, uint32 gateCount);
    function eval(uint256 id, bytes calldata inputs) external view returns (bytes memory);
    function ownerOf(uint256 id) external view returns (address);
}
