import React, { useEffect, useState } from 'react';
import { QrCode, ExternalLink, Download, ShieldCheck } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { QrModal } from '../components/QrModal.tsx';

interface PortfolioPageProps {
  slug: string;
  onNavigate: (path: string) => void;
}

export const PortfolioPage: React.FC<PortfolioPageProps> = ({ slug, onNavigate }) => {
  const [data, setData] = useState<{
    portfolio: {
      slug: string;
      headline: string;
      studentName: string;
      institutionName: string | null;
      graduationYear: number | null;
      bio: string | null;
      skills: string[];
      email: string | null;
      studentCode: string | null;
      isDemo: boolean;
    };
    credentials: Array<{
      credentialCode: string;
      title: string;
      category: string;
      issuerName: string;
      source: string;
      issueDate: string;
      verificationStatus: string;
      qrUrl: string;
      certificateHash: string;
    }>;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);

  useEffect(() => {
    fetch(`/api/portfolio/${encodeURIComponent(slug)}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || 'Portfolio unavailable');
        setData(d);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Unable to load portfolio'));
  }, [slug]);

  if (error) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-white">Portfolio Unavailable</h1>
        <p className="text-sm text-slate-400">{error}</p>
        <button type="button" onClick={() => onNavigate('/')} className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950">
          Return Home
        </button>
      </div>
    );
  }

  if (!data) {
    return <div className="mx-auto max-w-5xl px-4 py-16 text-sm text-slate-400">Loading verified credential portfolio...</div>;
  }

  const { portfolio, credentials } = data;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 space-y-8">
      {portfolio.isDemo && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-4 py-2 text-xs text-amber-200">
          DEMO DATA — NOT AN OFFICIAL GOVERNMENT VERIFICATION
        </div>
      )}

      <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-7 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
            <ShieldCheck className="w-4 h-4" />
            <span>Verified Digital Credential Portfolio</span>
          </div>
          <h1 className="text-3xl font-bold text-white">{portfolio.studentName}</h1>
          <p className="text-sm text-slate-300">{portfolio.headline}</p>
          <p className="text-xs text-slate-400">
            {portfolio.institutionName}
            {portfolio.graduationYear ? ` · Class of ${portfolio.graduationYear}` : ''}
            {portfolio.email ? ` · ${portfolio.email}` : ''}
            {portfolio.studentCode ? ` · Ref ${portfolio.studentCode}` : ''}
          </p>
          {portfolio.bio && <p className="text-xs text-slate-400 max-w-2xl pt-1">{portfolio.bio}</p>}
        </div>

        <div className="flex flex-wrap gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
          >
            <QrCode className="w-4 h-4" />
            <span>Portfolio QR</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            <Download className="w-4 h-4" />
            <span>Print / Save PDF</span>
          </button>
        </div>
      </div>

      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-white">Verified Credentials ({credentials.length})</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {credentials.map((cred) => (
            <div key={cred.credentialCode} className="rounded-xl border border-slate-800 bg-[#0D1424] p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-base font-semibold text-white">{cred.title}</h3>
                <StatusBadge status={cred.verificationStatus} />
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span className="font-mono text-cyan-300">{cred.credentialCode}</span>
                <span aria-hidden="true">·</span>
                <span>{cred.category}</span>
                <span aria-hidden="true">·</span>
                <span>{cred.issuerName}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{cred.issueDate}</span>
              </div>
              <p className="font-mono text-[11px] text-slate-500 truncate">SHA-256: {cred.certificateHash}</p>
              <div className="pt-2 border-t border-slate-800 flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => onNavigate(`/verify/${cred.credentialCode}`)}
                  className="inline-flex items-center gap-1.5 text-cyan-400 hover:underline font-medium"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Independent Verification</span>
                </button>
                <a href={`/api/credentials/${cred.credentialCode}/pdf`} className="text-slate-300 hover:text-white">
                  Download PDF
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>

      <QrModal
        isOpen={qrOpen}
        onClose={() => setQrOpen(false)}
        credentialCode={portfolio.slug}
        title={`${portfolio.studentName} — Portfolio`}
        isPortfolio={true}
      />
    </div>
  );
};
