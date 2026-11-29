# TrustChain AI — Decentralized Academic & Research Credential Verification Platform

TrustChain AI is a full-stack cryptographic and blockchain-assisted credential issuance and verification platform built for universities, research institutions, employers, students, and recruiters.

## Architecture Overview

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Three.js interactive verification scene, camera & image QR scanning (`jsqr`), live WebSocket updates.
- **Backend**: Node.js + Express + WebSockets (`ws`) with deterministic verification checks, Ed25519 digital signature engine, SHA-256 hashing, `pdf-lib` certificate & QR embedding, rate limiting, and RBAC authentication.
- **Database**: PostgreSQL (Cloud SQL) managed with Drizzle ORM (`src/db/schema.ts`).
- **Smart Contract**: Solidity (`contracts/TrustChainRegistry.sol`) with Hardhat deployment script (`scripts/deploy-contract.ts`) and `ethers` v6 RPC integration.
- **AI Risk & Explanation Layer**: Server-side `@google/genai` integration (`gemini-4-hydrogen`) for PDF metadata fraud-risk analysis, plain-language verification summaries, student career readiness guidance, and recruiter candidate digests (with deterministic rule-based fallbacks when API keys are omitted).
- **DigiLocker / NAD Integration Module**: Consent-first, standards-oriented integration layer (`src/services/digilockerService.ts`) supporting `Demo Mode`, `Pending Authorization`, `Connected`, and `Connection Error` states without scraping or unauthorized claims.

---

## Quick Start & Local / Preview Runtime

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Database configuration**:
   Ensure Cloud SQL PostgreSQL connection environment variables (`SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DATABASE`, `SQL_PORT`) are configured in your runtime environment. Push schema changes via:
   ```bash
   npx drizzle-kit push --config=src/db/drizzle.config.ts
   ```

3. **Run development server** (mounts Vite middleware + Express API + WebSocket on port `3000`):
   ```bash
   npm run dev
   ```

4. **Production build & start**:
   ```bash
   npm run build
   npm start
   ```

---

## Smart Contract Compilation & Deployment (`TrustChainRegistry.sol`)

TrustChain AI stores **only privacy-preserving SHA-256/keccak256 credential hashes and issuer wallet authorizations** on-chain — never student PII or raw PDFs.

- **Contract path**: `contracts/TrustChainRegistry.sol`
- **Hardhat config**: `hardhat.config.cjs`
- **Deploy script**: `scripts/deploy-contract.ts`

To deploy to a live testnet or local Hardhat node:
1. Configure `BLOCKCHAIN_RPC_URL` and `BLOCKCHAIN_PRIVATE_KEY` in your environment.
2. Compile and deploy using Hardhat:
   ```bash
   npx hardhat compile
   npx hardhat run scripts/deploy-contract.ts --network sepolia
   ```
3. Set `BLOCKCHAIN_CONTRACT_ADDRESS` to the deployed contract address.

When live RPC credentials are absent, TrustChain AI explicitly runs in **Demo Blockchain Mode**, persisting deterministic EVM-format transaction proofs (`txHash`, block number, gas used, event logs) in PostgreSQL so every issuance, revocation, and verification flow can be inspected end to end.

---

## DigiLocker / NAD Configuration

`src/services/digilockerService.ts` implements OAuth 2.0 / PKCE-ready consent flows without scraping private portals.
- Without `DIGILOCKER_CLIENT_ID`, `DIGILOCKER_CLIENT_SECRET`, and `DIGILOCKER_REDIRECT_URI`, the module operates in explicit **Demo Mode** (`DEMO DATA — NOT AN OFFICIAL GOVERNMENT VERIFICATION`).
- Configure those variables in your server secrets to switch to live authorized OAuth handshakes.

---

## Role-Based Demo Walkthrough

Visit `/demo` inside the running application for one-click login across roles and a **Reset Demo Data** button:

1. **Public Verification (`/verify` or `/verify/TC-10001`)**:
   - Inspect `TC-10001` (`VALID`), `TC-10006` (`REVOKED`), `TC-10011` (`PENDING_VERIFICATION`), and `TC-10012` (`UNTRUSTED_ISSUER`).
   - Download `TC-10001` PDF vs. the Tampered PDF simulation and upload both in **Upload Certificate File** to watch SHA-256 hash mismatch detection trigger `TAMPERED`.
2. **Institution / Company Issuer (`/issuer`)**:
   - Issue single or bulk CSV credentials (auto-generates QR URL + downloadable PDF + Ed25519 signature + blockchain proof).
   - Approve pending student-uploaded certificates, revoke active credentials, or reissue corrected versions.
3. **Student Dashboard & Portfolio (`/student`, `/portfolio/aarav-kulkarni`)**:
   - Toggle public visibility & PII controls (`showEmail`, `showStudentId`), upload unverified external certificates (never auto-verified), and generate AI career recommendations.
4. **Admin Governance (`/admin`)**:
   - Approve/suspend pending institutions & issuers, inspect AI document risk scores, and review audit logs.
5. **Live Test Report (`/tests`)**:
   - Runs automated checks (`T-01` through `T-14`) against live cryptographic, database, API, PDF, QR, blockchain, and DigiLocker endpoints.
