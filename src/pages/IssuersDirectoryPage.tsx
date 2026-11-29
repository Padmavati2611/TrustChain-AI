import React, { useEffect, useState, useCallback } from 'react';
import { Building2, Search, CheckCircle2, Ban, Landmark, Cpu } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';

interface IssuerEntry {
  id: number;
  issuerCode: string;
  issuerName: string;
  institutionName: string;
  issuerType: string;
  officialDomain: string;
  verificationMethod: string;
  authorizationStatus: string;
  trustStatus: string;
  onChainRegistered: boolean;
  walletAddress: string;
  isDemo: boolean;
}

interface AdapterEntry {
  name: string;
  platformName: string;
  nativeCryptographicVerification: boolean;
}

export const IssuersDirectoryPage: React.FC<{ onNavigate: (path: string) => void; realtimeSignal: number }> = ({
  onNavigate,
  realtimeSignal,
}) => {
  const { user, apiFetch } = useAuth();
  const { notify } = useToast();
  const [issuersList, setIssuersList] = useState<IssuerEntry[]>([]);
  const [adapters, setAdapters] = useState<AdapterEntry[]>([]);
  const [dlStatus, setDlStatus] = useState<{ status: string; statusLabel: string; isConfigured: boolean; message: string } | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  const loadDirectory = useCallback(async () => {
    const [dirRes, dlRes] = await Promise.all([
      fetch('/api/issuers/directory'),
      fetch('/api/integrations/digilocker/status'),
    ]);
    if (dirRes.ok) {
      const d = await dirRes.json();
      setIssuersList(d.issuers || []);
      setAdapters(d.adapters || []);
    }
    if (dlRes.ok) {
      setDlStatus(await dlRes.json());
    }
  }, []);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory, realtimeSignal]);

  const handleAdminAction = async (id: number, action: 'approve' | 'suspend') => {
    const res = await apiFetch(`/api/admin/issuers/${id}/${action}`, { method: 'POST' });
    const d = await res.json();
    if (res.ok) {
      notify(`Issuer ${action === 'approve' ? 'approved' : 'suspended'} and updated on-chain.`, 'success');
      loadDirectory();
    } else {
      notify(d.error || 'Action failed', 'error');
    }
  };

  const filtered = issuersList.filter((i) => {
    const matchesStatus = statusFilter === 'All' ? true : i.authorizationStatus === statusFilter.toLowerCase();
    const q = search.trim().toLowerCase();
    const matchesQ =
      !q ||
      i.issuerName.toLowerCase().includes(q) ||
      i.issuerCode.toLowerCase().includes(q) ||
      i.officialDomain.toLowerCase().includes(q);
    return matchesStatus && matchesQ;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-cyan-400">Feature 12 · Trusted Registry &amp; Verification Adapters</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white mt-1">Issuer Trust Directory</h1>
          <p className="text-xs text-slate-400 mt-1">
            Inspect verified universities, authorized companies, official domains, Ed25519 keys, and platform verification adapters.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('/digilocker')}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
        >
          <Landmark className="w-3.5 h-3.5 text-cyan-400" />
          <span>DigiLocker &amp; NAD Inspector</span>
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3 justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search issuer name, domain, or ID..."
              className="w-full rounded-lg border border-slate-700 bg-[#070B14] pl-9 pr-3 py-2 text-xs text-white"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {['All', 'Approved', 'Pending', 'Suspended'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  statusFilter === st ? 'bg-cyan-500 text-slate-950 font-semibold' : 'bg-slate-900 text-slate-300 hover:text-white'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 pr-4">Issuer ID</th>
                <th className="py-2.5 pr-4">Issuer / Institution</th>
                <th className="py-2.5 pr-4">Official Domain</th>
                <th className="py-2.5 pr-4">Verification Method</th>
                <th className="py-2.5 pr-4">Trust Status</th>
                {user?.role === 'platform_admin' && <th className="py-2.5 text-right">Governance</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filtered.map((iss) => (
                <tr key={iss.id} className="hover:bg-slate-900/40">
                  <td className="py-3 pr-4 font-mono text-cyan-300 whitespace-nowrap">{iss.issuerCode}</td>
                  <td className="py-3 pr-4">
                    <p className="font-semibold text-white">{iss.issuerName}</p>
                    <p className="text-[11px] text-slate-400">{iss.issuerType}</p>
                  </td>
                  <td className="py-3 pr-4 font-mono text-slate-300">{iss.officialDomain}</td>
                  <td className="py-3 pr-4 text-slate-300">{iss.verificationMethod}</td>
                  <td className="py-3 pr-4 whitespace-nowrap">
                    <StatusBadge status={iss.authorizationStatus} />
                  </td>
                  {user?.role === 'platform_admin' && (
                    <td className="py-3 text-right whitespace-nowrap space-x-2">
                      {iss.authorizationStatus !== 'approved' ? (
                        <button
                          type="button"
                          onClick={() => handleAdminAction(iss.id, 'approve')}
                          className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2.5 py-1 text-emerald-300 hover:bg-emerald-500/30"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Approve</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleAdminAction(iss.id, 'suspend')}
                          className="inline-flex items-center gap-1 rounded bg-orange-500/20 px-2.5 py-1 text-orange-300 hover:bg-orange-500/30"
                        >
                          <Ban className="w-3 h-3" />
                          <span>Suspend</span>
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Platform Adapters & DigiLocker */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <Cpu className="w-4 h-4 text-cyan-400" />
            <span>Universal Platform Verification Adapters</span>
          </h2>
          <div className="divide-y divide-slate-800/70 text-xs">
            {adapters.map((a) => (
              <div key={a.name} className="py-2.5 flex items-center justify-between gap-3">
                <div>
                  <p className="font-medium text-white">{a.platformName}</p>
                  <p className="font-mono text-[11px] text-slate-400">{a.name}</p>
                </div>
                <span className={a.nativeCryptographicVerification ? 'text-emerald-400 font-medium' : 'text-amber-300'}>
                  {a.nativeCryptographicVerification ? 'Native Ed25519 + EVM' : 'External Adapter (Honest Disclosure)'}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-3">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <Building2 className="w-4 h-4 text-violet-400" />
            <span>DigiLocker &amp; NAD Consent Status</span>
          </h2>
          <div className="rounded-lg border border-slate-800 bg-[#070B14] p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Integration Mode</span>
              <span className="font-semibold text-amber-300">{dlStatus?.statusLabel || 'Demo Mode'}</span>
            </div>
            <p className="text-slate-300 leading-relaxed">
              {dlStatus?.message ||
                'External DigiLocker OAuth credentials are not configured. Sample NAD records remain transparently labelled DEMO DATA.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
