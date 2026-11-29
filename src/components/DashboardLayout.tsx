import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  FolderCheck,
  FileUp,
  QrCode,
  ShieldCheck,
  FilePlus2,
  Building2,
  Blocks,
  Cpu,
  Briefcase,
  BarChart3,
  Settings,
  Bell,
  Menu,
  X,
  LogOut,
  ExternalLink,
  PanelLeftClose,
  PanelLeftOpen,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';

export interface SidebarNavItem {
  id: string;
  label: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const SIDEBAR_NAV_ITEMS: SidebarNavItem[] = [
  { id: 'overview', label: 'Overview', path: '/dashboard', icon: LayoutDashboard },
  { id: 'my-credentials', label: 'My Credentials', path: '/dashboard/my-credentials', icon: FolderCheck },
  { id: 'upload', label: 'Upload Certificate', path: '/dashboard/upload', icon: FileUp },
  { id: 'qr-scanner', label: 'QR Scanner', path: '/dashboard/qr-scanner', icon: QrCode },
  { id: 'verify', label: 'Verify Credential', path: '/dashboard/verify', icon: ShieldCheck },
  { id: 'issue', label: 'Issue Credential', path: '/dashboard/issue', icon: FilePlus2 },
  { id: 'issuers', label: 'Issuers', path: '/dashboard/issuers', icon: Building2 },
  { id: 'blockchain', label: 'Blockchain Explorer', path: '/dashboard/blockchain', icon: Blocks },
  { id: 'ai-risk', label: 'AI Risk Intelligence', path: '/dashboard/ai-risk', icon: Cpu },
  { id: 'recruiter', label: 'Recruiter Portal', path: '/dashboard/recruiter', icon: Briefcase },
  { id: 'analytics', label: 'Analytics & Reports', path: '/dashboard/analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', path: '/dashboard/settings', icon: Settings },
];

interface DashboardLayoutProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  realtimeSignal: number;
  children: React.ReactNode;
}

