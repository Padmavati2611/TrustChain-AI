import React, { useEffect, useState } from 'react';
import { Shield, KeyRound, Mail, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';

interface AuthPagesProps {
  mode: 'login' | 'register' | 'forgot' | 'reset';
  onNavigate: (path: string) => void;
}

interface DemoAccount {
  id: number;
  email: string;
  fullName: string;
  role: string;
  organizationName: string | null;
}

export const AuthPages: React.FC<AuthPagesProps> = ({ mode, onNavigate }) => {
  const { loginWithEmail, registerAccount, loginWithGoogle, loginDemoRole, loading } = useAuth();
  const { notify } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetToken, setResetToken] = useState(() => new URLSearchParams(window.location.search).get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<'student' | 'institution_admin' | 'employer'>('student');
  const [studentCode, setStudentCode] = useState('');
  const [institutionName, setInstitutionName] = useState('');
  const [graduationYear, setGraduationYear] = useState('2026');
  const [institutionType, setInstitutionType] = useState('University');
  const [address, setAddress] = useState('');
  const [website, setWebsite] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);
  const [forgotMessage, setForgotMessage] = useState<string | null>(null);
  const [demoResetToken, setDemoResetToken] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/demo/accounts')
      .then((r) => r.json())
      .then((d) => setDemoAccounts(d.accounts || []))
      .catch(() => undefined);
  }, []);

  const routeByRole = (userRole: string) => {
    if (userRole === 'platform_admin') return onNavigate('/dashboard');
    if (userRole === 'institution_admin' || userRole === 'authorized_issuer') return onNavigate('/dashboard/issue');
    if (userRole === 'employer') return onNavigate('/dashboard/recruiter');
    return onNavigate('/dashboard/my-credentials');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const u = await loginWithEmail(email, password);
      notify(`Welcome back, ${u.fullName}`, 'success');
      routeByRole(u.role);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Login failed', 'error');
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const u = await registerAccount({
        fullName,
        email,
        password,
        role,
        studentCode,
        institutionName,
        graduationYear: graduationYear ? Number(graduationYear) : undefined,
        institutionType,
        address,
        website,
        contactPerson,
        companyName: role === 'employer' ? institutionName : undefined,
      });
      notify('Account created successfully.', 'success');
      routeByRole(u.role);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Registration failed', 'error');
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const d = await res.json();
      setForgotMessage(d.message);
      setDemoResetToken(d.demoPreviewToken || null);
    } catch {
      notify('Unable to process request.', 'error');
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: resetToken, newPassword }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Password reset failed');
      notify(d.message || 'Password reset complete. You can now sign in.', 'success');
      onNavigate('/login');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to reset password', 'error');
    }
  };

  const handleGoogle = async () => {
    try {
      const u = await loginWithGoogle();
      notify(`Signed in with Google as ${u.fullName}`, 'success');
      routeByRole(u.role);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Google Sign-In failed', 'error');
    }
  };

  const handleDemo = async (demoEmail: string) => {
    try {
      const u = await loginDemoRole(demoEmail);
      notify(`Demo session started as ${u.fullName} (${u.role})`, 'success');
      routeByRole(u.role);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Demo login failed', 'error');
    }
  };

  const roleLabels: Record<string, string> = {
    student: 'Student',
    institution_admin: 'Institution Admin',
    authorized_issuer: 'Authorized Company Issuer',
    employer: 'Employer / Recruiter',
    platform_admin: 'Platform Admin',
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
      {/* Main Auth Form */}
      <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#0D1424] p-7 space-y-6">
        <div className="flex items-center gap-2.5">
          <Shield className="w-5 h-5 text-cyan-400" />
          <h1 className="text-2xl font-bold text-white">
            {mode === 'login'
              ? 'Sign In to TrustChain AI'
              : mode === 'register'
              ? 'Create an Account'
              : mode === 'reset'
              ? 'Complete Password Reset'
              : 'Forgot Password'}
          </h1>
        </div>

        {(mode === 'login' || mode === 'register') && (
          <button
            type="button"
            onClick={handleGoogle}
            disabled={loading}
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
          >
            Continue with Google Sign-In
          </button>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@university.edu"
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-between text-xs">
              <button type="button" onClick={() => onNavigate('/forgot-password')} className="text-cyan-400 hover:underline">
                Forgot password?
              </button>
              <button type="button" onClick={() => onNavigate('/register')} className="text-slate-300 hover:text-white">
                Need an account? Register
              </button>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              <KeyRound className="w-4 h-4" />
              <span>{loading ? 'Signing in...' : 'Sign In'}</span>
            </button>
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegister} className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'student', label: 'Student' },
                  { id: 'institution_admin', label: 'Institution' },
                  { id: 'employer', label: 'Recruiter' },
                ] as const
              ).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRole(r.id)}
                  className={`rounded-lg py-2 text-xs font-semibold border transition-colors ${
                    role === r.id
                      ? 'border-cyan-400 bg-cyan-500/15 text-cyan-300'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Official Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Password (min 8 chars)</label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>

            {role === 'student' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Student ID (Optional)</label>
                  <input
                    type="text"
                    value={studentCode}
                    onChange={(e) => setStudentCode(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Institution</label>
                  <input
                    type="text"
                    value={institutionName}
                    onChange={(e) => setInstitutionName(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Graduation Year</label>
                  <input
                    type="number"
                    value={graduationYear}
                    onChange={(e) => setGraduationYear(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>
            )}

            {role === 'institution_admin' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Institution / Company Name</label>
                    <input
                      type="text"
                      required
                      value={institutionName}
                      onChange={(e) => setInstitutionName(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Organization Type</label>
                    <select
                      value={institutionType}
                      onChange={(e) => setInstitutionType(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white"
                    >
                      <option>University</option>
                      <option>College</option>
                      <option>Research Institute</option>
                      <option>Company</option>
                      <option>Training Provider</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Website</label>
                    <input
                      type="url"
                      value={website}
                      onChange={(e) => setWebsite(e.target.value)}
                      placeholder="https://..."
                      className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Contact Person</label>
                    <input
                      type="text"
                      value={contactPerson}
                      onChange={(e) => setContactPerson(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Address</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white"
                  />
                </div>
                <p className="text-xs text-amber-300">
                  Note: Newly registered organizations begin in Pending Authorization status and cannot issue verified credentials until approved by a Platform Administrator.
                </p>
              </div>
            )}

            {role === 'employer' && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Company Name</label>
                <input
                  type="text"
                  required
                  value={institutionName}
                  onChange={(e) => setInstitutionName(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              <UserPlus className="w-4 h-4" />
              <span>{loading ? 'Creating Account...' : 'Create Account'}</span>
            </button>

            <p className="text-center text-xs text-slate-400">
              Already registered?{' '}
              <button type="button" onClick={() => onNavigate('/login')} className="text-cyan-400 hover:underline">
                Sign in
              </button>
            </p>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleForgot} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Account Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3.5 py-2.5 text-sm text-white"
              />
            </div>
            {forgotMessage && (
              <div className="rounded-lg border border-cyan-500/40 bg-cyan-950/30 p-3 text-xs text-cyan-200 space-y-2">
                <p>{forgotMessage}</p>
                {demoResetToken && (
                  <button
                    type="button"
                    onClick={() => {
                      setResetToken(demoResetToken);
                      onNavigate(`/reset-password?token=${encodeURIComponent(demoResetToken)}`);
                    }}
                    className="rounded bg-cyan-500 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
                  >
                    Proceed to Reset Password with Demo Token
                  </button>
                )}
              </div>
            )}
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950"
            >
              <Mail className="w-4 h-4" />
              <span>Request Password Reset</span>
            </button>
            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => onNavigate('/reset-password')}
                className="text-cyan-400 hover:underline"
              >
                Already have a reset token?
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="text-slate-400 hover:text-white"
              >
                Back to Sign In
              </button>
            </div>
          </form>
        )}

        {mode === 'reset' && (
          <form onSubmit={handleReset} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Reset Token</label>
              <input
                type="text"
                required
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                placeholder="Paste reset token"
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3.5 py-2.5 text-xs font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">New Password (min 8 chars)</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3.5 py-2.5 text-sm text-white"
              />
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
            >
              <KeyRound className="w-4 h-4" />
              <span>Save New Password</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="w-full text-xs text-slate-400 hover:text-white"
            >
              Back to Sign In
            </button>
          </form>
        )}
      </div>

      {/* Demo Role Quick Switcher */}
      <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
        <div>
          <p className="text-xs font-semibold text-amber-300">Demo Environment Access</p>
          <h2 className="text-lg font-bold text-white mt-1">1-Click Role Switcher</h2>
          <p className="text-xs text-slate-400 mt-1">
            Explore every role in the guided hackathon dataset without creating manual accounts.
          </p>
        </div>

        <div className="space-y-2.5">
          {demoAccounts
            .filter((a) =>
              [
                'aarav.student@trustchain.demo',
                'registrar@apexinstitute.demo',
                'issuer@nebulacloud.demo',
                'recruiter@aethertech.demo',
                'admin@trustchain.demo',
              ].includes(a.email)
            )
            .map((acc) => (
              <button
                key={acc.id}
                type="button"
                onClick={() => handleDemo(acc.email)}
                className="w-full text-left rounded-lg border border-slate-800 bg-[#070B14] p-3 hover:border-cyan-500/50 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white">{acc.fullName}</span>
                  <span className="text-xs font-medium text-cyan-400">{roleLabels[acc.role] || acc.role}</span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5 truncate">
                  {acc.organizationName} · <span className="font-mono">{acc.email}</span>
                </p>
              </button>
            ))}
        </div>
      </div>
    </div>
  );
};
