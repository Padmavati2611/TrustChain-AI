import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import QRCode from 'qrcode';

export interface CertificatePdfInput {
  credentialCode: string;
  studentName: string;
  studentCode?: string | null;
  title: string;
  category: string;
  issuerName: string;
  courseOrProgram?: string | null;
  internshipCompany?: string | null;
  internshipRole?: string | null;
  issueDate: string;
  description?: string | null;
  qrUrl: string;
  isDemo?: boolean;
  tamperedText?: string;
}

export async function generateCertificatePdf(input: CertificatePdfInput): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([842, 595]); // A4 Landscape
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);

  // Set verifiable PDF metadata
  pdfDoc.setTitle(`${input.title} - ${input.credentialCode}`);
  pdfDoc.setAuthor(input.issuerName);
  pdfDoc.setSubject(`TrustChain AI Verifiable ${input.category} Credential`);
  pdfDoc.setCreator(input.tamperedText ? 'Adobe Photoshop PDF Export (Edited)' : 'TrustChain AI Issuance Engine');
  pdfDoc.setProducer(input.tamperedText ? 'Modified PDF Writer v1.0' : 'TrustChain AI Cryptographic PDFSigner');
  pdfDoc.setCreationDate(new Date('2026-10-15T10:00:00Z'));
  pdfDoc.setModificationDate(input.tamperedText ? new Date('2026-11-28T23:45:00Z') : new Date('2026-10-15T10:00:00Z'));

  // Midnight Navy background border
  page.drawRectangle({
    x: 20,
    y: 20,
    width: 802,
    height: 555,
    borderColor: rgb(0.02, 0.71, 0.83),
    borderWidth: 2,
    color: rgb(0.03, 0.05, 0.09),
  });

  page.drawRectangle({
    x: 32,
    y: 32,
    width: 778,
    height: 531,
    borderColor: rgb(0.18, 0.25, 0.38),
    borderWidth: 1,
  });

  // Header
  page.drawText('TRUSTCHAIN AI VERIFIABLE CREDENTIAL', {
    x: 60,
    y: 515,
    size: 11,
    font: fontBold,
    color: rgb(0.02, 0.71, 0.83),
  });

  if (input.isDemo) {
    page.drawText('DEMO DATA — NOT AN OFFICIAL GOVERNMENT VERIFICATION', {
      x: 420,
      y: 515,
      size: 9,
      font: fontBold,
      color: rgb(0.96, 0.62, 0.04),
    });
  }

  page.drawText(input.title, {
    x: 60,
    y: 455,
    size: 26,
    font: fontBold,
    color: rgb(0.97, 0.98, 0.99),
  });

  page.drawText(`Category: ${input.category}`, {
    x: 60,
    y: 422,
    size: 12,
    font: fontRegular,
    color: rgb(0.58, 0.64, 0.72),
  });

  page.drawText('Awarded To', {
    x: 60,
    y: 375,
    size: 11,
    font: fontRegular,
    color: rgb(0.58, 0.64, 0.72),
  });

  const displayName = input.tamperedText ? `${input.studentName} (${input.tamperedText})` : input.studentName;
  page.drawText(displayName, {
    x: 60,
    y: 342,
    size: 24,
    font: fontBold,
    color: rgb(1, 1, 1),
  });

  const detailLine =
    input.internshipCompany && input.internshipRole
      ? `${input.internshipRole} at ${input.internshipCompany}`
      : input.courseOrProgram || input.description || 'Completed with verified academic & cryptographic integrity.';

  page.drawText(detailLine.slice(0, 88), {
    x: 60,
    y: 300,
    size: 12,
    font: fontRegular,
    color: rgb(0.8, 0.84, 0.9),
  });

  page.drawText(`Issued By: ${input.issuerName}`, {
    x: 60,
    y: 230,
    size: 13,
    font: fontBold,
    color: rgb(0.9, 0.94, 0.98),
  });

  page.drawText(`Issue Date: ${input.issueDate}`, {
    x: 60,
    y: 205,
    size: 11,
    font: fontRegular,
    color: rgb(0.65, 0.72, 0.8),
  });

  page.drawText(`Credential ID: ${input.credentialCode}`, {
    x: 60,
    y: 180,
    size: 11,
    font: fontMono,
    color: rgb(0.02, 0.71, 0.83),
  });

  if (input.studentCode) {
    page.drawText(`Student Ref: ${input.studentCode}`, {
      x: 60,
      y: 158,
      size: 10,
      font: fontMono,
      color: rgb(0.58, 0.64, 0.72),
    });
  }

  // Embed live QR code pointing to verification URL
  const qrBuffer = await QRCode.toBuffer(input.qrUrl, {
    type: 'png',
    width: 140,
    margin: 1,
    color: { dark: '#070B14', light: '#FFFFFF' },
  });
  const qrImage = await pdfDoc.embedPng(qrBuffer);
  page.drawRectangle({
    x: 632,
    y: 122,
    width: 148,
    height: 148,
    color: rgb(1, 1, 1),
  });
  page.drawImage(qrImage, {
    x: 636,
    y: 126,
    width: 140,
    height: 140,
  });

  page.drawText('Scan to Verify Authenticity', {
    x: 636,
    y: 105,
    size: 9,
    font: fontRegular,
    color: rgb(0.65, 0.72, 0.8),
  });

  page.drawText(`Verification URL: ${input.qrUrl}`, {
    x: 60,
    y: 58,
    size: 9,
    font: fontMono,
    color: rgb(0.5, 0.58, 0.68),
  });

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}

