import React, { useState } from 'react';
import {
  FileUp,
  ShieldCheck,
  QrCode,
  FileText,
  Cpu,
  CheckCircle2,
  AlertTriangle,
  Barcode,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { extractClientDocumentSignals, type ClientDocumentSignals } from '../lib/documentClient.ts';
import { identifyPlatform } from '../lib/qrRecognitionEngine.ts';
import { RiskScoreGauge } from '../components/Charts.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { PlatformOverviewAndReviews } from '../components/PlatformOverviewAndReviews.tsx';
import { AiSideAssistant } from '../components/AiSideAssistant.tsx';

interface UploadCertificatePageProps {
  onNavigate: (path: string) => void;
}

interface AnalyzedDocumentPayload {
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
  pdfMetadata: {
    creator: string | null;
    producer: string | null;
    author: string | null;
    title: string | null;
    pageCount: number | null;
  };
  platformAdapter: {
    adapterName: string;
    platformName: string;
    explanation: string;
  };
  documentIntegrity: {
    matchedRegisteredRecord: boolean;
    hashMatchesRegistered: boolean | null;
    registeredCredentialCode: string | null;
    duplicateIdConflict: boolean;
    suspiciousMetadataCount: number;
  };
  aiRiskReport: {
    riskScore: number;
    riskLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
    riskCategory: string;
    explanation: string;
    flaggedIndicators: string[];
    recommendation: string;
    engineUsed: string;
  };
}

export const UploadCertificatePage: React.FC<UploadCertificatePageProps> = ({ onNavigate }) => {
  const { user, apiFetch } = useAuth();
  const { notify } = useToast();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [clientSignals, setClientSignals] = useState<ClientDocumentSignals | null>(null);
  const [analysis, setAnalysis] = useState<AnalyzedDocumentPayload | null>(null);
  const [platformReviewStats, setPlatformReviewStats] = useState<{
    averageRating: number | null;
    totalReviews: number;
    description: string;
  }>({ averageRating: null, totalReviews: 0, description: '' });

  // Editable review form state populated from OCR/extraction
  const [title, setTitle] = useState('');
  const [candidateName, setCandidateName] = useState('');
  const [issuingOrganization, setIssuingOrganization] = useState('');
  const [certificateId, setCertificateId] = useState('');
  const [issueDate, setIssueDate] = useState('');
  const [category, setCategory] = useState('Internship');

  const processFile = async (file: File) => {
    setSelectedFile(file);
    setAnalysis(null);
    setAnalyzing(true);
    try {
      const signals = await extractClientDocumentSignals(file);
      setClientSignals(signals);

      const fd = new FormData();
      fd.append('file', file);
      if (signals.extractedText) fd.append('extractedText', signals.extractedText);
      if (signals.detectedQr) fd.append('detectedQr', signals.detectedQr);
      fd.append('barcodeDetected', String(signals.barcodeDetected));
      if (signals.barcodeValue) fd.append('barcodeValue', signals.barcodeValue);
      if (signals.barcodeFormat) fd.append('barcodeFormat', signals.barcodeFormat);

      const res = await fetch('/api/documents/analyze', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Document analysis failed');

      const doc: AnalyzedDocumentPayload = data.analysis;
      setAnalysis(doc);
      setTitle(doc.fields.certificateTitle || '');
      setCandidateName(doc.fields.candidateName || user?.fullName || '');
      setIssuingOrganization(doc.fields.issuingOrganization || '');
      setCertificateId(doc.fields.certificateId || '');
      setIssueDate(doc.fields.issueDate || '');
      notify('Document analyzed, scanned for QR/barcodes, and fingerprinted (SHA-256).', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to analyze document', 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSubmitPending = async () => {
    if (!selectedFile) return;
    if (!user) {
      notify('Please sign in to save certificates to your portfolio.', 'error');
      onNavigate('/login');
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('file', selectedFile);
      fd.append('title', title || selectedFile.name);
      fd.append('issuerName', issuingOrganization || 'External Organization');
      fd.append('category', category);
      if (issueDate) fd.append('issueDate', issueDate);
      if (clientSignals?.extractedText) fd.append('extractedText', clientSignals.extractedText);
      if (clientSignals?.detectedQr) fd.append('detectedQr', clientSignals.detectedQr);

      const res = await apiFetch('/api/credentials/upload', { method: 'POST', body: fd });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Submission failed');
      notify(d.message || 'Submitted as PENDING VERIFICATION.', 'info');
      onNavigate('/dashboard/my-credentials');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Upload submission failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // Determine active platform from QR, Barcode, or Certificate URL for Platform Description & Reviews
  const detectedPlatform = analysis
    ? identifyPlatform(
        analysis.qrDetection.qrPayload ||
          analysis.fields.certificateUrl ||
          analysis.qrDetection.barcodeValue ||
          analysis.fields.certificateId ||
          analysis.fields.issuingOrganization ||
          '',
        {
          codeFormat:
            !analysis.qrDetection.qrPayload && analysis.qrDetection.barcodeFormat
              ? analysis.qrDetection.barcodeFormat
              : undefined,
        }
      )
    : null;

  const activePlatformId = detectedPlatform?.platformId || 'trustchain';
  const activePlatformName = detectedPlatform?.platformName || 'TrustChain AI Registry';
  const activePlatformDomain = detectedPlatform?.domain || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-cyan-400">
            Feature 02 · OCR, Multi-Scale QR/Barcode &amp; SHA-256 Document Analyzer
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white mt-1">
            Certificate Upload &amp; Forensic Analysis
          </h1>
          <p className="text-xs text-slate-400 mt-1 max-w-3xl">
            Upload PDF, JPG, or PNG certificates. TrustChain AI scans at multiple resolutions for embedded QR codes and 1D/2D barcodes, extracts OCR fields, checks platform reviews, and lets you chat with the AI Side Assistant.
          </p>
        </div>
      </div>

      {/* Responsive Split: Left Upload & Analysis Workspace + Right Side AI Assistant */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          {/* Drag & Drop Dropzone */}
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const f = e.dataTransfer.files?.[0];
              if (f) processFile(f);
            }}
            className={`flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-10 cursor-pointer transition-colors ${
              dragOver
                ? 'border-cyan-400 bg-cyan-950/25'
                : 'border-slate-700 bg-[#0D1424] hover:border-cyan-500/60'
            }`}
          >
            <FileUp className="w-9 h-9 text-cyan-400" />
            <div className="text-center space-y-1">
              <p className="text-sm font-semibold text-white">
                {analyzing
                  ? 'Running PDF.js rendering, multi-scale QR/Barcode scan, OCR & SHA-256...'
                  : selectedFile
                  ? `Selected: ${selectedFile.name}`
                  : 'Drag and drop a certificate PDF, JPG, JPEG, or PNG here'}
              </p>
              <p className="text-xs text-slate-400">
                Accepts downloaded PDFs or screenshots from TrustChain, DigiLocker, Coursera, Udemy, universities, or barcode labels (Max 10 MB)
              </p>
            </div>
            <input
              type="file"
              accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) processFile(f);
              }}
              className="sr-only"
            />
          </label>

          {analysis && (
            <div className="space-y-6">
              {/* Preview + AI Risk Grid */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                <div className="xl:col-span-5 space-y-5">
                  <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                        <FileText className="w-4 h-4 text-cyan-400" />
                        <span>Document Preview</span>
                      </h2>
                      <span className="font-mono text-[11px] text-slate-400">
                        {Math.round(analysis.fileSizeBytes / 1024)} KB · {analysis.fileType}
                      </span>
                    </div>
                    {clientSignals?.previewDataUrl ? (
                      <div className="rounded-lg border border-slate-800 bg-slate-950 overflow-hidden">
                        <img
                          src={clientSignals.previewDataUrl}
                          alt="Uploaded certificate preview"
                          className="w-full max-h-80 object-contain mx-auto"
                        />
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 py-8 text-center">
                        Preview unavailable for this file encoding.
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                        <Cpu className="w-4 h-4 text-violet-400" />
                        <span>AI Metadata &amp; Integrity Screening</span>
                      </h3>
                    </div>
                    <RiskScoreGauge
                      score={analysis.aiRiskReport.riskScore}
                      riskLevel={analysis.aiRiskReport.riskLevel}
                    />
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {analysis.aiRiskReport.explanation}
                    </p>
                    {analysis.aiRiskReport.flaggedIndicators.length > 0 && (
                      <ul className="space-y-1 text-xs text-amber-300 list-disc pl-4">
                        {analysis.aiRiskReport.flaggedIndicators.map((ind, idx) => (
                          <li key={idx}>{ind}</li>
                        ))}
                      </ul>
                    )}
                    <p className="text-[11px] text-slate-500">OCR Engine: {analysis.ocrEngine}</p>
                  </div>
                </div>

                {/* Extracted Fields & QR/Barcode Panel */}
                <div className="xl:col-span-7 space-y-5">
                  <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
                      <div>
                        <h2 className="text-base font-semibold text-white">
                          Extracted Certificate Analysis Panel
                        </h2>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Review extracted fields, QR/barcode payloads, and SHA-256 fingerprint before saving.
                        </p>
                      </div>
                      <StatusBadge status={analysis.fields.verificationStatus} />
                    </div>

                    {/* Integrity & QR/Barcode Summary */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="rounded-lg border border-slate-800 bg-[#070B14] p-3">
                        <p className="text-slate-400">Source Platform Adapter</p>
                        <p className="font-semibold text-cyan-300 mt-0.5">{analysis.fields.sourcePlatform}</p>
                      </div>

                      <div className="rounded-lg border border-slate-800 bg-[#070B14] p-3 space-y-1.5">
                        <p className="text-slate-400">QR Code / Barcode Detected</p>
                        <p className="font-semibold text-white flex items-center gap-1.5">
                          {analysis.qrDetection.qrCodeDetected ? (
                            <QrCode className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          ) : analysis.qrDetection.barcodeDetected ? (
                            <Barcode className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                          ) : (
                            <QrCode className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          )}
                          <span>
                            {analysis.qrDetection.qrCodeDetected
                              ? `QR Detected${clientSignals && clientSignals.detectedQrs.length > 1 ? ` (${clientSignals.detectedQrs.length})` : ''}`
                              : 'No QR Detected'}{' '}
                            ·{' '}
                            {analysis.qrDetection.barcodeDetected
                              ? `Barcode (${analysis.qrDetection.barcodeFormat || 'Detected'})`
                              : 'No Barcode'}
                          </span>
                        </p>
                      </div>

                      {analysis.qrDetection.qrPayload && (
                        <div className="sm:col-span-2 rounded-lg border border-emerald-500/30 bg-emerald-950/15 p-3">
                          <p className="text-emerald-300 font-medium">Decoded QR Payload</p>
                          <p className="font-mono text-slate-200 break-all mt-0.5">
                            {analysis.qrDetection.qrPayload}
                          </p>
                        </div>
                      )}

                      {analysis.qrDetection.barcodeValue && (
                        <div className="sm:col-span-2 rounded-lg border border-cyan-500/30 bg-cyan-950/15 p-3">
                          <p className="text-cyan-300 font-medium">
                            Decoded Barcode ({analysis.qrDetection.barcodeFormat || '1D/2D'})
                          </p>
                          <p className="font-mono text-slate-200 break-all mt-0.5">
                            {analysis.qrDetection.barcodeValue}
                          </p>
                        </div>
                      )}

                      <div className="sm:col-span-2 rounded-lg border border-slate-800 bg-[#070B14] p-3">
                        <p className="text-slate-400">SHA-256 Document Fingerprint</p>
                        <p className="font-mono text-slate-200 break-all mt-0.5">
                          {analysis.sha256Fingerprint}
                        </p>
                      </div>

                      <div className="sm:col-span-2 rounded-lg border border-slate-800 bg-[#070B14] p-3 flex items-start gap-2.5">
                        {analysis.documentIntegrity.hashMatchesRegistered === true ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <p className="font-semibold text-white">Document Integrity Assessment</p>
                          <p className="text-slate-300 mt-0.5">
                            {analysis.documentIntegrity.matchedRegisteredRecord
                              ? analysis.documentIntegrity.hashMatchesRegistered
                                ? `Exact SHA-256 match with registered credential ${analysis.documentIntegrity.registeredCredentialCode}.`
                                : `CRITICAL: Certificate ID matches ${analysis.documentIntegrity.registeredCredentialCode}, but uploaded SHA-256 differs (possible tampering).`
                              : 'No matching cryptographic registry record found. Marked PENDING VERIFICATION until confirmed by issuer.'}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Editable Review Inputs */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                      <div>
                        <label className="block text-slate-400 mb-1">Certificate Name</label>
                        <input
                          type="text"
                          value={title}
                          onChange={(e) => setTitle(e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1">Candidate Name</label>
                        <input
                          type="text"
                          value={candidateName}
                          onChange={(e) => setCandidateName(e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1">Issuing Organization</label>
                        <input
                          type="text"
                          value={issuingOrganization}
                          onChange={(e) => setIssuingOrganization(e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1">Certificate ID</label>
                        <input
                          type="text"
                          value={certificateId}
                          onChange={(e) => setCertificateId(e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 font-mono text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1">Issue Date</label>
                        <input
                          type="text"
                          value={issueDate}
                          onChange={(e) => setIssueDate(e.target.value)}
                          placeholder="YYYY-MM-DD"
                          className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 font-mono text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1">Category</label>
                        <select
                          value={category}
                          onChange={(e) => setCategory(e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-white"
                        >
                          {[
                            'Academic',
                            'Internship',
                            'Research',
                            'Project',
                            'Course',
                            'Training',
                            'Hackathon',
                            'Workshop',
                            'Achievement',
                          ].map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-800">
                      <button
                        type="button"
                        onClick={handleSubmitPending}
                        disabled={submitting}
                        className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
                      >
                        <FileUp className="w-3.5 h-3.5" />
                        <span>
                          {submitting ? 'Saving...' : 'Save to My Credentials (Pending Verification)'}
                        </span>
                      </button>
                      {certificateId && (
                        <button
                          type="button"
                          onClick={() => onNavigate(`/verify/${encodeURIComponent(certificateId)}`)}
                          className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800"
                        >
                          <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Inspect in Verification Center</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5 space-y-2">
                    <p className="text-xs font-semibold text-slate-300">Extracted Text &amp; PDF Metadata</p>
                    <pre className="rounded-lg border border-slate-800 bg-[#070B14] p-3 text-[11px] font-mono text-slate-300 max-h-40 overflow-y-auto whitespace-pre-wrap">
                      {analysis.extractedText}
                    </pre>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Platform Description & Reviews */}
          <PlatformOverviewAndReviews
            platformId={activePlatformId}
            platformName={activePlatformName}
            domain={activePlatformDomain}
            onStatsLoaded={setPlatformReviewStats}
          />
        </div>

        {/* Right Side AI Assistant */}
        <div className="lg:col-span-4">
          <AiSideAssistant
            context={{
              sourceView: 'document-upload',
              rawPayload:
                analysis?.qrDetection.qrPayload ||
                analysis?.qrDetection.barcodeValue ||
                analysis?.fields.certificateUrl ||
                null,
              codeFormat: analysis?.qrDetection.barcodeFormat || (analysis?.qrDetection.qrCodeDetected ? 'QR_CODE' : null),
              platformName: activePlatformName,
              platformDescription: platformReviewStats.description,
              category: detectedPlatform?.category || 'Certificate Document Analysis',
              verificationStatus: analysis?.fields.verificationStatus || null,
              certificateId: analysis?.fields.certificateId || null,
              domain: activePlatformDomain,
              averageRating: platformReviewStats.averageRating,
              reviewCount: platformReviewStats.totalReviews,
              extractedFields: analysis
                ? {
                    certificateTitle: analysis.fields.certificateTitle,
                    candidateName: analysis.fields.candidateName,
                    issuingOrganization: analysis.fields.issuingOrganization,
                    issueDate: analysis.fields.issueDate,
                    riskScore: analysis.aiRiskReport.riskScore,
                  }
                : null,
            }}
          />
        </div>
      </div>
    </div>
  );
};
