import React, { useEffect, useState, useCallback } from 'react';
import {
  Search,
  QrCode,
  Download,
  Copy,
  ExternalLink,
  Upload,
  Cpu,
  Bell,
  FolderCheck,
  Clock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { QrModal } from '../components/QrModal.tsx';

interface StudentDashboardProps {
  onNavigate: (path: string) => void;
  realtimeSignal: number;
}

interface CredentialRow {
  id: number;
  credentialCode: string;
  title: string;
  category: string;
  issuerName: string;
  source: string;
  issueDate: string;
  verificationStatus: string;
  revoked: boolean;
  inPortfolio: boolean;
  qrUrl: string;
  isDemo: boolean;
}

const CATEGORIES = [
  'All',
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

export const StudentDashboardPage: React.FC<StudentDashboardProps> = ({ onNavigate, realtimeSignal }) => {
  const { user, apiFetch } = useAuth();
  const { notify } = useToast();

  const [data, setData] = useState<{
    profile: { studentCode: string | null; institutionName: string | null; graduationYear: number | null; careerGoal: string | null } | null;
    portfolio: { slug: string; isPublic: boolean; showEmail: boolean; showStudentId: boolean; headline: string } | null;
    stats: { total: number; verified: number; pending: number; revoked: number };
    credentials: CredentialRow[];
    notifications: Array<{ id: number; title: string; message: string; isRead: boolean; createdAt: string }>;
  } | null>(null);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [qrTarget, setQrTarget] = useState<{ code: string; title: string; isPortfolio?: boolean } | null>(null);
  const [historyModal, setHistoryModal] = useState<{ code: string; logs: Array<{ action: string; status: string; details: string; createdAt: string }> } | null>(null);
  const [recs, setRecs] = useState<{ recommendations: Array<{ priority: string; title: string; action: string; category: string }>; engineUsed: string } | null>(null);

  // Upload existing certificate state
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadIssuer, setUploadIssuer] = useState('Stratos AI Robotics (Demo)');
  const [uploadCategory, setUploadCategory] = useState('Internship');
  const [uploadRole, setUploadRole] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const loadDashboard = useCallback(async () => {
    const res = await apiFetch('/api/student/dashboard');
    if (res.ok) {
      setData(await res.json());
    }
  }, [apiFetch]);

  useEffect(() => {
    if (user) {
      loadDashboard();
    }
  }, [user, realtimeSignal, loadDashboard]);

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-white">Student Credential Portal</h1>
        <p className="text-sm text-slate-400">Sign in as a student (or use the 1-Click Demo Switcher) to manage credentials and your public portfolio.</p>
        <button
          type="button"
          onClick={() => onNavigate('/login')}
          className="rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950"
        >
          Sign In
        </button>
      </div>
    );
  }

  const handleTogglePortfolioItem = async (id: number) => {
    const res = await apiFetch(`/api/credentials/${id}/toggle-portfolio`, { method: 'POST' });
    if (res.ok) {
      notify('Portfolio visibility updated.', 'success');
      loadDashboard();
    }
  };

  const handlePortfolioSettingToggle = async (field: 'isPublic' | 'showEmail' | 'showStudentId', value: boolean) => {
    const res = await apiFetch('/api/student/portfolio', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [field]: value }),
    });
    if (res.ok) {
      notify('Portfolio privacy settings saved.', 'success');
      loadDashboard();
    }
  };

  const handleLoadRecommendations = async () => {
    const res = await apiFetch('/api/ai/recommendations', { method: 'POST' });
    if (res.ok) {
      setRecs(await res.json());
    }
  };

  const handleUploadCertificate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) {
      notify('Select a certificate PDF or image first.', 'error');
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', uploadFile);
      fd.append('title', uploadTitle);
      fd.append('issuerName', uploadIssuer);
      fd.append('category', uploadCategory);
      if (uploadRole) fd.append('internshipRole', uploadRole);

      const res = await apiFetch('/api/credentials/upload', { method: 'POST', body: fd });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Upload failed');
      notify(d.message, 'info');
      setUploadTitle('');
      setUploadRole('');
      setUploadFile(null);
      loadDashboard();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      setUploading(false);
    }
  };

  const openHistory = async (code: string) => {
    const res = await fetch(`/api/credentials/${code}`);
    if (res.ok) {
      const d = await res.json();
      setHistoryModal({ code, logs: d.history || [] });
    }
  };

  const filtered = (data?.credentials || [])
    .filter((c) => (category === 'All' ? true : c.category === category))
    .filter((c) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.issuerName.toLowerCase().includes(q) ||
        c.credentialCode.toLowerCase().includes(q)
      );
    })
    .sort((a, b) =>
      sortOrder === 'desc' ? b.issueDate.localeCompare(a.issueDate) : a.issueDate.localeCompare(b.issueDate)
    );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-cyan-400">Student Credential Workspace</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white mt-1">Welcome, {user.fullName}</h1>
          <p className="text-xs text-slate-400 mt-1">
            {data?.profile?.institutionName || user.organizationName || 'Student'}
            {data?.profile?.graduationYear ? ` · Class of ${data.profile.graduationYear}` : ''}
            {data?.profile?.studentCode ? ` · ID ${data.profile.studentCode}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('/dashboard/upload')}
            className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Analyze &amp; Upload PDF</span>
          </button>
          {data?.portfolio && (
            <>
              <button
                type="button"
                onClick={() => onNavigate(`/portfolio/${data.portfolio!.slug}`)}
                className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Public Portfolio</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setQrTarget({
                    code: data.portfolio!.slug,
                    title: `${user.fullName} — Digital Credential Portfolio`,
                    isPortfolio: true,
                  })
                }
                className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>Portfolio QR</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Credentials', val: data?.stats.total ?? 0, tone: 'text-white' },
          { label: 'Verified Credentials', val: data?.stats.verified ?? 0, tone: 'text-emerald-400' },
          { label: 'Pending Confirmation', val: data?.stats.pending ?? 0, tone: 'text-amber-300' },
          { label: 'Revoked Credentials', val: data?.stats.revoked ?? 0, tone: 'text-orange-400' },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
            <p className="text-xs text-slate-400">{kpi.label}</p>
            <p className={`text-3xl font-bold font-mono tabular-nums mt-1 ${kpi.tone}`}>{kpi.val}</p>
          </div>
        ))}
      </div>

      {/* Search & Filters */}
      <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5 space-y-4">
        <div className="flex flex-col md:flex-row gap-3 justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by credential title, issuer, or ID..."
              className="w-full rounded-lg border border-slate-700 bg-[#070B14] pl-10 pr-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>
          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as 'desc' | 'asc')}
            aria-label="Sort credentials by date"
            className="rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-xs text-slate-200"
          >
            <option value="desc">Newest First</option>
            <option value="asc">Oldest First</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                category === cat ? 'bg-cyan-500 text-slate-950 font-semibold' : 'bg-slate-900 text-slate-300 hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Credentials Grid */}
        {filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-400">No credentials match the current filter.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            {filtered.map((cred) => (
              <div key={cred.id} className="rounded-xl border border-slate-800 bg-[#070B14] p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-semibold text-white leading-snug">{cred.title}</h3>
                    <StatusBadge status={cred.verificationStatus} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span className="font-mono text-cyan-300">{cred.credentialCode}</span>
                    <span aria-hidden="true">·</span>
                    <span>{cred.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{cred.issueDate}</span>
                    <span aria-hidden="true">·</span>
                    <span>{cred.source}</span>
                  </div>
                  <p className="text-xs text-slate-300">Issuer: {cred.issuerName}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-800/80 text-xs">
                  <button
                    type="button"
                    onClick={() => onNavigate(`/verify/${cred.credentialCode}`)}
                    className="rounded-md bg-cyan-500/15 border border-cyan-500/30 px-2.5 py-1.5 font-medium text-cyan-300 hover:bg-cyan-500/25"
                  >
                    Verify View
                  </button>
                  <a
                    href={`/api/credentials/${cred.credentialCode}/pdf`}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-200 hover:bg-slate-800"
                  >
                    <Download className="w-3 h-3" />
                    <span>PDF</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setQrTarget({ code: cred.credentialCode, title: cred.title })}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-200 hover:bg-slate-800"
                  >
                    <QrCode className="w-3 h-3" />
                    <span>QR</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(cred.qrUrl);
                      notify('Verification URL copied.', 'success');
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-200 hover:bg-slate-800"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Copy Link</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTogglePortfolioItem(cred.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-200 hover:bg-slate-800"
                  >
                    <FolderCheck className="w-3 h-3" />
                    <span>{cred.inPortfolio ? 'In Portfolio' : 'Add to Portfolio'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openHistory(cred.credentialCode)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-200 hover:bg-slate-800"
                  >
                    <Clock className="w-3 h-3" />
                    <span>History</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Upload Existing Certificate + Portfolio Privacy + AI Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Upload Existing Certificate */}
        <form onSubmit={handleUploadCertificate} className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
          <div className="flex items-center gap-2 text-cyan-400">
            <Upload className="w-4 h-4" />
            <h2 className="text-base font-semibold text-white">Upload Existing Certificate</h2>
          </div>
          <p className="text-xs text-slate-400">
            Uploaded certificates remain unverified until confirmed and digitally signed by the issuing organization.
          </p>
          <input
            type="text"
            required
            value={uploadTitle}
            onChange={(e) => setUploadTitle(e.target.value)}
            placeholder="Certificate Title (e.g. Summer Data Science Intern)"
            className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-xs text-white"
          />
          <input
            type="text"
            required
            value={uploadIssuer}
            onChange={(e) => setUploadIssuer(e.target.value)}
            placeholder="Issuing Company / Institute Name"
            className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-xs text-white"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={uploadCategory}
              onChange={(e) => setUploadCategory(e.target.value)}
              className="rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-xs text-white"
            >
              {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <input
              type="text"
              value={uploadRole}
              onChange={(e) => setUploadRole(e.target.value)}
              placeholder="Role (optional)"
              className="rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-xs text-white"
            />
          </div>
          <input
            type="file"
            required
            accept=".pdf,application/pdf,image/png,image/jpeg"
            onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
            className="block w-full text-xs text-slate-300 file:mr-2 file:rounded file:border-0 file:bg-slate-800 file:px-3 file:py-1.5 file:text-xs file:text-white"
          />
          <button
            type="submit"
            disabled={uploading}
            className="w-full rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
          >
            {uploading ? 'Uploading & Screening...' : 'Submit for Issuer Confirmation'}
          </button>
        </form>

        {/* AI Recommendation Engine */}
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-violet-400">
              <Cpu className="w-4 h-4" />
              <h2 className="text-base font-semibold text-white">AI Portfolio Advisor</h2>
            </div>
            <button
              type="button"
              onClick={handleLoadRecommendations}
              className="rounded-md border border-violet-500/40 bg-violet-500/15 px-3 py-1 text-xs font-medium text-violet-200 hover:bg-violet-500/25"
            >
              Analyze Portfolio
            </button>
          </div>
          {recs ? (
            <div className="space-y-3">
              {recs.recommendations.map((r, i) => (
                <div key={i} className="rounded-lg border border-slate-800 bg-[#070B14] p-3 text-xs space-y-1">
                  <p className="font-semibold text-white">{r.title}</p>
                  <p className="text-slate-300">{r.action}</p>
                  <p className="text-[11px] text-cyan-400">{r.category}</p>
                </div>
              ))}
              <p className="text-[11px] text-slate-500">Engine: {recs.engineUsed}</p>
            </div>
          ) : (
            <p className="text-xs text-slate-400">
              Run TrustChain AI Advisor to identify hidden verified credentials, pending confirmations, and career alignment gaps.
            </p>
          )}
        </div>

        {/* Portfolio Privacy & Notifications */}
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
          <h2 className="text-base font-semibold text-white">Portfolio Privacy & Activity</h2>
          {data?.portfolio && (
            <div className="space-y-2.5 text-xs">
              <label className="flex items-center justify-between gap-2 text-slate-300">
                <span>Public Portfolio Visible</span>
                <input
                  type="checkbox"
                  checked={data.portfolio.isPublic}
                  onChange={(e) => handlePortfolioSettingToggle('isPublic', e.target.checked)}
                  className="accent-cyan-400"
                />
              </label>
              <label className="flex items-center justify-between gap-2 text-slate-300">
                <span>Display Email Publicly (Consent)</span>
                <input
                  type="checkbox"
                  checked={data.portfolio.showEmail}
                  onChange={(e) => handlePortfolioSettingToggle('showEmail', e.target.checked)}
                  className="accent-cyan-400"
                />
              </label>
              <label className="flex items-center justify-between gap-2 text-slate-300">
                <span>Display Student ID Publicly</span>
                <input
                  type="checkbox"
                  checked={data.portfolio.showStudentId}
                  onChange={(e) => handlePortfolioSettingToggle('showStudentId', e.target.checked)}
                  className="accent-cyan-400"
                />
              </label>
            </div>
          )}

          <div className="pt-3 border-t border-slate-800 space-y-2">
            <p className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5 text-cyan-400" />
              <span>Recent Notifications</span>
            </p>
            <div className="space-y-2 max-h-40 overflow-y-auto">
              {(data?.notifications || []).slice(0, 4).map((n) => (
                <div key={n.id} className="rounded border border-slate-800 bg-[#070B14] p-2.5 text-xs">
                  <p className="font-medium text-white">{n.title}</p>
                  <p className="text-slate-400 mt-0.5">{n.message}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {qrTarget && (
        <QrModal
          isOpen={true}
          onClose={() => setQrTarget(null)}
          credentialCode={qrTarget.code}
          title={qrTarget.title}
          isPortfolio={qrTarget.isPortfolio}
          onOpenVerify={onNavigate}
        />
      )}

      {historyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">Verification History · {historyModal.code}</h3>
              <button type="button" onClick={() => setHistoryModal(null)} className="text-xs text-slate-400 hover:text-white">
                Close
              </button>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {historyModal.logs.length === 0 ? (
                <p className="text-xs text-slate-400">No verification events recorded yet.</p>
              ) : (
                historyModal.logs.map((l, idx) => (
                  <div key={idx} className="rounded border border-slate-800 bg-[#070B14] p-3 text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="font-semibold text-white">{l.action}</span>
                      <StatusBadge status={l.status} />
                    </div>
                    <p className="text-slate-400">{l.details}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