export interface ExtractedPdfMetadata {
  isPdf: boolean;
  pageCount: number | null;
  title: string | null;
  author: string | null;
  subject: string | null;
  creator: string | null;
  producer: string | null;
  creationDate: string | null;
  modificationDate: string | null;
  fileSizeBytes: number;
  extractionNotes: string[];
}

export async function extractPdfMetadata(buffer: Buffer, mimeType: string): Promise<ExtractedPdfMetadata> {
  const notes: string[] = [];
  const isPdfHeader = buffer.subarray(0, 5).toString('ascii') === '%PDF-';

  if (!isPdfHeader && mimeType !== 'application/pdf') {
    notes.push('Non-PDF file format uploaded; PDF metadata inspection not applicable.');
    return {
      isPdf: false,
      pageCount: null,
      title: null,
      author: null,
      subject: null,
      creator: null,
      producer: null,
      creationDate: null,
      modificationDate: null,
      fileSizeBytes: buffer.length,
      extractionNotes: notes,
    };
  }

  try {
    const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
    const creationDate = pdfDoc.getCreationDate();
    const modificationDate = pdfDoc.getModificationDate();

    return {
      isPdf: true,
      pageCount: pdfDoc.getPageCount(),
      title: pdfDoc.getTitle() || null,
      author: pdfDoc.getAuthor() || null,
      subject: pdfDoc.getSubject() || null,
      creator: pdfDoc.getCreator() || null,
      producer: pdfDoc.getProducer() || null,
      creationDate: creationDate ? creationDate.toISOString() : null,
      modificationDate: modificationDate ? modificationDate.toISOString() : null,
      fileSizeBytes: buffer.length,
      extractionNotes: notes,
    };
  } catch {
    notes.push('PDF header detected but internal cross-reference structure could not be parsed cleanly.');
    return {
      isPdf: true,
      pageCount: null,
      title: null,
      author: null,
      subject: null,
      creator: null,
      producer: null,
      creationDate: null,
      modificationDate: null,
      fileSizeBytes: buffer.length,
      extractionNotes: notes,
    };
  }
}

export interface VerificationReportPdfInput {
  credentialCode: string;
  status: string;
  studentName: string;
  title: string;
  issuerName: string;
  sourcePlatform: string;
  issueDate: string;
  verifiedAt: string;
  verificationMethod: string;
  issuerAuthorized: boolean;
  hashMatched: boolean | null;
  signatureValid: boolean;
  blockchainVerified: boolean;
  notRevoked: boolean;
  certificateHash: string;
  txHash?: string | null;
  network?: string | null;
  aiExplanation: string;
  riskSummary?: string | null;
}

