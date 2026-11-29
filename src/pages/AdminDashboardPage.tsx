import React, { useEffect, useState, useCallback } from 'react';
import { CheckCircle2, Ban, ShieldAlert, Blocks, Activity } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';

interface AdminDashboardProps {
  onNavigate: (path: string) => void;
  realtimeSignal: number;
}

export const AdminDashboardPage: React.FC<AdminDashboardProps> = ({ onNavigate, realtimeSignal }) => {
  const { user, apiFetch } = useAuth();
  const { notify } = useToast();

  const [data, setData] = useState<{
    stats: {
      totalUsers: number;
      totalInstitutions: number;
      totalIssuers: number;
      totalCredentials: number;
      verificationRequests: number;
      pendingIssuerApprovals: number;
      revokedCredentials: number;
      aiRiskAlerts: number;
    };
    blockchain: { mode: string; network: string; contractAddress: string };
    digilocker: { status: string; statusLabel: string };
    users: Array<{ id: number; email: string; fullName: string; role: string; organizationName: string | null; isActive: boolean }>;
    issuers: Array<{ id: number; issuerCode: string; issuerName: string; issuerType: string; authorizationStatus: string; walletAddress: string }>;
    riskReports: Array<{ id: number; fileName: string; riskScore: number; riskCategory: string; explanation: string; credentialCode: string | null }>;
    auditLogs: Array<{ id: number; actorEmail: string; action: string; targetId: string; details: string; createdAt: string }>;
  } | null>(null);

  const loadAdmin = useCallback(async () => {
    const res = await apiFetch('/api/admin/dashboard');
    if (res.ok) setData(await res.json());
  }, [apiFetch]);

  useEffect(() => {
    if (user?.role === 'platform_admin') loadAdmin();
  }, [user, realtimeSignal, loadAdmin]);

  if (!user || user.role !== 'platform_admin') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-white">Platform Administrator Console</h1>
        <p className="text-sm text-slate-400">Sign in as Platform Administrator to approve issuers, manage users, and inspect audit logs.</p>
        <button type="button" onClick={() => onNavigate('/login')} className="rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950">
          Sign In
        </button>
      </div>
    );
  }

  const handleIssuerAction = async (id: number, action: 'approve' | 'suspend') => {
    const res = await apiFetch(`/api/admin/issuers/${id}/${action}`, { method: 'POST' });
    const d = await res.json();
    if (res.ok) {
      notify(`Issuer ${action === 'approve' ? 'approved' : 'suspended'} on-chain.`, 'success');
      loadAdmin();
    } else {
      notify(d.error || 'Action failed', 'error');
    }
  };

  const handleToggleUser = async (id: number) => {
    const res = await apiFetch(`/api/admin/users/${id}/toggle-active`, { method: 'POST' });
    if (res.ok) {
      notify('User status updated.', 'success');
      loadAdmin();
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-cyan-400">Platform Governance & Compliance</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white mt-1">Platform Administrator Console</h1>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <Blocks className="w-3.5 h-3.5 text-violet-400" />
            <span>{data?.blockchain.mode}</span>
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-cyan-400" />
            <span>DigiLocker: {data?.digilocker.status}</span>
          </span>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Total Users', val: data?.stats.totalUsers ?? 0 },
          { label: 'Institutions / Companies', val: data?.stats.totalInstitutions ?? 0 },
          { label: 'Total Credentials', val: data?.stats.totalCredentials ?? 0 },
          { label: 'Pending Issuer Approvals', val: data?.stats.pendingIssuerApprovals ?? 0 },
          { label: 'Verification Requests', val: data?.stats.verificationRequests ?? 0 },
          { label: 'Revoked Credentials', val: data?.stats.revokedCredentials ?? 0 },
          { label: 'AI Risk Alerts', val: data?.stats.aiRiskAlerts ?? 0 },
          { label: 'Authorized Issuers', val: data?.stats.totalIssuers ?? 0 },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border border-slate-800 bg-[#0D1424] p-4">
            <p className="text-xs text-slate-400">{k.label}</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-white mt-1">{k.val}</p>
          </div>
        ))}
      </div>

      {/* Issuer Authorization Table */}
      <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
        <h2 className="text-lg font-semibold text-white">Issuer & Organization Authorizations</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2 pr-4">Code</th>
                <th className="py-2 pr-4">Organization</th>
                <th className="py-2 pr-4">Type</th>
                <th className="py-2 pr-4">Wallet</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {(data?.issuers || []).map((iss) => (
                <tr key={iss.id}>
                  <td className="py-3 pr-4 font-mono text-cyan-300">{iss.issuerCode}</td>
                  <td className="py-3 pr-4 font-medium text-white">{iss.issuerName}</td>
                  <td className="py-3 pr-4 text-slate-300">{iss.issuerType}</td>
                  <td className="py-3 pr-4 font-mono text-slate-400">{iss.walletAddress.slice(0, 14)}...</td>
                  <td className="py-3 pr-4"><StatusBadge status={iss.authorizationStatus} /></td>
                  <td className="py-3 text-right space-x-2 whitespace-nowrap">
                    {iss.authorizationStatus !== 'approved' && (
                      <button
                        type="button"
                        onClick={() => handleIssuerAction(iss.id, 'approve')}
                        className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2.5 py-1 text-emerald-300 hover:bg-emerald-500/30"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Approve</span>
                      </button>
                    )}
                    {iss.authorizationStatus === 'approved' && (
                      <button
                        type="button"
                        onClick={() => handleIssuerAction(iss.id, 'suspend')}
                        className="inline-flex items-center gap-1 rounded bg-orange-500/20 px-2.5 py-1 text-orange-300 hover:bg-orange-500/30"
                      >
                        <Ban className="w-3 h-3" />
                        <span>Suspend</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* AI Risk Alerts & Audit Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-3">
          <h3 className="text-base font-semibold text-white flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            <span>AI Risk Screening Reports</span>
          </h3>
          <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
            {(data?.riskReports || []).length === 0 ? (
              <p className="text-slate-400">No document metadata risk reports logged yet.</p>
            ) : (
              data!.riskReports.map((r) => (
                <div key={r.id} className="rounded border border-slate-800 bg-[#070B14] p-3 space-y-1">
                  <div className="flex justify-between">
                    <span className="font-medium text-white">{r.fileName}</span>
                    <span className="font-mono text-amber-300">{r.riskScore}/100 · {r.riskCategory}</span>
                  </div>
                  <p className="text-slate-400">{r.explanation}</p>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-3">
          <h3 className="text-base font-semibold text-white">System Audit Logs</h3>
          <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
            {(data?.auditLogs || []).map((log) => (
              <div key={log.id} className="rounded border border-slate-800 bg-[#070B14] p-3 space-y-0.5">
                <div className="flex justify-between">
                  <span className="font-mono text-cyan-300">{log.action}</span>
                  <span className="text-slate-500">{new Date(log.createdAt).toLocaleString()}</span>
                </div>
                <p className="text-slate-300">{log.details}</p>
                <p className="text-[11px] text-slate-500">Actor: {log.actorEmail}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* User Directory */}
      <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-3">
        <h3 className="text-base font-semibold text-white">User Account Governance</h3>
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
              {(data?.users || []).map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 pr-4 text-white">{u.fullName}</td>
                  <td className="py-2.5 pr-4 font-mono text-slate-300">{u.email}</td>
                  <td className="py-2.5 pr-4 text-slate-300">{u.role}</td>
                  <td className="py-2.5 pr-4">{u.isActive ? 'Active' : 'Suspended'}</td>
                  <td className="py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleToggleUser(u.id)}
                      className="rounded border border-slate-700 px-2.5 py-1 text-slate-200 hover:bg-slate-800"
                    >
                      {u.isActive ? 'Suspend' : 'Reactivate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
