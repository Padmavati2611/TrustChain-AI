# TrustChain AI
### Decentralized Academic & Research Credential Verification Platform

TrustChain AI is a full-stack credential issuance and verification platform designed to help universities, educational institutions, research organizations, employers, students, and recruiters verify academic and professional credentials with greater transparency and security.

The platform combines AI-assisted document risk analysis, cryptographic verification, QR-based certificate validation, database-backed records, and blockchain-assisted audit proofs.

Its goal is to make credential verification more reliable, reduce certificate fraud, and provide a trusted way to issue, manage, verify, and share academic credentials.

---

## Table of Contents

- [Problem Statement](#-problem-statement)
- [Our Solution](#-our-solution)
- [Key Features](#-key-features)
- [Technology Stack](#-technology-stack)
- [System Architecture](#-system-architecture)
- [How It Works](#-how-it-works)
- [Project Structure](#-project-structure)
- [Installation and Setup](#-installation-and-setup)
- [Environment Variables](#-environment-variables)
- [Running the Application](#-running-the-application)
- [Blockchain Integration](#-blockchain-integration)
- [DigiLocker Integration](#-digilocker-integration)
- [Testing](#-testing)
- [Security and Privacy](#-security-and-privacy)
- [Deployment](#-deployment)
- [Future Enhancements](#-future-enhancements)

---

## 🎯 Problem Statement

Academic and professional certificates are important for education, employment, and career development. However, traditional verification processes often face challenges:

- Fake or modified certificates can be difficult to identify.
- Manual verification takes time and effort.
- Institutions and employers may lack a common verification workflow.
- Students need a convenient way to share trusted credentials.
- Maintaining transparent records of certificate issuance and revocation can be challenging.

## 💡 Our Solution

TrustChain AI provides a digital platform where institutions can issue credentials, students can manage their certificates, and recruiters or other authorized users can verify their authenticity.

It combines:

1. AI-assisted document risk analysis.
2. SHA-256 hashing and Ed25519 digital signatures.
3. QR-code-based certificate verification.
4. PostgreSQL database management.
5. Solidity smart-contract integration.
6. Role-based access and credential governance.

The application also supports demo modes for integrations that require external authorization or blockchain credentials.

---

## ✨ Key Features

### 1. Digital Certificate Issuance

- Issue individual academic and research credentials.
- Support bulk credential issuance through CSV.
- Generate downloadable PDF certificates.
- Generate QR-based verification URLs.
- Create cryptographic signatures and credential hashes.

### 2. Certificate Verification

- Verify credentials through a public verification interface.
- Scan certificate QR codes.
- Upload certificate files for verification.
- Compare document hashes to identify modifications.
- Display verification results such as valid, revoked, pending verification, or untrusted issuer.

### 3. AI-Powered Risk Intelligence

Powered by Google's Gemini API.

- Analyze PDF metadata for potential document fraud risks.
- Generate understandable verification summaries.
- Provide student career-readiness guidance.
- Generate recruiter-facing candidate summaries.
- Use deterministic rule-based fallbacks when the AI API key is unavailable.

### 4. Blockchain-Assisted Credential Proofs

- Solidity-based credential registry.
- Smart-contract deployment using Hardhat.
- Ethers.js integration for blockchain RPC communication.
- Credential issuance, revocation, and verification proof records.
- Demo Blockchain Mode when live blockchain credentials are not configured.

### 5. Student Dashboard and Portfolio

- View and manage credential information.
- Upload external certificates for review.
- Control selected public profile information.
- Manage email and student ID visibility.
- Access AI-generated career recommendations.

External certificate uploads are not automatically treated as verified credentials.

### 6. Institution and Issuer Management

- Issue single or bulk certificates.
- Approve pending student-uploaded credentials.
- Revoke active credentials.
- Reissue corrected credentials.
- Generate downloadable certificate records.

### 7. Administrator Governance

- Manage institutions and issuers.
- Approve or suspend pending institutions and issuers.
- Review document risk scores.
- Inspect audit logs.
- Manage credential governance workflows.

### 8. DigiLocker / NAD Integration Module

- Consent-first integration workflow.
- OAuth 2.0 / PKCE-ready architecture.
- Demo Mode when credentials are not configured.
- Pending Authorization, Connected, and Connection Error states.

Live government integration requires authorized client credentials. Demo Mode does not represent official government verification.

### 9. Live Test Report

The application includes a test interface at `/tests` for automated checks covering cryptographic operations, database access, API endpoints, PDF handling, QR functionality, blockchain, and DigiLocker workflows.

---

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, TypeScript, Vite |
| Styling | Tailwind CSS v4 |
| UI and Animation | Lucide React, Motion |
| 3D Graphics | Three.js |
| Backend | Node.js, Express.js |
| Real-time Communication | WebSockets (`ws`) |
| AI Integration | Google Gemini API (`@google/genai`) |
| Database | PostgreSQL |
| Database ORM | Drizzle ORM |
| Blockchain | Solidity, Hardhat, Ethers.js |
| Cryptography | SHA-256, Ed25519 |
| PDF Processing | pdf-lib, pdfjs-dist |
| QR Code | qrcode, jsqr, ZXing |
| File Upload | Multer |
| Hosting | Render (deployment configuration) |

---

## 🏗️ System Architecture

TrustChain AI follows a full-stack architecture.

```text
             USERS
               |
               v
       REACT + TYPESCRIPT
          FRONTEND
               |
               v
       NODE.JS + EXPRESS
           BACKEND
               |
       +-------+--------+
       |       |        |
       v       v        v
   GEMINI   POSTGRES   CRYPTOGRAPHY
     AI      DATABASE    ENGINE
       |       |        |
       +-------+--------+
               |
               v
       BLOCKCHAIN LAYER
       SOLIDITY + ETHERS
               |
               v
       CREDENTIAL PROOFS
```

The application uses WebSockets for real-time communication where required.

---

## 🔄 How It Works

### Credential Issuance

1. An authorized institution or issuer accesses the platform.
2. The issuer enters credential information or uploads a CSV file.
3. The system processes the credential.
4. A cryptographic hash and digital signature are generated.
5. A QR verification URL and downloadable PDF certificate are created.
6. A blockchain proof is recorded through the configured blockchain integration or demo mode.

### Credential Verification

1. A user opens the public verification page.
2. The user enters a credential ID, scans its QR code, or uploads a certificate.
3. The application retrieves the corresponding credential record.
4. Cryptographic checks are performed.
5. The application checks the credential status.
6. The verification result is displayed.

### AI Risk Analysis

1. The document is submitted for risk analysis.
2. The server-side Gemini integration analyzes available PDF metadata.
3. A risk assessment and explanation are generated.
4. A deterministic fallback is available when the AI service is not configured.

---

## 📁 Project Structure

```text
TrustChain-AI/
│
├── contracts/
│   └── TrustChainRegistry.sol
│
├── scripts/
│   └── deploy-contract.ts
│
├── src/
│   ├── db/
│   │   └── schema.ts
│   ├── services/
│   │   └── digilockerService.ts
│   ├── components/
│   ├── pages/
│   └── application source files
│
├── .env.example
├── .gitignore
├── hardhat.config.cjs
├── index.html
├── package.json
├── package-lock.json
├── server.ts
├── tsconfig.json
└── vite.config.ts
```

---

## ⚙️ Installation and Setup

### Prerequisites

Install the following:

- Node.js
- npm
- Git
- PostgreSQL database
- VS Code (recommended)

### 1. Clone the Repository

```bash
git clone https://github.com/Padmavati2611/TrustChain-AI.git
```

### 2. Open the Project

```bash
cd TrustChain-AI
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a `.env` file in the root directory using `.env.example` as the reference.

Add the required configuration values before starting the application.

### 5. Configure the Database

Provide the PostgreSQL connection settings and apply the Drizzle schema:

```bash
npx drizzle-kit push --config=src/db/drizzle.config.ts
```

---

## 🔐 Environment Variables

The project uses environment variables for API credentials, database access, sessions, and optional integrations.

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | Google Gemini AI integration |
| `APP_URL` | Public application URL used for QR verification links |
| `SESSION_SECRET` | Secret used for session-token signing |
| `SQL_HOST` | PostgreSQL host |
| `SQL_USER` | PostgreSQL username |
| `SQL_PASSWORD` | PostgreSQL password |
| `SQL_DATABASE` | Database name |
| `SQL_PORT` | PostgreSQL port |
| `DIGILOCKER_CLIENT_ID` | Optional DigiLocker client ID |
| `DIGILOCKER_CLIENT_SECRET` | Optional DigiLocker client secret |
| `DIGILOCKER_REDIRECT_URI` | Optional DigiLocker redirect URI |
| `BLOCKCHAIN_RPC_URL` | Optional blockchain RPC endpoint |
| `BLOCKCHAIN_CONTRACT_ADDRESS` | Deployed smart-contract address |
| `BLOCKCHAIN_PRIVATE_KEY` | Blockchain deployment or signing key |
| `BLOCKCHAIN_NETWORK_NAME` | Blockchain network name |

**Important:** Never upload your actual `.env` file, API keys, database passwords, session secrets, or private keys to GitHub.

DigiLocker and blockchain settings are optional for their respective demo modes. Configure live credentials only when authorized and available.

---

## ▶️ Running the Application

### Development Mode

```bash
npm run dev
```

The development server runs the Vite frontend, Express backend, and WebSocket service together on port `3000`.

Open:

```text
http://localhost:3000
```

### Production Build

```bash
npm run build
```

### Start the Application

```bash
npm start
```

### TypeScript Check

```bash
npm run lint
```

---

## ⛓️ Blockchain Integration

The project includes a Solidity smart contract:

```text
contracts/TrustChainRegistry.sol
```

Hardhat is used for smart-contract compilation and deployment, while Ethers.js provides blockchain RPC integration.

### Compile the Contract

```bash
npx hardhat compile
```

### Deploy to Sepolia

Configure the blockchain environment variables, then run:

```bash
npx hardhat run scripts/deploy-contract.ts --network sepolia
```

After deployment, configure the deployed contract address in `BLOCKCHAIN_CONTRACT_ADDRESS`.

**Privacy approach:** Credential hashes and issuer wallet authorizations are used for blockchain proof workflows. Raw certificate PDFs and student personally identifiable information are not intended to be stored on-chain.

When live RPC credentials are unavailable, the application provides an explicitly identified Demo Blockchain Mode.

---

## 🏛️ DigiLocker / NAD Integration

TrustChain AI includes a consent-first DigiLocker / NAD integration module.

The integration supports demo and authorization states and is designed for authorized OAuth-based connectivity.

Without valid DigiLocker credentials, the application remains in Demo Mode. Demo Mode must not be interpreted as an official government verification.

---

## 🧪 Testing

The application includes a Live Test Report interface:

```text
/tests
```

It provides automated checks identified as `T-01` through `T-14` for major application workflows, including:

- Cryptographic verification.
- Database connectivity.
- API operations.
- PDF processing.
- QR functionality.
- Blockchain operations.
- DigiLocker integration.

---

## 🔒 Security and Privacy

TrustChain AI uses multiple security-oriented mechanisms:

- SHA-256 credential hashing.
- Ed25519 digital signatures.
- Role-based access control.
- Session-token signing.
- API rate limiting.
- Credential status management.
- Privacy-preserving blockchain proof design.

These mechanisms support credential integrity and controlled access. They do not replace independent security audits or official institutional verification.

---

## 🚀 Deployment

The application can be deployed as a Node.js web service.

For Render, the intended commands are:

**Build Command**

```bash
npm install && npm run build
```

**Start Command**

```bash
npm start
```

Configure the required environment variables in the hosting provider before starting the application.

The public application URL should be configured as `APP_URL` when required for QR verification links.

Database connectivity and any optional external integrations must also be configured for the deployed environment.

---

## 🔮 Future Enhancements

Potential future improvements include:

- Expanded institutional onboarding and verification workflows.
- Additional authorized academic record integrations.
- Enhanced AI-assisted document risk analysis.
- More blockchain network support.
- Improved analytics and audit dashboards.
- Stronger automated testing and monitoring.
- Further accessibility and user experience improvements.

---

## 🎓 Project Information

**Project Name:** TrustChain AI  
**Category:** Web Development / AI / Blockchain  
**Project Type:** Full-Stack Credential Verification Platform  

Built to explore how AI, cryptography, and blockchain-assisted verification can improve trust in academic and research credentials.




---

**TrustChain AI — Making Digital Credentials More Verifiable, Transparent, and Trustworthy.**