export async function generateVerificationReportPdf(input: VerificationReportPdfInput): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595, 842]); // A4 Portrait
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);

  pdfDoc.setTitle(`TrustChain Verification Report - ${input.credentialCode}`);
  pdfDoc.setAuthor('TrustChain AI Verification Engine');
  pdfDoc.setCreator('TrustChain AI Report Generator');

  page.drawRectangle({
    x: 24,
    y: 24,
    width: 547,
    height: 794,
    borderColor: rgb(0.02, 0.71, 0.83),
    borderWidth: 1.5,
    color: rgb(0.98, 0.99, 1),
  });

  page.drawRectangle({
    x: 24,
    y: 745,
    width: 547,
    height: 73,
    color: rgb(0.04, 0.07, 0.14),
  });

  page.drawText('TRUSTCHAIN AI — CREDENTIAL VERIFICATION REPORT', {
    x: 42,
    y: 785,
    size: 13,
    font: fontBold,
    color: rgb(0.02, 0.71, 0.83),
  });

  page.drawText(`Credential ID: ${input.credentialCode}  |  Generated: ${new Date(input.verifiedAt).toUTCString()}`, {
    x: 42,
    y: 763,
    size: 9,
    font: fontMono,
    color: rgb(0.75, 0.82, 0.9),
  });

  const isPass = input.status === 'VALID';
  const statusColor = isPass ? rgb(0.05, 0.55, 0.35) : rgb(0.8, 0.2, 0.25);

  page.drawText(`VERIFICATION VERDICT: ${input.status}`, {
    x: 42,
    y: 710,
    size: 15,
    font: fontBold,
    color: statusColor,
  });

  const rows: Array<[string, string]> = [
    ['Candidate Name', input.studentName || 'N/A'],
    ['Credential Title', input.title || 'N/A'],
    ['Issuing Institution', input.issuerName || 'N/A'],
    ['Credential ID', input.credentialCode],
    ['Source Platform', input.sourcePlatform],
    ['Issue Date', input.issueDate || 'N/A'],
    ['Verification Timestamp', input.verifiedAt],
    ['Verification Method', input.verificationMethod],
    ['Issuer Authorization', input.issuerAuthorized ? 'Authorized & Active' : 'Not Authorized'],
    [
      'Document Integrity (SHA-256)',
      input.hashMatched === null ? 'Not uploaded (ID/QR check)' : input.hashMatched ? 'Matched Original' : 'MISMATCH — TAMPERED',
    ],
    ['Ed25519 Digital Signature', input.signatureValid ? 'Valid Signature' : 'Not Validated'],
    ['Blockchain Proof', input.blockchainVerified ? `Verified (${input.network || 'Ledger'})` : 'Not Anchored'],
    ['Revocation Check', input.notRevoked ? 'Not Revoked (Active)' : 'REVOKED'],
  ];

  let y = 675;
  for (const [label, val] of rows) {
    page.drawText(`${label}:`, {
      x: 42,
      y,
      size: 9.5,
      font: fontBold,
      color: rgb(0.2, 0.25, 0.35),
    });
    page.drawText(String(val).slice(0, 62), {
      x: 215,
      y,
      size: 9.5,
      font: fontRegular,
      color: rgb(0.08, 0.1, 0.16),
    });
    y -= 24;
  }

  y -= 8;
  page.drawText('Registered SHA-256 Fingerprint:', {
    x: 42,
    y,
    size: 9,
    font: fontBold,
    color: rgb(0.2, 0.25, 0.35),
  });
  y -= 14;
  page.drawText(input.certificateHash || 'N/A', {
    x: 42,
    y,
    size: 8,
    font: fontMono,
    color: rgb(0.15, 0.2, 0.3),
  });

  if (input.txHash) {
    y -= 22;
    page.drawText('Blockchain Transaction Hash:', {
      x: 42,
      y,
      size: 9,
      font: fontBold,
      color: rgb(0.2, 0.25, 0.35),
    });
    y -= 14;
    page.drawText(input.txHash, {
      x: 42,
      y,
      size: 8,
      font: fontMono,
      color: rgb(0.15, 0.2, 0.3),
    });
  }

  y -= 28;
  page.drawText('Verification Summary & Risk Notes:', {
    x: 42,
    y,
    size: 9.5,
    font: fontBold,
    color: rgb(0.2, 0.25, 0.35),
  });
  y -= 16;

  const summaryLines = (input.aiExplanation + (input.riskSummary ? ` | Risk: ${input.riskSummary}` : '')).match(/.{1,82}/g) || [];
  for (const line of summaryLines.slice(0, 6)) {
    page.drawText(line, {
      x: 42,
      y,
      size: 9,
      font: fontRegular,
      color: rgb(0.15, 0.18, 0.25),
    });
    y -= 14;
  }

  page.drawText('Generated by TrustChain AI Cryptographic Verification Engine. AI screening supports review and never overrides cryptography.', {
    x: 42,
    y: 42,
    size: 7.5,
    font: fontRegular,
    color: rgb(0.4, 0.45, 0.55),
  });

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}

