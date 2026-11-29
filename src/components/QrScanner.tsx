import React, { useEffect, useRef, useState, useCallback } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  Upload,
  StopCircle,
  SwitchCamera,
  Link2,
  CheckCircle2,
  ScanLine,
  Flashlight,
  RotateCcw,
  Layers,
  AlertTriangle,
} from 'lucide-react';
import {
  decodeWithZxingCanvas,
  extractClientDocumentSignals,
  type DetectedQrItem,
} from '../lib/documentClient.ts';
import { identifyPlatform } from '../lib/qrRecognitionEngine.ts';

interface QrScannerProps {
  onDecoded: (
    value: string,
    sourceMode?: 'camera' | 'image' | 'pdf' | 'paste',
    codeFormat?: string
  ) => void;
  onDecodeError?: (message: string) => void;
  onReset?: () => void;
  defaultTab?: 'camera' | 'upload' | 'paste';
  scanAgainTrigger?: number;
  externalMultiQrs?: DetectedQrItem[];
}

export const QrScanner: React.FC<QrScannerProps> = ({
  onDecoded,
  onDecodeError,
  onReset,
  defaultTab = 'camera',
  scanAgainTrigger = 0,
  externalMultiQrs,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [tab, setTab] = useState<'camera' | 'upload' | 'paste'>(defaultTab);
  const [cameraActive, setCameraActive] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [pasteValue, setPasteValue] = useState('');
  const [extractingFile, setExtractingFile] = useState(false);
  const [lastScanned, setLastScanned] = useState<string | null>(null);
  const [lastFormat, setLastFormat] = useState<string | null>(null);
  const [multiQrs, setMultiQrs] = useState<DetectedQrItem[]>([]);
  const [selectedMultiId, setSelectedMultiId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (externalMultiQrs && externalMultiQrs.length > 0) {
      setTab('upload');
      setCameraActive(false);
      setMultiQrs(externalMultiQrs);
      setSelectedMultiId(null);
      setErrorMsg(null);
    }
  }, [externalMultiQrs]);

  useEffect(() => {
    if (scanAgainTrigger > 0) {
      setLastScanned(null);
      setLastFormat(null);
      setErrorMsg(null);
      setMultiQrs([]);
      setSelectedMultiId(null);
      setTorchOn(false);
      setTab('camera');
      setCameraActive(true);
    }
  }, [scanAgainTrigger]);

  useEffect(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    navigator.mediaDevices
      .enumerateDevices()
      .then((list) => {
        const cams = list.filter((d) => d.kind === 'videoinput');
        setDevices(cams);
      })
      .catch(() => undefined);
  }, [cameraActive]);

  useEffect(() => {
    if (!cameraActive) {
      setTorchSupported(false);
      setTorchOn(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg(
        'Camera API is unavailable in this browser or insecure context. Please upload an image/PDF or paste the payload.'
      );
      setCameraActive(false);
      return;
    }

    let stream: MediaStream | null = null;
    let rafId = 0;
    let stopped = false;

    async function startCamera() {
      try {
        const videoConstraints: MediaTrackConstraints = selectedDeviceId
          ? { deviceId: { exact: selectedDeviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } };

        stream = await navigator.mediaDevices.getUserMedia({ video: videoConstraints, audio: false });
        streamRef.current = stream;

        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
          const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
          setTorchSupported(Boolean(caps?.torch));
        } else {
          setTorchSupported(false);
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const NativeBarcodeDetector = (
          window as unknown as {
            BarcodeDetector?: new (opts?: { formats?: string[] }) => {
              detect: (src: HTMLCanvasElement) => Promise<Array<{ rawValue?: string; format?: string }>>;
            };
          }
        ).BarcodeDetector;
        const barcodeDetector = NativeBarcodeDetector
          ? new NativeBarcodeDetector({
              formats: [
                'qr_code',
                'code_128',
                'code_39',
                'ean_13',
                'ean_8',
                'upc_a',
                'upc_e',
                'pdf417',
                'data_matrix',
                'aztec',
              ],
            })
          : null;

        let frameCounter = 0;
        const scanFrame = async () => {
          if (stopped) return;
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const qrCode = jsQR(imgData.data, imgData.width, imgData.height, {
                inversionAttempts: 'attemptBoth',
              });

              let detectedData = qrCode?.data || null;
              let detectedFormat = qrCode?.data ? 'QR_CODE' : undefined;

              // Check ZXing multi-format reader (supports 1D & 2D barcodes + rotated QR codes)
              if (!detectedData && frameCounter % 2 === 0) {
                const zRes = decodeWithZxingCanvas(canvas);
                if (zRes) {
                  detectedData = zRes.text;
                  detectedFormat = zRes.format;
                }
              }

              // Native BarcodeDetector fallback
              if (!detectedData && barcodeDetector && frameCounter % 4 === 0) {
                try {
                  const found = await barcodeDetector.detect(canvas);
                  if (found[0]?.rawValue) {
                    detectedData = found[0].rawValue;
                    detectedFormat = (found[0].format || 'QR_CODE').toUpperCase();
                  }
                } catch {
                  // Ignore unsupported frames
                }
              }

              if (detectedData) {
                stopped = true;
                setCameraActive(false);
                setTorchOn(false);
                setLastScanned(detectedData);
                setLastFormat(detectedFormat || 'QR_CODE');
                setMultiQrs([]);
                onDecoded(detectedData, 'camera', detectedFormat);
                return;
              }
            }
          }
          frameCounter++;
          rafId = requestAnimationFrame(() => {
            void scanFrame();
          });
        };
        rafId = requestAnimationFrame(() => {
          void scanFrame();
        });
      } catch (err: unknown) {
        const msg =
          err instanceof DOMException && err.name === 'NotAllowedError'
            ? 'Camera permission was denied. Allow camera access in browser site settings, or switch to Upload Image / Paste QR Content.'
            : err instanceof DOMException && err.name === 'NotFoundError'
            ? 'No camera hardware was detected on this device. Upload a QR/barcode image or PDF instead.'
            : 'Camera access is unavailable in this environment. Upload an image/PDF or paste the payload instead.';
        setErrorMsg(msg);
        onDecodeError?.(msg);
        setCameraActive(false);
      }
    }

    void startCamera();
    return () => {
      stopped = true;
      cancelAnimationFrame(rafId);
      stream?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [cameraActive, facingMode, selectedDeviceId, onDecoded, onDecodeError]);

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as unknown as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
      setTorchOn(false);
      setErrorMsg('Flashlight constraint was rejected by this camera driver.');
    }
  };

  const handleScanAgain = useCallback(() => {
    setErrorMsg(null);
    setLastScanned(null);
    setLastFormat(null);
    setMultiQrs([]);
    setSelectedMultiId(null);
    setTorchOn(false);
    onReset?.();
    setTab('camera');
    setCameraActive(true);
  }, [onReset]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    setMultiQrs([]);
    setSelectedMultiId(null);
    const file = e.target.files?.[0];
    if (!file) return;

    setExtractingFile(true);
    try {
      const signals = await extractClientDocumentSignals(file);
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      const mode = isPdf ? 'pdf' : 'image';

      const combinedItems: DetectedQrItem[] = [...signals.detectedQrs];
      if (
        signals.barcodeDetected &&
        signals.barcodeValue &&
        !combinedItems.some((q) => q.data === signals.barcodeValue)
      ) {
        combinedItems.push({
          id: 'barcode-1',
          data: signals.barcodeValue,
          page: 1,
          regionLabel: `Barcode (${signals.barcodeFormat || '1D/2D'})`,
          format: signals.barcodeFormat || 'BARCODE',
        });
      }

      if (combinedItems.length > 1) {
        setMultiQrs(combinedItems);
        setLastScanned(null);
        setLastFormat(null);
        setErrorMsg(null);
      } else if (combinedItems.length === 1) {
        const single = combinedItems[0];
        setLastScanned(single.data);
        setLastFormat(single.format || 'QR_CODE');
        onDecoded(single.data, mode, single.format);
      } else {
        const errText =
          'QR CODE / BARCODE NOT RECOGNIZED — No readable QR code or barcode was detected inside the uploaded image or PDF.';
        setErrorMsg(errText);
        setLastScanned(null);
        setLastFormat(null);
        onDecodeError?.(errText);
      }
    } catch {
      const errText = 'QR CODE / BARCODE NOT RECOGNIZED — Unable to decode the selected image or PDF file.';
      setErrorMsg(errText);
      onDecodeError?.(errText);
    } finally {
      setExtractingFile(false);
      e.target.value = '';
    }
  };

  const handleSelectMultiQr = (item: DetectedQrItem) => {
    setSelectedMultiId(item.id);
    setLastScanned(item.data);
    setLastFormat(item.format || 'QR_CODE');
    onDecoded(item.data, item.page > 1 ? 'pdf' : 'image', item.format);
  };

  const handleSwitchCamera = () => {
    setErrorMsg(null);
    setTorchOn(false);
    if (devices.length > 1) {
      const idx = devices.findIndex((d) => d.deviceId === selectedDeviceId);
      const next = devices[(idx + 1) % devices.length];
      setSelectedDeviceId(next.deviceId);
    } else {
      setSelectedDeviceId('');
      setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
    }
  };

  const handlePasteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setMultiQrs([]);
    const cleaned = pasteValue.trim();
    if (!cleaned) {
      setErrorMsg('Paste any QR or barcode content: UPI URI, Coursera/DigiLocker/TrustChain URL, vCard, Wi-Fi string, or serial.');
      return;
    }
    setLastScanned(cleaned);
    setLastFormat('MANUAL_INPUT');
    onDecoded(cleaned, 'paste');
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
        <div>
          <h4 className="text-sm font-semibold text-white">Universal Live QR &amp; Barcode Scanner</h4>
          <p className="text-xs text-slate-400">
            Scans QR codes and 1D/2D barcodes (Code 128, EAN-13, PDF417, DataMatrix) from camera, images, screenshots, or PDFs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'camera' as const, label: 'Live Camera', icon: Camera },
            { id: 'upload' as const, label: 'Upload Image / PDF', icon: Upload },
            { id: 'paste' as const, label: 'Paste Payload', icon: Link2 },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  if (t.id !== 'camera') setCameraActive(false);
                  setTab(t.id);
                }}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-cyan-500 text-slate-950'
                    : 'border border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {tab === 'camera' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setCameraActive((prev) => !prev);
                }}
                className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
              >
                {cameraActive ? <StopCircle className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
                <span>{cameraActive ? 'Stop Camera' : 'Start Live Scanner'}</span>
              </button>

              {lastScanned && !cameraActive && (
                <button
                  type="button"
                  onClick={handleScanAgain}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Scan Again</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleSwitchCamera}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                <SwitchCamera className="w-3.5 h-3.5" />
                <span>{facingMode === 'environment' ? 'Rear Camera' : 'Front Camera'}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleTorch}
                disabled={!cameraActive || !torchSupported}
                title={
                  !cameraActive
                    ? 'Start camera to check flashlight availability'
                    : torchSupported
                    ? 'Toggle camera flashlight'
                    : 'Flashlight unavailable on this camera'
                }
                className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                  torchOn
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 disabled:opacity-45 disabled:cursor-not-allowed'
                }`}
              >
                <Flashlight className="w-3.5 h-3.5" />
                <span>{torchOn ? 'Flashlight On' : torchSupported ? 'Flashlight' : 'Flashlight N/A'}</span>
              </button>
            </div>

            {devices.length > 1 && (
              <select
                value={selectedDeviceId}
                onChange={(e) => setSelectedDeviceId(e.target.value)}
                aria-label="Select Camera Device"
                className="rounded-lg border border-slate-700 bg-[#070B14] px-3 py-1.5 text-xs text-slate-200"
              >
                <option value="">Auto ({facingMode === 'environment' ? 'Rear preferred' : 'Front'})</option>
                {devices.map((d, idx) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label || `Camera ${idx + 1}`}
                  </option>
                ))}
              </select>
            )}
          </div>

          {cameraActive ? (
            <div className="relative overflow-hidden rounded-xl border border-cyan-500/40 bg-black min-h-[280px] flex items-center justify-center">
              <video ref={videoRef} playsInline muted className="w-full max-h-96 object-cover" />
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-slate-950/35">
                <div className="relative w-56 h-56 rounded-2xl border border-white/15 bg-transparent shadow-[0_0_0_9999px_rgba(2,6,23,0.45)] overflow-hidden">
                  <span className="absolute top-0 left-0 w-7 h-7 border-t-4 border-l-4 border-cyan-400 rounded-tl-xl" />
                  <span className="absolute top-0 right-0 w-7 h-7 border-t-4 border-r-4 border-cyan-400 rounded-tr-xl" />
                  <span className="absolute bottom-0 left-0 w-7 h-7 border-b-4 border-l-4 border-cyan-400 rounded-bl-xl" />
                  <span className="absolute bottom-0 right-0 w-7 h-7 border-b-4 border-r-4 border-cyan-400 rounded-br-xl" />
                  <div className="animate-qr-scan mx-2 h-0.5 bg-gradient-to-r from-transparent via-cyan-400 to-transparent shadow-[0_0_12px_rgba(34,211,238,0.9)]" />
                </div>
                <p className="mt-4 rounded-lg bg-slate-950/90 px-3.5 py-1.5 text-[11px] font-medium text-cyan-200 border border-slate-800">
                  Align QR code or barcode inside frame — camera stops automatically on detection
                </p>
              </div>
              <canvas ref={canvasRef} className="hidden" />
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-700 bg-[#070B14] p-7 text-center space-y-2">
              <ScanLine className="w-8 h-8 text-cyan-400 mx-auto" />
              <p className="text-xs font-semibold text-slate-200">
                Point your camera at any QR code or barcode — PhonePe, Google Pay, Paytm, DigiLocker, Coursera, University, or Certificate Serial.
              </p>
              <p className="text-[11px] text-slate-400 max-w-xl mx-auto">
                Universal recognition reads the actual encoded URI, domain, and parameters. Payment QRs never auto-pay, and external links never auto-verify as certificates.
              </p>
            </div>
          )}
        </div>
      )}

      {tab === 'upload' && (
        <div className="space-y-3">
          <label className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-700 bg-[#070B14] p-7 cursor-pointer hover:border-cyan-500/60 transition-colors">
            <Upload className="w-7 h-7 text-cyan-400" />
            <span className="text-xs font-semibold text-white">
              {extractingFile
                ? 'Rendering & scanning image/PDF at multiple scales for QR & Barcodes...'
                : 'Upload QR Screenshot, Barcode Label, Certificate Image, or PDF (PNG / JPG / PDF)'}
            </span>
            <span className="text-[11px] text-slate-400 text-center">
              Supports multi-QR &amp; 1D/2D barcode extraction from certificates, screenshots, or multi-page PDFs
            </span>
            <input
              type="file"
              accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
              onChange={handleFileUpload}
              className="sr-only"
            />
          </label>

          {multiQrs.length > 1 && (
            <div className="rounded-xl border border-cyan-500/35 bg-cyan-950/15 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-cyan-200">
                  <Layers className="w-4 h-4 text-cyan-400" />
                  <span>{multiQrs.length} Codes Detected — Choose One to Inspect</span>
                </div>
                <span className="font-mono text-[11px] text-slate-400">Multi-Code Extraction</span>
              </div>

              <div className="divide-y divide-slate-800 border border-slate-800 rounded-lg bg-[#070B14]">
                {multiQrs.map((item) => {
                  const preview = identifyPlatform(item.data, { codeFormat: item.format });
                  const isSelected = selectedMultiId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectMultiQr(item)}
                      className={`w-full text-left px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-900/70 transition-colors ${
                        isSelected ? 'bg-cyan-950/30' : ''
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-semibold text-white">{preview.platformName}</span>
                          <span className="text-slate-500">·</span>
                          <span className="text-cyan-300">{preview.category}</span>
                          <span className="text-slate-500">·</span>
                          <span className="font-mono text-[11px] text-slate-400">{item.regionLabel}</span>
                        </div>
                        <p className="font-mono text-[11px] text-slate-400 truncate mt-0.5">{item.data}</p>
                      </div>
                      <span className="text-xs font-semibold text-cyan-300 whitespace-nowrap shrink-0">
                        {isSelected ? 'Selected' : 'Inspect'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'paste' && (
        <form onSubmit={handlePasteSubmit} className="space-y-3">
          <textarea
            rows={3}
            value={pasteValue}
            onChange={(e) => setPasteValue(e.target.value)}
            placeholder="Paste any QR or barcode payload: upi://pay?pa=..., https://www.coursera.org/..., WIFI:T:WPA;S:...;, BEGIN:VCARD, TC-10001, or serial..."
            className="w-full rounded-lg border border-slate-700 bg-[#070B14] p-3 font-mono text-xs text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Decode &amp; Identify Content</span>
          </button>
        </form>
      )}

      {lastScanned && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="font-semibold text-emerald-300">
                Decoded Payload{lastFormat ? ` · ${lastFormat}` : ''}
              </p>
              <p className="font-mono text-slate-200 break-all mt-0.5">{lastScanned}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleScanAgain}
            className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:text-white"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Scan Again</span>
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-lg border border-amber-500/35 bg-amber-950/25 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-200">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <p>{errorMsg}</p>
        </div>
      )}
    </div>
  );
};
