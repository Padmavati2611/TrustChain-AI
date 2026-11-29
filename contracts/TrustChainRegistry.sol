// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.20;

/**
 * @title TrustChainRegistry
 * @notice Minimal, privacy-preserving on-chain proof registry for TrustChain AI.
 * Stores ONLY cryptographic hashes, issuer wallet authorization, timestamps, and revocation state.
 * Never stores personal data, passwords, or certificate PDFs on-chain.
 */
contract TrustChainRegistry {
    address public platformAdmin;

    struct Issuer {
        bool authorized;
        string issuerCode;
        uint256 registeredAt;
    }

    struct CredentialRecord {
        bytes32 credentialHash;
        address issuer;
        uint256 issuedAt;
        bool revoked;
        uint256 revokedAt;
        bool exists;
    }

    mapping(address => Issuer) public issuers;
    mapping(string => CredentialRecord) private credentials;

    event IssuerRegistered(address indexed issuer, string issuerCode, uint256 timestamp);
    event IssuerSuspended(address indexed issuer, uint256 timestamp);
    event CredentialIssued(string indexed credentialId, bytes32 credentialHash, address indexed issuer, uint256 timestamp);
    event CredentialRevoked(string indexed credentialId, address indexed revokedBy, uint256 timestamp);

    modifier onlyAdmin() {
        require(msg.sender == platformAdmin, "TrustChain: caller is not platform admin");
        _;
    }

    modifier onlyAuthorizedIssuer() {
        require(issuers[msg.sender].authorized, "TrustChain: caller is not an authorized issuer");
        _;
    }

    constructor() {
        platformAdmin = msg.sender;
    }

    function registerIssuer(address issuerWallet, string calldata issuerCode) external onlyAdmin {
        require(issuerWallet != address(0), "TrustChain: invalid wallet address");
        issuers[issuerWallet] = Issuer({
            authorized: true,
            issuerCode: issuerCode,
            registeredAt: block.timestamp
        });
        emit IssuerRegistered(issuerWallet, issuerCode, block.timestamp);
    }

    function suspendIssuer(address issuerWallet) external onlyAdmin {
        require(issuers[issuerWallet].registeredAt != 0, "TrustChain: issuer not found");
        issuers[issuerWallet].authorized = false;
        emit IssuerSuspended(issuerWallet, block.timestamp);
    }

    function isIssuerAuthorized(address issuerWallet) external view returns (bool) {
        return issuers[issuerWallet].authorized;
    }

    function issueCredential(string calldata credentialId, bytes32 credentialHash) external onlyAuthorizedIssuer {
        require(!credentials[credentialId].exists, "TrustChain: credential already registered");
        require(credentialHash != bytes32(0), "TrustChain: empty credential hash");

        credentials[credentialId] = CredentialRecord({
            credentialHash: credentialHash,
            issuer: msg.sender,
            issuedAt: block.timestamp,
            revoked: false,
            revokedAt: 0,
            exists: true
        });

        emit CredentialIssued(credentialId, credentialHash, msg.sender, block.timestamp);
    }

    function revokeCredential(string calldata credentialId) external {
        CredentialRecord storage record = credentials[credentialId];
        require(record.exists, "TrustChain: credential does not exist");
        require(msg.sender == record.issuer || msg.sender == platformAdmin, "TrustChain: unauthorized revocation");
        require(!record.revoked, "TrustChain: already revoked");

        record.revoked = true;
        record.revokedAt = block.timestamp;
        emit CredentialRevoked(credentialId, msg.sender, block.timestamp);
    }

    function verifyCredential(string calldata credentialId, bytes32 documentHash)
        external
        view
        returns (
            bool exists,
            bool hashMatches,
            bool issuerAuthorized,
            bool revoked,
            uint256 issuedAt,
            address issuer
        )
    {
        CredentialRecord storage record = credentials[credentialId];
        if (!record.exists) {
            return (false, false, false, false, 0, address(0));
        }
        return (
            true,
            record.credentialHash == documentHash,
            issuers[record.issuer].authorized,
            record.revoked,
            record.issuedAt,
            record.issuer
        );
    }

    function isRevoked(string calldata credentialId) external view returns (bool) {
        return credentials[credentialId].revoked;
    }

    function getIssuanceTimestamp(string calldata credentialId) external view returns (uint256) {
        return credentials[credentialId].issuedAt;
    }

    function getCredentialRecord(string calldata credentialId)
        external
        view
        returns (
            bytes32 credentialHash,
            address issuer,
            uint256 issuedAt,
            bool revoked,
            uint256 revokedAt,
            bool exists
        )
    {
        CredentialRecord storage r = credentials[credentialId];
        return (r.credentialHash, r.issuer, r.issuedAt, r.revoked, r.revokedAt, r.exists);
    }
}
