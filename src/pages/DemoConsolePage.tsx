import React, { useState } from 'react';
import { Play, RotateCcw, Download, ArrowRight, ShieldCheck, ShieldAlert, Ban } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';

interface DemoConsoleProps {
  onNavigate: (path: string) => void;
}

export const DemoConsolePage: React.FC<DemoConsoleProps> = ({ onNavigate }) => {
  const { loginDemoRole } = useAuth();
  const { notify } = useToast();
  const [resetting, setResetting] = useState(false);

  const handleReset = async () => {
    setResetting(true);
    try {
      const res = await fetch('/api/demo/reset', { method: 'POST' });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Reset failed');
      notify('Demo environment restored cleanly!', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Reset failed', 'error');
    } finally {
      setResetting(false);
    }
  };

  const jumpAsRole = async (email: string, targetPath: string) => {
    await loginDemoRole(email);
    onNavigate(targetPath);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-amber-300">Guided Hackathon Demonstration</p>
          <h1 className="text-3xl font-bold text-white mt-1">Live AI/ML Job Verification Scenario</h1>
          <p className="text-sm text-slate-300 mt-1 max-w-2xl">
            Walk through the complete lifecycle: Institution issuance → Student QR portfolio → Recruiter VALID check → Modified PDF TAMPERED detection → Issuer revocation → REVOKED check.
          </p>
        </div>

        <button
          type="button"
          onClick={handleReset}
          disabled={resetting}
          className="inline-flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/15 px-4 py-2.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{resetting ? 'Resetting Demo...' : 'Reset Demo Environment'}</span>
        </button>
      </div>

      {/* 3 Core Demo Certificates */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {[
          { code: 'TC-10001', title: 'Python Internship Certificate', issuer: 'Nebula Cloud Systems Pvt Ltd (Demo)' },
          { code: 'TC-10002', title: 'Machine Learning Internship Certificate', issuer: 'Stratos AI Robotics (Demo)' },
          { code: 'TC-10003', title: 'Web Development Internship Certificate', issuer: 'Nebula Cloud Systems Pvt Ltd (Demo)' },
        ].map((item) => (
          <div key={item.code} className="rounded-xl border border-slate-800 bg-[#0D1424] p-5 space-y-3">
            <p className="font-mono text-xs text-cyan-300">{item.code}</p>
            <h2 className="text-base font-semibold text-white">{item.title}</h2>
            <p className="text-xs text-slate-400">{item.issuer}</p>
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={() => onNavigate(`/verify/${item.code}`)}
                className="inline-flex items-center gap-1 rounded bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Verify VALID</span>
              </button>
              <a
                href={`/api/credentials/${item.code}/pdf`}
                className="inline-flex items-center gap-1 rounded border border-slate-700 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Valid PDF</span>
              </a>
            </div>
          </div>
        ))}
      </div>

      {/* Step-by-Step Interactive Walkthrough */}
      <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-5">
        <h2 className="text-lg font-bold text-white">Interactive Demo Steps</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-lg border border-slate-800 bg-[#070B14] p-4 space-y-2.5">
            <p className="text-xs font-semibold text-cyan-400">Step 1 · Institution / Issuer Portal</p>
            <p className="text-sm text-white font-medium">Issue &amp; digitally sign a new credential on-chain</p>
            <p className="text-xs text-slate-400">Logs in as Dr. Kavita Krishnan (Apex Institute) so you can issue or revoke credentials.</p>
            <button
              type="button"
              onClick={() => jumpAsRole('registrar@apexinstitute.demo', '/issuer')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-400 hover:underline"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Launch Issuer Dashboard</span>
            </button>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#070B14] p-4 space-y-2.5">
            <p className="text-xs font-semibold text-cyan-400">Step 2 · Student Digital Portfolio</p>
            <p className="text-sm text-white font-medium">View Aarav Kulkarni&apos;s resume QR &amp; credentials</p>
            <p className="text-xs text-slate-400">Explore student dashboard, download QR PNG/SVG, or open the public shareable portfolio.</p>
            <div className="flex gap-4">
              <button
                type="button"
                onClick={() => jumpAsRole('aarav.student@trustchain.demo', '/student')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-400 hover:underline"
              >
                <span>Student Dashboard</span><ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/portfolio/aarav-kulkarni')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white"
              >
                <span>Public Portfolio</span><ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#070B14] p-4 space-y-2.5">
            <p className="text-xs font-semibold text-rose-400">Step 3 · Tamper Detection Test</p>
            <p className="text-sm text-white font-medium">Upload a modified PDF and trigger TAMPERED alert</p>
            <p className="text-xs text-slate-400">Download the modified copy of TC-10009, then upload it on the Verify page.</p>
            <div className="flex flex-wrap gap-3 text-xs">
              <a
                href="/api/credentials/TC-10009/pdf?tampered=true"
                className="inline-flex items-center gap-1 text-rose-400 hover:underline font-medium"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Download Modified TC-10009.pdf</span>
              </a>
              <button
                type="button"
                onClick={() => onNavigate('/verify')}
                className="text-cyan-400 hover:underline font-medium"
              >
                Open Upload Verifier →
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#070B14] p-4 space-y-2.5">
            <p className="text-xs font-semibold text-orange-400">Step 4 · Revocation &amp; Admin Governance</p>
            <p className="text-sm text-white font-medium">Verify revoked TC-10006 or manage issuers</p>
            <p className="text-xs text-slate-400">See instant REVOKED verification or log in as Platform Admin Vikram Rao.</p>
            <div className="flex gap-4 text-xs">
              <button
                type="button"
                onClick={() => onNavigate('/verify/TC-10006')}
                className="inline-flex items-center gap-1 text-orange-400 hover:underline font-medium"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>Check Revoked TC-10006</span>
              </button>
              <button
                type="button"
                onClick={() => jumpAsRole('admin@trustchain.demo', '/admin')}
                className="text-cyan-400 hover:underline font-medium"
              >
                Admin Console →
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
