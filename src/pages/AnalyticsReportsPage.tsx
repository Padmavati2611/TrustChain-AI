import React, { useEffect, useState, useCallback } from 'react';
import { Download, Search, FileCheck2, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { VerificationTrendChart, CategoryDistributionChart } from '../components/Charts.tsx';

export const AnalyticsReportsPage: React.FC<{ onNavigate: (path: string) => void; realtimeSignal: number }> = ({
  onNavigate,
  realtimeSignal,
}) => {
  const { user, apiFetch } = useAuth();
  const { notify } = useToast();

  const [tab, setTab] = useState<'verifications' | 'audits' | 'users'>('verifications');
  const [search, setSearch] = useState('');
  const [analytics, setAnalytics] = useState<{
    totals: { credentials: number; verifications: number; blockchainTxs: number; riskReports: number; auditEvents: number };
    verifications: Array<{
      id: number;
      credentialCode: string;
      method: string;
      resultStatus: string;
      sourcePlatform: string | null;
      verifierLabel: string | null;
      verifiedAt: string;
    }>;
    auditLogs: Array<{ id: number; actorEmail: string; action: string; targetId: string; details: string; createdAt: string }>;
  } | null>(null);

  const [overviewCharts, setOverviewCharts] = useState<{
    verificationBreakdown: Array<{ status: string; count: number }>;
    categoryChart: Array<{ category: string; count: number }>;
  } | null>(null);

  const [adminUsers, setAdminUsers] = useState<
    Array<{ id: number; email: string; fullName: string; role: string; organizationName: string | null; isActive: boolean }>
  >([]);

  const loadData = useCallback(async () => {
    if (!user) return;
    const [anRes, ovRes] = await Promise.all([
      apiFetch('/api/analytics/overview'),
      apiFetch('/api/dashboard/overview'),
    ]);
    if (anRes.ok) setAnalytics(await anRes.json());
    if (ovRes.ok) {
      const ov = await ovRes.json();
      setOverviewCharts({
        verificationBreakdown: ov.verificationBreakdown || [],
        categoryChart: ov.categoryChart || [],
      });
    }
    if (user.role === 'platform_admin') {
      const adRes = await apiFetch('/api/admin/dashboard');
      if (adRes.ok) {
        const ad = await adRes.json();
        setAdminUsers(ad.users || []);
      }
    }
  }, [user, apiFetch]);

  useEffect(() => {
    loadData();
  }, [loadData, realtimeSignal]);

  const handleExportCsv = async () => {
    try {
      const res = await apiFetch('/api/analytics/export-csv');
      if (!res.ok) throw new Error('CSV export failed');
      const csvText = await res.text();
      const blob = new Blob([csvText], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'trustchain-credentials-report.csv';
      a.click();
      URL.revokeObjectURL(url);
      notify('Credentials CSV report downloaded.', 'success');
    } catch {
      notify('Sign in to export CSV reports.', 'error');
    }
  };

  const handleToggleUser = async (id: number) => {
    const res = await apiFetch(`/api/admin/users/${id}/toggle-active`, { method: 'POST' });
    const d = await res.json();
    if (res.ok) {
      notify('User status updated.', 'success');
      loadData();
    } else {
      notify(d.error || 'Action failed', 'error');
    }
  };

  if (!user) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-10 text-center space-y-4">
        <h1 className="text-2xl font-bold text-white">Analytics, Audit Logs &amp; Reports</h1>
        <p className="text-xs text-slate-400">Sign in to inspect platform telemetry, audit logs, and export CSV compliance reports.</p>
        <button type="button" onClick={() => onNavigate('/login')} className="rounded-lg bg-cyan-500 px-5 py-2 text-xs font-semibold text-slate-950">
          Sign In
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-cyan-400">Feature 12 · Compliance, Telemetry &amp; Audit Reporting</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white mt-1">Analytics &amp; Governance Reports</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Credentials CSV</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/test-report')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
          >
            <FileCheck2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>Run Automated Test Suite</span>
          </button>
        </div>
      </div>

      {/* Totals Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: 'Total Credentials', val: analytics?.totals.credentials ?? 0 },
          { label: 'Verification Requests', val: analytics?.totals.verifications ?? 0 },
          { label: 'Blockchain TXs', val: analytics?.totals.blockchainTxs ?? 0 },
          { label: 'AI Risk Reports', val: analytics?.totals.riskReports ?? 0 },
          { label: 'Audit Events', val: analytics?.totals.auditEvents ?? 0 },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border border-slate-800 bg-[#0D1424] p-4">
            <p className="text-xs text-slate-400">{k.label}</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-white mt-1">{k.val}</p>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
          <h2 className="text-base font-semibold text-white">Verification Outcomes</h2>
          <VerificationTrendChart data={overviewCharts?.verificationBreakdown || []} />
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
          <h2 className="text-base font-semibold text-white">Credential Categories</h2>
          <CategoryDistributionChart data={overviewCharts?.categoryChart || []} />
        </div>
      </div>

      {/* Tabbed Tables */}
      <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'verifications' as const, label: 'Verification Log' },
              { id: 'audits' as const, label: 'System Audit Logs' },
              ...(user.role === 'platform_admin' ? [{ id: 'users' as const, label: 'User Governance' }] : []),
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
                  tab === t.id ? 'bg-cyan-500 text-slate-950' : 'border border-slate-700 bg-slate-900 text-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter records..."
              className="w-full rounded-lg border border-slate-700 bg-[#070B14] pl-8 pr-3 py-1.5 text-xs text-white"
            />
          </div>
        </div>

        {tab === 'verifications' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-4">Credential</th>
                  <th className="py-2 pr-4">Method</th>
                  <th className="py-2 pr-4">Source Platform</th>
                  <th className="py-2 pr-4">Outcome</th>
                  <th className="py-2 pr-4">Verifier</th>
                  <th className="py-2 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {(analytics?.verifications || [])
                  .filter((v) => !search || v.credentialCode.toLowerCase().includes(search.toLowerCase()))
                  .map((v) => (
                    <tr key={v.id} className="hover:bg-slate-900/40">
                      <td className="py-2.5 pr-4 font-mono text-cyan-300">{v.credentialCode}</td>
                      <td className="py-2.5 pr-4 text-slate-300">{v.method}</td>
                      <td className="py-2.5 pr-4 text-slate-300">{v.sourcePlatform || 'TrustChain Registry'}</td>
                      <td className="py-2.5 pr-4"><StatusBadge status={v.resultStatus} /></td>
                      <td className="py-2.5 pr-4 text-slate-400">{v.verifierLabel || 'Public'}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-400">
                        {new Date(v.verifiedAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'audits' && (
          <div className="space-y-2 max-h-96 overflow-y-auto text-xs">
            {(analytics?.auditLogs || [])
              .filter(
                (l) =>
                  !search ||
                  l.action.toLowerCase().includes(search.toLowerCase()) ||
                  l.details.toLowerCase().includes(search.toLowerCase())
              )
              .map((l) => (
                <div key={l.id} className="rounded-lg border border-slate-800 bg-[#070B14] p-3 flex flex-wrap justify-between gap-2">
                  <div>
                    <p className="font-mono text-cyan-300 font-semibold">
                      {l.action} · {l.targetId}
                    </p>
                    <p className="text-slate-300 mt-0.5">{l.details}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">Actor: {l.actorEmail}</p>
                  </div>
                  <span className="font-mono tabular-nums text-slate-500">
                    {new Date(l.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
          </div>
        )}

        {tab === 'users' && user.role === 'platform_admin' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-4">Name</th>
                  <th className="py-2 pr-4">Email</th>
                  <th className="py-2 pr-4">Role</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {adminUsers.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 pr-4 text-white">{u.fullName}</td>
                    <td className="py-2.5 pr-4 font-mono text-slate-300">{u.email}</td>
                    <td className="py-2.5 pr-4 text-slate-300">{u.role}</td>
                    <td className="py-2.5 pr-4">{u.isActive ? 'Active' : 'Suspended'}</td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleUser(u.id)}
                        className="inline-flex items-center gap-1 rounded border border-slate-700 px-2.5 py-1 text-slate-200 hover:bg-slate-800"
                      >
                        <ShieldAlert className="w-3 h-3" />
                        <span>{u.isActive ? 'Suspend' : 'Activate'}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
