import React from 'react';
import { motion } from 'motion/react';

export interface VerificationBreakdownPoint {
  status: string;
  count: number;
}

export interface CategoryChartPoint {
  category: string;
  count: number;
}

export const VerificationTrendChart: React.FC<{ data: VerificationBreakdownPoint[] }> = ({ data }) => {
  const maxVal = Math.max(1, ...data.map((d) => d.count));

  const colorForStatus = (status: string) => {
    switch (status) {
      case 'VALID':
        return 'bg-emerald-500';
      case 'TAMPERED':
        return 'bg-rose-500';
      case 'REVOKED':
        return 'bg-orange-500';
      case 'PENDING_VERIFICATION':
        return 'bg-amber-400';
      case 'UNTRUSTED_ISSUER':
        return 'bg-amber-600';
      default:
        return 'bg-slate-500';
    }
  };

  const labelForStatus = (status: string) => {
    switch (status) {
      case 'VALID':
        return 'Verified';
      case 'TAMPERED':
        return 'Tampered';
      case 'REVOKED':
        return 'Revoked';
      case 'PENDING_VERIFICATION':
        return 'Pending';
      case 'UNTRUSTED_ISSUER':
        return 'Untrusted';
      default:
        return 'Not Found';
    }
  };

  return (
    <div className="space-y-3">
      {data.map((item, idx) => {
        const pct = Math.max(4, Math.round((item.count / maxVal) * 100));
        return (
          <div key={item.status} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 font-medium">{labelForStatus(item.status)}</span>
              <span className="font-mono tabular-nums text-white font-semibold">{item.count}</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-800/90 overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: item.count === 0 ? '0%' : `${pct}%` }}
                transition={{ duration: 0.45, delay: idx * 0.04 }}
                className={`h-full rounded-full ${colorForStatus(item.status)}`}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const CategoryDistributionChart: React.FC<{ data: CategoryChartPoint[] }> = ({ data }) => {
  const total = Math.max(
    1,
    data.reduce((acc, item) => acc + item.count, 0)
  );
  const accents = ['bg-cyan-400', 'bg-blue-500', 'bg-violet-500', 'bg-emerald-400', 'bg-amber-400', 'bg-indigo-400'];

  if (data.length === 0) {
    return <p className="text-xs text-slate-400 py-8 text-center">No credential category records available yet.</p>;
  }

  return (
    <div className="space-y-3.5">
      {/* Stacked Proportion Strip */}
      <div className="flex h-3 w-full rounded-full overflow-hidden bg-slate-800">
        {data.map((item, idx) => (
          <div
            key={item.category}
            title={`${item.category}: ${item.count}`}
            className={`${accents[idx % accents.length]} h-full`}
            style={{ width: `${Math.max(4, Math.round((item.count / total) * 100))}%` }}
          />
        ))}
      </div>

      {/* Category Table */}
      <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 pt-1">
        {data.map((item, idx) => (
          <div key={item.category} className="flex items-center justify-between text-xs border-b border-slate-800/60 pb-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className={`w-2.5 h-2.5 rounded-sm shrink-0 ${accents[idx % accents.length]}`} />
              <span className="text-slate-300 truncate">{item.category}</span>
            </div>
            <span className="font-mono tabular-nums font-semibold text-white">
              {item.count} <span className="text-slate-500 font-normal">({Math.round((item.count / total) * 100)}%)</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const RiskScoreGauge: React.FC<{ score: number; riskLevel?: string }> = ({ score, riskLevel }) => {
  const clamped = Math.max(0, Math.min(100, score));
  const tone =
    clamped <= 30 ? 'text-emerald-400 stroke-emerald-400' : clamped <= 60 ? 'text-amber-300 stroke-amber-400' : 'text-rose-400 stroke-rose-400';
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex items-center gap-4">
      <div className="relative w-20 h-20 flex items-center justify-center shrink-0">
        <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80">
          <circle cx="40" cy="40" r={radius} strokeWidth="6" fill="none" className="stroke-slate-800" />
          <circle
            cx="40"
            cy="40"
            r={radius}
            strokeWidth="6"
            fill="none"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className={tone}
          />
        </svg>
        <span className={`absolute font-mono tabular-nums text-lg font-bold ${tone.split(' ')[0]}`}>{clamped}</span>
      </div>
      <div>
        <p className="text-xs text-slate-400">AI Document Risk Score</p>
        <p className={`text-sm font-bold ${tone.split(' ')[0]}`}>
          {riskLevel || (clamped <= 30 ? 'LOW' : clamped <= 60 ? 'MEDIUM' : 'HIGH')} RISK
        </p>
        <p className="text-[11px] text-slate-500 mt-0.5">Advisory screening only · never overrides crypto verdict</p>
      </div>
    </div>
  );
};
