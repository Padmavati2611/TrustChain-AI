import { db } from '../db/index.ts';
import {
  aiRiskReports,
  blockchainTransactions,
  credentialFiles,
  credentials,
  credentialVerifications,
  issuers,
  notifications,
  revokedCredentials,
  verificationLogs,
} from '../db/schema.ts';
import { eq, desc } from 'drizzle-orm';
import { sha256Buffer, verifyCredentialSignature } from './cryptoService.ts';
import { extractPdfMetadata } from './pdfService.ts';
import { analyzeDocumentMetadata, explainVerificationResult } from './aiService.ts';
import { broadcastRealtimeEvent } from './realtimeService.ts';
import { identifyPlatformAndRoute, type NormalizedPlatformResult } from './platformAdapters.ts';

export type VerificationOutcomeStatus =
  | 'VALID'
  | 'TAMPERED'
  | 'REVOKED'
  | 'NOT_FOUND'
  | 'UNTRUSTED_ISSUER'
  | 'PENDING_VERIFICATION';

export interface VerificationResponse {
  status: VerificationOutcomeStatus;
  verifiedAt: string;
  isDemo: boolean;
  demoBanner: string | null;
  credential: {
    credentialCode: string;
    title: string;
    category: string;
    studentName: string; // Permitted public display name only (never exposes email/private PII)
    issuerName: string;
    source: string;
    issueDate: string;
    expiryDate: string | null;
    verificationStatus: string;
    qrUrl: string;
    certificateHash: string;
    signaturePreview: string | null;
  } | null;
  checks: {
    recordExists: boolean;
    hashMatched: boolean | null; // null if lookup by ID/QR only without file upload
    signatureValid: boolean;
    issuerAuthorized: boolean;
    blockchainVerified: boolean;
    notRevoked: boolean;
    notExpired: boolean;
  };
  blockchain: {
    txHash: string | null;
    network: string;
    contractAddress: string;
    blockNumber: number | null;
    issuerWallet: string | null;
    isDemo: boolean;
  } | null;
  revocation: {
    revoked: boolean;
    reason: string | null;
    revokedAt: string | null;
    revocationTxHash: string | null;
  };
  aiExplanation: string;
  aiEngineUsed: string;
  platformAdapter: NormalizedPlatformResult;
  aiRiskReport: {
    riskScore: number;
    riskLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
    riskCategory: string;
    explanation: string;
    flaggedIndicators: string[];
    recommendation: string;
    engineUsed: string;
  } | null;
}

