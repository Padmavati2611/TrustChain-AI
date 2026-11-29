import React, { useEffect, useState, useCallback } from 'react';
import { Blocks, Search, ShieldCheck } from 'lucide-react';
import { HeroBlockchain3D } from '../components/HeroBlockchain3D.tsx';

interface BlockchainTx {
  id: number;
  txHash: string;
  actionType: string;
  credentialCode: string | null;
  credentialHash: string | null;
  issuerWallet: string | null;
  blockNumber: number;
  network: string;
  isDemo: boolean;
  createdAt: string;
}

export const BlockchainExplorerPage: React.FC<{ onNavigate: (path: string) => void; realtimeSignal: number }> = ({
  onNavigate,
  realtimeSignal,
}) => {
  const [status, setStatus] = useState<{
    mode: string;
    network: string;
    contractAddress: string;
    statusMessage: string;
  } | null>(null);
  const [txs, setTxs] = useState<BlockchainTx[]>([]);
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('All');

  const loadExplorer = useCallback(async () => {
    const [stRes, txRes] = await Promise.all([
      fetch('/api/blockchain/status'),
      fetch('/api/blockchain/transactions'),
    ]);
    if (stRes.ok) setStatus(await stRes.json());
    if (txRes.ok) {
      const d = await txRes.json();
      setTxs(d.transactions || []);
    }
  }, []);

  useEffect(() => {
    loadExplorer();
  }, [loadExplorer, realtimeSignal]);

  const filtered = txs.filter((tx) => {
    const matchesAction = actionFilter === 'All' ? true : tx.actionType === actionFilter;
    const q = search.trim().toLowerCase();
    const matchesQ =
      !q ||
      tx.txHash.toLowerCase().includes(q) ||
      (tx.credentialCode || '').toLowerCase().includes(q) ||
      (tx.credentialHash || '').toLowerCase().includes(q);
    return matchesAction && matchesQ;
  });

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold text-cyan-400">Feature 07 · TrustChainRegistry.sol Proof Ledger</p>
        <h1 className="text-2xl sm:text-3xl font-bold text-white mt-1">Blockchain Proof Explorer</h1>
        <p className="text-xs text-slate-400 mt-1">
          Inspect privacy-safe cryptographic credential hashes, issuer registrations, and on-chain revocations. Zero PII is stored on-chain.
        </p>
      </div>

      {/* Network Topology + Status */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0D1424] p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-violet-400">
              <Blocks className="w-5 h-5" />
              <h2 className="text-base font-semibold text-white">Registry Smart Contract Status</h2>
            </div>
            <dl className="space-y-3 text-xs">
              <div>
                <dt className="text-slate-400">Execution Mode</dt>
                <dd className="font-semibold text-amber-300 mt-0.5">{status?.mode || 'Demo Blockchain Mode'}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Network / Chain</dt>
                <dd className="text-slate-200 mt-0.5">{status?.network || 'EVM Compatible Registry'}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Contract Address (TrustChainRegistry.sol)</dt>
                <dd className="font-mono text-cyan-300 break-all mt-0.5">{status?.contractAddress}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Transparency Notice</dt>
                <dd className="text-slate-300 leading-relaxed mt-0.5">{status?.statusMessage}</dd>
              </div>
            </dl>
          </div>
          <div className="pt-3 border-t border-slate-800 text-xs text-slate-400">
            Total Recorded Proof Events: <span className="font-mono tabular-nums text-white font-semibold">{txs.length}</span>
          </div>
        </div>

        <div className="lg:col-span-7 flex items-stretch">
          <HeroBlockchain3D />
        </div>
      </div>

      {/* Ledger Table */}
      <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3 justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by TX hash, credential ID, or SHA-256 hash..."
              className="w-full rounded-lg border border-slate-700 bg-[#070B14] pl-9 pr-3 py-2 text-xs text-white"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {['All', 'ISSUE_CREDENTIAL', 'REVOKE_CREDENTIAL', 'REGISTER_ISSUER', 'SUSPEND_ISSUER'].map((act) => (
              <button
                key={act}
                type="button"
                onClick={() => setActionFilter(act)}
                className={`rounded-md px-2.5 py-1.5 text-[11px] font-medium ${
                  actionFilter === act ? 'bg-cyan-500 text-slate-950 font-semibold' : 'bg-slate-900 text-slate-300 hover:text-white'
                }`}
              >
                {act}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 pr-4">Block</th>
                <th className="py-2.5 pr-4">Action</th>
                <th className="py-2.5 pr-4">Credential</th>
                <th className="py-2.5 pr-4">Transaction Hash</th>
                <th className="py-2.5 pr-4">Credential Hash</th>
                <th className="py-2.5 text-right">Verify</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filtered.map((tx) => (
                <tr key={tx.id} className="hover:bg-slate-900/40">
                  <td className="py-3 pr-4 font-mono tabular-nums text-slate-300 whitespace-nowrap">#{tx.blockNumber}</td>
                  <td className="py-3 pr-4 font-mono text-white whitespace-nowrap">{tx.actionType}</td>
                  <td className="py-3 pr-4 font-mono text-cyan-300 whitespace-nowrap">{tx.credentialCode || '—'}</td>
                  <td className="py-3 pr-4 font-mono text-slate-300 max-w-[190px] truncate">{tx.txHash}</td>
                  <td className="py-3 pr-4 font-mono text-slate-400 max-w-[160px] truncate">{tx.credentialHash || '—'}</td>
                  <td className="py-3 text-right whitespace-nowrap">
                    {tx.credentialCode ? (
                      <button
                        type="button"
                        onClick={() => onNavigate(`/verify/${tx.credentialCode}`)}
                        className="inline-flex items-center gap-1 text-cyan-400 hover:underline"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Inspect</span>
                      </button>
                    ) : (
                      <span className="text-slate-500">System TX</span>
                    )}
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
