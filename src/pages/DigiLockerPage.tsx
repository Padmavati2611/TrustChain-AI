import React, { useEffect, useState } from 'react';
import { Landmark, ExternalLink, ShieldAlert, CheckCircle2, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';

export const DigiLockerPage: React.FC = () => {
  const { user, apiFetch } = useAuth();
  const { notify } = useToast();
  const [statusData, setStatusData] = useState<{
    provider: string;
    status: string;
    statusLabel: string;
    isConfigured: boolean;
    isConnected: boolean;
    consentGranted: boolean;
    lastSyncAt: string | null;
    officialPortals: { digilocker: string; nad: string; verifier: string };
    availableCredentialTypes: string[];
    disclaimer: string;
    logs: Array<{ timestamp: string; event: string; status: string }>;
  } | null>(null);
  const [sampleResult, setSampleResult] = useState<Record<string, unknown> | null>(null);

  const loadStatus = () => {
    fetch('/api/integrations/digilocker/status')
      .then((r) => r.json())
      .then(setStatusData)
      .catch(() => undefined);
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const handleConnect = async () => {
    if (!user) {
      notify('Please sign in first to initiate an integration connection.', 'info');
      return;
    }
    const res = await apiFetch('/api/integrations/digilocker/connect', { method: 'POST' });
    const d = await res.json();
    if (d.authorizationUrl) {
      notify('Authorization URL ready for official DigiLocker consent flow.', 'success');
    } else {
      notify(d.message || 'API credentials not configured.', 'info');
      loadStatus();
    }
  };

  const handleDisconnect = async () => {
    if (!user) return;
    const res = await apiFetch('/api/integrations/digilocker/disconnect', { method: 'POST' });
    if (res.ok) {
      setStatusData(await res.json());
      notify('DigiLocker integration disconnected.', 'info');
    }
  };

  const handleExploreSample = async () => {
    const res = await fetch('/api/integrations/digilocker/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credentialCode: 'TC-10004' }),
    });
    if (res.ok) setSampleResult(await res.json());
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 space-y-8">
      <div>
        <p className="text-xs font-semibold text-cyan-400">Government Academic Credential Readiness</p>
        <h1 className="text-3xl font-bold text-white mt-1">DigiLocker &amp; NAD Integration</h1>
        <p className="text-sm text-slate-300 mt-2 max-w-3xl leading-relaxed">
          Modular <code className="font-mono text-cyan-300">digilockerService</code> built for authorized OAuth 2.0 consent-based verification with India&apos;s DigiLocker and National Academic Depository (NAD) ecosystem.
        </p>
      </div>

      {/* Transparency & Compliance Notice */}
      <div className="rounded-xl border border-amber-500/40 bg-amber-950/25 p-5 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-100 space-y-1 leading-relaxed">
          <p className="font-semibold">Official Integration &amp; Non-Affiliation Disclosure</p>
          <p>
            {statusData?.disclaimer ||
              'TrustChain AI does not scrape DigiLocker, bypass consent, or claim official partnership. Government-verified credentials are never displayed in Demo Mode.'}
          </p>
        </div>
      </div>

      {statusData && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white flex items-center gap-2">
                <Landmark className="w-4 h-4 text-cyan-400" />
                <span>Integration Status</span>
              </h2>
              <StatusBadge status={statusData.status} />
            </div>

            <dl className="space-y-2.5 text-xs">
              <div>
                <dt className="text-slate-400">Current State</dt>
                <dd className="text-white font-medium mt-0.5">{statusData.statusLabel}</dd>
              </div>
              <div>
                <dt className="text-slate-400">API Credentials Configured</dt>
                <dd className="text-slate-200 mt-0.5">{statusData.isConfigured ? 'Yes (Server Env Configured)' : 'No (Pending Authorized Credentials)'}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Last Successful Synchronization</dt>
                <dd className="font-mono text-slate-300 mt-0.5">{statusData.lastSyncAt || 'Not synchronized yet'}</dd>
              </div>
            </dl>

            <div className="pt-3 border-t border-slate-800 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleConnect}
                disabled={!statusData.isConfigured}
                title={statusData.isConfigured ? 'Connect with DigiLocker OAuth' : 'Configure DIGILOCKER_CLIENT_ID & SECRET to enable live connection'}
                className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {statusData.isConfigured ? 'Connect DigiLocker OAuth' : 'Connect (Requires API Credentials)'}
              </button>
              <button
                type="button"
                onClick={handleDisconnect}
                className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs text-slate-200 hover:bg-slate-800"
              >
                Disconnect
              </button>
              <button
                type="button"
                onClick={handleExploreSample}
                className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/15 px-4 py-2 text-xs font-medium text-violet-200 hover:bg-violet-500/25"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Explore Sample Schema</span>
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
            <h2 className="text-base font-semibold text-white">Supported Credential Types &amp; Official Portals</h2>
            <ul className="space-y-1.5 text-xs text-slate-300">
              {statusData.availableCredentialTypes.map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span>{t}</span>
                </li>
              ))}
            </ul>

            <div className="pt-3 border-t border-slate-800 space-y-1.5 text-xs">
              <p className="text-slate-400 font-medium">Official Government Portals:</p>
              <a href={statusData.officialPortals.digilocker} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-cyan-400 hover:underline">
                <span>DigiLocker Portal</span><ExternalLink className="w-3 h-3" />
              </a>
              <a href={statusData.officialPortals.nad} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-cyan-400 hover:underline">
                <span>National Academic Depository (NAD)</span><ExternalLink className="w-3 h-3" />
              </a>
              <a href={statusData.officialPortals.verifier} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-cyan-400 hover:underline">
                <span>NAD Verifier Information</span><ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>
      )}

      {sampleResult && (
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Sample Schema Response Preview</h3>
            <span className="text-xs font-semibold text-amber-300">DEMO DATA — NOT AN OFFICIAL GOVERNMENT VERIFICATION</span>
          </div>
          <pre className="rounded-lg border border-slate-800 bg-[#070B14] p-4 text-xs font-mono text-cyan-300 overflow-x-auto">
            {JSON.stringify(sampleResult, null, 2)}
          </pre>
        </div>
      )}

      {/* Integration Logs */}
      <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-3">
        <h3 className="text-base font-semibold text-white">Integration Audit Logs</h3>
        <div className="space-y-2 text-xs">
          {(statusData?.logs || []).map((log, i) => (
            <div key={i} className="rounded border border-slate-800 bg-[#070B14] p-3 flex flex-wrap justify-between gap-2">
              <span className="text-slate-200">{log.event}</span>
              <span className="font-mono text-slate-400">{new Date(log.timestamp).toLocaleString()} · {log.status}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
