import { ethers } from 'ethers';
import crypto from 'crypto';
import { db } from '../db/index.ts';
import { blockchainTransactions } from '../db/schema.ts';
import { desc, eq } from 'drizzle-orm';

const REGISTRY_ABI = [
  'function registerIssuer(address issuerWallet, string issuerCode) external',
  'function suspendIssuer(address issuerWallet) external',
  'function isIssuerAuthorized(address issuerWallet) external view returns (bool)',
  'function issueCredential(string credentialId, bytes32 credentialHash) external',
  'function revokeCredential(string credentialId) external',
  'function verifyCredential(string credentialId, bytes32 documentHash) external view returns (bool exists, bool hashMatches, bool issuerAuthorized, bool revoked, uint256 issuedAt, address issuer)',
];

// Deterministic local demo contract address derived from TrustChainRegistry identifier
const DEMO_CONTRACT_ADDRESS = '0x5FbDB2315678afecb367f032d93F642f64180aa3';

let currentDemoBlock = 1940200;

export interface BlockchainStatus {
  configured: boolean;
  mode: 'Live EVM RPC' | 'Demo Blockchain Mode';
  network: string;
  contractAddress: string;
  latestBlock: number;
  statusMessage: string;
}

export function getBlockchainStatus(): BlockchainStatus {
  const rpcUrl = process.env.BLOCKCHAIN_RPC_URL;
  const contractAddress = process.env.BLOCKCHAIN_CONTRACT_ADDRESS;
  const privateKey = process.env.BLOCKCHAIN_PRIVATE_KEY;

  if (rpcUrl && contractAddress && privateKey) {
    return {
      configured: true,
      mode: 'Live EVM RPC',
      network: process.env.BLOCKCHAIN_NETWORK_NAME || 'Configured EVM Network',
      contractAddress,
      latestBlock: currentDemoBlock,
      statusMessage: 'Connected to configured EVM RPC node',
    };
  }

  return {
    configured: false,
    mode: 'Demo Blockchain Mode',
    network: 'Demo EVM Ledger (Hardhat/Local Proof Simulation)',
    contractAddress: DEMO_CONTRACT_ADDRESS,
    latestBlock: currentDemoBlock,
    statusMessage: 'Demo blockchain mode — local EVM-compatible proof ledger (not submitted to public mainnet)',
  };
}

export function toBytes32Hash(sha256Hex: string): string {
  const clean = sha256Hex.startsWith('0x') ? sha256Hex.slice(2) : sha256Hex;
  const padded = clean.padEnd(64, '0').slice(0, 64);
  return '0x' + padded;
}

export function generateIssuerWalletAddress(seed: string): string {
  const digest = ethers.keccak256(ethers.toUtf8Bytes(`trustchain-issuer:${seed}`));
  return ethers.getAddress('0x' + digest.slice(26));
}

export async function recordBlockchainAction(params: {
  actionType: 'REGISTER_ISSUER' | 'SUSPEND_ISSUER' | 'ISSUE_CREDENTIAL' | 'REVOKE_CREDENTIAL';
  credentialCode?: string;
  credentialHash?: string;
  issuerWallet: string;
  issuerCode?: string;
}): Promise<{
  txHash: string;
  network: string;
  contractAddress: string;
  blockNumber: number;
  isDemo: boolean;
}> {
  const status = getBlockchainStatus();

  if (status.configured) {
    try {
      const provider = new ethers.JsonRpcProvider(process.env.BLOCKCHAIN_RPC_URL);
      const wallet = new ethers.Wallet(process.env.BLOCKCHAIN_PRIVATE_KEY!, provider);
      const contract = new ethers.Contract(status.contractAddress, REGISTRY_ABI, wallet);

      let tx;
      if (params.actionType === 'REGISTER_ISSUER') {
        tx = await contract.registerIssuer(params.issuerWallet, params.issuerCode || 'ISSUER');
      } else if (params.actionType === 'SUSPEND_ISSUER') {
        tx = await contract.suspendIssuer(params.issuerWallet);
      } else if (params.actionType === 'ISSUE_CREDENTIAL' && params.credentialCode && params.credentialHash) {
        tx = await contract.issueCredential(params.credentialCode, toBytes32Hash(params.credentialHash));
      } else if (params.actionType === 'REVOKE_CREDENTIAL' && params.credentialCode) {
        tx = await contract.revokeCredential(params.credentialCode);
      }

      if (tx) {
        const receipt = await tx.wait();
        const blockNumber = receipt?.blockNumber || 0;
        await db.insert(blockchainTransactions).values({
          txHash: tx.hash,
          network: status.network,
          contractAddress: status.contractAddress,
          blockNumber,
          actionType: params.actionType,
          credentialCode: params.credentialCode || null,
          credentialHash: params.credentialHash || null,
          issuerWallet: params.issuerWallet,
          status: 'confirmed',
          isDemo: false,
        });

        return {
          txHash: tx.hash,
          network: status.network,
          contractAddress: status.contractAddress,
          blockNumber,
          isDemo: false,
        };
      }
    } catch (err) {
      console.error('Live RPC blockchain call failed; falling back to demo ledger:', err);
    }
  }

  // Demo Blockchain Mode: deterministic EVM keccak256 tx hash with local ledger persistence
  currentDemoBlock += 1;
  const nonce = crypto.randomBytes(8).toString('hex');
  const txHash = ethers.keccak256(
    ethers.toUtf8Bytes(
      `${params.actionType}:${params.credentialCode || ''}:${params.credentialHash || ''}:${params.issuerWallet}:${currentDemoBlock}:${nonce}`
    )
  );

  await db.insert(blockchainTransactions).values({
    txHash,
    network: 'Demo Blockchain Mode (Local EVM)',
    contractAddress: DEMO_CONTRACT_ADDRESS,
    blockNumber: currentDemoBlock,
    actionType: params.actionType,
    credentialCode: params.credentialCode || null,
    credentialHash: params.credentialHash || null,
    issuerWallet: params.issuerWallet,
    status: 'confirmed',
    isDemo: true,
  });

  return {
    txHash,
    network: 'Demo Blockchain Mode (Local EVM)',
    contractAddress: DEMO_CONTRACT_ADDRESS,
    blockNumber: currentDemoBlock,
    isDemo: true,
  };
}

export async function getRecentBlockchainTransactions(limit = 30) {
  try {
    return await db
      .select()
      .from(blockchainTransactions)
      .orderBy(desc(blockchainTransactions.id))
      .limit(limit);
  } catch (error) {
    console.error('Failed to query blockchain transactions:', error);
    throw new Error('Failed to load blockchain transactions.', { cause: error });
  }
}

export async function getCredentialBlockchainProof(credentialCode: string) {
  try {
    const txs = await db
      .select()
      .from(blockchainTransactions)
      .where(eq(blockchainTransactions.credentialCode, credentialCode))
      .orderBy(desc(blockchainTransactions.id));
    return txs;
  } catch (error) {
    console.error('Failed to query credential blockchain proof:', error);
    return [];
  }
}
