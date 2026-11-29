import React, { useEffect, useState, useCallback } from 'react';
import { AuthProvider } from './context/AuthContext.tsx';
import { ToastProvider, useToast } from './context/ToastContext.tsx';
import { Navbar } from './components/Navbar.tsx';
import { DashboardLayout } from './components/DashboardLayout.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { VerifyPage } from './pages/VerifyPage.tsx';
import { AuthPages } from './pages/AuthPages.tsx';
import { StudentDashboardPage } from './pages/StudentDashboardPage.tsx';
import { PortfolioPage } from './pages/PortfolioPage.tsx';
import { IssuerDashboardPage } from './pages/IssuerDashboardPage.tsx';
import { RecruiterDashboardPage } from './pages/RecruiterDashboardPage.tsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.tsx';
import { DigiLockerPage } from './pages/DigiLockerPage.tsx';
import { DemoConsolePage } from './pages/DemoConsolePage.tsx';
import { TestReportPage } from './pages/TestReportPage.tsx';
import { OverviewPage } from './pages/OverviewPage.tsx';
import { UploadCertificatePage } from './pages/UploadCertificatePage.tsx';
import { QrScannerPage } from './pages/QrScannerPage.tsx';
import { IssuersDirectoryPage } from './pages/IssuersDirectoryPage.tsx';
import { BlockchainExplorerPage } from './pages/BlockchainExplorerPage.tsx';
import { AiRiskIntelligencePage } from './pages/AiRiskIntelligencePage.tsx';
import { AnalyticsReportsPage } from './pages/AnalyticsReportsPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';

