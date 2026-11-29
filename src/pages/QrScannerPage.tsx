import React, { useState, useCallback, useEffect } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  QrCode,
  ShieldCheck,
  ExternalLink,
  FileText,
  Globe,
  Copy,
  RotateCcw,
  Eye,
  EyeOff,
  CreditCard,
  Wifi,
  UserSquare2,
  Mail,
  Phone,
  AlertTriangle,
  GraduationCap,
  Landmark,
  Building2,
  CheckCircle2,
  FlaskConical,
  Layers,
  Code2,
  Barcode,
} from 'lucide-react';
import { QrScanner } from '../components/QrScanner.tsx';
import { VerificationResultView, type VerificationResultData } from '../components/VerificationResultView.tsx';
import { PlatformOverviewAndReviews } from '../components/PlatformOverviewAndReviews.tsx';
import { AiSideAssistant } from '../components/AiSideAssistant.tsx';
import { useToast } from '../context/ToastContext.tsx';
import {
  getVerificationResult,
  identifyPlatform,
  validateURL,
  type UniversalQRVerificationResult,
} from '../lib/qrRecognitionEngine.ts';
import { scanCanvasForMultipleQRs, type DetectedQrItem } from '../lib/documentClient.ts';

interface QrScannerPageProps {
  onNavigate: (path: string) => void;
}

interface QrApiResult extends Omit<Partial<VerificationResultData>, 'status'> {
  status: string;
  verifiedAt: string;
  rawQrContent?: string;
  codeFormat?: string;
  qrAnalysis?: {
    adapterName: string;
    platformName: string;
    domain: string | null;
    contentType: string;
    extractedCredentialId: string | null;
    verificationUrl: string | null;
    verificationSupported: boolean;
    availabilityStatus: string;
    explanation: string;
    normalizedStatusHint: string;
  };
  universalQr?: UniversalQRVerificationResult;
}

interface TestQrSample {
  id: string;
  index: string;
  label: string;
  expectedCategory: string;
  payload: string;
  isDamaged?: boolean;
  qrImageUrl?: string;
}

const TEST_QR_DEFINITIONS: TestQrSample[] = [
  {
    id: 'test-1',
    index: '01',
    label: 'PhonePe Merchant QR',
    expectedCategory: 'Payment QR · PhonePe / UPI',
    payload: 'upi://pay?pa=merchant123@ybl&pn=Campus%20Bookstore&am=450.00&cu=INR&tn=Demo%20Test',
  },
  {
    id: 'test-2',
    index: '02',
    label: 'Google Pay UPI QR',
    expectedCategory: 'Payment QR · Google Pay / UPI',
    payload: 'upi://pay?pa=roboticslab@okaxis&pn=Robotics%20Club&cu=INR',
  },
  {
    id: 'test-3',
    index: '03',
    label: 'Paytm UPI QR',
    expectedCategory: 'Payment QR · Paytm / UPI',
    payload: 'upi://pay?pa=paytmqr281005050101@paytm&pn=Tech%20Workshop&am=199',
  },
  {
    id: 'test-4',
    index: '04',
    label: 'Generic UPI QR',
    expectedCategory: 'Payment QR · Generic UPI',
    payload: 'upi://pay?pa=library@sbi&pn=Central%20Library',
  },
  {
    id: 'test-5',
    index: '05',
    label: 'DigiLocker Verification QR',
    expectedCategory: 'Certificate Verification · DigiLocker',
    payload: 'https://www.digilocker.gov.in/public/oauth2/1/verify?uri=in.gov.cbse-HSCER-2026',
  },
  {
    id: 'test-6',
    index: '06',
    label: 'University Certificate QR',
    expectedCategory: 'Certificate Verification · University',
    payload: 'https://verify.apexinstitute.edu/certificates/APEX-2026-8841',
  },
  {
    id: 'test-7',
    index: '07',
    label: 'Coursera Certificate QR',
    expectedCategory: 'Certificate Verification · Coursera',
    payload: 'https://www.coursera.org/account/accomplishments/verify/SAMPLE9912',
  },
  {
    id: 'test-8',
    index: '08',
    label: 'Website URL QR',
    expectedCategory: 'Website URL',
    payload: 'https://nodejs.org/en/docs',
  },
  {
    id: 'test-9',
    index: '09',
    label: 'Plain Text QR',
    expectedCategory: 'Plain Text',
    payload: 'TrustChain Demo Reference Code: LAB-404-2026',
  },
  {
    id: 'test-10',
    index: '10',
    label: 'Invalid or Damaged QR',
    expectedCategory: 'QR CODE NOT RECOGNIZED',
    payload: 'CORRUPTED_UNREADABLE_MATRIX',
    isDamaged: true,
  },
];

