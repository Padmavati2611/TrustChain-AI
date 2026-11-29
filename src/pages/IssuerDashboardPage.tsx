import React, { useEffect, useState, useCallback } from 'react';
import {
  FilePlus2,
  Upload,
  QrCode,
  Ban,
  CheckCircle2,
  XCircle,
  Blocks,
  Search,
  Download,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { QrModal } from '../components/QrModal.tsx';

interface IssuerDashboardProps {
  onNavigate: (path: string) => void;
  realtimeSignal: number;
}

const CATEGORIES = [
  'Academic',
  'Internship',
  'Research',
  'Project',
  'Course',
  'Training',
  'Hackathon',
  'Workshop',
  'Achievement',
  'Professional Certification',
  'Other',
];

export const IssuerDashboardPage: React.FC<IssuerDashboardProps> = ({ onNavigate, realtimeSignal }) => {
  const { user, apiFetch } = useAuth();
  const { notify } = useToast();

  const [data, setData] = useState<{
    issuer: { issuerCode: string; issuerName: string; authorizationStatus: string; walletAddress: string; onChainRegistered: boolean } | null;
    blockchain: { mode: string; network: string; contractAddress: string; statusMessage: string };
    stats: { totalIssued: number; active: number; revoked: number; pendingApprovals: number; totalVerifications: number };
    credentials: Array<{
      id: number;
      credentialCode: string;
      studentName: string;
      title: string;
      category: string;
      source: string;
      issueDate: string;
      verificationStatus: string;
      revoked: boolean;
      blockchainTxHash: string | null;
    }>;
    recentVerifications: Array<{ id: number; credentialCode: string; method: string; resultStatus: string; verifiedAt: string }>;
    recentTransactions: Array<{ id: number; txHash: string; actionType: string; credentialCode: string | null; blockNumber: number; isDemo: boolean }>;
  } | null>(null);

  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'records' | 'issue' | 'bulk'>('records');
  const [qrTarget, setQrTarget] = useState<{ code: string; title: string } | null>(null);
  const [revokeModal, setRevokeModal] = useState<{ code: string; title: string } | null>(null);
  const [revokeReason, setRevokeReason] = useState('Correction / Administrative Revocation');
  const [reissueModal, setReissueModal] = useState<{ code: string; title: string; studentName: string } | null>(null);
  const [reissueTitle, setReissueTitle] = useState('');
  const [reissueReason, setReissueReason] = useState('Corrected credential details');

  // Issuance form state
  const [studentName, setStudentName] = useState('');
  const [studentEmail, setStudentEmail] = useState('aarav.student@trustchain.demo');
  const [studentCode, setStudentCode] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Internship');
  const [internshipCompany, setInternshipCompany] = useState('');
  const [internshipRole, setInternshipRole] = useState('');
  const [courseOrProgram, setCourseOrProgram] = useState('');
  const [researchTitle, setResearchTitle] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [expiryDate, setExpiryDate] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Bulk CSV state
  const [csvText, setCsvText] = useState(
    'Aarav Kulkarni,aarav.student@trustchain.demo,AIT-2026-0412,Cloud Native Systems Workshop,Workshop,2026-11-20\nAnanya Deshmukh,ananya.student@trustchain.demo,HNU-2026-1108,Zero-Knowledge Proof Seminar,Training,2026-11-22'
  );

  const loadDashboard = useCallback(async () => {
    const res = await apiFetch('/api/issuer/dashboard');
    if (res.ok) setData(await res.json());
  }, [apiFetch]);

  useEffect(() => {
    if (user) loadDashboard();
  }, [user, realtimeSignal, loadDashboard]);

  if (!user || !['institution_admin', 'authorized_issuer', 'platform_admin'].includes(user.role)) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#0D1424] mx-auto max-w-3xl px-6 py-12 text-center space-y-4">
        <h1 className="text-2xl font-bold text-white">Institution &amp; Authorized Issuer Portal</h1>
        <p className="text-sm text-slate-400">
          RBAC Enforcement: Students, recruiters, and unauthenticated visitors cannot issue or sign official credentials. Sign in with an Institution Administrator or Authorized Issuer account (or switch via Demo Roles) to access issuance controls.
        </p>
        <button type="button" onClick={() => onNavigate('/login')} className="rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950">
          Sign In as Issuer
        </button>
      </div>
    );
  }

  const handleIssueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('studentName', studentName);
      fd.append('studentEmail', studentEmail);
      if (studentCode) fd.append('studentCode', studentCode);
      fd.append('title', title);
      fd.append('category', category);
      if (internshipCompany) fd.append('internshipCompany', internshipCompany);
      if (internshipRole) fd.append('internshipRole', internshipRole);
      if (courseOrProgram) fd.append('courseOrProgram', courseOrProgram);
      if (researchTitle) fd.append('researchTitle', researchTitle);
      if (projectTitle) fd.append('projectTitle', projectTitle);
      fd.append('issueDate', issueDate);
      if (expiryDate) fd.append('expiryDate', expiryDate);
      if (description) fd.append('description', description);
      if (file) fd.append('file', file);

      const res = await apiFetch('/api/credentials', { method: 'POST', body: fd });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Issuance failed');
      notify(`Issued ${d.credential.credentialCode} & recorded proof on blockchain.`, 'success');
      setStudentName('');
      setTitle('');
      setDescription('');
      setFile(null);
      setActiveTab('records');
      loadDashboard();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Issuance failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBulkCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const rows = csvText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [sName, sEmail, sCode, cTitle, cCat, cDate] = line.split(',').map((s) => s.trim());
          return { studentName: sName, studentEmail: sEmail, studentCode: sCode, title: cTitle, category: cCat, issueDate: cDate };
        });

      const res = await apiFetch('/api/credentials/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Bulk issuance failed');
      notify(`Bulk issued ${d.issuedCount} credentials with QR codes & blockchain proofs.`, 'success');
      setActiveTab('records');
      loadDashboard();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Bulk issuance failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmPending = async (credentialCode: string, approve: boolean) => {
    const res = await apiFetch('/api/issuer/approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credentialCode, approve }),
    });
    const d = await res.json();
    if (res.ok) {
      notify(approve ? `${credentialCode} signed and verified.` : `${credentialCode} rejected.`, 'success');
      loadDashboard();
    } else {
      notify(d.error || 'Action failed', 'error');
    }
  };

  const handleRevoke = async () => {
    if (!revokeModal) return;
    const res = await apiFetch(`/api/credentials/${revokeModal.code}/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: revokeReason }),
    });
    const d = await res.json();
    if (res.ok) {
      notify(`${revokeModal.code} revoked and recorded on-chain.`, 'info');
      setRevokeModal(null);
      loadDashboard();
    } else {
      notify(d.error || 'Revocation failed', 'error');
    }
  };

  const handleReissue = async () => {
    if (!reissueModal) return;
    const res = await apiFetch(`/api/credentials/${reissueModal.code}/reissue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: reissueTitle || reissueModal.title,
        reason: reissueReason,
      }),
    });
    const d = await res.json();
    if (res.ok) {
      notify(`Reissued corrected credential as ${d.credential.credentialCode} (superseded ${reissueModal.code}).`, 'success');
      setReissueModal(null);
      loadDashboard();
    } else {
      notify(d.error || 'Reissue failed', 'error');
    }
  };

  const filteredCreds = (data?.credentials || []).filter((c) => {
    const q = search.toLowerCase();
    if (!q) return true;
    return c.studentName.toLowerCase().includes(q) || c.title.toLowerCase().includes(q) || c.credentialCode.toLowerCase().includes(q);
  });

  // Activity bar breakdown by verification result
  const verifCounts = ['VALID', 'TAMPERED', 'REVOKED', 'PENDING_VERIFICATION'].map((st) => ({
    label: st,
    count: (data?.recentVerifications || []).filter((v) => v.resultStatus === st).length,
  }));
  const maxBar = Math.max(1, ...verifCounts.map((v) => v.count));

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-cyan-400">Institution & Issuer Operations</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white mt-1">
            {data?.issuer?.issuerName || user.organizationName || 'Issuer Dashboard'}
          </h1>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 mt-1">
            <span>Status: <strong className="text-white">{data?.issuer?.authorizationStatus || 'admin'}</strong></span>
            <span aria-hidden="true">·</span>
            <span>{data?.blockchain.mode}</span>
            {data?.issuer?.walletAddress && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-slate-300">Wallet {data.issuer.walletAddress.slice(0, 12)}...</span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('records')}
            className={`rounded-lg px-4 py-2 text-xs font-semibold ${
              activeTab === 'records' ? 'bg-cyan-500 text-slate-950' : 'border border-slate-700 bg-slate-900 text-slate-200'
            }`}
          >
            Credential Records
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('issue')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold ${
              activeTab === 'issue' ? 'bg-cyan-500 text-slate-950' : 'border border-slate-700 bg-slate-900 text-slate-200'
            }`}
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>Issue Credential</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('bulk')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold ${
              activeTab === 'bulk' ? 'bg-cyan-500 text-slate-950' : 'border border-slate-700 bg-slate-900 text-slate-200'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Bulk CSV Upload</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: 'Total Credentials', val: data?.stats.totalIssued ?? 0, tone: 'text-white' },
          { label: 'Active Verified', val: data?.stats.active ?? 0, tone: 'text-emerald-400' },
          { label: 'Pending Approvals', val: data?.stats.pendingApprovals ?? 0, tone: 'text-amber-300' },
          { label: 'Revoked', val: data?.stats.revoked ?? 0, tone: 'text-orange-400' },
          { label: 'Verifications Logged', val: data?.stats.totalVerifications ?? 0, tone: 'text-cyan-300' },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border border-slate-800 bg-[#0D1424] p-4">
            <p className="text-xs text-slate-400">{k.label}</p>
            <p className={`text-2xl font-bold font-mono tabular-nums mt-1 ${k.tone}`}>{k.val}</p>
          </div>
        ))}
      </div>

      {activeTab === 'issue' && (
        <form onSubmit={handleIssueSubmit} className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-5">
          <div>
            <h2 className="text-lg font-bold text-white">Issue & Sign New Credential</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Generates SHA-256 hash, signs with Ed25519 issuer key, records proof on blockchain, and creates a verification QR code.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Student Full Name *</label>
              <input type="text" required value={studentName} onChange={(e) => setStudentName(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white" />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Student Email (links to portfolio)</label>
              <input type="email" value={studentEmail} onChange={(e) => setStudentEmail(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white" />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Student ID</label>
              <input type="text" value={studentCode} onChange={(e) => setStudentCode(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white" />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs text-slate-300 mb-1">Credential Title *</label>
              <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Applied AI Engineering Internship" className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white" />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Category *</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white">
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
          </div>

          {category === 'Internship' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Internship Company</label>
                <input type="text" value={internshipCompany} onChange={(e) => setInternshipCompany(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white" />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Internship Role</label>
                <input type="text" value={internshipRole} onChange={(e) => setInternshipRole(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white" />
              </div>
            </div>
          )}

          {category === 'Research' && (
            <div>
              <label className="block text-xs text-slate-300 mb-1">Research Paper / Approval Title</label>
              <input type="text" value={researchTitle} onChange={(e) => setResearchTitle(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white" />
            </div>
          )}

          {category === 'Project' && (
            <div>
              <label className="block text-xs text-slate-300 mb-1">Project Title</label>
              <input type="text" value={projectTitle} onChange={(e) => setProjectTitle(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white" />
            </div>
          )}

          {(category === 'Academic' || category === 'Course' || category === 'Training') && (
            <div>
              <label className="block text-xs text-slate-300 mb-1">Course / Degree Program</label>
              <input type="text" value={courseOrProgram} onChange={(e) => setCourseOrProgram(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white" />
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Issue Date</label>
              <input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white" />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Expiry Date (Optional)</label>
              <input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white" />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Certificate PDF (Optional — auto-generated if empty)</label>
              <input type="file" accept=".pdf,application/pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} className="block w-full text-xs text-slate-300 file:mr-2 file:rounded file:border-0 file:bg-slate-800 file:px-3 file:py-1.5 file:text-xs file:text-white" />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Credential Description</label>
            <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white" />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-cyan-500 px-6 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
          >
            {submitting ? 'Signing & Anchoring...' : 'Issue, Sign & Record on Blockchain'}
          </button>
        </form>
      )}

      {activeTab === 'bulk' && (
        <form onSubmit={handleBulkCsv} className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
          <h2 className="text-lg font-bold text-white">Bulk Credential Issuance (CSV)</h2>
          <p className="text-xs text-slate-400">
            Format per line: <code className="font-mono text-cyan-300">studentName,studentEmail,studentCode,title,category,issueDate</code>
          </p>
          <textarea
            rows={5}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-[#070B14] p-3 font-mono text-xs text-slate-200"
          />
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-cyan-500 px-5 py-2.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
          >
            {submitting ? 'Processing Batch...' : 'Issue All CSV Rows'}
          </button>
        </form>
      )}

      {activeTab === 'records' && (
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-white">Issued & Pending Credentials</h2>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student, title, or ID..."
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] pl-9 pr-3 py-1.5 text-xs text-white"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2.5 pr-4">ID</th>
                  <th className="py-2.5 pr-4">Student</th>
                  <th className="py-2.5 pr-4">Credential</th>
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredCreds.map((c) => {
                  const isPending =
                    c.verificationStatus === 'Issuer Confirmation Pending' ||
                    c.verificationStatus === 'Uploaded — Not Verified';
                  return (
                    <tr key={c.id} className="hover:bg-slate-900/40">
                      <td className="py-3 pr-4 font-mono text-cyan-300 whitespace-nowrap">{c.credentialCode}</td>
                      <td className="py-3 pr-4 text-white font-medium whitespace-nowrap">{c.studentName}</td>
                      <td className="py-3 pr-4 text-slate-200 max-w-xs truncate">{c.title}</td>
                      <td className="py-3 pr-4 font-mono tabular-nums text-slate-400 whitespace-nowrap">{c.issueDate}</td>
                      <td className="py-3 pr-4 whitespace-nowrap"><StatusBadge status={c.verificationStatus} /></td>
                      <td className="py-3 text-right whitespace-nowrap space-x-2">
                        {isPending && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleConfirmPending(c.credentialCode, true)}
                              className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-1 text-emerald-300 hover:bg-emerald-500/30"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleConfirmPending(c.credentialCode, false)}
                              className="inline-flex items-center gap-1 rounded bg-rose-500/20 px-2 py-1 text-rose-300 hover:bg-rose-500/30"
                            >
                              <XCircle className="w-3 h-3" />
                              <span>Reject</span>
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setQrTarget({ code: c.credentialCode, title: c.title })}
                          className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-slate-200 hover:bg-slate-800"
                        >
                          <QrCode className="w-3 h-3" />
                          <span>QR</span>
                        </button>
                        <a
                          href={`/api/credentials/${c.credentialCode}/pdf`}
                          className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-slate-200 hover:bg-slate-800"
                        >
                          <Download className="w-3 h-3" />
                          <span>PDF</span>
                        </a>
                        {!isPending && (
                          <button
                            type="button"
                            onClick={() => {
                              setReissueModal({ code: c.credentialCode, title: c.title, studentName: c.studentName });
                              setReissueTitle(c.title);
                            }}
                            className="inline-flex items-center gap-1 rounded border border-cyan-500/40 px-2 py-1 text-cyan-300 hover:bg-cyan-500/20"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Reissue</span>
                          </button>
                        )}
                        {!c.revoked && !isPending && (
                          <button
                            type="button"
                            onClick={() => setRevokeModal({ code: c.credentialCode, title: c.title })}
                            className="inline-flex items-center gap-1 rounded border border-orange-500/40 px-2 py-1 text-orange-300 hover:bg-orange-500/20"
                          >
                            <Ban className="w-3 h-3" />
                            <span>Revoke</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Verification Chart + Blockchain Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
          <h3 className="text-base font-semibold text-white">Verification Activity Distribution</h3>
          <div className="space-y-3">
            {verifCounts.map((item) => (
              <div key={item.label} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300">{item.label}</span>
                  <span className="font-mono tabular-nums text-white">{item.count}</span>
                </div>
                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-cyan-500 rounded-full"
                    style={{ width: `${Math.round((item.count / maxBar) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-3">
          <h3 className="text-base font-semibold text-white flex items-center gap-2">
            <Blocks className="w-4 h-4 text-violet-400" />
            <span>Recent Blockchain Transactions</span>
          </h3>
          <div className="space-y-2 max-h-56 overflow-y-auto text-xs">
            {(data?.recentTransactions || []).slice(0, 8).map((tx) => (
              <div key={tx.id} className="rounded border border-slate-800 bg-[#070B14] p-2.5 flex items-center justify-between gap-3">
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

      {qrTarget && (
        <QrModal
          isOpen={true}
          onClose={() => setQrTarget(null)}
          credentialCode={qrTarget.code}
          title={qrTarget.title}
          onOpenVerify={onNavigate}
        />
      )}

      {revokeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
            <h3 className="text-lg font-bold text-white">Revoke Credential {revokeModal.code}</h3>
            <p className="text-xs text-slate-300">
              Revoking &ldquo;{revokeModal.title}&rdquo; updates the database and records a revocation transaction on-chain immediately.
            </p>
            <input
              type="text"
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              placeholder="Revocation reason"
              className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-xs text-white"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRevokeModal(null)} className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300">
                Cancel
              </button>
              <button type="button" onClick={handleRevoke} className="rounded-lg bg-orange-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-orange-400">
                Confirm Revocation
              </button>
            </div>
          </div>
        </div>
      )}

      {reissueModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
            <h3 className="text-lg font-bold text-white">Reissue Corrected Credential</h3>
            <p className="text-xs text-slate-300">
              Supersedes <span className="font-mono text-cyan-300">{reissueModal.code}</span> for {reissueModal.studentName} and issues a new signed &amp; blockchain-anchored credential.
            </p>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Updated Title</label>
              <input
                type="text"
                value={reissueTitle}
                onChange={(e) => setReissueTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Reissue Reason</label>
              <input
                type="text"
                value={reissueReason}
                onChange={(e) => setReissueReason(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReissueModal(null)} className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300">
                Cancel
              </button>
              <button type="button" onClick={handleReissue} className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400">
                Reissue &amp; Anchor
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