function AppShell() {
  const { notify } = useToast();
  const [fullPath, setFullPath] = useState<string>(
    () => (window.location.pathname || '/') + (window.location.search || '')
  );
  const path = fullPath.split('?')[0] || '/';
  const [realtimeSignal, setRealtimeSignal] = useState(0);

  const navigate = useCallback((nextPath: string) => {
    const current = window.location.pathname + window.location.search;
    if (nextPath !== current) {
      window.history.pushState({}, '', nextPath);
    }
    setFullPath(nextPath);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPop = () => setFullPath((window.location.pathname || '/') + (window.location.search || ''));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Real-time WebSocket connection for instant dashboard & verification updates
  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    let ws: WebSocket | null = null;
    let closed = false;

    try {
      ws = new WebSocket(wsUrl);
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.event === 'credential:issued') {
            setRealtimeSignal((n) => n + 1);
            notify(`Real-time update: ${msg.payload?.credentialCode} issued on-chain.`, 'info');
          } else if (msg.event === 'credential:revoked') {
            setRealtimeSignal((n) => n + 1);
            notify(`Real-time alert: ${msg.payload?.credentialCode} was revoked.`, 'info');
          } else if (msg.event === 'credential:verified' || msg.event === 'issuer:updated' || msg.event === 'demo:reset') {
            setRealtimeSignal((n) => n + 1);
          }
        } catch {
          // ignore malformed event
        }
      };
    } catch {
      // WebSocket optional fallback
    }

    return () => {
      closed = true;
      if (ws && !closed) ws.close();
      ws?.close();
    };
  }, [notify]);

  const isDashboardRoute =
    path === '/dashboard' ||
    path.startsWith('/dashboard/') ||
    path === '/student' ||
    path === '/issuer' ||
    path === '/recruiter' ||
    path === '/admin';

  if (isDashboardRoute) {
    const normalizedPath =
      path === '/student'
        ? '/dashboard/my-credentials'
        : path === '/issuer'
        ? '/dashboard/issue'
        : path === '/recruiter'
        ? '/dashboard/recruiter'
        : path === '/admin'
        ? '/dashboard/analytics'
        : path;

    const renderDashboardModule = () => {
      if (normalizedPath === '/dashboard' || normalizedPath === '/dashboard/') {
        return <OverviewPage onNavigate={navigate} realtimeSignal={realtimeSignal} />;
      }
      if (normalizedPath === '/dashboard/my-credentials') {
        return <StudentDashboardPage onNavigate={navigate} realtimeSignal={realtimeSignal} />;
      }
      if (normalizedPath === '/dashboard/upload') {
        return <UploadCertificatePage onNavigate={navigate} />;
      }
      if (normalizedPath === '/dashboard/qr-scanner') {
        return <QrScannerPage onNavigate={navigate} />;
      }
      if (normalizedPath === '/dashboard/verify') {
        return <VerifyPage embedded={true} />;
      }
      if (normalizedPath.startsWith('/dashboard/verify/')) {
        const code = decodeURIComponent(normalizedPath.replace('/dashboard/verify/', '').split('/')[0]);
        return <VerifyPage initialCredentialId={code} embedded={true} />;
      }
      if (normalizedPath === '/dashboard/issue') {
        return <IssuerDashboardPage onNavigate={navigate} realtimeSignal={realtimeSignal} />;
      }
      if (normalizedPath === '/dashboard/issuers') {
        return <IssuersDirectoryPage onNavigate={navigate} realtimeSignal={realtimeSignal} />;
      }
      if (normalizedPath === '/dashboard/blockchain') {
        return <BlockchainExplorerPage onNavigate={navigate} realtimeSignal={realtimeSignal} />;
      }
      if (normalizedPath === '/dashboard/ai-risk') {
        return <AiRiskIntelligencePage onNavigate={navigate} realtimeSignal={realtimeSignal} />;
      }
      if (normalizedPath === '/dashboard/recruiter') {
        return <RecruiterDashboardPage onNavigate={navigate} />;
      }
      if (normalizedPath === '/dashboard/analytics') {
        return <AnalyticsReportsPage onNavigate={navigate} realtimeSignal={realtimeSignal} />;
      }
      if (normalizedPath === '/dashboard/settings') {
        return <SettingsPage onNavigate={navigate} />;
      }
      return <OverviewPage onNavigate={navigate} realtimeSignal={realtimeSignal} />;
    };

    return (
      <DashboardLayout currentPath={normalizedPath} onNavigate={navigate} realtimeSignal={realtimeSignal}>
        {renderDashboardModule()}
      </DashboardLayout>
    );
  }

  const renderPublicPage = () => {
    if (path === '/' || path === '') {
      return <LandingPage onNavigate={navigate} />;
    }
    if (path === '/verify') {
      return <VerifyPage />;
    }
    if (path.startsWith('/verify/')) {
      const code = decodeURIComponent(path.replace('/verify/', '').split('/')[0]);
      return <VerifyPage initialCredentialId={code} />;
    }
    if (path.startsWith('/portfolio/')) {
      const slug = decodeURIComponent(path.replace('/portfolio/', '').split('/')[0]);
      return <PortfolioPage slug={slug} onNavigate={navigate} />;
    }
    if (path === '/login') {
      return <AuthPages mode="login" onNavigate={navigate} />;
    }
    if (path === '/register') {
      return <AuthPages mode="register" onNavigate={navigate} />;
    }
    if (path === '/forgot-password') {
      return <AuthPages mode="forgot" onNavigate={navigate} />;
    }
    if (path === '/reset-password') {
      return <AuthPages mode="reset" onNavigate={navigate} />;
    }
    if (path === '/digilocker') {
      return <DigiLockerPage />;
    }
    if (path === '/demo') {
      return <DemoConsolePage onNavigate={navigate} />;
    }
    if (path === '/test-report') {
      return <TestReportPage />;
    }
    if (path === '/admin-legacy') {
      return <AdminDashboardPage onNavigate={navigate} realtimeSignal={realtimeSignal} />;
    }
    return <LandingPage onNavigate={navigate} />;
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#070B14] text-slate-100">
      <Navbar currentPath={path} onNavigate={navigate} />
      <div className="border-b border-amber-500/20 bg-amber-950/20 px-4 py-1.5 text-center text-[11px] text-amber-200/90">
        DEMO ENVIRONMENT · Sample records are labelled DEMO DATA — NOT AN OFFICIAL GOVERNMENT VERIFICATION ·{' '}
        <button type="button" onClick={() => navigate('/demo')} className="underline hover:text-white font-medium">
          Open Guided Demo
        </button>
      </div>
      <main className="flex-1">{renderPublicPage()}</main>
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </ToastProvider>
  );
}
