import { GoogleGenAI, Type } from '@google/genai';
import type { ExtractedPdfMetadata } from './pdfService.ts';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim().length < 10) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface RiskAnalysisResult {
  riskScore: number;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  riskCategory: 'Low Risk' | 'Review Recommended' | 'High Risk';
  explanation: string;
  flaggedIndicators: string[];
  recommendation: string;
  engineUsed: string;
}

export interface RiskAnalysisContext {
  fileName: string;
  hashMatched?: boolean;
  certificateIdMissing?: boolean;
  unrecognizedIssuer?: boolean;
  unknownDomain?: boolean;
  duplicateId?: boolean;
  qrMismatch?: boolean;
  dateInconsistent?: boolean;
  nameMismatch?: boolean;
}

function ruleBasedRiskAnalysis(
  meta: ExtractedPdfMetadata,
  context: RiskAnalysisContext
): RiskAnalysisResult {
  let score = 6;
  const flags: string[] = [];

  if (!meta.isPdf) {
    score += 18;
    flags.push('Uploaded file is an image or non-PDF document; embedded PDF provenance metadata unavailable.');
  } else {
    if (!meta.creator && !meta.producer) {
      score += 22;
      flags.push('Missing PDF Creator and Producer metadata fields.');
    }
    const editingTools = ['photoshop', 'illustrator', 'canva', 'ilovepdf', 'gimp', 'modified', 'figma'];
    const combinedTools = `${meta.creator || ''} ${meta.producer || ''}`.toLowerCase();
    if (editingTools.some((t) => combinedTools.includes(t))) {
      score += 36;
      flags.push(`Image or post-export editing software detected in PDF metadata (${meta.producer || meta.creator}).`);
    }
    if (meta.creationDate && meta.modificationDate) {
      const created = new Date(meta.creationDate).getTime();
      const modified = new Date(meta.modificationDate).getTime();
      if (modified - created > 1000 * 60 * 60) {
        score += 24;
        flags.push('PDF modification timestamp significantly trails the original creation timestamp.');
      }
    }
    if (!meta.creationDate) {
      score += 10;
      flags.push('PDF creation timestamp is absent.');
    }
  }

  if (context.certificateIdMissing) {
    score += 15;
    flags.push('No verifiable Certificate ID found inside document text or QR payload.');
  }
  if (context.unrecognizedIssuer) {
    score += 18;
    flags.push('Issuing organization does not match an authorized issuer in the TrustChain registry.');
  }
  if (context.unknownDomain) {
    score += 14;
    flags.push('Verification URL references an unrecognized or unverified external domain.');
  }
  if (context.duplicateId) {
    score += 25;
    flags.push('Credential ID conflicts with an existing record holding a different file hash.');
  }
  if (context.qrMismatch) {
    score += 32;
    flags.push('Embedded QR payload does not match the credential ID or candidate details.');
  }
  if (context.dateInconsistent) {
    score += 20;
    flags.push('Inconsistent issue or expiration dates detected.');
  }
  if (context.nameMismatch) {
    score += 28;
    flags.push('Extracted candidate name differs from the registered credential holder.');
  }

  if (context.hashMatched === false) {
    score = Math.max(score, 85);
    flags.push('Cryptographic SHA-256 hash mismatch against the registered issuer fingerprint.');
  }

  score = Math.min(100, Math.max(0, score));
  const riskLevel: RiskAnalysisResult['riskLevel'] =
    score <= 30 ? 'LOW' : score <= 60 ? 'MEDIUM' : 'HIGH';
  const riskCategory: RiskAnalysisResult['riskCategory'] =
    score <= 30 ? 'Low Risk' : score <= 60 ? 'Review Recommended' : 'High Risk';

  const explanation =
    flags.length === 0
      ? 'Document metadata and extracted identifiers appear consistent with standard institutional issuance. Note: AI screening supports review and never replaces cryptographic verification.'
      : `Risk screening flagged ${flags.length} indicator(s) requiring review. AI screening never independently verifies authenticity or rejects a candidate.`;

  const recommendation =
    riskCategory === 'Low Risk'
      ? 'Proceed with standard cryptographic and issuer verification.'
      : riskCategory === 'Review Recommended'
      ? 'Recommend manual verification with the issuing institution or cryptographic hash check.'
      : 'High-risk indicators detected. Treat as unverified unless confirmed directly by the authorized issuer.';

  return {
    riskScore: score,
    riskLevel,
    riskCategory,
    explanation,
    flaggedIndicators: flags,
    recommendation,
    engineUsed: 'Rule-Based Fallback (Gemini API unavailable or skipped)',
  };
}

