import React, { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, Play } from 'lucide-react';

interface TestReport {
  executedAt: string;
  totalTests: number;
  passed: number;
  failed: number;
  coverageEstimate: string;
  results: Array<{
    id: string;
    category: string;
    name: string;
    passed: boolean;
    durationMs: number;
    details: string;
  }>;
}

export const TestReportPage: React.FC = () => {
  const [report, setReport] = useState<TestReport | null>(null);
  const [running, setRunning] = useState(false);

  const runSuite = async () => {
    setRunning(true);
    try {
      const res = await fetch('/api/tests/run');
      if (res.ok) setReport(await res.json());
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    runSuite();
  }, []);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-cyan-400">Automated Verification &amp; Security Test Suite</p>
          <h1 className="text-3xl font-bold text-white mt-1">System Test Report</h1>
          <p className="text-xs text-slate-400 mt-1">
            Live verification tests executing against cryptographic signing, SHA-256 tamper checks, QR generation, DigiLocker compliance, and DB/API layers.
          </p>
        </div>
        <button
          type="button"
          onClick={runSuite}
          disabled={running}
          className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
        >
          <Play className="w-3.5 h-3.5" />
          <span>{running ? 'Running Tests...' : 'Re-Run Test Suite'}</span>
        </button>
      </div>

      {report && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
              <p className="text-xs text-slate-400">Total Tests</p>
              <p className="text-3xl font-bold font-mono tabular-nums text-white mt-1">{report.totalTests}</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
              <p className="text-xs text-slate-400">Passed</p>
              <p className="text-3xl font-bold font-mono tabular-nums text-emerald-400 mt-1">{report.passed}</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
              <p className="text-xs text-slate-400">Failed</p>
              <p className="text-3xl font-bold font-mono tabular-nums text-rose-400 mt-1">{report.failed}</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
              <p className="text-xs text-slate-400">Coverage</p>
              <p className="text-sm font-semibold text-cyan-300 mt-2">{report.coverageEstimate}</p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0D1424] overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-[#0A101F] text-slate-400">
                  <th className="py-3 px-4">ID</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Test Case</th>
                  <th className="py-3 px-4">Details</th>
                  <th className="py-3 px-4 text-right">Duration</th>
                  <th className="py-3 px-4 text-right">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {report.results.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 px-4 font-mono text-cyan-300">{r.id}</td>
                    <td className="py-3 px-4 text-slate-300">{r.category}</td>
                    <td className="py-3 px-4 font-medium text-white">{r.name}</td>
                    <td className="py-3 px-4 text-slate-400">{r.details}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-slate-400">{r.durationMs}ms</td>
                    <td className="py-3 px-4 text-right">
                      {r.passed ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>PASS</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-400 font-semibold">
                          <XCircle className="w-3.5 h-3.5" />
                          <span>FAIL</span>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
