import React from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Ban,
  Clock,
  HelpCircle,
  AlertTriangle,
} from 'lucide-react';

interface StatusBadgeProps {
  status: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  const normalized = status.toUpperCase();

  if (
    normalized === 'VALID' ||
    normalized === 'BLOCKCHAIN VERIFIED' ||
    normalized === 'CRYPTOGRAPHICALLY VERIFIED' ||
    normalized === 'ISSUER VERIFIED' ||
    normalized === 'APPROVED' ||
    normalized === 'CONNECTED'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 whitespace-nowrap">
        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }

  if (normalized === 'TAMPERED' || normalized === 'REJECTED' || normalized === 'CONNECTION ERROR') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400 whitespace-nowrap">
        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }

  if (normalized === 'REVOKED' || normalized === 'SUSPENDED') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-400 whitespace-nowrap">
        <Ban className="w-3.5 h-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }

  if (normalized === 'UNTRUSTED_ISSUER' || normalized === 'UNTRUSTED ISSUER') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        <span>Untrusted Issuer</span>
      </span>
    );
  }

  if (normalized === 'NOT_FOUND' || normalized === 'NOT FOUND') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 whitespace-nowrap">
        <HelpCircle className="w-3.5 h-3.5 shrink-0" />
        <span>Not Found</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300 whitespace-nowrap">
      <Clock className="w-3.5 h-3.5 shrink-0" />
      <span>{status}</span>
    </span>
  );
};
