/**
 * Deployment script for TrustChainRegistry.sol
 * Usage with Hardhat: npx hardhat run scripts/deploy-contract.ts --network localhost
 */
import { ethers } from 'ethers';
import fs from 'fs';
import path from 'path';

async function main() {
  const rpcUrl = process.env.BLOCKCHAIN_RPC_URL || 'http://127.0.0.1:8545';
  const privateKey = process.env.BLOCKCHAIN_PRIVATE_KEY;

  if (!privateKey) {
    console.log('Set BLOCKCHAIN_PRIVATE_KEY and compile TrustChainRegistry.sol via Hardhat to deploy.');
    return;
  }

  const provider = new ethers.JsonRpcProvider(rpcUrl);
  const wallet = new ethers.Wallet(privateKey, provider);
  console.log('Deploying TrustChainRegistry with account:', wallet.address);

  const artifactPath = path.resolve(process.cwd(), 'artifacts/contracts/TrustChainRegistry.sol/TrustChainRegistry.json');
  if (!fs.existsSync(artifactPath)) {
    console.error('Compiled artifact not found. Run `npx hardhat compile` first.');
    process.exit(1);
  }

  const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf-8'));
  const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, wallet);
  const contract = await factory.deploy();
  await contract.waitForDeployment();
  const address = await contract.getAddress();
  console.log('TrustChainRegistry deployed to:', address);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
