import { GoogleGenAI, Type } from '@google/genai';
import { sha256Buffer } from './cryptoService.ts';
import { extractPdfMetadata, type ExtractedPdfMetadata } from './pdfService.ts';
import { identifyPlatformAndRoute, type NormalizedPlatformResult } from './platformAdapters.ts';
import { analyzeDocumentMetadata, type RiskAnalysisResult } from './aiService.ts';
import { db } from '../db/index.ts';
import { credentials, issuers } from '../db/schema.ts';
import { eq } from 'drizzle-orm';

export interface AnalyzedDocumentResult {
  fileName: string;
  fileType: string;
  fileSizeBytes: number;
  sha256Fingerprint: string;
  ocrEngine: string;
  extractedText: string;
  fields: {
    certificateTitle: string | null;
    candidateName: string | null;
    issuingOrganization: string | null;
    certificateId: string | null;
    issueDate: string | null;
    expirationDate: string | null;
    certificateUrl: string | null;
    sourcePlatform: string;
    verificationStatus: string;
  };
  qrDetection: {
    qrCodeDetected: boolean;
    qrPayload: string | null;
    barcodeDetected: boolean;
    barcodeValue: string | null;
    barcodeFormat: string | null;
  };
  pdfMetadata: ExtractedPdfMetadata;
  platformAdapter: NormalizedPlatformResult;
  documentIntegrity: {
    matchedRegisteredRecord: boolean;
    hashMatchesRegistered: boolean | null;
    registeredCredentialCode: string | null;
    duplicateIdConflict: boolean;
    suspiciousMetadataCount: number;
  };
  aiRiskReport: RiskAnalysisResult;
}

function extractPrintableTextFromPdfBuffer(buffer: Buffer): string {
  const latin = buffer.toString('latin1');
  const matches: string[] = [];
  // Extract text strings inside PDF parentheses (...) from uncompressed content streams
  const parenRegex = /\(([^()\\]{3,160})\)/g;
  let m: RegExpExecArray | null;
  while ((m = parenRegex.exec(latin)) !== null && matches.length < 150) {
    const cleaned = m[1].replace(/[^\x20-\x7E]/g, ' ').trim();
    if (cleaned.length >= 3 && !/^[0-9.\s]+$/.test(cleaned)) {
      matches.push(cleaned);
    }
  }
  return matches.join('\n');
}

function parseFieldsHeuristically(text: string, fileName: string, meta: ExtractedPdfMetadata) {
  const combined = `${text}\n${meta.title || ''}\n${meta.author || ''}\n${fileName}`;

  const tcMatch = combined.match(/\bTC-[A-Z0-9-]{3,20}\b/i);
  const urlMatch = combined.match(/https?:\/\/[^\s)>"']+/i);
  const dateMatches = combined.match(/\b(20\d{2}[-/]\d{2}[-/]\d{2})\b/g) || [];

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 2);

  let certificateTitle = meta.title ? meta.title.replace(/\s*-\s*TC-[A-Z0-9-]+$/i, '').trim() : null;
  let candidateName: string | null = null;
  let issuingOrganization: string | null = meta.author || null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^Awarded To$/i.test(line) && lines[i + 1]) {
      candidateName = lines[i + 1].replace(/\(MODIFIED.*\)$/i, '').trim();
    }
    if (/^Issued By:\s*/i.test(line)) {
      issuingOrganization = line.replace(/^Issued By:\s*/i, '').trim();
    }
    if (/^Credential ID:\s*/i.test(line) && !tcMatch) {
      // handled below
    }
    if (!certificateTitle && /(Certificate|Degree|Fellowship|Approval|Internship|Hackathon|Diploma)/i.test(line) && line.length < 110) {
      certificateTitle = line;
    }
  }

  if (!certificateTitle) {
    certificateTitle = fileName.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ');
  }

  return {
    certificateTitle,
    candidateName,
    issuingOrganization,
    certificateId: tcMatch ? tcMatch[0].toUpperCase() : null,
    issueDate: dateMatches[0] || null,
    expirationDate: dateMatches[1] || null,
    certificateUrl: urlMatch ? urlMatch[0] : null,
  };
}