interface NotificationItem {
  id: number;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

interface DemoAccount {
  id: number;
  email: string;
  fullName: string;
  role: string;
  organizationName: string | null;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  currentPath,
  onNavigate,
  realtimeSignal,
  children,
}) => {
  const { user, logout, loginDemoRole, apiFetch } = useAuth();
  const { notify } = useToast();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [roleSwitcherOpen, setRoleSwitcherOpen] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      return;
    }
    apiFetch('/api/notifications')
      .then((r) => (r.ok ? r.json() : { notifications: [] }))
      .then((d) => setNotifications(d.notifications || []))
      .catch(() => undefined);
  }, [user, realtimeSignal, apiFetch]);

  useEffect(() => {
    if (!roleSwitcherOpen || demoAccounts.length > 0) return;
    fetch('/api/demo/accounts')
      .then((r) => r.json())
      .then((d) => setDemoAccounts(d.accounts || []))
      .catch(() => undefined);
  }, [roleSwitcherOpen, demoAccounts.length]);

  const activeNav =
    SIDEBAR_NAV_ITEMS.find((item) => item.path === currentPath) ||
    SIDEBAR_NAV_ITEMS.find((item) => currentPath.startsWith(item.path) && item.path !== '/dashboard') ||
    SIDEBAR_NAV_ITEMS[0];

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const markRead = async (id: number) => {
    const res = await apiFetch(`/api/notifications/${id}/read`, { method: 'POST' });
    if (res.ok) {
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    }
  };

  const roleLabels: Record<string, string> = {
    student: 'Student',
    institution_admin: 'Institution Admin',
    authorized_issuer: 'Authorized Issuer',
    employer: 'Recruiter / Employer',
    platform_admin: 'Platform Admin',
  };

  const handleQuickSwitch = async (email: string) => {
    try {
      const u = await loginDemoRole(email);
      setRoleSwitcherOpen(false);
      notify(`Switched workspace session to ${u.fullName} (${roleLabels[u.role] || u.role})`, 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to switch demo account', 'error');
    }
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-[#0A101F] border-r border-slate-800/90">
      <div className="flex items-center justify-between gap-2 px-4 py-4 border-b border-slate-800/90">
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            onNavigate('/');
          }}
          className="flex items-center gap-2.5 text-left min-w-0"
        >
          <ShieldCheck className="w-6 h-6 text-cyan-400 shrink-0" />
          {!collapsed && (
            <div className="min-w-0">
              <p className="text-sm font-bold tracking-tight text-white truncate">TrustChain AI</p>
              <p className="text-[11px] text-slate-400 truncate">Verification Platform</p>
            </div>
          )}
        </button>
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-label="Toggle sidebar width"
          className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
        >
          {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
        {SIDEBAR_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeNav.id === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onNavigate(item.path);
              }}
              title={collapsed ? item.label : undefined}
              className={`w-full flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                isActive
                  ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                  : 'text-slate-300 hover:bg-slate-800/70 hover:text-white border border-transparent'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-cyan-400' : 'text-slate-400'}`} />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-800/90 p-3 space-y-2">
        {!collapsed && (
          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => onNavigate('/demo')}
              className="rounded-md border border-slate-800 bg-[#070B14] px-2 py-1.5 text-slate-300 hover:text-white truncate"
            >
              Demo Guide
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/test-report')}
              className="rounded-md border border-slate-800 bg-[#070B14] px-2 py-1.5 text-slate-300 hover:text-white truncate"
            >
              Test Suite
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="w-full flex items-center justify-center gap-2 rounded-lg border border-slate-800 bg-[#070B14] px-3 py-2 text-xs text-slate-300 hover:text-white"
        >
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          {!collapsed && <span>Public Landing</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#070B14] text-slate-100">
      {/* Desktop Sidebar */}
      <aside className={`hidden lg:block shrink-0 transition-all duration-200 ${collapsed ? 'w-[72px]' : 'w-64'}`}>
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">
            <SidebarContent />
          </div>
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setMobileOpen(false)}
            className="flex-1 bg-black/60"
          />
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#070B14]/95 backdrop-blur px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Open sidebar navigation"
              className="lg:hidden p-2 rounded-lg border border-slate-800 text-slate-300 hover:text-white"
            >
              {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
            <div className="min-w-0">
              <p className="text-[11px] text-slate-400">
                TrustChain AI <span aria-hidden="true">/</span> <span className="text-cyan-400">{activeNav.label}</span>
              </p>
              <h2 className="text-sm font-semibold text-white truncate">{activeNav.label}</h2>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setRoleSwitcherOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-500/50 hover:text-white"
            >
              <UserCheck className="w-3.5 h-3.5 text-cyan-400" />
              <span className="hidden sm:inline">{user ? 'Switch Role' : 'Demo Roles'}</span>
            </button>

            {user && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((v) => !v)}
                  aria-label="Notifications"
                  className="relative p-2 rounded-lg border border-slate-800 bg-slate-900 text-slate-300 hover:text-white"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 rounded-full bg-cyan-500 px-1.5 py-0.2 text-[10px] font-bold text-slate-950 font-mono tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-800 bg-[#0D1424] shadow-2xl p-4 z-50 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                      <span className="text-xs font-semibold text-white">Notifications</span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-[11px] text-slate-400 hover:text-white"
                      >
                        Close
                      </button>
                    </div>
                    <div className="max-h-72 overflow-y-auto space-y-2">
                      {notifications.length === 0 ? (
                        <p className="text-xs text-slate-400 py-4 text-center">No recent notifications.</p>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => markRead(n.id)}
                            className={`w-full text-left rounded-lg border p-2.5 text-xs transition-colors ${
                              n.isRead
                                ? 'border-slate-800/60 bg-[#070B14] text-slate-400'
                                : 'border-cyan-500/30 bg-cyan-950/20 text-slate-100'
                            }`}
                          >
                            <p className="font-semibold text-white">{n.title}</p>
                            <p className="text-[11px] text-slate-400 mt-0.5">{n.message}</p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {user ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('/dashboard/settings')}
                  className="hidden sm:flex flex-col text-right px-2.5 py-1 rounded-lg hover:bg-slate-900"
                >
                  <span className="text-xs font-semibold text-white leading-tight">{user.fullName}</span>
                  <span className="text-[11px] text-cyan-400 leading-tight">{roleLabels[user.role] || user.role}</span>
                </button>
                <button
                  type="button"
                  onClick={() => logout().then(() => onNavigate('/'))}
                  title="Sign out"
                  aria-label="Sign out"
                  className="p-2 rounded-lg border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="rounded-lg bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
              >
                Sign In
              </button>
            )}
          </div>
        </header>

        {/* Transparent Demo Banner */}
        <div className="border-b border-amber-500/20 bg-amber-950/20 px-4 py-1.5 text-center text-[11px] text-amber-200/90">
          DEMO ENVIRONMENT · Sample records are labelled DEMO DATA — NOT AN OFFICIAL GOVERNMENT VERIFICATION ·{' '}
          <button type="button" onClick={() => onNavigate('/demo')} className="underline hover:text-white font-medium">
            Guided Demo Script
          </button>
        </div>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>

      {/* Role Switcher Modal */}
      {roleSwitcherOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-white">1-Click Demo Role Switcher</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Test Student, Institution Admin, Authorized Issuer, Recruiter, and Platform Admin RBAC permissions live.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRoleSwitcherOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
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
                    onClick={() => handleQuickSwitch(acc.email)}
                    className="w-full text-left rounded-lg border border-slate-800 bg-[#070B14] p-3 hover:border-cyan-500/50 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white">{acc.fullName}</span>
                      <span className="text-xs font-medium text-cyan-400">{roleLabels[acc.role] || acc.role}</span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {acc.organizationName} · <span className="font-mono">{acc.email}</span>
                    </p>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
