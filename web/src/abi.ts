import { parseAbi } from 'viem';

export const registryAbi = parseAbi([
  'struct Rule { address processor; uint256 circuitId; address signer; bytes32 ruleHash; bytes32 jurisdiction; uint64 effectiveDate; uint64 registeredAt; uint32 nIn; uint32 nOut; uint8 outcomeBits; uint32 gasCap; bytes factWidths; uint64 supersededEffective; bytes32 successor; bool paused; string pauseReason; uint8 signerKind; bool draft; string draftLabel; }',
  'struct Identity { string name; string jurisdiction; string enrolment; uint8 kind; }',
  'function ruleCount() view returns (uint256)',
  'function ruleIdAt(uint256) view returns (bytes32)',
  'function getRule(bytes32) view returns (Rule)',
  'function saleStatus(bytes32) view returns (uint8)',
  'function isApproved(address) view returns (bool)',
  'function identityOf(address) view returns (Identity)',
  'struct Period { uint64 from; uint64 to; Identity identity; }',
  'function periodsOf(address) view returns (Period[])',
  'function circuitOwner(bytes32) view returns (address)',
  'function supersede(bytes32 ruleId, uint64 effectiveDate, bytes32 successor)',
]);

export const deskAbi = parseAbi([
  'struct Certificate { bytes32 ruleId; address issuer; uint64 issuedAt; uint32 input; bytes32 issuerRef; uint32 askedMask; uint32 result; uint8 wording; uint128 price; }',
  'function certCount() view returns (uint256)',
  'function certificate(uint256) view returns (Certificate c, uint32 outcome, uint32 reason, bool ruleSuperseded, bool signerApproved, uint8 signerKind, bool draft, string draftLabel)',
  'function check(uint256 certId, bytes32 ruleId) view returns (bool exists, uint32 outcome, uint32 reason, uint64 issuedAt, address issuer, bool superseded, bool signerApproved, uint8 signerKind, bool draft, string draftLabel)',
  'function quote(bytes32) view returns (uint256 price, uint256 platformShare, uint256 toRule, uint8 status)',
  'function balanceOf(bytes32) view returns (uint256)',
  'function platformBps() view returns (uint16)',
  'function minPrice() view returns (uint256)',
  'function issue(bytes32 ruleId, uint32 input, uint32 askedMask, uint8 wording, bytes32 issuerRef, uint256 maxPrice) payable returns (uint256)',
  'function withdraw(bytes32 ruleId, address to)',
  'function setPrice(bytes32 ruleId, uint128 price)',
  'function certsOfIssuer(address, uint256, uint256) view returns (uint256[])',
  'event CertificateIssued(uint256 indexed certId, bytes32 indexed ruleId, address indexed issuer, uint32 outcome, uint32 reason, bytes32 issuerRef, uint256 price)',
]);

/** Names for registry.saleStatus(). Order matches the contract's enum. */
export const SALE_STATUS = ['Sellable', 'UnknownRule', 'SignerNotApproved', 'Superseded', 'Paused'] as const;