function createDamagedQrDataUrl(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 160, 160);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(14, 14, 34, 34);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(22, 22, 18, 18);
  for (let y = 16; y < 144; y += 10) {
    for (let x = 58; x < 144; x += 12) {
      if ((x + y) % 24 === 0) ctx.fillStyle = '#1e293b';
      else ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(x, y, 7, 7);
    }
  }
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(10, 74, 140, 16);
  return canvas.toDataURL('image/png');
}

function renderPlatformIcon(iconKey: string) {
  switch (iconKey) {
    case 'phonepe':
    case 'gpay':
    case 'paytm':
    case 'bhim':
    case 'upi':
      return <CreditCard className="w-5 h-5 text-violet-400 shrink-0" />;
    case 'trustchain':
      return <ShieldCheck className="w-5 h-5 text-cyan-400 shrink-0" />;
    case 'digilocker':
    case 'nad':
      return <Landmark className="w-5 h-5 text-emerald-400 shrink-0" />;
    case 'coursera':
    case 'udemy':
    case 'linkedin':
    case 'edx':
    case 'university':
      return <GraduationCap className="w-5 h-5 text-cyan-300 shrink-0" />;
    case 'company':
      return <Building2 className="w-5 h-5 text-blue-400 shrink-0" />;
    case 'wifi':
      return <Wifi className="w-5 h-5 text-cyan-400 shrink-0" />;
    case 'contact':
      return <UserSquare2 className="w-5 h-5 text-emerald-400 shrink-0" />;
    case 'email':
      return <Mail className="w-5 h-5 text-blue-400 shrink-0" />;
    case 'phone':
      return <Phone className="w-5 h-5 text-emerald-400 shrink-0" />;
    case 'website':
      return <Globe className="w-5 h-5 text-cyan-400 shrink-0" />;
    case 'barcode':
      return <Barcode className="w-5 h-5 text-amber-300 shrink-0" />;
    case 'text':
      return <FileText className="w-5 h-5 text-slate-300 shrink-0" />;
    default:
      return <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />;
  }
}

