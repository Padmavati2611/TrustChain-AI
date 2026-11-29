import React, { useEffect, useState, useCallback } from 'react';
import { Search, Upload, QrCode, Link2, Download, ShieldCheck } from 'lucide-react';
import { QrScanner } from '../components/QrScanner.tsx';
import { VerificationResultView, type VerificationResultData } from '../components/VerificationResultView.tsx';
import { useToast } from '../context/ToastContext.tsx';

interface VerifyPageProps {
  initialCredentialId?: string;
  embedded?: boolean;
}

export const VerifyPage: React.FC<VerifyPageProps> = ({ initialCredentialId, embedded = false }) => {
  const { notify } = useToast();
  const [mode, setMode] = useState<'id' | 'qr' | 'upload'>('id');
  const [inputCode, setInputCode] = useState(initialCredentialId || '');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<VerificationResultData | null>(null);

  const runLookup = useCallback(
    async (rawCode: string, method: 'id' | 'qr' = 'id') => {
      const cleaned = rawCode.trim();
      if (!cleaned) {
        notify('Please enter a Credential ID or verification URL.', 'error');
        return;
      }
      setLoading(true);
      try {
        const res =
          method === 'qr'
            ? await fetch('/api/verify/qr', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ qrData: cleaned }),
              })
            : await fetch(`/api/verify/${encodeURIComponent(cleaned)}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Verification failed');
        setResult(data);
      } catch (err: unknown) {
        notify(err instanceof Error ? err.message : 'Verification error', 'error');
      } finally {
        setLoading(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    if (initialCredentialId) {
      setInputCode(initialCredentialId);
      runLookup(initialCredentialId, 'id');
    }
  }, [initialCredentialId, runLookup]);

  const handleFileVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      notify('Please select a PDF or certificate image to verify.', 'error');
      return;
    }
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      if (inputCode.trim()) formData.append('credentialId', inputCode.trim());

      const res = await fetch('/api/verify/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'File verification failed');
      setResult(data);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'File verification failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={embedded ? 'space-y-6' : 'mx-auto max-w-6xl px-4 py-10 sm:px-6 space-y-8'}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-cyan-400">Universal Verification Engine · No Login Required</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white mt-1">Verify a Credential</h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            Independently verify SHA-256 document hash, Ed25519 issuer signature, blockchain proof, platform origin, and revocation status.
          </p>
        </div>
      </div>

      {/* Verification Mode Tabs */}
      <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-6">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-4">
          <button
            type="button"
            onClick={() => setMode('id')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'id' ? 'bg-cyan-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Credential ID or Link</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('qr')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'qr' ? 'bg-cyan-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
            }`}
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>Scan QR Code</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('upload')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'upload' ? 'bg-cyan-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:text-white'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Certificate PDF</span>
          </button>
        </div>

        {mode === 'id' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runLookup(inputCode, 'id');
            }}
            className="flex flex-col sm:flex-row gap-3"
          >
            <input
              type="text"
              value={inputCode}
              onChange={(e) => setInputCode(e.target.value)}
              placeholder="Paste Credential ID (e.g. TC-10001) or full verification URL"
              className="flex-1 rounded-lg border border-slate-700 bg-[#070B14] px-4 py-3 text-sm font-mono text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-6 py-3 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 whitespace-nowrap"
            >
              <Search className="w-4 h-4" />
              <span>{loading ? 'Verifying...' : 'Verify Credential'}</span>
            </button>
          </form>
        )}

        {mode === 'qr' && (
          <QrScanner
            onDecoded={(decoded) => {
              setInputCode(decoded);
              notify('QR code decoded. Running cryptographic verification...', 'info');
              runLookup(decoded, 'qr');
            }}
          />
        )}

        {mode === 'upload' && (
          <form onSubmit={handleFileVerify} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Certificate PDF or Image (Max 10 MB)
                </label>
                <input
                  type="file"
                  accept=".pdf,application/pdf,image/png,image/jpeg"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  className="block w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2.5 text-xs text-slate-200 file:mr-3 file:rounded file:border-0 file:bg-cyan-500 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Credential ID (Optional — compares file against specific record)
                </label>
                <input
                  type="text"
                  value={inputCode}
                  onChange={(e) => setInputCode(e.target.value)}
                  placeholder="e.g. TC-10009 (leave blank to match by SHA-256)"
                  className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3.5 py-2.5 text-sm font-mono text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-400">Test Tampering Demo:</span>
                <a
                  href="/api/credentials/TC-10009/pdf"
                  className="inline-flex items-center gap-1 text-emerald-400 hover:underline"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Valid TC-10009.pdf</span>
                </a>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <a
                  href="/api/credentials/TC-10009/pdf?tampered=true"
                  className="inline-flex items-center gap-1 text-rose-400 hover:underline"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Tampered TC-10009.pdf</span>
                </a>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{loading ? 'Hashing & Checking...' : 'Verify Uploaded File'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Quick Demo Presets */}
        <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-400 mr-1">Quick Demo Records:</span>
          {[
            { code: 'TC-10001', label: 'TC-10001 (Valid Python Internship)' },
            { code: 'TC-10002', label: 'TC-10002 (Valid ML Internship)' },
            { code: 'TC-10006', label: 'TC-10006 (Revoked)' },
            { code: 'TC-10007', label: 'TC-10007 (Pending Confirmation)' },
            { code: 'TC-10008', label: 'TC-10008 (Untrusted Issuer)' },
            { code: 'TC-99999', label: 'TC-99999 (Not Found)' },
          ].map((preset) => (
            <button
              key={preset.code}
              type="button"
              onClick={() => {
                setMode('id');
                setInputCode(preset.code);
                runLookup(preset.code, 'id');
              }}
              className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-slate-300 hover:border-cyan-500/50 hover:text-white"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {result && <VerificationResultView result={result} />}
    </div>
  );
};
