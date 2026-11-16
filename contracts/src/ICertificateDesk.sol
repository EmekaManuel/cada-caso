// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title ICertificateDesk
/// @notice The interface other contracts use to consume certificates. Small, stable, no strings, cheap to call.
/// A certificate can only exist for a rule that was signed off by an approved signer and not superseded when it was
/// issued, so "valid at issue" is always true and is not returned. What can change later is returned instead.
interface ICertificateDesk {
    /// @notice Check a certificate against the rule you expect it to be for.
    /// @param certId   the certificate id
    /// @param ruleId   the rule you require, `keccak256(abi.encode(processor, circuitId))`
    /// @return exists         true only if the certificate exists AND is for `ruleId`
    /// @return outcome        the outcome code. What each code means is in the rule's certified document
    /// @return reason         the reason code
    /// @return issuedAt       unix time of issue
    /// @return issuer         the wallet that issued it
    /// @return superseded     true if the rule has been superseded (in force from its effective date) since: the law has moved on
    /// @return signerApproved true if the signer is still an approved signer today
    /// @return signerKind     0 = a legal practitioner signed the rule off; 1 = a PUBLISHER did, who is not a lawyer. A consumer that needs
    ///                        lawyer certification MUST require 0: a publisher-signed rule is not certified by a lawyer
    /// @return draft          true for a published draft; consumers requiring a final rule MUST reject it
    /// @return draftLabel     exact signed draft label, preserved for the rule's lifetime
    function check(uint256 certId, bytes32 ruleId)
        external
        view
        returns (bool exists, uint32 outcome, uint32 reason, uint64 issuedAt, address issuer, bool superseded, bool signerApproved, uint8 signerKind, bool draft, string memory draftLabel);
}
