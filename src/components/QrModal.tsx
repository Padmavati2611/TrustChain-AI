import React, { useEffect, useState } from 'react';
import { X, Download, Copy, ExternalLink, Printer } from 'lucide-react';
import { useToast } from '../context/ToastContext.tsx';

interface QrModalProps {
  isOpen: boolean;
  onClose: () => void;
  credentialCode: string;
  title: string;
  isPortfolio?: boolean;
  onOpenVerify?: (urlPath: string) => void;
}

export const QrModal: React.FC<QrModalProps> = ({
  isOpen,
  onClose,
  credentialCode,
  title,
  isPortfolio = false,
  onOpenVerify,
}) => {
  const { notify } = useToast();
  const [qrData, setQrData] = useState<{ url: string; pngDataUrl: string; svg: string } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    const idParam = isPortfolio ? `portfolio:${credentialCode}` : credentialCode;
    fetch(`/api/credentials/${encodeURIComponent(idParam)}/qr`)
      .then((r) => r.json())
      .then((d) => setQrData(d))
      .catch(() => notify('Failed to generate QR code.', 'error'))
      .finally(() => setLoading(false));
  }, [isOpen, credentialCode, isPortfolio, notify]);

  if (!isOpen) return null;

  const downloadPng = () => {
    if (!qrData) return;
    const a = document.createElement('a');
    a.href = qrData.pngDataUrl;
    a.download = `${credentialCode}-qr.png`;
    a.click();
    notify('QR PNG downloaded.', 'success');
  };

  const downloadSvg = () => {
    if (!qrData) return;
    const blob = new Blob([qrData.svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${credentialCode}-qr.svg`;
    a.click();
    URL.revokeObjectURL(url);
    notify('QR SVG downloaded.', 'success');
  };

  const copyLink = async () => {
    if (!qrData) return;
    await navigator.clipboard.writeText(qrData.url);
    notify('Verification URL copied to clipboard.', 'success');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#0D1424] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h3 className="text-lg font-semibold text-white">Verification QR Code</h3>
            <p className="text-xs text-slate-400 mt-0.5 truncate max-w-[300px]">{title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-800 bg-white p-6 mb-4">
          {loading || !qrData ? (
            <div className="w-52 h-52 flex items-center justify-center text-slate-600 text-sm">
              Generating QR...
            </div>
          ) : (
            <img
              src={qrData.pngDataUrl}
              alt={`Verification QR code for ${credentialCode}`}
              className="w-52 h-52"
            />
          )}
        </div>

        {qrData && (
          <div className="mb-4 rounded-lg border border-slate-800 bg-[#070B14] px-3 py-2">
            <p className="text-[11px] text-slate-400 mb-1">Encoded Verification URL (no private PII stored)</p>
            <p className="font-mono text-xs text-cyan-300 break-all">{qrData.url}</p>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={downloadPng}
            disabled={!qrData}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download PNG</span>
          </button>
          <button
            type="button"
            onClick={downloadSvg}
            disabled={!qrData}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download SVG</span>
          </button>
          <button
            type="button"
            onClick={copyLink}
            disabled={!qrData}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Copy URL</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print QR</span>
          </button>
        </div>

        {onOpenVerify && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenVerify(isPortfolio ? `/portfolio/${credentialCode}` : `/verify/${credentialCode}`);
            }}
            className="mt-3 w-full inline-flex items-center justify-center gap-2 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Open Public Verification Page</span>
          </button>
        )}
      </div>
    </div>
  );
};