async function runGeminiOcrExtraction(buffer: Buffer, mimeType: string, existingText: string) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim().length < 10) {
    return null;
  }
  const supported = ['application/pdf', 'image/png', 'image/jpeg'].includes(mimeType);
  if (!supported || buffer.length > 6 * 1024 * 1024) return null;

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        {
          inlineData: {
            mimeType,
            data: buffer.toString('base64'),
          },
        },
        {
          text: `Perform OCR and extract structured certificate fields from this uploaded document. Extract only what is visibly written; return null for missing fields. Existing extracted text hint: ${existingText.slice(0, 1200)}`,
        },
      ],
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            extractedText: { type: Type.STRING },
            certificateTitle: { type: Type.STRING, nullable: true },
            candidateName: { type: Type.STRING, nullable: true },
            issuingOrganization: { type: Type.STRING, nullable: true },
            certificateId: { type: Type.STRING, nullable: true },
            issueDate: { type: Type.STRING, nullable: true },
            expirationDate: { type: Type.STRING, nullable: true },
            certificateUrl: { type: Type.STRING, nullable: true },
          },
          required: ['extractedText'],
        },
      },
    });
    return JSON.parse((response.text || '{}').trim());
  } catch (err) {
    console.warn('Gemini OCR extraction fallback:', err);
    return null;
  }
}