export const QrScannerPage: React.FC<QrScannerPageProps> = ({ onNavigate }) => {
  const { notify } = useToast();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<QrApiResult | null>(null);
  const [unreadableError, setUnreadableError] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [showWifiPassword, setShowWifiPassword] = useState(false);
  const [scanAgainTrigger, setScanAgainTrigger] = useState(0);
  const [testSamples, setTestSamples] = useState<TestQrSample[]>(TEST_QR_DEFINITIONS);
  const [externalMultiQrs, setExternalMultiQrs] = useState<DetectedQrItem[] | undefined>(undefined);
  const [activeTestId, setActiveTestId] = useState<string | null>(null);
  const [platformReviewStats, setPlatformReviewStats] = useState<{
    averageRating: number | null;
    totalReviews: number;
    description: string;
  }>({ averageRating: null, totalReviews: 0, description: '' });

  useEffect(() => {
    let mounted = true;
    async function buildSampleQrs() {
      const generated = await Promise.all(
        TEST_QR_DEFINITIONS.map(async (sample) => {
          if (sample.isDamaged) {
            return { ...sample, qrImageUrl: createDamagedQrDataUrl() };
          }
          try {
            const url = await QRCode.toDataURL(sample.payload, {
              width: 180,
              margin: 2,
              errorCorrectionLevel: 'M',
            });
            return { ...sample, qrImageUrl: url };
          } catch {
            return sample;
          }
        })
      );
      if (mounted) setTestSamples(generated);
    }
    void buildSampleQrs();
    return () => {
      mounted = false;
    };
  }, []);

  const processQrPayload = useCallback(
    async (rawQr: string, codeFormat?: string) => {
      setLoading(true);
      setUnreadableError(null);
      setShowDetails(false);
      setShowWifiPassword(false);

      const localUniversal = getVerificationResult(rawQr, undefined, { codeFormat });

      try {
        const res = await fetch('/api/verify/qr', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ qrData: rawQr, codeFormat }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'QR inspection failed');
        setResult({
          ...data,
          codeFormat,
          universalQr: data.universalQr || localUniversal,
        });
        notify(
          `Decoded: ${data.universalQr?.platform?.platformName || localUniversal.platform.platformName}`,
          'info'
        );
      } catch (err: unknown) {
        if (!localUniversal.platform.isCertificateQR) {
          setResult({
            status: 'NON_CERTIFICATE',
            verifiedAt: localUniversal.detectedAt,
            rawQrContent: rawQr,
            codeFormat,
            universalQr: localUniversal,
          });
        } else {
          notify(err instanceof Error ? err.message : 'QR verification error', 'error');
        }
      } finally {
        setLoading(false);
      }
    },
    [notify]
  );

  const handleRunTestSample = async (sample: TestQrSample) => {
    setActiveTestId(sample.id);
    setUnreadableError(null);

    if (sample.qrImageUrl) {
      try {
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('Image load failed'));
          img.src = sample.qrImageUrl!;
        });
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
            inversionAttempts: 'attemptBoth',
          });
          if (!decoded || !decoded.data) {
            setResult(null);
            const msg = `QR CODE NOT RECOGNIZED — Damaged or unreadable QR matrix detected (${sample.label}).`;
            setUnreadableError(msg);
            notify(msg, 'error');
            return;
          }
          await processQrPayload(decoded.data, 'QR_CODE');
          return;
        }
      } catch {
        // Fallback below
      }
    }

    if (sample.isDamaged) {
      setResult(null);
      setUnreadableError('QR CODE NOT RECOGNIZED — Damaged or unreadable QR matrix.');
      return;
    }

    await processQrPayload(sample.payload, 'QR_CODE');
  };

  const handleTestMultiQrComposite = async () => {
    setUnreadableError(null);
    setActiveTestId('multi-qr');
    try {
      const qr1 = await QRCode.toCanvas(
        'upi://pay?pa=merchant123@ybl&pn=Campus%20Bookstore&am=450.00&cu=INR&tn=Demo%20Test',
        { width: 220, margin: 2 }
      );
      const qr2 = await QRCode.toCanvas(
        'https://www.coursera.org/account/accomplishments/verify/SAMPLE9912',
        { width: 220, margin: 2 }
      );

      const composite = document.createElement('canvas');
      composite.width = 520;
      composite.height = 280;
      const ctx = composite.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, composite.width, composite.height);
      ctx.drawImage(qr1, 24, 30);
      ctx.drawImage(qr2, 276, 30);

      const found = scanCanvasForMultipleQRs(composite, 1);
      if (found.length >= 2) {
        setExternalMultiQrs(found);
        notify(`Multi-QR detector extracted ${found.length} distinct QR codes — select one above.`, 'success');
      } else {
        notify(`Detected ${found.length} QR code(s) in composite image.`, 'info');
      }
    } catch {
      notify('Failed to run composite multi-QR test.', 'error');
    }
  };

  const handleCopyContent = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify('Decoded payload copied to clipboard.', 'success');
    } catch {
      notify('Clipboard access unavailable.', 'error');
    }
  };

  const handleScanAgain = () => {
    setResult(null);
    setUnreadableError(null);
    setShowDetails(false);
    setActiveTestId(null);
    setScanAgainTrigger((n) => n + 1);
  };

  const universal =
    result?.universalQr ||
    (result?.rawQrContent
      ? getVerificationResult(result.rawQrContent, undefined, { codeFormat: result.codeFormat })
      : null);
  const validatedOpenUrl = universal?.platform.safeWebsiteUrl
    ? validateURL(universal.platform.safeWebsiteUrl)
    : null;

  const statusToneClass = (statusText: string) => {
    if (statusText === 'VERIFIED') return 'text-emerald-400';
    if (statusText.includes('REVOKED') || statusText.includes('TAMPERED') || statusText.includes('INVALID')) {
      return 'text-rose-400';
    }
    if (statusText.includes('NOT PAYMENT AUTHENTICATION')) return 'text-violet-300';
    if (statusText.includes('EXTERNAL VERIFICATION UNAVAILABLE')) return 'text-amber-300';
    if (statusText.includes('UNKNOWN PLATFORM')) return 'text-amber-300';
    return 'text-cyan-300';
  };

  const activePlatformId = universal?.platform.platformId || 'trustchain';
  const activePlatformName = universal?.platform.platformName || 'TrustChain AI Registry';
  const activePlatformDomain = universal?.platform.domain || null;

  return (
    <div className="space-y-6">
      {/* Header & Quick Shortcuts */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-cyan-400">
            Feature 03 · Universal QR, Barcode &amp; Platform Intelligence
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white mt-1">
            Universal QR &amp; Barcode Scanner
          </h1>
          <p className="text-xs text-slate-400 mt-1 max-w-3xl">
            Scan QR codes or barcodes from any platform — UPI payments, academic certificates, websites, Wi-Fi, contacts, or serials — with platform descriptions, community reviews, and a live AI Side Assistant.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => processQrPayload(`${window.location.origin}/verify/TC-10001`, 'QR_CODE')}
            className="whitespace-nowrap shrink-0 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 font-medium text-cyan-200 hover:bg-cyan-500/25"
          >
            TrustChain Valid (TC-10001)
          </button>
          <button
            type="button"
            onClick={() => processQrPayload(`${window.location.origin}/verify/TC-10006`, 'QR_CODE')}
            className="whitespace-nowrap shrink-0 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-300 hover:border-cyan-500/50 hover:text-white"
          >
            TrustChain Revoked (TC-10006)
          </button>
          <button
            type="button"
            onClick={handleTestMultiQrComposite}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-200 hover:border-cyan-500/50 hover:text-white"
          >
            <Layers className="w-3.5 h-3.5 text-cyan-400" />
            <span>Test Multi-QR Image</span>
          </button>
        </div>
      </div>

      {/* Main Workspace + Side AI Assistant Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Main Scanner, Results & Platform Reviews */}
        <div className="lg:col-span-8 space-y-6">
          <QrScanner
            onDecoded={(val, _mode, fmt) => processQrPayload(val, fmt)}
            onDecodeError={(msg) => {
              setResult(null);
              setUnreadableError(msg);
            }}
            onReset={() => {
              setResult(null);
              setUnreadableError(null);
              setShowDetails(false);
            }}
            scanAgainTrigger={scanAgainTrigger}
            externalMultiQrs={externalMultiQrs}
          />

          {loading && (
            <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 text-center text-xs text-cyan-300">
              Decoding payload, identifying platform patterns, and checking TrustChain cryptographic registry...
            </div>
          )}

          {unreadableError && !loading && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/20 p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-rose-300">QR CODE / BARCODE NOT RECOGNIZED</p>
                  <p className="text-xs text-slate-300 mt-1">{unreadableError}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleScanAgain}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Scan Again</span>
              </button>
            </div>
          )}

          {/* Universal Result Card */}
          {result && universal && !loading && (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
                  <div className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-lg border border-slate-700 bg-[#070B14] flex items-center justify-center shrink-0">
                      {renderPlatformIcon(universal.platform.iconKey)}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span className="font-medium text-cyan-300">{universal.platform.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Confidence: <strong className="text-white">{universal.platform.confidence}</strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {new Date(universal.detectedAt).toLocaleString()}
                        </span>
                      </div>
                      <h2 className="text-lg sm:text-xl font-bold text-white mt-0.5">
                        {universal.platform.platformName}
                      </h2>
                    </div>
                  </div>

                  <div className="text-right">
                    <p className="text-[11px] uppercase tracking-wider text-slate-400">Verification Status</p>
                    <p className={`font-mono text-xs sm:text-sm font-bold mt-0.5 ${statusToneClass(universal.verificationStatus)}`}>
                      {universal.verificationStatus}
                    </p>
                  </div>
                </div>

                {universal.safetyNotice && (
                  <div className="rounded-lg border border-amber-500/35 bg-amber-950/20 px-4 py-2.5 flex items-start gap-2.5 text-xs text-amber-100">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>{universal.safetyNotice}</span>
                  </div>
                )}

                <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                  <div>
                    <dt className="text-slate-400">Detected Platform</dt>
                    <dd className="font-semibold text-white mt-0.5">{universal.platform.platformName}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Category</dt>
                    <dd className="font-medium text-cyan-300 mt-0.5">{universal.platform.category}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Domain / Format</dt>
                    <dd className="font-mono text-slate-200 mt-0.5 truncate">
                      {universal.platform.domain || result.codeFormat || 'N/A'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Confidence</dt>
                    <dd className="font-mono text-emerald-300 mt-0.5">{universal.platform.confidence}</dd>
                  </div>

                  {universal.platform.extractedCertificateId && (
                    <div>
                      <dt className="text-slate-400">Certificate / Serial ID</dt>
                      <dd className="font-mono font-semibold text-cyan-300 mt-0.5">
                        {universal.platform.extractedCertificateId}
                      </dd>
                    </div>
                  )}

                  {universal.platform.verificationUrl && (
                    <div className="sm:col-span-2 lg:col-span-3">
                      <dt className="text-slate-400">Verification URL</dt>
                      <dd className="font-mono text-slate-200 break-all mt-0.5">
                        {universal.platform.verificationUrl}
                      </dd>
                    </div>
                  )}
                </dl>

                {universal.platform.upiData && (
                  <div className="border-t border-slate-800 pt-4 space-y-2.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-violet-300">
                      Extracted UPI Payment Fields (Read-Only)
                    </h3>
                    <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                      {universal.platform.upiData.upiId && (
                        <div>
                          <dt className="text-slate-400">UPI ID (pa)</dt>
                          <dd className="font-mono font-semibold text-white mt-0.5">
                            {universal.platform.upiData.upiId}
                          </dd>
                        </div>
                      )}
                      {universal.platform.upiData.payeeName && (
                        <div>
                          <dt className="text-slate-400">Payee Name (pn)</dt>
                          <dd className="font-medium text-slate-100 mt-0.5">
                            {universal.platform.upiData.payeeName}
                          </dd>
                        </div>
                      )}
                      {universal.platform.upiData.amount && (
                        <div>
                          <dt className="text-slate-400">Payment Amount (am)</dt>
                          <dd className="font-mono tabular-nums font-semibold text-emerald-300 mt-0.5">
                            {universal.platform.upiData.currency || 'INR'} {universal.platform.upiData.amount}
                          </dd>
                        </div>
                      )}
                      {universal.platform.upiData.transactionNote && (
                        <div>
                          <dt className="text-slate-400">Transaction Note (tn)</dt>
                          <dd className="text-slate-200 mt-0.5">{universal.platform.upiData.transactionNote}</dd>
                        </div>
                      )}
                    </dl>
                  </div>
                )}

                {universal.platform.wifiData && (
                  <div className="border-t border-slate-800 pt-4 space-y-2.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                      Wi-Fi Network Configuration
                    </h3>
                    <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                      <div>
                        <dt className="text-slate-400">Network Name (SSID)</dt>
                        <dd className="font-mono font-semibold text-white mt-0.5">
                          {universal.platform.wifiData.ssid || 'Hidden'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Security / Encryption</dt>
                        <dd className="font-mono text-slate-200 mt-0.5">
                          {universal.platform.wifiData.encryption || 'Open'}
                        </dd>
                      </div>
                      {universal.platform.wifiData.password && (
                        <div>
                          <dt className="text-slate-400">Password</dt>
                          <dd className="flex items-center gap-2 font-mono text-slate-200 mt-0.5">
                            <span>
                              {showWifiPassword ? universal.platform.wifiData.password : '••••••••••••'}
                            </span>
                            <button
                              type="button"
                              onClick={() => setShowWifiPassword((s) => !s)}
                              className="text-cyan-400 hover:text-cyan-300"
                              aria-label={showWifiPassword ? 'Hide Wi-Fi password' : 'Reveal Wi-Fi password'}
                            >
                              {showWifiPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                          </dd>
                        </div>
                      )}
                    </dl>
                  </div>
                )}

                {universal.platform.contactData && (
                  <div className="border-t border-slate-800 pt-4 space-y-2.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                      Contact Card Details
                    </h3>
                    <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                      {universal.platform.contactData.fullName && (
                        <div>
                          <dt className="text-slate-400">Name</dt>
                          <dd className="font-semibold text-white mt-0.5">
                            {universal.platform.contactData.fullName}
                          </dd>
                        </div>
                      )}
                      {universal.platform.contactData.organization && (
                        <div>
                          <dt className="text-slate-400">Organization</dt>
                          <dd className="text-slate-200 mt-0.5">
                            {universal.platform.contactData.organization}
                          </dd>
                        </div>
                      )}
                      {universal.platform.contactData.phone && (
                        <div>
                          <dt className="text-slate-400">Phone</dt>
                          <dd className="font-mono text-slate-200 mt-0.5">
                            {universal.platform.contactData.phone}
                          </dd>
                        </div>
                      )}
                      {universal.platform.contactData.email && (
                        <div>
                          <dt className="text-slate-400">Email</dt>
                          <dd className="font-mono text-slate-200 mt-0.5">
                            {universal.platform.contactData.email}
                          </dd>
                        </div>
                      )}
                    </dl>
                  </div>
                )}

                {universal.platform.emailData && (
                  <div className="border-t border-slate-800 pt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div>
                      <dt className="text-slate-400">Email Recipient</dt>
                      <dd className="font-mono text-white mt-0.5">
                        {universal.platform.emailData.recipient || 'N/A'}
                      </dd>
                    </div>
                    {universal.platform.emailData.subject && (
                      <div>
                        <dt className="text-slate-400">Subject</dt>
                        <dd className="text-slate-200 mt-0.5">{universal.platform.emailData.subject}</dd>
                      </div>
                    )}
                  </div>
                )}

                {universal.platform.phoneNumber && (
                  <div className="border-t border-slate-800 pt-4 text-xs">
                    <dt className="text-slate-400">Decoded Phone Number</dt>
                    <dd className="font-mono text-sm font-semibold text-white mt-0.5">
                      {universal.platform.phoneNumber}
                    </dd>
                  </div>
                )}

                <div className="space-y-3 border-t border-slate-800 pt-4">
                  <div className="text-xs">
                    <p className="text-slate-400 font-medium">Reason for Platform Identification</p>
                    <p className="text-slate-200 mt-1 leading-relaxed">
                      {universal.platform.identificationReason}
                    </p>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-[#070B14] p-3 text-xs space-y-1">
                    <p className="text-slate-400">Decoded Content</p>
                    <p className="font-mono text-slate-200 break-all">{universal.rawContent}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={handleScanAgain}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Scan Again</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopyContent(universal.rawContent)}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:text-white hover:bg-slate-800"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Content</span>
                  </button>

                  {universal.canOpenWebsite && validatedOpenUrl?.valid && validatedOpenUrl.normalizedUrl && (
                    <a
                      href={validatedOpenUrl.normalizedUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open Website</span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowDetails((v) => !v)}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:text-white hover:bg-slate-800"
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    <span>{showDetails ? 'Hide Details' : 'View Details'}</span>
                  </button>

                  {universal.canVerifyCertificate && (
                    <>
                      {result.credential ? (
                        <button
                          type="button"
                          onClick={() => onNavigate(`/verify/${result.credential!.credentialCode}`)}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Verify Certificate</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => processQrPayload(universal.rawContent, result.codeFormat)}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Verify Certificate</span>
                        </button>
                      )}
                    </>
                  )}
                </div>

                {showDetails && (
                  <div className="rounded-lg border border-slate-800 bg-[#070B14] p-4 space-y-2 text-xs">
                    <p className="font-semibold text-cyan-300">Structured Forensic Breakdown (JSON)</p>
                    <pre className="overflow-x-auto font-mono text-[11px] text-slate-300 leading-relaxed">
                      {JSON.stringify(
                        {
                          detectedAt: universal.detectedAt,
                          verificationStatus: universal.verificationStatus,
                          platformId: universal.platform.platformId,
                          platformName: universal.platform.platformName,
                          category: universal.platform.category,
                          domain: universal.platform.domain,
                          confidence: universal.platform.confidence,
                          identificationReason: universal.platform.identificationReason,
                          extractedCertificateId: universal.platform.extractedCertificateId,
                          verificationUrl: universal.platform.verificationUrl,
                          upiData: universal.platform.upiData,
                          wifiData: universal.platform.wifiData
                            ? {
                                ...universal.platform.wifiData,
                                password: universal.platform.wifiData.password ? '[REDACTED]' : null,
                              }
                            : null,
                          contactData: universal.platform.contactData,
                          emailData: universal.platform.emailData,
                          phoneNumber: universal.platform.phoneNumber,
                        },
                        null,
                        2
                      )}
                    </pre>
                  </div>
                )}
              </div>

              {result.credential && <VerificationResultView result={result as VerificationResultData} />}
            </div>
          )}

          {/* Platform Description & Reviews */}
          <PlatformOverviewAndReviews
            platformId={activePlatformId}
            platformName={activePlatformName}
            domain={activePlatformDomain}
            onStatsLoaded={setPlatformReviewStats}
          />
        </div>

        {/* Right Side AI Assistant */}
        <div className="lg:col-span-4">
          <AiSideAssistant
            context={{
              sourceView: 'qr-scanner',
              rawPayload: universal?.rawContent || null,
              codeFormat: result?.codeFormat || null,
              platformName: activePlatformName,
              platformDescription: platformReviewStats.description,
              category: universal?.platform.category || 'Universal QR & Barcode Scanner',
              verificationStatus: universal?.verificationStatus || null,
              certificateId: universal?.platform.extractedCertificateId || null,
              domain: activePlatformDomain,
              averageRating: platformReviewStats.averageRating,
              reviewCount: platformReviewStats.totalReviews,
            }}
          />
        </div>
      </div>

      {/* 10 Required Interactive Sample QR Test Cases */}
      <section className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
          <div className="flex items-center gap-2.5">
            <FlaskConical className="w-5 h-5 text-cyan-400 shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-white">
                TEST DATA — SAMPLE QR CODES (10-Case Universal Benchmark)
              </h2>
              <p className="text-xs text-slate-400">
                Real scannable QR PNGs generated locally. Click any test case to run live pixel decoding, platform recognition, reviews, and AI analysis.
              </p>
            </div>
          </div>
          <span className="font-mono text-[11px] text-amber-300">
            TEST DATA ONLY · NON-PRODUCTION SAMPLES
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3.5">
          {testSamples.map((sample) => {
            const previewPlatform = sample.isDamaged ? null : identifyPlatform(sample.payload);
            const isSelected = activeTestId === sample.id;
            return (
              <div
                key={sample.id}
                className={`rounded-lg border p-3.5 flex flex-col justify-between gap-3 bg-[#070B14] transition-colors ${
                  isSelected ? 'border-cyan-500/60' : 'border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono font-bold text-cyan-400">CASE {sample.index}</span>
                    <span className="text-slate-500 truncate">
                      {previewPlatform ? previewPlatform.category : 'Damaged Matrix'}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    {sample.qrImageUrl ? (
                      <img
                        src={sample.qrImageUrl}
                        alt={`Sample QR for ${sample.label}`}
                        className="w-16 h-16 rounded border border-slate-700 bg-white p-0.5 shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded border border-slate-700 bg-slate-900 flex items-center justify-center shrink-0">
                        <QrCode className="w-6 h-6 text-slate-500" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white leading-snug">{sample.label}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5 truncate">{sample.expectedCategory}</p>
                    </div>
                  </div>

                  <p className="font-mono text-[10px] text-slate-500 break-all line-clamp-2">
                    {sample.payload}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleRunTestSample(sample)}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:border-cyan-500/50 hover:bg-slate-800"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Scan &amp; Recognize</span>
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
