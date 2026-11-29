import React, { useEffect, useState, useCallback } from 'react';
import {
  FileUp,
  QrCode,
  ShieldCheck,
  FilePlus2,
  FolderCheck,
  Building2,
  Blocks,
  AlertTriangle,
  ArrowUpRight,
  UserCheck,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { VerificationTrendChart, CategoryDistributionChart } from '../components/Charts.tsx';

interface OverviewPageProps {
  onNavigate: (path: string) => void;
  realtimeSignal: number;
}

interface OverviewPayload {
  kpis: {
    totalCredentials: number;
    verifiedCredentials: number;
    pendingVerification: number;
    revokedCredentials: number;
    suspiciousCredentials: number;
    totalVerificationRequests: number;
    approvedIssuers: number;
    pendingIssuers: number;
    verificationSuccessRate: number;
  };
  recentVerifications: Array<{
    id: number;
    credentialCode: string;
    method: string;
    resultStatus: string;
    sourcePlatform?: string | null;
    verifiedAt: string;
  }>;
  recentCredentials: Array<{
    id: number;
    credentialCode: string;
    studentName: string;
    title: string;
    category: string;
    issuerName: string;
    issueDate: string;
    verificationStatus: string;
  }>;
  blockchainActivity: Array<{
    id: number;
    txHash: string;
    actionType: string;
    credentialCode: string | null;
    blockNumber: number;
    isDemo: boolean;
  }>;
  blockchainStatus: {
    mode: string;
    network: string;
    contractAddress: string;
  };
  securityAlerts: Array<{
    id: string;
    severity: string;
    title: string;
    detail: string;
    credentialCode: string | null;
    timestamp: string;
  }>;
  verificationBreakdown: Array<{ status: string; count: number }>;
  categoryChart: Array<{ category: string; count: number }>;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({ onNavigate, realtimeSignal }) => {
  const { user, apiFetch, loginDemoRole } = useAuth();
  const { notify } = useToast();
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [portfolioSlug, setPortfolioSlug] = useState<string>('aarav-kulkarni');

  const loadOverview = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await apiFetch('/api/dashboard/overview');
      if (res.ok) {
        setData(await res.json());
      }
      if (user.role === 'student') {
        const stRes = await apiFetch('/api/student/portfolio');
        if (stRes.ok) {
          const stData = await stRes.json();
          if (stData?.settings?.slug) setPortfolioSlug(stData.settings.slug);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [user, apiFetch]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview, realtimeSignal]);

  const handleQuickDemo = async (email: string) => {
    try {
      const u = await loginDemoRole(email);
      notify(`Signed in as ${u.fullName} (${u.role})`, 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Demo sign-in failed', 'error');
    }
  };

  const quickActions = [
    { label: 'Upload Certificate', icon: FileUp, path: '/dashboard/upload', accent: 'bg-cyan-500 text-slate-950 hover:bg-cyan-400' },
    { label: 'Scan QR Code', icon: QrCode, path: '/dashboard/qr-scanner', accent: 'border border-slate-700 bg-slate-900 text-white hover:bg-slate-800' },
    { label: 'Verify Credential', icon: ShieldCheck, path: '/dashboard/verify', accent: 'border border-slate-700 bg-slate-900 text-white hover:bg-slate-800' },
    { label: 'Issue Credential', icon: FilePlus2, path: '/dashboard/issue', accent: 'border border-slate-700 bg-slate-900 text-white hover:bg-slate-800' },
    {
      label: 'View My Portfolio',
      icon: FolderCheck,
      path: user?.role === 'student' ? `/portfolio/${portfolioSlug}` : '/dashboard/my-credentials',
      accent: 'border border-slate-700 bg-slate-900 text-white hover:bg-slate-800',
    },
    { label: 'Manage Issuers', icon: Building2, path: '/dashboard/issuers', accent: 'border border-slate-700 bg-slate-900 text-white hover:bg-slate-800' },
  ];

  if (!user) {
    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-7 space-y-5">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold text-cyan-400">TrustChain AI Workspace</p>
            <h1 className="text-2xl sm:text-3xl font-bold text-white">Welcome to TrustChain AI Verification Platform</h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Sign in or choose a 1-click demo persona to view live PostgreSQL metrics, issue signed credentials, inspect AI Risk Intelligence, and manage approvals. You can also use Upload Certificate, QR Scanner, Verify Credential, Issuers, and Blockchain Explorer immediately without logging in.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {quickActions.map((qa) => {
              const Icon = qa.icon;
              return (
                <button
                  key={qa.label}
                  type="button"
                  onClick={() => onNavigate(qa.path)}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${qa.accent}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{qa.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-white flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-cyan-400" />
                <span>Start Instant Demo Workspace Session</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">Select any role to unlock its live dashboard KPIs and actions.</p>
            </div>
            <button type="button" onClick={() => onNavigate('/login')} className="text-xs text-cyan-400 hover:underline">
              Standard Sign In →
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              { name: 'Aarav Kulkarni', role: 'Student', email: 'aarav.student@trustchain.demo' },
              { name: 'Apex Registrar', role: 'Institution Admin', email: 'registrar@apexinstitute.demo' },
              { name: 'Nebula Cloud HR', role: 'Authorized Issuer', email: 'issuer@nebulacloud.demo' },
              { name: 'AetherTech Hiring', role: 'Recruiter', email: 'recruiter@aethertech.demo' },
              { name: 'Platform Admin', role: 'System Admin', email: 'admin@trustchain.demo' },
            ].map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => handleQuickDemo(acc.email)}
                className="rounded-lg border border-slate-800 bg-[#070B14] p-3.5 text-left hover:border-cyan-500/50 transition-colors"
              >
                <p className="text-xs font-semibold text-cyan-400">{acc.role}</p>
                <p className="text-sm font-semibold text-white mt-0.5">{acc.name}</p>
                <p className="text-[11px] font-mono text-slate-500 truncate mt-1">{acc.email}</p>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const kpiCards = [
    { label: 'Total Credentials', val: data?.kpis.totalCredentials ?? 0, tone: 'text-white' },
    { label: 'Verified Credentials', val: data?.kpis.verifiedCredentials ?? 0, tone: 'text-emerald-400' },
    { label: 'Pending Verification', val: data?.kpis.pendingVerification ?? 0, tone: 'text-amber-300' },
    { label: 'Revoked Credentials', val: data?.kpis.revokedCredentials ?? 0, tone: 'text-orange-400' },
    { label: 'Suspicious / Risk Alerts', val: data?.kpis.suspiciousCredentials ?? 0, tone: 'text-rose-400' },
    { label: 'Verification Requests', val: data?.kpis.totalVerificationRequests ?? 0, tone: 'text-cyan-300' },
    { label: 'Approved / Pending Issuers', val: `${data?.kpis.approvedIssuers ?? 0} / ${data?.kpis.pendingIssuers ?? 0}`, tone: 'text-blue-300' },
    { label: 'Verification Success Rate', val: `${data?.kpis.verificationSuccessRate ?? 100}%`, tone: 'text-emerald-300' },
  ];

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="space-y-6">
      {/* Welcome & 6 Quick Actions */}
      <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-cyan-400">
              Security Operations Overview · {user.organizationName || 'TrustChain Network'}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-white mt-1">Welcome back, {user.fullName}</h1>
            <p className="text-xs text-slate-400 mt-1">
              {data?.blockchainStatus.mode || 'Blockchain Registry Active'} · Contract {data?.blockchainStatus.contractAddress?.slice(0, 14) || '...'}
            </p>
          </div>
          {loading && <span className="text-xs text-slate-400">Syncing telemetry...</span>}
        </div>

        <div className="flex flex-wrap gap-2.5">
          {quickActions.map((qa) => {
            const Icon = qa.icon;
            return (
              <button
                key={qa.label}
                type="button"
                onClick={() => onNavigate(qa.path)}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${qa.accent}`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{qa.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 8 KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {kpiCards.map((k) => (
          <div key={k.label} className="rounded-xl border border-slate-800 bg-[#0D1424] p-4">
            <p className="text-xs text-slate-400">{k.label}</p>
            <p className={`text-2xl font-bold font-mono tabular-nums mt-1 ${k.tone}`}>{k.val}</p>
          </div>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white">Verification Outcome Distribution</h3>
            <button type="button" onClick={() => onNavigate('/dashboard/analytics')} className="text-xs text-cyan-400 hover:underline">
              Full Analytics →
            </button>
          </div>
          <VerificationTrendChart data={data?.verificationBreakdown || []} />
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white">Credential Category Breakdown</h3>
            <button type="button" onClick={() => onNavigate('/dashboard/my-credentials')} className="text-xs text-cyan-400 hover:underline">
              Browse All →
            </button>
          </div>
          <CategoryDistributionChart data={data?.categoryChart || []} />
        </div>
      </div>

      {/* Tables: Recent Credentials + Recent Verification Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white">Recent Credentials</h3>
            <button type="button" onClick={() => onNavigate('/dashboard/issue')} className="text-xs text-cyan-400 hover:underline">
              Issue / Manage →
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3">ID</th>
                  <th className="py-2 pr-3">Title</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {(data?.recentCredentials || []).map((c) => (
                  <tr key={c.id} className="hover:bg-slate-900/40">
                    <td className="py-2.5 pr-3 font-mono text-cyan-300 whitespace-nowrap">{c.credentialCode}</td>
                    <td className="py-2.5 pr-3 text-slate-200 max-w-[200px] truncate">{c.title}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <StatusBadge status={c.verificationStatus} />
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onNavigate(`/verify/${c.credentialCode}`)}
                        className="inline-flex items-center gap-1 text-cyan-400 hover:underline"
                      >
                        <span>Verify</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white">Recent Verification Activity</h3>
            <button type="button" onClick={() => onNavigate('/dashboard/verify')} className="text-xs text-cyan-400 hover:underline">
              Run Check →
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3">Code</th>
                  <th className="py-2 pr-3">Method</th>
                  <th className="py-2 pr-3">Outcome</th>
                  <th className="py-2 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {(data?.recentVerifications || []).map((v) => (
                  <tr key={v.id} className="hover:bg-slate-900/40">
                    <td className="py-2.5 pr-3 font-mono text-cyan-300 whitespace-nowrap">{v.credentialCode}</td>
                    <td className="py-2.5 pr-3 text-slate-300 whitespace-nowrap">{v.method}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <StatusBadge status={v.resultStatus} />
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-400 whitespace-nowrap">
                      {new Date(v.verifiedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Security Alerts & Blockchain Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              <span>Security Alerts &amp; Metadata Flags</span>
            </h3>
            <button type="button" onClick={() => onNavigate('/dashboard/ai-risk')} className="text-xs text-cyan-400 hover:underline">
              AI Risk Center →
            </button>
          </div>
          {(data?.securityAlerts || []).length === 0 ? (
            <p className="text-xs text-slate-400 py-4">No active security alerts flagged.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {data!.securityAlerts.map((a) => (
                <div key={a.id} className="rounded-lg border border-slate-800 bg-[#070B14] p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">{a.title}</span>
                    <span className={a.severity === 'HIGH' ? 'text-rose-400 font-mono' : 'text-amber-300 font-mono'}>
                      {a.severity}
                    </span>
                  </div>
                  <p className="text-slate-400">{a.detail}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <Blocks className="w-4 h-4 text-violet-400" />
              <span>Recent Blockchain Activity</span>
            </h3>
            <button type="button" onClick={() => onNavigate('/dashboard/blockchain')} className="text-xs text-cyan-400 hover:underline">
              Explorer →
            </button>
          </div>
          <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
            {(data?.blockchainActivity || []).map((tx) => (
              <div key={tx.id} className="rounded-lg border border-slate-800 bg-[#070B14] p-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-white">
                    {tx.actionType} {tx.credentialCode ? `· ${tx.credentialCode}` : ''}
                  </p>
                  <p className="font-mono text-[11px] text-cyan-300 truncate">{tx.txHash}</p>
                </div>
                <span className="font-mono tabular-nums text-slate-400 shrink-0">#{tx.blockNumber}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </motion.div>
  );
};
