import React, { useEffect, useState } from 'react';
import { User, KeyRound, Shield, RefreshCw, Save } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';

export const SettingsPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  const { user, apiFetch, updateLocalUser } = useAuth();
  const { notify } = useToast();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [organizationName, setOrganizationName] = useState(user?.organizationName || '');
  const [careerGoal, setCareerGoal] = useState('');
  const [bio, setBio] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [changingPw, setChangingPw] = useState(false);

  const [blockchainStatus, setBlockchainStatus] = useState<{ mode: string; network: string; contractAddress: string } | null>(null);
  const [digilockerStatus, setDigilockerStatus] = useState<{ statusLabel: string; message: string } | null>(null);
  const [resettingDemo, setResettingDemo] = useState(false);

  useEffect(() => {
    fetch('/api/blockchain/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setBlockchainStatus(d))
      .catch(() => undefined);
    fetch('/api/integrations/digilocker/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setDigilockerStatus(d))
      .catch(() => undefined);

    if (user) {
      apiFetch('/api/auth/profile')
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.user) {
            setFullName(d.user.fullName || '');
            setOrganizationName(d.user.organizationName || '');
          }
          if (d?.studentProfile) {
            setCareerGoal(d.studentProfile.careerGoal || '');
            setBio(d.studentProfile.bio || '');
          }
        })
        .catch(() => undefined);
    }
  }, [user, apiFetch]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiFetch('/api/auth/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, organizationName, careerGoal, bio }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Profile update failed');
      updateLocalUser({ fullName: d.user.fullName, organizationName: d.user.organizationName });
      notify('Profile settings saved.', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to save profile', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangingPw(true);
    try {
      const res = await apiFetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Password change failed');
      notify(d.message || 'Password updated.', 'success');
      setCurrentPassword('');
      setNewPassword('');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to update password', 'error');
    } finally {
      setChangingPw(false);
    }
  };

  const handleResetDemo = async () => {
    setResettingDemo(true);
    try {
      const res = await fetch('/api/demo/reset', { method: 'POST' });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Reset failed');
      notify(d.message || 'Demo dataset restored.', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Reset error', 'error');
    } finally {
      setResettingDemo(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <p className="text-xs font-semibold text-cyan-400">Features 01 &amp; 12 · Profile, Security &amp; Platform Configuration</p>
        <h1 className="text-2xl sm:text-3xl font-bold text-white mt-1">Account &amp; Integration Settings</h1>
      </div>

      {!user ? (
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-3">
          <p className="text-sm text-slate-300">Sign in to edit your profile, organization metadata, or password.</p>
          <button type="button" onClick={() => onNavigate('/login')} className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950">
            Sign In
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Profile Settings */}
          <form onSubmit={handleSaveProfile} className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
            <div className="flex items-center gap-2 text-cyan-400">
              <User className="w-4 h-4" />
              <h2 className="text-base font-semibold text-white">Profile Settings</h2>
            </div>

            <div className="text-xs space-y-3">
              <div>
                <label className="block text-slate-400 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Organization / University</label>
                <input
                  type="text"
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-white"
                />
              </div>
              {user.role === 'student' && (
                <>
                  <div>
                    <label className="block text-slate-400 mb-1">Career Goal</label>
                    <input
                      type="text"
                      value={careerGoal}
                      onChange={(e) => setCareerGoal(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Portfolio Bio</label>
                    <textarea
                      rows={2}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-white"
                    />
                  </div>
                </>
              )}
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingProfile ? 'Saving...' : 'Save Profile'}</span>
            </button>
          </form>

          {/* Change Password */}
          <form onSubmit={handleChangePassword} className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
            <div className="flex items-center gap-2 text-violet-400">
              <KeyRound className="w-4 h-4" />
              <h2 className="text-base font-semibold text-white">Change Password</h2>
            </div>
            <div className="text-xs space-y-3">
              <div>
                <label className="block text-slate-400 mb-1">Current Password</label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">New Password (min 8 characters)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-white"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={changingPw}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <KeyRound className="w-3.5 h-3.5 text-cyan-400" />
              <span>{changingPw ? 'Updating...' : 'Update Password'}</span>
            </button>
          </form>
        </div>
      )}

      {/* Integration & Demo Environment Controls */}
      <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
        <div className="flex items-center gap-2 text-cyan-400">
          <Shield className="w-4 h-4" />
          <h2 className="text-base font-semibold text-white">Integration &amp; Demo Environment Configuration</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="rounded-lg border border-slate-800 bg-[#070B14] p-4 space-y-1.5">
            <p className="text-slate-400">Blockchain Registry</p>
            <p className="font-semibold text-amber-300">{blockchainStatus?.mode || 'Demo Blockchain Mode'}</p>
            <p className="font-mono text-[11px] text-slate-300 break-all">{blockchainStatus?.contractAddress}</p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#070B14] p-4 space-y-1.5">
            <p className="text-slate-400">DigiLocker / NAD Consent API</p>
            <p className="font-semibold text-amber-300">{digilockerStatus?.statusLabel || 'Demo Mode'}</p>
            <p className="text-slate-300">{digilockerStatus?.message}</p>
          </div>
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800">
          <p className="text-xs text-slate-400">
            Restore initial sample credentials, issuers, QR codes, and risk intelligence records in Cloud SQL PostgreSQL.
          </p>
          <button
            type="button"
            onClick={handleResetDemo}
            disabled={resettingDemo}
            className="inline-flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/20 disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{resettingDemo ? 'Restoring Dataset...' : 'Reset Demo Data'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
