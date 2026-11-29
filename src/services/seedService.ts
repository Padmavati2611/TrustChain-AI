import fs from 'fs';
import path from 'path';
import { db } from '../db/index.ts';
import {
  aiRiskReports,
  auditLogs,
  blockchainTransactions,
  credentialFiles,
  credentials,
  credentialVerifications,
  institutions,
  integrationSettings,
  issuerAuthorizations,
  issuers,
  notifications,
  platformReviews,
  portfolioSettings,
  qrCodes,
  revokedCredentials,
  studentProfiles,
  users,
  verificationLogs,
} from '../db/schema.ts';
import {
  generateIssuerKeyPair,
  hashPassword,
  sha256Buffer,
  signCredentialRecord,
} from './cryptoService.ts';
import { generateCertificatePdf } from './pdfService.ts';
import { generateIssuerWalletAddress, recordBlockchainAction } from './blockchainService.ts';
import { getPublicAppUrl } from './qrService.ts';
import { eq } from 'drizzle-orm';

export const UPLOAD_DIR = path.resolve(process.cwd(), 'storage', 'uploads');

function ensureUploadDir() {
  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }
}

export async function ensurePlatformReviewsSeeded() {
  const existing = await db.select().from(platformReviews).limit(1);
  if (existing.length > 0) return;

  await db.insert(platformReviews).values([
    {
      platformId: 'trustchain',
      platformName: 'TrustChain AI Registry',
      reviewerName: 'Vikram Nair',
      reviewerRole: 'Technical Recruiter',
      rating: 5,
      comment: 'Instant SHA-256 and Ed25519 signature checks make academic degree screening effortless.',
      isSeeded: true,
    },
    {
      platformId: 'trustchain',
      platformName: 'TrustChain AI Registry',
      reviewerName: 'Dr. Meera Iyer',
      reviewerRole: 'University Registrar',
      rating: 5,
      comment: 'Clear revocation status and tamper detection without exposing private student records.',
      isSeeded: true,
    },
    {
      platformId: 'phonepe_upi',
      platformName: 'PhonePe / UPI',
      reviewerName: 'Rohan Sharma',
      reviewerRole: 'Campus Store Admin',
      rating: 5,
      comment: 'Reliably extracts @ybl/@ibl/@axl VPA and payment amount read-only without launching auto-pay.',
      isSeeded: true,
    },
    {
      platformId: 'gpay_upi',
      platformName: 'Google Pay / UPI',
      reviewerName: 'Ananya Deshmukh',
      reviewerRole: 'Club Treasurer',
      rating: 5,
      comment: 'Accurately identifies @okaxis and @okicici handles while keeping payment details read-only.',
      isSeeded: true,
    },
    {
      platformId: 'paytm_upi',
      platformName: 'Paytm / UPI',
      reviewerName: 'Karan Patel',
      reviewerRole: 'Event Coordinator',
      rating: 4,
      comment: 'Quickly decodes paytmqr merchant strings and displays encoded workshop fees.',
      isSeeded: true,
    },
    {
      platformId: 'digilocker',
      platformName: 'DigiLocker',
      reviewerName: 'Sneha Kulkarni',
      reviewerRole: 'Admissions Officer',
      rating: 5,
      comment: 'Recognizes official digilocker.gov.in URIs honestly and avoids false automated verification.',
      isSeeded: true,
    },
    {
      platformId: 'coursera',
      platformName: 'Coursera',
      reviewerName: 'Arjun Menon',
      reviewerRole: 'Hiring Manager',
      rating: 4,
      comment: 'Extracts accomplishment IDs cleanly and opens the official coursera.org link safely on click.',
      isSeeded: true,
    },
    {
      platformId: 'university',
      platformName: 'University Verification Portal',
      reviewerName: 'Prof. Rajesh Verma',
      reviewerRole: 'Academic Auditor',
      rating: 5,
      comment: 'Great detection of .edu and university registrar verification links along with serial IDs.',
      isSeeded: true,
    },
    {
      platformId: 'barcode_serial',
      platformName: 'Barcode / Serial Identifier',
      reviewerName: 'Priya Nair',
      reviewerRole: 'Compliance Analyst',
      rating: 5,
      comment: 'Decodes Code 128, EAN-13, and PDF417 barcodes directly from uploaded PDFs and camera frames.',
      isSeeded: true,
    },
  ]);
}

