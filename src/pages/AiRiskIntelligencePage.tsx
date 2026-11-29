import React, { useEffect, useState, useCallback } from 'react';
import { Cpu, Upload, ShieldAlert, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { RiskScoreGauge } from '../components/Charts.tsx';

interface RiskReportRow {
  id: number;
  credentialCode: string | null;
  fileName: string;
  riskScore: number;
  riskCategory: string;
  explanation: string;
  flaggedIndicators: string[];
  recommendation: string;
  engineUsed: string;
  createdAt: string;
}

export const AiRiskIntelligencePage: React.FC<{ onNavigate: (path: string) => void; realtimeSignal: number }> = ({
  onNavigate,
  realtimeSignal,
}) => {
  const { user, apiFetch } = useAuth();
  const { notify } = useToast();
  const [reports, setReports] = useState<RiskReportRow[]>([]);
  const [summary, setSummary] = useState({ totalScreened: 0, lowRisk: 0, mediumRisk: 0, highRisk: 0 });
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [scanning, setScanning] = useState(false);
  const [latestScan, setLatestScan] = useState<RiskReportRow | null>(null);
  const [filterLevel, setFilterLevel] = useState<'ALL' | 'LOW' | 'MEDIUM' | 'HIGH'>('ALL');
  const [search, setSearch] = useState('');

  const loadReports = useCallback(async () => {
    if (!user) return;
    const res = await apiFetch('/api/ai/risk-reports');
    if (res.ok) {
      const d = await res.json();
      setReports(d.reports || []);
      if (d.summary) setSummary(d.summary);
    }
  }, [user, apiFetch]);

  useEffect(() => {
    loadReports();
  }, [loadReports, realtimeSignal]);

  const handleRunRiskScan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      notify('Select a PDF or image certificate first.', 'error');
      return;
    }
    setScanning(true);
    try {
      const fd = new FormData();
      fd.append('file', selectedFile);
      const res = await fetch('/api/ai/analyze-document', { method: 'POST', body: fd });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Risk scan failed');
      setLatestScan({
        id: Date.now(),
        credentialCode: null,
        fileName: selectedFile.name,
        riskScore: d.report.riskScore,
        riskCategory: d.report.riskCategory,
        explanation: d.report.explanation,
        flaggedIndicators: d.report.flaggedIndicators || [],
        recommendation: d.report.recommendation,
        engineUsed: d.report.engineUsed,
        createdAt: new Date().toISOString(),
      });
      notify('AI Risk screening completed.', 'success');
      loadReports();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Risk scan failed', 'error');
    } finally {
      setScanning(false);
    }
  };

  const levelForScore = (score: number): 'LOW' | 'MEDIUM' | 'HIGH' =>
    score <= 30 ? 'LOW' : score <= 60 ? 'MEDIUM' : 'HIGH';

  const filtered = reports.filter((r) => {
    const lvl = levelForScore(r.riskScore);
    const matchesLvl = filterLevel === 'ALL' ? true : lvl === filterLevel;
    const q = search.trim().toLowerCase();
    const matchesQ = !q || r.fileName.toLowerCase().includes(q) || (r.credentialCode || '').toLowerCase().includes(q);
    return matchesLvl && matchesQ;
  });

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold text-cyan-400">Feature 11 · Metadata &amp; Anomaly Risk Screening</p>
        <h1 className="text-2xl sm:text-3xl font-bold text-white mt-1">AI Trust &amp; Risk Intelligence</h1>
        <p className="text-xs text-slate-400 mt-1">
          Evaluates editing software metadata, inconsistent dates, missing identifiers, unrecognized domains, and hash mismatches (0–100 score).
        </p>
      </div>

      {/* Mandatory Safeguard Banner */}
      <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 p-4 text-xs text-amber-100 flex items-start gap-3">
        <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <p>
          <strong>Deterministic Cryptography Safeguard:</strong> AI Risk Intelligence assists human reviewers only. AI never marks a credential as verified and never overrides cryptographic hash, signature, or blockchain verdicts.
        </p>
      </div>

      {/* Standalone Risk Scanner + Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleRunRiskScan} className="lg:col-span-6 rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
          <div className="flex items-center gap-2 text-violet-400">
            <Cpu className="w-4 h-4" />
            <h2 className="text-base font-semibold text-white">Screen Uploaded Certificate Metadata</h2>
          </div>
          <input
            type="file"
            accept=".pdf,application/pdf,image/png,image/jpeg"
            onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
            className="block w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2.5 text-xs text-slate-200 file:mr-3 file:rounded file:border-0 file:bg-cyan-500 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-slate-950"
          />
          <button
            type="submit"
            disabled={scanning}
            className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{scanning ? 'Analyzing Metadata...' : 'Run AI Risk Analysis'}</span>
          </button>

          {latestScan && (
            <div className="pt-4 border-t border-slate-800 space-y-3">
              <RiskScoreGauge score={latestScan.riskScore} riskLevel={levelForScore(latestScan.riskScore)} />
              <p className="text-xs text-slate-200">{latestScan.explanation}</p>
              {latestScan.flaggedIndicators.length > 0 && (
                <ul className="space-y-1 text-xs text-amber-300 list-disc pl-4">
                  {latestScan.flaggedIndicators.map((ind, idx) => (
                    <li key={idx}>{ind}</li>
                  ))}
                </ul>
              )}
              <p className="text-[11px] text-slate-500">Recommendation: {latestScan.recommendation}</p>
            </div>
          )}
        </form>

        <div className="lg:col-span-6 grid grid-cols-2 gap-4">
          {[
            { label: 'Total Documents Screened', val: summary.totalScreened, tone: 'text-white' },
            { label: 'Low Risk (0–30)', val: summary.lowRisk, tone: 'text-emerald-400' },
            { label: 'Medium Risk (31–60)', val: summary.mediumRisk, tone: 'text-amber-300' },
            { label: 'High Risk (61–100)', val: summary.highRisk, tone: 'text-rose-400' },
          ].map((k) => (
            <div key={k.label} className="rounded-xl border border-slate-800 bg-[#0D1424] p-5 flex flex-col justify-between">
              <p className="text-xs text-slate-400">{k.label}</p>
              <p className={`text-3xl font-bold font-mono tabular-nums mt-2 ${k.tone}`}>{k.val}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Logged Risk Reports Table */}
      <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-white">Document Risk Intelligence Log</h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search file or credential ID..."
                className="rounded-lg border border-slate-700 bg-[#070B14] pl-8 pr-3 py-1.5 text-xs text-white"
              />
            </div>
            {(['ALL', 'LOW', 'MEDIUM', 'HIGH'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setFilterLevel(lvl)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium ${
                  filterLevel === lvl ? 'bg-cyan-500 text-slate-950 font-semibold' : 'bg-slate-900 text-slate-300'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        </div>

        {!user ? (
          <div className="py-8 text-center text-xs text-slate-400 space-y-2">
            <p>Sign in to view historical risk screening logs stored in PostgreSQL.</p>
            <button type="button" onClick={() => onNavigate('/login')} className="text-cyan-400 hover:underline">
              Sign In →
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((r) => {
              const lvl = levelForScore(r.riskScore);
              return (
                <div key={r.id} className="rounded-lg border border-slate-800 bg-[#070B14] p-4 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="font-semibold text-white">{r.fileName}</span>
                      {r.credentialCode && <span className="font-mono text-cyan-300">{r.credentialCode}</span>}
                    </div>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        lvl === 'LOW' ? 'text-emerald-400' : lvl === 'MEDIUM' ? 'text-amber-300' : 'text-rose-400'
                      }`}
                    >
                      {r.riskScore}/100 · {lvl} ({r.riskCategory})
                    </span>
                  </div>
                  <p className="text-slate-300">{r.explanation}</p>
                  {Array.isArray(r.flaggedIndicators) && r.flaggedIndicators.length > 0 && (
                    <p className="text-[11px] text-amber-300">Flags: {r.flaggedIndicators.join(' · ')}</p>
                  )}
                  <p className="text-[11px] text-slate-500">
                    Recommendation: {r.recommendation} · Engine: {r.engineUsed}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