export async function analyzeDocumentMetadata(
  meta: ExtractedPdfMetadata,
  context: RiskAnalysisContext
): Promise<RiskAnalysisResult> {
  const baseline = ruleBasedRiskAnalysis(meta, context);
  const ai = getGeminiClient();
  if (!ai) {
    return baseline;
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Analyze this uploaded credential document's technical metadata and anomaly flags for risk screening.
Remember: AI NEVER independently marks a certificate authentic or rejects a candidate, and NEVER overrides a SHA-256 hash mismatch.
Context: ${JSON.stringify(context)}
PDF Metadata: ${JSON.stringify(meta)}
Baseline rule score: ${baseline.riskScore}
Baseline flags: ${JSON.stringify(baseline.flaggedIndicators)}`,
      config: {
        systemInstruction:
          'You are TrustChain AI Risk Intelligence, a cybersecurity document analyst. Be concise, objective, and never claim metadata alone proves fraud.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            riskScore: { type: Type.INTEGER },
            riskCategory: { type: Type.STRING },
            explanation: { type: Type.STRING },
            flaggedIndicators: { type: Type.ARRAY, items: { type: Type.STRING } },
            recommendation: { type: Type.STRING },
          },
          required: ['riskScore', 'riskCategory', 'explanation', 'flaggedIndicators', 'recommendation'],
        },
      },
    });

    const parsed = JSON.parse((response.text || '{}').trim());
    let finalScore = Number(parsed.riskScore ?? baseline.riskScore);
    if (context.hashMatched === false) {
      finalScore = Math.max(finalScore, 85);
    }
    finalScore = Math.min(100, Math.max(0, Math.round(finalScore)));
    const riskLevel: RiskAnalysisResult['riskLevel'] =
      finalScore <= 30 ? 'LOW' : finalScore <= 60 ? 'MEDIUM' : 'HIGH';
    const category: RiskAnalysisResult['riskCategory'] =
      finalScore <= 30 ? 'Low Risk' : finalScore <= 60 ? 'Review Recommended' : 'High Risk';

    return {
      riskScore: finalScore,
      riskLevel,
      riskCategory: category,
      explanation: parsed.explanation || baseline.explanation,
      flaggedIndicators: Array.isArray(parsed.flaggedIndicators)
        ? parsed.flaggedIndicators
        : baseline.flaggedIndicators,
      recommendation: parsed.recommendation || baseline.recommendation,
      engineUsed: 'TrustChain AI (gemini-4-hydrogen)',
    };
  } catch (err) {
    console.warn('Gemini metadata analysis fallback triggered:', err);
    return baseline;
  }
}

export async function explainVerificationResult(params: {
  resultStatus: 'VALID' | 'TAMPERED' | 'REVOKED' | 'NOT_FOUND' | 'UNTRUSTED_ISSUER' | 'PENDING_VERIFICATION';
  title?: string;
  issuerName?: string;
  source?: string;
  hashMatched: boolean;
  signatureValid: boolean;
  issuerAuthorized: boolean;
  blockchainVerified: boolean;
  revoked: boolean;
}): Promise<{ explanation: string; engineUsed: string }> {
  // Deterministic cryptographic truth first — AI never overrides failed cryptographic checks
  const deterministicMap: Record<typeof params.resultStatus, string> = {
    VALID:
      'Verification successful. The credential fingerprint matches the issued record, the issuer digital signature is valid, the issuer is authorized, the blockchain proof exists, and the credential is not revoked.',
    TAMPERED:
      'The uploaded document does not match the original issued credential. The calculated SHA-256 fingerprint differs from the registered cryptographic fingerprint.',
    REVOKED:
      'This credential was previously issued but has been formally revoked by the issuing authority or platform administrator.',
    NOT_FOUND:
      'No matching credential record exists in the TrustChain AI registry for the provided identifier or document hash.',
    UNTRUSTED_ISSUER:
      'The issuer associated with this credential is not currently authorized in the TrustChain AI registry.',
    PENDING_VERIFICATION:
      'This certificate was uploaded by a student and awaits official confirmation from the issuing organization before it can be marked verified.',
  };

  const fallbackText = deterministicMap[params.resultStatus];
  const ai = getGeminiClient();
  if (!ai) {
    return { explanation: fallbackText, engineUsed: 'Rule-Based Cryptographic Explainer' };
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Write a clear 2-sentence plain-English explanation of this verification outcome.
Status MUST remain strictly ${params.resultStatus}. Do NOT contradict the cryptographic checks.
Checks: ${JSON.stringify(params)}`,
      config: {
        systemInstruction:
          'You explain cryptographic credential verification results clearly and concisely for HR recruiters and students.',
      },
    });
    return {
      explanation: response.text?.trim() || fallbackText,
      engineUsed: 'TrustChain AI (gemini-4-hydrogen)',
    };
  } catch {
    return { explanation: fallbackText, engineUsed: 'Rule-Based Cryptographic Explainer' };
  }
}

