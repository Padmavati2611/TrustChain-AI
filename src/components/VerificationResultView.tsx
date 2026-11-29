import React from 'react';
import {
  CheckCircle2,
  XCircle,
  ShieldCheck,
  ShieldAlert,
  Ban,
  Clock,
  HelpCircle,
  AlertTriangle,
  Cpu,
  Blocks,
  FileText,
} from 'lucide-react';
import { StatusBadge } from './StatusBadge.tsx';

export interface VerificationResultData {
  status: 'VALID' | 'TAMPERED' | 'REVOKED' | 'NOT_FOUND' | 'UNTRUSTED_ISSUER' | 'PENDING_VERIFICATION';
  verifiedAt: string;
  isDemo: boolean;
  demoBanner: string | null;
  credential: {
    credentialCode: string;
    title: string;
    category: string;
    studentName: string;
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
    hashMatched: boolean | null;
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
  platformAdapter?: {
    adapterName: string;
    platformName: string;
    domain: string | null;
    contentType: string;
    extractedCredentialId: string | null;
    verificationUrl: string | null;
    verificationSupported: boolean;
    availabilityStatus: string;
    explanation: string;
    normalizedStatusHint: string;
  };
  aiRiskReport: {
    riskScore: number;
    riskLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
    riskCategory: string;
    explanation: string;
    flaggedIndicators: string[];
    recommendation: string;
    engineUsed: string;
  } | null;
  uploadedFileSha256?: string;
}

export const VerificationResultView: React.FC<{ result: VerificationResultData }> = ({ result }) => {
  const bannerStyles: Record<VerificationResultData['status'], { border: string; bg: string; heading: string; icon: React.ReactNode }> = {
    VALID: {
      border: 'border-emerald-500/50',
      bg: 'bg-emerald-950/30',
      heading: 'VALID CREDENTIAL',
      icon: <ShieldCheck className="w-7 h-7 text-emerald-400 shrink-0" />,
    },
    TAMPERED: {
      border: 'border-rose-500/60',
      bg: 'bg-rose-950/35',
      heading: 'TAMPERED — FILE HASH DOES NOT MATCH ORIGINAL',
      icon: <ShieldAlert className="w-7 h-7 text-rose-400 shrink-0" />,
    },
    REVOKED: {
      border: 'border-orange-500/60',
      bg: 'bg-orange-950/35',
      heading: 'CREDENTIAL REVOKED',
      icon: <Ban className="w-7 h-7 text-orange-400 shrink-0" />,
    },
    UNTRUSTED_ISSUER: {
      border: 'border-amber-500/50',
      bg: 'bg-amber-950/30',
      heading: 'UNTRUSTED ISSUER',
      icon: <AlertTriangle className="w-7 h-7 text-amber-400 shrink-0" />,
    },
    PENDING_VERIFICATION: {
      border: 'border-amber-500/40',
      bg: 'bg-amber-950/20',
      heading: 'PENDING VERIFICATION',
      icon: <Clock className="w-7 h-7 text-amber-300 shrink-0" />,
    },
    NOT_FOUND: {
      border: 'border-slate-700',
      bg: 'bg-slate-900/60',
      heading: 'CREDENTIAL NOT FOUND',
      icon: <HelpCircle className="w-7 h-7 text-slate-400 shrink-0" />,
    },
  };

  const style = bannerStyles[result.status];

  const CheckRow = ({ label, passed }: { label: string; passed: boolean | null }) => (
    <div className="flex items-center justify-between py-2 border-b border-slate-800/70 last:border-b-0 text-sm">
      <span className="text-slate-300">{label}</span>
      {passed === null ? (
        <span className="text-xs text-slate-400">ID / QR Lookup (Upload PDF to test file hash)</span>
      ) : passed ? (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
          <CheckCircle2 className="w-4 h-4" />
          <span>Passed</span>
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400">
          <XCircle className="w-4 h-4" />
          <span>Failed</span>
        </span>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      {result.demoBanner && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-4 py-2.5 text-xs font-medium text-amber-200">
          {result.demoBanner}
        </div>
      )}

      {/* Primary Outcome Banner */}
      <div className={`rounded-xl border ${style.border} ${style.bg} p-6`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            {style.icon}
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight">{style.heading}</h2>
              <p className="mt-1.5 text-sm text-slate-200 max-w-2xl leading-relaxed">
                {result.aiExplanation}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span>Verified {new Date(result.verifiedAt).toLocaleString()}</span>
                <span aria-hidden="true">·</span>
                <span>Explainer: {result.aiEngineUsed}</span>
                {result.platformAdapter && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-cyan-300">Adapter: {result.platformAdapter.platformName}</span>
                  </>
                )}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge status={result.status} />
            {result.credential && (
              <a
                href={`/api/verify/${encodeURIComponent(result.credential.credentialCode)}/report-pdf`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Download Verification Report PDF</span>
              </a>
            )}
          </div>
        </div>
      </div>

      {result.platformAdapter && result.platformAdapter.availabilityStatus !== 'TRUSTCHAIN_NATIVE' && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 p-4 text-xs text-amber-100 space-y-1">
          <p className="font-semibold text-amber-200">
            Source Platform Routing: {result.platformAdapter.platformName} ({result.platformAdapter.adapterName})
          </p>
          <p className="text-slate-300">{result.platformAdapter.explanation}</p>
        </div>
      )}

      {/* Credential Details + Cryptographic Pipeline */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {result.credential && (
          <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-cyan-400" />
                <span>Credential Record</span>
              </h3>
              <span className="font-mono text-xs text-cyan-300">{result.credential.credentialCode}</span>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-slate-400">Credential Title</dt>
                <dd className="font-medium text-white mt-0.5">{result.credential.title}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Recipient (Public Display)</dt>
                <dd className="font-medium text-white mt-0.5">{result.credential.studentName}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Issuing Authority</dt>
                <dd className="font-medium text-slate-200 mt-0.5">{result.credential.issuerName}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Data Source / Provenance</dt>
                <dd className="font-medium text-cyan-300 mt-0.5">{result.credential.source}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Category</dt>
                <dd className="text-slate-200 mt-0.5">{result.credential.category}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Issue Date</dt>
                <dd className="font-mono tabular-nums text-slate-200 mt-0.5">{result.credential.issueDate}</dd>
              </div>
            </dl>

            <div className="pt-3 border-t border-slate-800 space-y-2">
              <div>
                <p className="text-xs text-slate-400">Registered SHA-256 Certificate Fingerprint</p>
                <p className="font-mono text-xs text-slate-200 break-all mt-0.5">{result.credential.certificateHash}</p>
              </div>
              {result.uploadedFileSha256 && (
                <div>
                  <p className="text-xs text-slate-400">Uploaded File SHA-256 Fingerprint</p>
                  <p
                    className={`font-mono text-xs break-all mt-0.5 ${
                      result.checks.hashMatched ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {result.uploadedFileSha256}
                  </p>
                </div>
              )}
              {result.credential.signaturePreview && (
                <div>
                  <p className="text-xs text-slate-400">Issuer Ed25519 Digital Signature</p>
                  <p className="font-mono text-xs text-slate-300 mt-0.5">{result.credential.signaturePreview}</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Cryptographic Verification Checklist */}
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6">
          <h3 className="text-base font-semibold text-white mb-4">Cryptographic Verification Pipeline</h3>
          <div className="divide-y divide-slate-800/70">
            <CheckRow label="1. Registry Record Exists" passed={result.checks.recordExists} />
            <CheckRow label="2. Document SHA-256 Hash Integrity" passed={result.checks.hashMatched} />
            <CheckRow label="3. Issuer Ed25519 Digital Signature" passed={result.checks.signatureValid} />
            <CheckRow label="4. Issuer Authorization Active" passed={result.checks.issuerAuthorized} />
            <CheckRow label="5. Blockchain Proof Recorded" passed={result.checks.blockchainVerified} />
            <CheckRow label="6. Not Revoked" passed={result.checks.notRevoked} />
            <CheckRow label="7. Within Validity Period" passed={result.checks.notExpired} />
          </div>
        </div>
      </div>

      {/* Blockchain Proof & Revocation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-3">
          <h3 className="text-base font-semibold text-white flex items-center gap-2">
            <Blocks className="w-4 h-4 text-violet-400" />
            <span>Blockchain Registry Proof</span>
          </h3>
          {result.blockchain ? (
            <dl className="space-y-2.5 text-xs">
              <div>
                <dt className="text-slate-400">Network Mode</dt>
                <dd className="text-slate-200 font-medium mt-0.5">{result.blockchain.network}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Smart Contract Address</dt>
                <dd className="font-mono text-slate-300 break-all mt-0.5">{result.blockchain.contractAddress}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Transaction Hash</dt>
                <dd className="font-mono text-cyan-300 break-all mt-0.5">{result.blockchain.txHash}</dd>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <dt className="text-slate-400">Block Number</dt>
                  <dd className="font-mono tabular-nums text-slate-200 mt-0.5">#{result.blockchain.blockNumber}</dd>
                </div>
                <div>
                  <dt className="text-slate-400">Issuer Wallet</dt>
                  <dd className="font-mono text-slate-300 truncate mt-0.5">{result.blockchain.issuerWallet}</dd>
                </div>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-slate-400">
              No on-chain proof has been anchored for this record yet.
            </p>
          )}
        </div>

        {/* AI Risk Intelligence Card */}
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <Cpu className="w-4 h-4 text-cyan-400" />
              <span>TrustChain AI Risk Intelligence</span>
            </h3>
            {result.aiRiskReport && (
              <span
                className={`text-xs font-mono font-semibold tabular-nums ${
                  result.aiRiskReport.riskScore <= 30
                    ? 'text-emerald-400'
                    : result.aiRiskReport.riskScore <= 60
                    ? 'text-amber-400'
                    : 'text-rose-400'
                }`}
              >
                {result.aiRiskReport.riskScore}/100 · {result.aiRiskReport.riskCategory}
              </span>
            )}
          </div>

          {result.aiRiskReport ? (
            <div className="space-y-3 text-xs">
              <p className="text-slate-300 leading-relaxed">{result.aiRiskReport.explanation}</p>
              {result.aiRiskReport.flaggedIndicators.length > 0 && (
                <ul className="space-y-1 text-amber-300 list-disc pl-4">
                  {result.aiRiskReport.flaggedIndicators.map((ind, idx) => (
                    <li key={idx}>{ind}</li>
                  ))}
                </ul>
              )}
              <div className="rounded-lg border border-slate-800 bg-[#070B14] px-3 py-2 text-slate-300">
                Recommendation: {result.aiRiskReport.recommendation}
              </div>
              <p className="text-[11px] text-slate-500">Engine: {result.aiRiskReport.engineUsed}</p>
            </div>
          ) : (
            <p className="text-sm text-slate-400">
              Upload the certificate PDF on the verification form to run TrustChain AI PDF metadata inspection alongside cryptographic verification.
            </p>
          )}

          {result.revocation.revoked && (
            <div className="mt-3 rounded-lg border border-orange-500/40 bg-orange-950/30 p-3 text-xs text-orange-200 space-y-1">
              <p className="font-semibold">Revocation Notice</p>
              <p>Reason: {result.revocation.reason}</p>
              {result.revocation.revocationTxHash && (
                <p className="font-mono break-all text-orange-300">
                  Revocation TX: {result.revocation.revocationTxHash}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
