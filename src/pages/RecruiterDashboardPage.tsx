import React, { useEffect, useState } from 'react';
import { Cpu, ExternalLink, QrCode, Search, Layers, FileText, GitCompare } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';

interface RecruiterDashboardProps {
  onNavigate: (path: string) => void;
}

interface Candidate {
  id: number;
  fullName: string;
  institutionName: string | null;
  graduationYear: number | null;
  careerGoal: string | null;
  portfolioSlug: string | null;
  credentials: Array<{
    credentialCode: string;
    title: string;
    category: string;
    issuerName: string;
    source: string;
    issueDate: string;
    verificationStatus: string;
    revoked: boolean;
  }>;
}

interface BatchVerifyItem {
  input: string;
  status: string;
  credential: { credentialCode: string; title: string; studentName: string; issuerName: string } | null;
  platformAdapter?: { platformName: string };
}

export const RecruiterDashboardPage: React.FC<RecruiterDashboardProps> = ({ onNavigate }) => {
  const { user, apiFetch } = useAuth();
  const { notify } = useToast();
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [aiSummaries, setAiSummaries] = useState<Record<number, { summary: string; engineUsed: string }>>({});
  const [compareIds, setCompareIds] = useState<number[]>([]);

  // Batch Verification state (available even without login!)
  const [batchText, setBatchText] = useState('TC-10001\nTC-10002\nTC-10006\nTC-10007\nTC-10008');
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchResults, setBatchResults] = useState<BatchVerifyItem[]>([]);

  useEffect(() => {
    if (!user) return;
    apiFetch('/api/recruiter/candidates')
      .then((r) => (r.ok ? r.json() : { candidates: [] }))
      .then((d) => setCandidates(d.candidates || []))
      .catch(() => undefined);
  }, [user, apiFetch]);

  const handleBatchVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const inputs = batchText
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (inputs.length === 0) {
      notify('Enter at least one Credential ID or QR URL to verify.', 'error');
      return;
    }
    setBatchLoading(true);
    try {
      const res = await fetch('/api/verify/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inputs }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Batch verification failed');
      setBatchResults(d.results || []);
      notify(`Verified ${d.count} credential entries.`, 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Batch check failed', 'error');
    } finally {
      setBatchLoading(false);
    }
  };

  const handleGenerateSummary = async (cand: Candidate) => {
    const res = await apiFetch('/api/ai/recruiter-summary', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ candidateName: cand.fullName, credentials: cand.credentials }),
    });
    if (res.ok) {
      const d = await res.json();
      setAiSummaries((prev) => ({ ...prev, [cand.id]: { summary: d.summary, engineUsed: d.engineUsed } }));
    } else {
      notify('Unable to generate recruiter summary.', 'error');
    }
  };

  const toggleCompare = (id: number) => {
    setCompareIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 2 ? [...prev, id] : [prev[1], id]));
  };

  const filteredCandidates = candidates.filter((c) =>
    search ? c.fullName.toLowerCase().includes(search.toLowerCase()) : true
  );
  const comparedCandidates = candidates.filter((c) => compareIds.includes(c.id));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-cyan-400">Feature 10 · Recruiter &amp; Employer Verification Portal</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white mt-1">Candidate &amp; Batch Credential Verification</h1>
          <p className="text-xs text-slate-400 mt-1">
            Batch verify multiple credential IDs or links, compare candidate portfolios, download Verification Report PDFs, and verify public credentials without requiring an account.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigate('/dashboard/qr-scanner')}
            className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
          >
            <QrCode className="w-4 h-4" />
            <span>Scan Candidate QR</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/dashboard/upload')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
          >
            <span>Upload PDF for Hash Check</span>
          </button>
        </div>
      </div>

      {/* Batch Multi-Credential Verification (Public + Authenticated) */}
      <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
        <div className="flex items-center gap-2 text-cyan-400">
          <Layers className="w-4 h-4" />
          <h2 className="text-base font-semibold text-white">Batch Multi-Credential Verification</h2>
        </div>
        <form onSubmit={handleBatchVerify} className="space-y-3">
          <textarea
            rows={3}
            value={batchText}
            onChange={(e) => setBatchText(e.target.value)}
            placeholder="Paste up to 20 Credential IDs or Verification URLs (one per line or comma-separated)..."
            className="w-full rounded-lg border border-slate-700 bg-[#070B14] p-3 font-mono text-xs text-white"
          />
          <button
            type="submit"
            disabled={batchLoading}
            className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{batchLoading ? 'Verifying Batch...' : 'Verify All Credentials'}</span>
          </button>
        </form>

        {batchResults.length > 0 && (
          <div className="overflow-x-auto pt-2">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3">Input</th>
                  <th className="py-2 pr-3">Candidate</th>
                  <th className="py-2 pr-3">Credential Title</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {batchResults.map((b, idx) => (
                  <tr key={idx}>
                    <td className="py-2.5 pr-3 font-mono text-cyan-300">{b.input}</td>
                    <td className="py-2.5 pr-3 text-white">{b.credential?.studentName || '—'}</td>
                    <td className="py-2.5 pr-3 text-slate-300">{b.credential?.title || b.platformAdapter?.platformName || 'Not Found'}</td>
                    <td className="py-2.5 pr-3"><StatusBadge status={b.status} /></td>
                    <td className="py-2.5 text-right space-x-2 whitespace-nowrap">
                      {b.credential && (
                        <>
                          <button
                            type="button"
                            onClick={() => onNavigate(`/verify/${b.credential!.credentialCode}`)}
                            className="text-cyan-400 hover:underline"
                          >
                            Inspect
                          </button>
                          <a
                            href={`/api/verify/${encodeURIComponent(b.credential.credentialCode)}/report-pdf`}
                            className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
                          >
                            <FileText className="w-3 h-3" />
                            <span>Report PDF</span>
                          </a>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Candidate Directory (Signed In) */}
      {!user ? (
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-8 text-center space-y-3">
          <h2 className="text-lg font-semibold text-white">Sign in to Browse Candidate Portfolios</h2>
          <p className="text-xs text-slate-400">
            Batch and single verification above work without an account. Sign in as a Recruiter (or use Demo Roles) to browse &amp; compare saved candidate directories.
          </p>
          <button type="button" onClick={() => onNavigate('/login')} className="rounded-lg bg-cyan-500 px-5 py-2 text-xs font-semibold text-slate-950">
            Sign In
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search candidates..."
                className="w-full rounded-lg border border-slate-700 bg-[#0D1424] pl-9 pr-3 py-2 text-xs text-white"
              />
            </div>
            {['All', 'Academic', 'Internship', 'Research', 'Project', 'Hackathon', 'Achievement'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  categoryFilter === cat ? 'bg-cyan-500 text-slate-950 font-semibold' : 'bg-slate-900 text-slate-300'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {comparedCandidates.length === 2 && (
            <div className="rounded-xl border border-cyan-500/40 bg-[#0D1424] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-cyan-300 flex items-center gap-2">
                  <GitCompare className="w-4 h-4" />
                  <span>Side-by-Side Candidate Comparison</span>
                </h3>
                <button type="button" onClick={() => setCompareIds([])} className="text-xs text-slate-400 hover:text-white">
                  Clear Comparison
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {comparedCandidates.map((cand) => {
                  const verified = cand.credentials.filter((c) => !c.revoked && c.verificationStatus.includes('Verified')).length;
                  const pending = cand.credentials.filter((c) => c.verificationStatus.includes('Pending') || c.verificationStatus.includes('Not Verified')).length;
                  return (
                    <div key={cand.id} className="rounded-lg border border-slate-800 bg-[#070B14] p-4 space-y-1.5">
                      <p className="text-sm font-bold text-white">{cand.fullName}</p>
                      <p className="text-slate-400">{cand.institutionName}</p>
                      <p className="font-mono text-emerald-400">Verified: {verified} · Pending: {pending} · Total: {cand.credentials.length}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-6">
            {filteredCandidates.map((cand) => {
              const creds = cand.credentials.filter((cr) =>
                categoryFilter === 'All' ? true : cr.category === categoryFilter
              );
              const ai = aiSummaries[cand.id];
              const isSelectedCompare = compareIds.includes(cand.id);
              return (
                <div key={cand.id} className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h2 className="text-xl font-bold text-white">{cand.fullName}</h2>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {cand.institutionName}
                        {cand.graduationYear ? ` · Class of ${cand.graduationYear}` : ''}
                        {cand.careerGoal ? ` · ${cand.careerGoal}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleCompare(cand.id)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                          isSelectedCompare
                            ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                            : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                        }`}
                      >
                        <GitCompare className="w-3.5 h-3.5" />
                        <span>{isSelectedCompare ? 'Selected for Compare' : 'Compare'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleGenerateSummary(cand)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/15 px-3 py-1.5 text-xs font-medium text-violet-200 hover:bg-violet-500/25"
                      >
                        <Cpu className="w-3.5 h-3.5" />
                        <span>AI Recruiter Summary</span>
                      </button>
                      {cand.portfolioSlug && (
                        <button
                          type="button"
                          onClick={() => onNavigate(`/portfolio/${cand.portfolioSlug}`)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white hover:bg-slate-800"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Public Portfolio</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {ai && (
                    <div className="rounded-lg border border-violet-500/30 bg-violet-950/20 p-3.5 text-xs space-y-1">
                      <p className="text-slate-200 leading-relaxed">{ai.summary}</p>
                      <p className="text-[11px] text-slate-400">Engine: {ai.engineUsed}</p>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {creds.map((cr) => (
                      <div key={cr.credentialCode} className="rounded-lg border border-slate-800 bg-[#070B14] p-3.5 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold text-white">{cr.title}</p>
                          <StatusBadge status={cr.verificationStatus} />
                        </div>
                        <p className="text-[11px] text-slate-400">
                          <span className="font-mono text-cyan-300">{cr.credentialCode}</span> · {cr.issuerName}
                        </p>
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => onNavigate(`/verify/${cr.credentialCode}`)}
                            className="text-[11px] font-medium text-cyan-400 hover:underline"
                          >
                            Verify Cryptographically →
                          </button>
                          <a
                            href={`/api/verify/${encodeURIComponent(cr.credentialCode)}/report-pdf`}
                            className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-white"
                          >
                            <FileText className="w-3 h-3" />
                            <span>Report PDF</span>
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