export async function generateStudentRecommendations(params: {
  studentName: string;
  careerGoal: string;
  credentials: Array<{
    title: string;
    category: string;
    verificationStatus: string;
    inPortfolio: boolean;
    expiryDate: string | null;
  }>;
}): Promise<{
  recommendations: Array<{ priority: 'high' | 'medium' | 'low'; title: string; action: string; category: string }>;
  engineUsed: string;
}> {
  const recs: Array<{ priority: 'high' | 'medium' | 'low'; title: string; action: string; category: string }> = [];

  const notInPortfolio = params.credentials.filter(
    (c) => !c.inPortfolio && (c.verificationStatus === 'Blockchain Verified' || c.verificationStatus === 'Issuer Verified')
  );
  if (notInPortfolio.length > 0) {
    recs.push({
      priority: 'high',
      title: `${notInPortfolio.length} verified credential(s) hidden from your public portfolio`,
      action: `Add "${notInPortfolio[0].title}" to your public portfolio so recruiters can verify it via your QR link.`,
      category: 'Portfolio Completeness',
    });
  }

  const pending = params.credentials.filter(
    (c) => c.verificationStatus === 'Issuer Confirmation Pending' || c.verificationStatus === 'Uploaded — Not Verified'
  );
  if (pending.length > 0) {
    recs.push({
      priority: 'high',
      title: `${pending.length} uploaded certificate(s) awaiting issuer confirmation`,
      action: `Send an issuer confirmation reminder for "${pending[0].title}" so it receives cryptographic signing.`,
      category: 'Verification Action',
    });
  }

  const categories = new Set(params.credentials.map((c) => c.category));
  if (!categories.has('Research')) {
    recs.push({
      priority: 'medium',
      title: 'Strengthen profile with a Research or Capstone credential',
      action: 'Publish a faculty-reviewed research paper or capstone project certificate to stand out for technical roles.',
      category: 'Career Alignment',
    });
  }
  if (!categories.has('Internship')) {
    recs.push({
      priority: 'medium',
      title: 'Add verified Internship experience',
      action: 'Upload your completed internship certificate and request company confirmation.',
      category: 'Career Alignment',
    });
  }

  const ai = getGeminiClient();
  if (!ai) {
    return { recommendations: recs, engineUsed: 'Rule-Based Recommendation Engine' };
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Suggest 3 actionable credential recommendations for student ${params.studentName} aiming for "${params.careerGoal || 'Software & AI Engineering'}".
Existing credentials: ${JSON.stringify(params.credentials)}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              priority: { type: Type.STRING },
              title: { type: Type.STRING },
              action: { type: Type.STRING },
              category: { type: Type.STRING },
            },
            required: ['priority', 'title', 'action', 'category'],
          },
        },
      },
    });
    const parsed = JSON.parse((response.text || '[]').trim());
    if (Array.isArray(parsed) && parsed.length > 0) {
      return {
        recommendations: parsed.slice(0, 4),
        engineUsed: 'TrustChain AI (gemini-4-hydrogen)',
      };
    }
  } catch {
    // Fallback cleanly
  }

  return { recommendations: recs, engineUsed: 'Rule-Based Recommendation Engine' };
}