export async function ensureSeeded(baseUrlOverride?: string): Promise<{ seeded: boolean; message: string }> {
  const existingCreds = await db.select().from(credentials).limit(1);
  if (existingCreds.length > 0) {
    await ensurePlatformReviewsSeeded();
    return { seeded: false, message: 'Database already populated.' };
  }
  await resetAndSeedDemoEnvironment(baseUrlOverride);
  await ensurePlatformReviewsSeeded();
  return { seeded: true, message: 'Demo dataset seeded successfully.' };
}

export async function resetAndSeedDemoEnvironment(baseUrlOverride?: string) {
  ensureUploadDir();
  const baseUrl = baseUrlOverride || getPublicAppUrl();
  const demoPasswordHash = hashPassword('TrustChainDemo#2026');

  // Clear tables in dependency order so reset works cleanly
  await db.delete(aiRiskReports);
  await db.delete(auditLogs);
  await db.delete(notifications);
  await db.delete(issuerAuthorizations);
  await db.delete(revokedCredentials);
  await db.delete(credentialVerifications);
  await db.delete(verificationLogs);
  await db.delete(qrCodes);
  await db.delete(credentialFiles);
  await db.delete(credentials);
  await db.delete(blockchainTransactions);
  await db.delete(portfolioSettings);
  await db.delete(studentProfiles);
  await db.delete(issuers);
  await db.delete(institutions);
  await db.delete(integrationSettings);
  await db.delete(users);

  // 1. Seed Users (5 students, 3 institution/issuer admins, 2 recruiters, 1 platform admin)
  const insertedUsers = await db
    .insert(users)
    .values([
      {
        email: 'aarav.student@trustchain.demo',
        passwordHash: demoPasswordHash,
        fullName: 'Aarav Kulkarni',
        role: 'student',
        organizationName: 'Apex Institute of Technology',
        isDemo: true,
      },
      {
        email: 'ananya.student@trustchain.demo',
        passwordHash: demoPasswordHash,
        fullName: 'Ananya Deshmukh',
        role: 'student',
        organizationName: 'Horizon National University',
        isDemo: true,
      },
      {
        email: 'kabir.student@trustchain.demo',
        passwordHash: demoPasswordHash,
        fullName: 'Kabir Sharma',
        role: 'student',
        organizationName: 'Apex Institute of Technology',
        isDemo: true,
      },
      {
        email: 'meera.student@trustchain.demo',
        passwordHash: demoPasswordHash,
        fullName: 'Meera Iyer',
        role: 'student',
        organizationName: 'Vertex Quantum Research Labs',
        isDemo: true,
      },
      {
        email: 'dev.student@trustchain.demo',
        passwordHash: demoPasswordHash,
        fullName: 'Devansh Patel',
        role: 'student',
        organizationName: 'Horizon National University',
        isDemo: true,
      },
      {
        email: 'registrar@apexinstitute.demo',
        passwordHash: demoPasswordHash,
        fullName: 'Dr. Kavita Krishnan',
        role: 'institution_admin',
        organizationName: 'Apex Institute of Technology',
        isDemo: true,
      },
      {
        email: 'issuer@nebulacloud.demo',
        passwordHash: demoPasswordHash,
        fullName: 'Siddharth Nair',
        role: 'authorized_issuer',
        organizationName: 'Nebula Cloud Systems Pvt Ltd',
        isDemo: true,
      },
      {
        email: 'issuer@stratosai.demo',
        passwordHash: demoPasswordHash,
        fullName: 'Neha Verma',
        role: 'authorized_issuer',
        organizationName: 'Stratos AI Robotics',
        isDemo: true,
      },
      {
        email: 'recruiter@aethertech.demo',
        passwordHash: demoPasswordHash,
        fullName: 'Priya Menon',
        role: 'employer',
        organizationName: 'Aether Tech Hiring',
        isDemo: true,
      },
      {
        email: 'hr@vanguarddata.demo',
        passwordHash: demoPasswordHash,
        fullName: 'Rohan Malhotra',
        role: 'employer',
        organizationName: 'Vanguard Data Corp',
        isDemo: true,
      },
      {
        email: 'admin@trustchain.demo',
        passwordHash: demoPasswordHash,
        fullName: 'Vikram Rao',
        role: 'platform_admin',
        organizationName: 'TrustChain AI Governance',
        isDemo: true,
      },
    ])
    .returning();

  const aarav = insertedUsers[0];
  const ananya = insertedUsers[1];
  const kabir = insertedUsers[2];
  const meera = insertedUsers[3];
  const devansh = insertedUsers[4];
  const apexAdmin = insertedUsers[5];
  const nebulaIssuerUser = insertedUsers[6];
  const stratosIssuerUser = insertedUsers[7];
  const platformAdmin = insertedUsers[10];

  // Student profiles & portfolios
  await db.insert(studentProfiles).values([
    {
      userId: aarav.id,
      studentCode: 'AIT-2026-0412',
      institutionName: 'Apex Institute of Technology',
      graduationYear: 2026,
      careerGoal: 'Machine Learning & Applied AI Engineer',
      bio: 'Final-year Computer Science undergraduate specializing in distributed systems, Python backend engineering, and applied machine learning.',
      skills: ['Python', 'PyTorch', 'TypeScript', 'PostgreSQL', 'Distributed Systems'],
    },
    {
      userId: ananya.id,
      studentCode: 'HNU-2026-1108',
      institutionName: 'Horizon National University',
      graduationYear: 2026,
      careerGoal: 'Cloud Security & Cryptography Researcher',
      bio: 'Security researcher focusing on zero-knowledge credential proofs and cloud infrastructure hardening.',
      skills: ['Cryptography', 'Solidity', 'Go', 'Kubernetes'],
    },
    {
      userId: kabir.id,
      studentCode: 'AIT-2026-0891',
      institutionName: 'Apex Institute of Technology',
      graduationYear: 2026,
      careerGoal: 'Full-Stack Web Architect',
      bio: 'Full-stack engineer building accessible web applications.',
      skills: ['React', 'Node.js', 'PostgreSQL'],
    },
    {
      userId: meera.id,
      studentCode: 'VQR-2025-0044',
      institutionName: 'Vertex Quantum Research Labs',
      graduationYear: 2025,
      careerGoal: 'AI Research Scientist',
      bio: 'Published researcher in neural compression and model quantization.',
      skills: ['ML Research', 'CUDA', 'C++'],
    },
    {
      userId: devansh.id,
      studentCode: 'HNU-2027-0332',
      institutionName: 'Horizon National University',
      graduationYear: 2027,
      careerGoal: 'Data Engineer',
      bio: 'Undergraduate focusing on streaming pipelines and analytics.',
      skills: ['SQL', 'Spark', 'Python'],
    },
  ]);

  await db.insert(portfolioSettings).values([
    {
      userId: aarav.id,
      slug: 'aarav-kulkarni',
      isPublic: true,
      showEmail: false,
      showStudentId: false,
      headline: 'AI / ML Engineering Candidate — Verified Credentials Portfolio (Demo)',
    },
    {
      userId: ananya.id,
      slug: 'ananya-deshmukh',
      isPublic: true,
      showEmail: false,
      showStudentId: false,
      headline: 'Cloud Security & Cryptography Portfolio (Demo)',
    },
  ]);

  // 2. Seed 3 Demo Institutions + 3 Demo Internship Companies (1 pending/untrusted for testing)
  const insertedInstitutions = await db
    .insert(institutions)
    .values([
      {
        name: 'Apex Institute of Technology (Demo)',
        officialEmail: 'registrar@apexinstitute.demo',
        institutionType: 'University',
        address: 'Sector 14, Knowledge Corridor, Bengaluru',
        website: 'https://apexinstitute.demo.example',
        registrationDetails: 'DEMO-REG-UNI-2021-01',
        contactPerson: 'Dr. Kavita Krishnan',
        authorizationStatus: 'approved',
        isDemo: true,
      },
      {
        name: 'Horizon National University (Demo)',
        officialEmail: 'academics@horizonuniv.demo',
        institutionType: 'University',
        address: 'Innovation Park, Hyderabad',
        website: 'https://horizonuniv.demo.example',
        registrationDetails: 'DEMO-REG-UNI-2019-08',
        contactPerson: 'Prof. Arjun Menon',
        authorizationStatus: 'approved',
        isDemo: true,
      },
      {
        name: 'Vertex Quantum Research Labs (Demo)',
        officialEmail: 'research@vertexlabs.demo',
        institutionType: 'Research Institute',
        address: 'Research Avenue, Pune',
        website: 'https://vertexlabs.demo.example',
        registrationDetails: 'DEMO-REG-RES-2023-14',
        contactPerson: 'Dr. Sonal Kulkarni',
        authorizationStatus: 'approved',
        isDemo: true,
      },
      {
        name: 'Nebula Cloud Systems Pvt Ltd (Demo)',
        officialEmail: 'hr@nebulacloud.demo',
        institutionType: 'Company',
        address: 'Tech Tower B, Gurugram',
        website: 'https://nebulacloud.demo.example',
        registrationDetails: 'DEMO-CORP-INT-8821',
        contactPerson: 'Siddharth Nair',
        authorizationStatus: 'approved',
        isDemo: true,
      },
      {
        name: 'Stratos AI Robotics (Demo)',
        officialEmail: 'talent@stratosai.demo',
        institutionType: 'Company',
        address: 'Robotics Cluster, Chennai',
        website: 'https://stratosai.demo.example',
        registrationDetails: 'DEMO-CORP-INT-9104',
        contactPerson: 'Neha Verma',
        authorizationStatus: 'approved',
        isDemo: true,
      },
      {
        name: 'Unverified SkillWorks Academy (Demo)',
        officialEmail: 'info@skillworks.demo',
        institutionType: 'Training Provider',
        address: 'Pending Verification Address',
        website: 'https://skillworks.demo.example',
        registrationDetails: 'UNVERIFIED-PENDING-001',
        contactPerson: 'Pending Contact',
        authorizationStatus: 'pending',
        isDemo: true,
      },
    ])
    .returning();

  // 3. Seed Issuers with real Ed25519 keypairs + EVM wallet addresses
  const issuerConfigs = [
    {
      userId: apexAdmin.id,
      institutionId: insertedInstitutions[0].id,
      issuerCode: 'ISS-APEX-01',
      issuerName: 'Apex Institute of Technology (Demo)',
      issuerEmail: 'registrar@apexinstitute.demo',
      issuerType: 'Institution',
      authorizationStatus: 'approved',
    },
    {
      userId: apexAdmin.id,
      institutionId: insertedInstitutions[1].id,
      issuerCode: 'ISS-HORIZON-02',
      issuerName: 'Horizon National University (Demo)',
      issuerEmail: 'academics@horizonuniv.demo',
      issuerType: 'Institution',
      authorizationStatus: 'approved',
    },
    {
      userId: apexAdmin.id,
      institutionId: insertedInstitutions[2].id,
      issuerCode: 'ISS-VERTEX-03',
      issuerName: 'Vertex Quantum Research Labs (Demo)',
      issuerEmail: 'research@vertexlabs.demo',
      issuerType: 'Research Lab',
      authorizationStatus: 'approved',
    },
    {
      userId: nebulaIssuerUser.id,
      institutionId: insertedInstitutions[3].id,
      issuerCode: 'ISS-NEBULA-04',
      issuerName: 'Nebula Cloud Systems Pvt Ltd (Demo)',
      issuerEmail: 'issuer@nebulacloud.demo',
      issuerType: 'Company',
      authorizationStatus: 'approved',
    },
    {
      userId: stratosIssuerUser.id,
      institutionId: insertedInstitutions[4].id,
      issuerCode: 'ISS-STRATOS-05',
      issuerName: 'Stratos AI Robotics (Demo)',
      issuerEmail: 'issuer@stratosai.demo',
      issuerType: 'Company',
      authorizationStatus: 'approved',
    },
    {
      userId: null,
      institutionId: insertedInstitutions[5].id,
      issuerCode: 'ISS-UNTRUSTED-06',
      issuerName: 'Unverified SkillWorks Academy (Demo)',
      issuerEmail: 'info@skillworks.demo',
      issuerType: 'Training Provider',
      authorizationStatus: 'pending', // Untrusted until approved!
    },
  ];

  const insertedIssuers = [];
  for (const cfg of issuerConfigs) {
    const keys = generateIssuerKeyPair();
    const walletAddress = generateIssuerWalletAddress(cfg.issuerCode);
    const domain = cfg.issuerEmail.split('@')[1] || 'trustchain.demo';
    const [row] = await db
      .insert(issuers)
      .values({
        ...cfg,
        officialDomain: domain,
        verificationMethod: cfg.authorizationStatus === 'approved' ? 'Ed25519 + Blockchain Registry' : 'Pending Verification',
        walletAddress,
        publicKeyPem: keys.publicKeyPem,
        privateKeyPem: keys.privateKeyPem,
        onChainRegistered: cfg.authorizationStatus === 'approved',
        isDemo: true,
      })
      .returning();
    insertedIssuers.push(row);

    if (cfg.authorizationStatus === 'approved') {
      await recordBlockchainAction({
        actionType: 'REGISTER_ISSUER',
        issuerWallet: walletAddress,
        issuerCode: cfg.issuerCode,
      });
    }
  }

  const issApex = insertedIssuers[0];
  const issHorizon = insertedIssuers[1];
  const issVertex = insertedIssuers[2];
  const issNebula = insertedIssuers[3];
  const issStratos = insertedIssuers[4];
  const issUntrusted = insertedIssuers[5];

  // 4. Seed 12 Realistic Demo Credentials (with real generated PDFs, SHA-256 hashes, Ed25519 signatures, and blockchain proofs)
  const credSpecs = [
    {
      credentialCode: 'TC-10001',
      studentUserId: aarav.id,
      studentName: aarav.fullName,
      studentCode: 'AIT-2026-0412',
      issuer: issNebula,
      title: 'Python Internship Certificate',
      category: 'Internship',
      source: 'Demo Dataset',
      internshipCompany: 'Nebula Cloud Systems Pvt Ltd (Demo)',
      internshipRole: 'Python Backend Intern',
      description: 'Completed 12-week Python microservices and automated testing internship.',
      startDate: '2026-05-01',
      completionDate: '2026-07-25',
      issueDate: '2026-08-01',
      verificationStatus: 'Blockchain Verified',
      revoked: false,
      inPortfolio: true,
      issueOnChain: true,
    },
    {
      credentialCode: 'TC-10002',
      studentUserId: aarav.id,
      studentName: aarav.fullName,
      studentCode: 'AIT-2026-0412',
      issuer: issStratos,
      title: 'Machine Learning Internship Certificate',
      category: 'Internship',
      source: 'Demo Dataset',
      internshipCompany: 'Stratos AI Robotics (Demo)',
      internshipRole: 'Applied ML Research Intern',
      description: 'Trained computer vision inference pipelines and model evaluation suites.',
      startDate: '2026-08-05',
      completionDate: '2026-10-20',
      issueDate: '2026-10-28',
      verificationStatus: 'Blockchain Verified',
      revoked: false,
      inPortfolio: true,
      issueOnChain: true,
    },
    {
      credentialCode: 'TC-10003',
      studentUserId: aarav.id,
      studentName: aarav.fullName,
      studentCode: 'AIT-2026-0412',
      issuer: issNebula,
      title: 'Web Development Internship Certificate',
      category: 'Internship',
      source: 'Demo Dataset',
      internshipCompany: 'Nebula Cloud Systems Pvt Ltd (Demo)',
      internshipRole: 'Full-Stack Web Intern',
      description: 'Built React, TypeScript, and PostgreSQL analytics dashboards.',
      startDate: '2025-12-01',
      completionDate: '2026-02-20',
      issueDate: '2026-03-01',
      verificationStatus: 'Blockchain Verified',
      revoked: false,
      inPortfolio: true,
      issueOnChain: true,
    },
    {
      credentialCode: 'TC-10004',
      studentUserId: aarav.id,
      studentName: aarav.fullName,
      studentCode: 'AIT-2026-0412',
      issuer: issApex,
      title: 'B.Tech Computer Science & Engineering Degree',
      category: 'Academic',
      source: 'Demo Dataset',
      courseOrProgram: 'Bachelor of Technology in Computer Science (Honors in AI)',
      description: 'Conferred upon successful completion of 160 academic credits (CGPA 9.1/10).',
      issueDate: '2026-06-15',
      verificationStatus: 'Blockchain Verified',
      revoked: false,
      inPortfolio: true,
      issueOnChain: true,
    },
    {
      credentialCode: 'TC-10005',
      studentUserId: aarav.id,
      studentName: aarav.fullName,
      studentCode: 'AIT-2026-0412',
      issuer: issVertex,
      title: 'Edge LLM Quantization Research Approval',
      category: 'Research',
      source: 'Demo Dataset',
      researchTitle: '4-Bit Post-Training Quantization for Campus Edge Inference',
      description: 'Peer-reviewed institutional research credential approved by ethics & thesis committee.',
      issueDate: '2026-09-12',
      verificationStatus: 'Blockchain Verified',
      revoked: false,
      inPortfolio: false,
      issueOnChain: true,
    },
    {
      credentialCode: 'TC-10006',
      studentUserId: aarav.id,
      studentName: aarav.fullName,
      studentCode: 'AIT-2026-0412',
      issuer: issNebula,
      title: 'Cloud Security Sandbox Access Credential (Revoked)',
      category: 'Training',
      source: 'Demo Dataset',
      courseOrProgram: 'Temporary Cloud Security Lab Pass',
      description: 'Revoked following program term expiration and credential rotation.',
      issueDate: '2026-01-10',
      verificationStatus: 'Revoked',
      revoked: true,
      inPortfolio: false,
      issueOnChain: true,
    },
    {
      credentialCode: 'TC-10007',
      studentUserId: aarav.id,
      studentName: aarav.fullName,
      studentCode: 'AIT-2026-0412',
      issuer: issStratos,
      title: 'Autonomous Drone Telemetry Workshop (Pending Issuer Confirmation)',
      category: 'Workshop',
      source: 'Student Uploaded',
      internshipCompany: 'Stratos AI Robotics (Demo)',
      description: 'Student-uploaded workshop certificate awaiting official issuer confirmation.',
      issueDate: '2026-11-02',
      verificationStatus: 'Issuer Confirmation Pending',
      revoked: false,
      inPortfolio: false,
      issueOnChain: false,
    },
    {
      credentialCode: 'TC-10008',
      studentUserId: kabir.id,
      studentName: kabir.fullName,
      studentCode: 'AIT-2026-0891',
      issuer: issUntrusted,
      title: 'Full-Stack Bootcamp Certificate (Untrusted Issuer)',
      category: 'Course',
      source: 'Demo Dataset',
      courseOrProgram: 'Rapid Web Bootcamp',
      description: 'Issued by an organization whose TrustChain AI authorization is still pending.',
      issueDate: '2026-07-18',
      verificationStatus: 'Uploaded — Not Verified',
      revoked: false,
      inPortfolio: false,
      issueOnChain: false,
    },
    {
      credentialCode: 'TC-10009',
      studentUserId: ananya.id,
      studentName: ananya.fullName,
      studentCode: 'HNU-2026-1108',
      issuer: issHorizon,
      title: 'Applied Cryptography & Zero-Knowledge Honors',
      category: 'Academic',
      source: 'Demo Dataset',
      courseOrProgram: 'M.Sc. Information Security',
      description: 'Tamper-evident demonstration record — test tampering by uploading the modified PDF.',
      issueDate: '2026-06-20',
      verificationStatus: 'Blockchain Verified',
      revoked: false,
      inPortfolio: true,
      issueOnChain: true,
    },
    {
      credentialCode: 'TC-10010',
      studentUserId: ananya.id,
      studentName: ananya.fullName,
      studentCode: 'HNU-2026-1108',
      issuer: issApex,
      title: 'National Cyber Resilience Hackathon — 1st Place',
      category: 'Hackathon',
      source: 'Demo Dataset',
      projectTitle: 'ZeroTrust Ledger Guard',
      description: 'First place winner out of 140 university teams.',
      issueDate: '2026-10-05',
      verificationStatus: 'Blockchain Verified',
      revoked: false,
      inPortfolio: true,
      issueOnChain: true,
    },
    {
      credentialCode: 'TC-10011',
      studentUserId: meera.id,
      studentName: meera.fullName,
      studentCode: 'VQR-2025-0044',
      issuer: issVertex,
      title: 'Quantum Error Mitigation Fellowship',
      category: 'Research',
      source: 'Demo Dataset',
      researchTitle: 'Noise-Adaptive Variational Circuits',
      description: 'Completed 1-year research fellowship at Vertex Quantum Research Labs.',
      issueDate: '2026-04-11',
      verificationStatus: 'Blockchain Verified',
      revoked: false,
      inPortfolio: true,
      issueOnChain: true,
    },
    {
      credentialCode: 'TC-10012',
      studentUserId: devansh.id,
      studentName: devansh.fullName,
      studentCode: 'HNU-2027-0332',
      issuer: issHorizon,
      title: 'Distributed Data Engineering Capstone Project',
      category: 'Project',
      source: 'Demo Dataset',
      projectTitle: 'Real-Time Academic Transcript Streaming Pipeline',
      description: 'Capstone project awarded distinction grade.',
      issueDate: '2026-11-10',
      verificationStatus: 'Blockchain Verified',
      revoked: false,
      inPortfolio: true,
      issueOnChain: true,
    },
  ];

  for (const spec of credSpecs) {
    const qrUrl = `${baseUrl}/verify/${spec.credentialCode}`;
    const pdfBuffer = await generateCertificatePdf({
      credentialCode: spec.credentialCode,
      studentName: spec.studentName,
      studentCode: spec.studentCode,
      title: spec.title,
      category: spec.category,
      issuerName: spec.issuer.issuerName,
      courseOrProgram: spec.courseOrProgram,
      internshipCompany: spec.internshipCompany,
      internshipRole: spec.internshipRole,
      issueDate: spec.issueDate,
      description: spec.description,
      qrUrl,
      isDemo: true,
    });

    const certHash = sha256Buffer(pdfBuffer);
    const fileName = `${spec.credentialCode}.pdf`;
    const storagePath = path.join(UPLOAD_DIR, fileName);
    fs.writeFileSync(storagePath, pdfBuffer);

    const signature =
      spec.issueOnChain || spec.issuer.authorizationStatus === 'approved'
        ? signCredentialRecord(
            {
              credentialCode: spec.credentialCode,
              studentName: spec.studentName,
              title: spec.title,
              issuerCode: spec.issuer.issuerCode,
              issueDate: spec.issueDate,
              certificateHash: certHash,
            },
            spec.issuer.privateKeyPem
          )
        : null;

    let txHash: string | null = null;
    if (spec.issueOnChain) {
      const tx = await recordBlockchainAction({
        actionType: 'ISSUE_CREDENTIAL',
        credentialCode: spec.credentialCode,
        credentialHash: certHash,
        issuerWallet: spec.issuer.walletAddress,
      });
      txHash = tx.txHash;
    }

    const [credRow] = await db
      .insert(credentials)
      .values({
        credentialCode: spec.credentialCode,
        studentUserId: spec.studentUserId,
        studentName: spec.studentName,
        studentCode: spec.studentCode,
        issuerId: spec.issuer.id,
        institutionId: spec.issuer.institutionId,
        issuerName: spec.issuer.issuerName,
        title: spec.title,
        category: spec.category,
        source: spec.source,
        courseOrProgram: spec.courseOrProgram || null,
        internshipCompany: spec.internshipCompany || null,
        internshipRole: spec.internshipRole || null,
        projectTitle: spec.projectTitle || null,
        researchTitle: spec.researchTitle || null,
        description: spec.description,
        startDate: spec.startDate || null,
        completionDate: spec.completionDate || null,
        issueDate: spec.issueDate,
        certificateHash: certHash,
        signature,
        verificationStatus: spec.verificationStatus,
        blockchainTxHash: txHash,
        qrUrl,
        revoked: spec.revoked,
        inPortfolio: spec.inPortfolio,
        isDemo: true,
      })
      .returning();

    await db.insert(credentialFiles).values({
      credentialId: credRow.id,
      fileName,
      mimeType: 'application/pdf',
      fileSize: pdfBuffer.length,
      sha256Hash: certHash,
      storagePath,
      pdfMetadata: {
        creator: 'TrustChain AI Issuance Engine',
        producer: 'TrustChain AI Cryptographic PDFSigner',
        creationDate: '2026-10-15T10:00:00Z',
        modificationDate: '2026-10-15T10:00:00Z',
      },
    });

    await db.insert(qrCodes).values({
      credentialId: credRow.id,
      credentialCode: spec.credentialCode,
      qrUrl,
      payload: JSON.stringify({ credentialCode: spec.credentialCode, url: qrUrl, issuer: spec.issuer.issuerCode }),
    });

    if (spec.revoked) {
      const revokeTx = await recordBlockchainAction({
        actionType: 'REVOKE_CREDENTIAL',
        credentialCode: spec.credentialCode,
        credentialHash: certHash,
        issuerWallet: spec.issuer.walletAddress,
      });

      await db.insert(revokedCredentials).values({
        credentialId: credRow.id,
        credentialCode: spec.credentialCode,
        revokedByUserId: spec.issuer.userId,
        reason: 'Sandbox term ended & credential rotated per institutional policy (Demo)',
        revocationTxHash: revokeTx.txHash,
      });
    }
  }

  // Seed sample AI Risk Screening Reports
  await db.insert(aiRiskReports).values([
    {
      credentialCode: 'TC-10001',
      fileName: 'TC-10001.pdf',
      riskScore: 6,
      riskCategory: 'Low Risk',
      explanation: 'Document metadata and issuer signature match TrustChain AI issuance headers.',
      flaggedIndicators: [],
      recommendation: 'Proceed with standard cryptographic and issuer verification.',
      engineUsed: 'Rule-Based Fallback (Gemini API unavailable or skipped)',
    },
    {
      credentialCode: 'TC-10008',
      fileName: 'TC-10008.pdf',
      riskScore: 48,
      riskCategory: 'Review Recommended',
      explanation: 'Issuing organization is currently pending authorization in the TrustChain registry.',
      flaggedIndicators: ['Issuing organization does not match an approved issuer in the TrustChain registry.'],
      recommendation: 'Hold credential as unverified until issuer authorization is approved.',
      engineUsed: 'Rule-Based Fallback (Gemini API unavailable or skipped)',
    },
  ]);

  // Seed initial verifications, AI risk reports, notifications, audit logs, and DigiLocker settings
  await db.insert(credentialVerifications).values([
    {
      credentialCode: 'TC-10001',
      verifierLabel: 'Aether Tech Hiring (Recruiter Demo)',
      method: 'QR_SCAN',
      resultStatus: 'VALID',
      hashMatched: true,
      signatureValid: true,
      blockchainVerified: true,
      issuerAuthorized: true,
      revokedCheck: true,
      aiExplanation: 'Python Internship Certificate passed all cryptographic and blockchain checks.',
    },
    {
      credentialCode: 'TC-10002',
      verifierLabel: 'Vanguard Data Corp (Recruiter Demo)',
      method: 'ID_LOOKUP',
      resultStatus: 'VALID',
      hashMatched: true,
      signatureValid: true,
      blockchainVerified: true,
      issuerAuthorized: true,
      revokedCheck: true,
      aiExplanation: 'Machine Learning Internship Certificate verified cleanly.',
    },
    {
      credentialCode: 'TC-10006',
      verifierLabel: 'Public Verifier',
      method: 'QR_SCAN',
      resultStatus: 'REVOKED',
      hashMatched: true,
      signatureValid: true,
      blockchainVerified: true,
      issuerAuthorized: true,
      revokedCheck: false,
      aiExplanation: 'Credential was revoked by issuer.',
    },
  ]);

  await db.insert(notifications).values([
    {
      userId: aarav.id,
      targetRole: 'student',
      type: 'credential_issued',
      title: 'Credential Issued: Machine Learning Internship Certificate',
      message: 'Stratos AI Robotics (Demo) issued TC-10002 with a blockchain proof.',
      credentialCode: 'TC-10002',
    },
    {
      userId: aarav.id,
      targetRole: 'student',
      type: 'credential_verified',
      title: 'Credential Verified by Recruiter',
      message: 'Aether Tech Hiring verified TC-10001 via QR code scan.',
      credentialCode: 'TC-10001',
    },
    {
      userId: aarav.id,
      targetRole: 'student',
      type: 'credential_revoked',
      title: 'Credential Revoked: TC-10006',
      message: 'Nebula Cloud Systems Pvt Ltd revoked TC-10006.',
      credentialCode: 'TC-10006',
    },
    {
      userId: platformAdmin.id,
      targetRole: 'platform_admin',
      type: 'issuer_pending',
      title: 'New Issuer Approval Request',
      message: 'Unverified SkillWorks Academy (Demo) is awaiting TrustChain AI authorization review.',
    },
  ]);

  await db.insert(auditLogs).values([
    {
      actorUserId: platformAdmin.id,
      actorEmail: platformAdmin.email,
      action: 'DEMO_ENVIRONMENT_INITIALIZED',
      targetType: 'system',
      targetId: 'demo-seed',
      details: 'Seeded 3 demo institutions, 3 demo companies, 5 students, 2 recruiters, and 12 demo credentials.',
    },
  ]);

  await db.insert(integrationSettings).values({
    provider: 'digilocker_nad',
    status: 'Demo Mode',
    isConfigured: false,
    isConnected: false,
    consentGranted: false,
    logs: [
      {
        timestamp: new Date().toISOString(),
        event: 'DigiLocker / NAD integration initialized in Demo Mode (official credentials not configured).',
        status: 'Demo Mode',
      },
    ],
  });

  // Update demo credential count log
  await db.insert(verificationLogs).values({
    credentialCode: 'TC-10001',
    action: 'DEMO_SEED',
    status: 'VALID',
    details: 'Initial demo dataset ready for QR & PDF tampering verification.',
  });
}

export async function getCredentialFileBuffer(credentialId: number): Promise<{ buffer: Buffer; fileName: string } | null> {
  const files = await db
    .select()
    .from(credentialFiles)
    .where(eq(credentialFiles.credentialId, credentialId))
    .limit(1);

  if (files.length === 0) return null;
  const f = files[0];
  const resolved = path.resolve(f.storagePath);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep) && resolved !== UPLOAD_DIR) {
    return null;
  }
  if (!fs.existsSync(resolved)) return null;
  return { buffer: fs.readFileSync(resolved), fileName: f.fileName };
}