export async function analyzeUploadedCertificateBuffer(params: {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  clientExtractedText?: string;
  clientDetectedQr?: string;
  barcodeDetected?: boolean;
  barcodeValue?: string;
  barcodeFormat?: string;
}): Promise<AnalyzedDocumentResult> {
  const sha256Fingerprint = sha256Buffer(params.buffer);
  const pdfMeta = await extractPdfMetadata(params.buffer, params.mimeType);
  const serverPdfText = pdfMeta.isPdf ? extractPrintableTextFromPdfBuffer(params.buffer) : '';
  const combinedRawText = [params.clientExtractedText, serverPdfText].filter(Boolean).join('\n').trim();

  let ocrEngine = pdfMeta.isPdf ? 'PDF Stream + Metadata Parser' : 'Image Metadata Parser';
  let finalText = combinedRawText;
  const heuristic = parseFieldsHeuristically(combinedRawText, params.fileName, pdfMeta);

  // Use Gemini multimodal OCR when available (especially valuable for scanned JPG/PNG images)
  const geminiOcr = await runGeminiOcrExtraction(params.buffer, params.mimeType, combinedRawText);
  if (geminiOcr) {
    ocrEngine = 'TrustChain AI Multimodal OCR (gemini-4-hydrogen)';
    if (geminiOcr.extractedText) finalText = geminiOcr.extractedText;
  }

  const qrPayload = params.clientDetectedQr?.trim() || null;
  const certUrl = geminiOcr?.certificateUrl || heuristic.certificateUrl || (qrPayload && /^https?:\/\//i.test(qrPayload) ? qrPayload : null);
  const extractedId = geminiOcr?.certificateId || heuristic.certificateId || (qrPayload?.match(/\bTC-[A-Z0-9-]+\b/i)?.[0]?.toUpperCase() ?? null);
  const title = geminiOcr?.certificateTitle || heuristic.certificateTitle;
  const candidateName = geminiOcr?.candidateName || heuristic.candidateName;
  const issuingOrganization = geminiOcr?.issuingOrganization || heuristic.issuingOrganization;
  const issueDate = geminiOcr?.issueDate || heuristic.issueDate;
  const expirationDate = geminiOcr?.expirationDate || heuristic.expirationDate;

  const platformAdapter = identifyPlatformAndRoute({
    qrContent: qrPayload || undefined,
    url: certUrl || undefined,
    credentialCode: extractedId || undefined,
    issuerName: issuingOrganization || undefined,
    text: finalText.slice(0, 1000),
  });

  // Check TrustChain registry for hash or credential ID match
  const hashMatches = await db.select().from(credentials).where(eq(credentials.certificateHash, sha256Fingerprint)).limit(1);
  const codeMatches = extractedId
    ? await db.select().from(credentials).where(eq(credentials.credentialCode, extractedId)).limit(1)
    : [];

  const matchedRecord = hashMatches[0] || codeMatches[0] || null;
  const hashMatchesRegistered = matchedRecord ? matchedRecord.certificateHash === sha256Fingerprint : null;
  const duplicateIdConflict = Boolean(codeMatches[0] && codeMatches[0].certificateHash !== sha256Fingerprint);

  // Check if issuer exists & is authorized
  let unrecognizedIssuer = false;
  if (issuingOrganization) {
    const issRows = await db.select().from(issuers).where(eq(issuers.issuerName, issuingOrganization)).limit(1);
    if (issRows.length === 0 && !matchedRecord) {
      unrecognizedIssuer = true;
    }
  } else {
    unrecognizedIssuer = !matchedRecord;
  }

  let dateInconsistent = false;
  if (issueDate && expirationDate) {
    const iTime = new Date(issueDate).getTime();
    const eTime = new Date(expirationDate).getTime();
    if (!Number.isNaN(iTime) && !Number.isNaN(eTime) && eTime < iTime) {
      dateInconsistent = true;
    }
  }

  const qrMismatch = Boolean(
    qrPayload &&
      extractedId &&
      qrPayload.includes('TC-') &&
      !qrPayload.toUpperCase().includes(extractedId.toUpperCase())
  );

  const nameMismatch = Boolean(
    matchedRecord &&
      candidateName &&
      !matchedRecord.studentName.toLowerCase().includes(candidateName.toLowerCase().split(' ')[0])
  );

  const aiRiskReport = await analyzeDocumentMetadata(pdfMeta, {
    fileName: params.fileName,
    hashMatched: hashMatchesRegistered ?? undefined,
    certificateIdMissing: !extractedId && !qrPayload,
    unrecognizedIssuer,
    unknownDomain: platformAdapter.availabilityStatus === 'UNRECOGNIZED',
    duplicateId: duplicateIdConflict,
    qrMismatch,
    dateInconsistent,
    nameMismatch,
  });

  // Never auto-declare uploaded certificates authentic!
  const verificationStatus = matchedRecord
    ? hashMatchesRegistered
      ? matchedRecord.revoked
        ? 'REVOKED'
        : matchedRecord.verificationStatus
      : 'TAMPERED — HASH MISMATCH'
    : 'PENDING VERIFICATION';

  return {
    fileName: params.fileName,
    fileType: params.mimeType,
    fileSizeBytes: params.buffer.length,
    sha256Fingerprint,
    ocrEngine,
    extractedText: finalText.slice(0, 4000) || 'No machine-readable text stream detected in uploaded file.',
    fields: {
      certificateTitle: title,
      candidateName,
      issuingOrganization,
      certificateId: extractedId,
      issueDate,
      expirationDate,
      certificateUrl: certUrl,
      sourcePlatform: platformAdapter.platformName,
      verificationStatus,
    },
    qrDetection: {
      qrCodeDetected: Boolean(qrPayload),
      qrPayload,
      barcodeDetected: Boolean(params.barcodeDetected || params.barcodeValue),
      barcodeValue: params.barcodeValue?.trim() || null,
      barcodeFormat: params.barcodeFormat?.trim() || null,
    },
    pdfMetadata: pdfMeta,
    platformAdapter,
    documentIntegrity: {
      matchedRegisteredRecord: Boolean(matchedRecord),
      hashMatchesRegistered,
      registeredCredentialCode: matchedRecord?.credentialCode || null,
      duplicateIdConflict,
      suspiciousMetadataCount: aiRiskReport.flaggedIndicators.length,
    },
    aiRiskReport,
  };
}