export async function generateRecruiterSummary(params: {
  candidateName: string;
  credentials: Array<{
    credentialCode: string;
    title: string;
    category: string;
    issuerName: string;
    source: string;
    verificationStatus: string;
    revoked: boolean;
  }>;
}): Promise<{
  summary: string;
  verifiedCount: number;
  unverifiedCount: number;
  revokedCount: number;
  engineUsed: string;
}> {
  const verifiedCount = params.credentials.filter(
    (c) => !c.revoked && (c.verificationStatus === 'Blockchain Verified' || c.verificationStatus === 'Cryptographically Verified' || c.verificationStatus === 'Issuer Verified')
  ).length;
  const revokedCount = params.credentials.filter((c) => c.revoked).length;
  const unverifiedCount = params.credentials.length - verifiedCount - revokedCount;

  const fallbackSummary = `${params.candidateName} presents ${params.credentials.length} total credential(s): ${verifiedCount} cryptographically/blockchain verified, ${unverifiedCount} pending or unverified, and ${revokedCount} revoked. Human recruiter review is always recommended for unverified or revoked items.`;

  const ai = getGeminiClient();
  if (!ai) {
    return {
      summary: fallbackSummary,
      verifiedCount,
      unverifiedCount,
      revokedCount,
      engineUsed: 'Rule-Based Recruiter Assistant',
    };
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Summarize candidate ${params.candidateName}'s credential verification profile objectively in 2-3 sentences. Never recommend automatic rejection; highlight verified vs unverified/revoked records accurately.
Credentials: ${JSON.stringify(params.credentials)}`,
    });
    return {
      summary: response.text?.trim() || fallbackSummary,
      verifiedCount,
      unverifiedCount,
      revokedCount,
      engineUsed: 'TrustChain AI (gemini-4-hydrogen)',
    };
  } catch {
    return {
      summary: fallbackSummary,
      verifiedCount,
      unverifiedCount,
      revokedCount,
      engineUsed: 'Rule-Based Recruiter Assistant',
    };
  }
}

export interface AssistantMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AssistantScanContext {
  sourceView: 'qr-scanner' | 'document-upload';
  rawPayload?: string | null;
  codeFormat?: string | null;
  platformName?: string | null;
  platformDescription?: string | null;
  category?: string | null;
  verificationStatus?: string | null;
  certificateId?: string | null;
  domain?: string | null;
  averageRating?: number | null;
  reviewCount?: number | null;
  extractedFields?: Record<string, unknown> | null;
}

export async function runSideAiAssistant(params: {
  messages: AssistantMessage[];
  context?: AssistantScanContext;
}): Promise<{ reply: string; model: string }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim().length < 10) {
    throw new Error(
      'Gemini API key is not configured. Please add a valid GEMINI_API_KEY in Settings > Secrets to use the AI Assistant.'
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const history = (params.messages || [])
    .slice(-12)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
    .join('\n\n');

  const systemInstruction = `You are the TrustChain AI Side Assistant embedded alongside the Universal QR/Barcode Scanner and Certificate Analyzer.
Your job:
1. Explain scanned QR codes, 1D/2D barcodes, UPI payment payloads, certificate links, and uploaded documents clearly in plain text (avoid heavy markdown clutter).
2. Summarize the identified platform, its description, trust model, and community reviews when asked.
3. Enforce strict accuracy and cybersecurity rules:
   - Never claim a generic UPI QR belongs exclusively to PhonePe unless its VPA/payload indicates it.
   - Never advise auto-paying or claim a payment QR is a verified certificate.
   - Never claim an external certificate link (Coursera, Udemy, DigiLocker, University) is cryptographically VERIFIED unless verified against an official registry/API.
   - Give practical next steps to verify authenticity safely.`;

  const prompt = `Active Workspace Context:
${JSON.stringify(params.context || {}, null, 2)}

Conversation:
${history}

Respond concisely and helpfully to the user's latest message.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction,
    },
  });

  const reply = response.text?.trim();
  if (!reply) {
    throw new Error('The AI model returned an empty response. Please try again.');
  }

  return {
    reply,
    model: 'gemini-4-hydrogen',
  };
}