export async function verifyCredential(params: {
  credentialCode?: string;
  rawInput?: string;
  uploadedBuffer?: Buffer;
  uploadedFileName?: string;
  uploadedMimeType?: string;
  method: 'QR_SCAN' | 'ID_LOOKUP' | 'LINK_PASTE' | 'FILE_UPLOAD';
  verifierUserId?: number;
  verifierLabel?: string;
}): Promise<VerificationResponse> {
  const verifiedAt = new Date().toISOString();
  const normalizedCode = params.credentialCode?.trim().toUpperCase();

  let uploadedHash: string | null = null;
  if (params.uploadedBuffer) {
    uploadedHash = sha256Buffer(params.uploadedBuffer);
  }

  // Locate credential either by code or by uploaded file SHA-256 hash
  let credRows = normalizedCode
    ? await db.select().from(credentials).where(eq(credentials.credentialCode, normalizedCode)).limit(1)
    : [];

  if (credRows.length === 0 && uploadedHash && !normalizedCode) {
    credRows = await db
      .select()
      .from(credentials)
      .where(eq(credentials.certificateHash, uploadedHash))
      .limit(1);
  }

  // 1. NOT FOUND
  if (credRows.length === 0) {
    let aiRiskReport = null;
    if (params.uploadedBuffer && params.uploadedFileName) {
      const meta = await extractPdfMetadata(
        params.uploadedBuffer,
        params.uploadedMimeType || 'application/pdf'
      );
      aiRiskReport = await analyzeDocumentMetadata(meta, {
        fileName: params.uploadedFileName,
        hashMatched: false,
      });
      await db.insert(aiRiskReports).values({
        credentialCode: normalizedCode || null,
        fileName: params.uploadedFileName,
        riskScore: aiRiskReport.riskScore,
        riskCategory: aiRiskReport.riskCategory,
        explanation: aiRiskReport.explanation,
        flaggedIndicators: aiRiskReport.flaggedIndicators,
        recommendation: aiRiskReport.recommendation,
        engineUsed: aiRiskReport.engineUsed,
        metadataSnapshot: meta as unknown as Record<string, unknown>,
      });
    }

    const platformAdapter = identifyPlatformAndRoute({
      qrContent: params.rawInput || params.credentialCode,
      credentialCode: normalizedCode,
      text: params.uploadedFileName,
    });

    const explained = await explainVerificationResult({
      resultStatus: 'NOT_FOUND',
      hashMatched: false,
      signatureValid: false,
      issuerAuthorized: false,
      blockchainVerified: false,
      revoked: false,
    });

    await db.insert(verificationLogs).values({
      credentialCode: normalizedCode || 'UNKNOWN',
      action: params.method,
      status: 'NOT_FOUND',
      details: uploadedHash
        ? `No matching credential for hash ${uploadedHash.slice(0, 16)}...`
        : `Credential ID ${normalizedCode || 'N/A'} not found (${platformAdapter.platformName})`,
    });

    return {
      status: 'NOT_FOUND',
      verifiedAt,
      isDemo: false,
      demoBanner: null,
      credential: null,
      checks: {
        recordExists: false,
        hashMatched: uploadedHash ? false : null,
        signatureValid: false,
        issuerAuthorized: false,
        blockchainVerified: false,
        notRevoked: false,
        notExpired: false,
      },
      blockchain: null,
      revocation: { revoked: false, reason: null, revokedAt: null, revocationTxHash: null },
      aiExplanation:
        platformAdapter.adapterName !== 'TrustChainAdapter'
          ? platformAdapter.explanation
          : explained.explanation,
      aiEngineUsed: explained.engineUsed,
      platformAdapter,
      aiRiskReport,
    };
  }

  const cred = credRows[0];

  // Fetch issuer, blockchain tx, revocation record, and stored file hash
  const issuerRows = cred.issuerId
    ? await db.select().from(issuers).where(eq(issuers.id, cred.issuerId)).limit(1)
    : [];
  const issuer = issuerRows[0] || null;

  const txRows = await db
    .select()
    .from(blockchainTransactions)
    .where(eq(blockchainTransactions.credentialCode, cred.credentialCode))
    .orderBy(desc(blockchainTransactions.id));

  const issueTx = txRows.find((t) => t.actionType === 'ISSUE_CREDENTIAL') || null;
  const revRows = await db
    .select()
    .from(revokedCredentials)
    .where(eq(revokedCredentials.credentialId, cred.id))
    .limit(1);
  const rev = revRows[0] || null;

  // 2. Cryptographic checks
  const hashMatched = uploadedHash ? uploadedHash === cred.certificateHash : null;
  const signatureValid =
    Boolean(cred.signature && issuer) &&
    verifyCredentialSignature(
      {
        credentialCode: cred.credentialCode,
        studentName: cred.studentName,
        title: cred.title,
        issuerCode: issuer!.issuerCode,
        issueDate: cred.issueDate,
        certificateHash: cred.certificateHash,
      },
      cred.signature!,
      issuer!.publicKeyPem
    );

  const issuerAuthorized = Boolean(issuer && issuer.authorizationStatus === 'approved');
  const blockchainVerified = Boolean(issueTx && cred.blockchainTxHash);
  const isRevoked = cred.revoked || Boolean(rev);
  const isExpired = cred.expiryDate ? new Date(cred.expiryDate).getTime() < Date.now() : false;
  const isPending =
    cred.verificationStatus === 'Issuer Confirmation Pending' ||
    cred.verificationStatus === 'Uploaded — Not Verified';

  // Determine canonical verification outcome (strict cryptographic hierarchy)
  let outcome: VerificationOutcomeStatus = 'VALID';
  if (hashMatched === false) {
    outcome = 'TAMPERED';
  } else if (isRevoked) {
    outcome = 'REVOKED';
  } else if (isPending) {
    outcome = 'PENDING_VERIFICATION';
  } else if (!issuerAuthorized) {
    outcome = 'UNTRUSTED_ISSUER';
  } else if (!signatureValid || !blockchainVerified || isExpired) {
    outcome = signatureValid ? 'PENDING_VERIFICATION' : 'TAMPERED';
  } else {
    outcome = 'VALID';
  }

  // Optional AI Metadata Risk Report if a file was uploaded
  let aiRiskReport = null;
  if (params.uploadedBuffer && params.uploadedFileName) {
    const meta = await extractPdfMetadata(
      params.uploadedBuffer,
      params.uploadedMimeType || 'application/pdf'
    );
    aiRiskReport = await analyzeDocumentMetadata(meta, {
      fileName: params.uploadedFileName,
      hashMatched: hashMatched ?? undefined,
    });
    await db.insert(aiRiskReports).values({
      credentialId: cred.id,
      credentialCode: cred.credentialCode,
      fileName: params.uploadedFileName,
      riskScore: aiRiskReport.riskScore,
      riskCategory: aiRiskReport.riskCategory,
      explanation: aiRiskReport.explanation,
      flaggedIndicators: aiRiskReport.flaggedIndicators,
      recommendation: aiRiskReport.recommendation,
      engineUsed: aiRiskReport.engineUsed,
      metadataSnapshot: meta as unknown as Record<string, unknown>,
    });
  }

  const explained = await explainVerificationResult({
    resultStatus: outcome,
    title: cred.title,
    issuerName: cred.issuerName,
    source: cred.source,
    hashMatched: hashMatched ?? true,
    signatureValid,
    issuerAuthorized,
    blockchainVerified,
    revoked: isRevoked,
  });

  const platformAdapter = identifyPlatformAndRoute({
    credentialCode: cred.credentialCode,
    url: cred.qrUrl,
    issuerName: cred.issuerName,
    text: cred.title,
  });

  // Record audit & verification telemetry
  await db.insert(credentialVerifications).values({
    credentialId: cred.id,
    credentialCode: cred.credentialCode,
    verifierUserId: params.verifierUserId || null,
    verifierLabel: params.verifierLabel || 'Public Verifier',
    method: params.method,
    sourcePlatform: platformAdapter.platformName,
    resultStatus: outcome,
    hashMatched: hashMatched ?? true,
    signatureValid,
    blockchainVerified,
    issuerAuthorized,
    revokedCheck: !isRevoked,
    aiExplanation: explained.explanation,
  });

  await db.insert(verificationLogs).values({
    credentialCode: cred.credentialCode,
    action: params.method,
    status: outcome,
    details:
      outcome === 'TAMPERED'
        ? `Uploaded hash ${uploadedHash?.slice(0, 16)}... mismatches stored ${cred.certificateHash.slice(0, 16)}...`
        : `Verified via ${params.method} -> ${outcome}`,
  });

  if (cred.studentUserId) {
    await db.insert(notifications).values({
      userId: cred.studentUserId,
      targetRole: 'student',
      type: outcome === 'VALID' ? 'credential_verified' : 'verification_failed',
      title: `Verification Check (${outcome}): ${cred.credentialCode}`,
      message: `${cred.title} was checked via ${params.method} with result ${outcome}.`,
      credentialCode: cred.credentialCode,
    });
  }

  broadcastRealtimeEvent('credential:verified', {
    credentialCode: cred.credentialCode,
    status: outcome,
    method: params.method,
    verifiedAt,
  });

  return {
    status: outcome,
    verifiedAt,
    isDemo: cred.isDemo,
    demoBanner: cred.isDemo ? 'DEMO DATA — NOT AN OFFICIAL GOVERNMENT VERIFICATION' : null,
    credential: {
      credentialCode: cred.credentialCode,
      title: cred.title,
      category: cred.category,
      studentName: cred.studentName,
      issuerName: cred.issuerName,
      source: cred.source,
      issueDate: cred.issueDate,
      expiryDate: cred.expiryDate,
      verificationStatus: cred.verificationStatus,
      qrUrl: cred.qrUrl,
      certificateHash: cred.certificateHash,
      signaturePreview: cred.signature ? `${cred.signature.slice(0, 24)}...` : null,
    },
    checks: {
      recordExists: true,
      hashMatched,
      signatureValid,
      issuerAuthorized,
      blockchainVerified,
      notRevoked: !isRevoked,
      notExpired: !isExpired,
    },
    blockchain: issueTx
      ? {
          txHash: issueTx.txHash,
          network: issueTx.network,
          contractAddress: issueTx.contractAddress,
          blockNumber: issueTx.blockNumber,
          issuerWallet: issueTx.issuerWallet,
          isDemo: issueTx.isDemo,
        }
      : null,
    revocation: {
      revoked: isRevoked,
      reason: rev?.reason || null,
      revokedAt: rev?.revokedAt ? rev.revokedAt.toISOString() : null,
      revocationTxHash: rev?.revocationTxHash || null,
    },
    aiExplanation: explained.explanation,
    aiEngineUsed: explained.engineUsed,
    platformAdapter,
    aiRiskReport,
  };
}
