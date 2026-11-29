import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import jsQR from 'jsqr';
import {
  BinaryBitmap,
  BrowserMultiFormatReader,
  DecodeHintType,
  HTMLCanvasElementLuminanceSource,
  HybridBinarizer,
} from '@zxing/library';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface DetectedQrItem {
  id: string;
  data: string;
  page: number;
  regionLabel: string;
  format?: string;
}

export interface ClientDocumentSignals {
  extractedText: string;
  detectedQr: string | null;
  detectedQrs: DetectedQrItem[];
  barcodeDetected: boolean;
  barcodeValue: string | null;
  barcodeFormat: string | null;
  previewDataUrl: string | null;
  pageCount: number;
  sha256Client: string;
}

const ZXING_FORMAT_NAMES: Record<number, string> = {
  0: 'AZTEC',
  1: 'CODABAR',
  2: 'CODE_39',
  3: 'CODE_93',
  4: 'CODE_128',
  5: 'DATA_MATRIX',
  6: 'EAN_8',
  7: 'EAN_13',
  8: 'ITF',
  9: 'MAXICODE',
  10: 'PDF_417',
  11: 'QR_CODE',
  12: 'RSS_14',
  13: 'RSS_EXPANDED',
  14: 'UPC_A',
  15: 'UPC_E',
  16: 'UPC_EAN_EXTENSION',
};

let sharedZxingReader: BrowserMultiFormatReader | null = null;
function getZxingReader(): BrowserMultiFormatReader {
  if (!sharedZxingReader) {
    const hints = new Map();
    hints.set(DecodeHintType.TRY_HARDER, true);
    sharedZxingReader = new BrowserMultiFormatReader(hints);
  }
  return sharedZxingReader;
}

export function decodeWithZxingCanvas(
  canvas: HTMLCanvasElement
): { text: string; format: string } | null {
  try {
    const reader = getZxingReader();
    const luminance = new HTMLCanvasElementLuminanceSource(canvas);
    const bitmap = new BinaryBitmap(new HybridBinarizer(luminance));
    const res = reader.decodeBitmap(bitmap);
    if (res && res.getText()) {
      const fmtNum = typeof res.getBarcodeFormat === 'function' ? res.getBarcodeFormat() : 11;
      return {
        text: res.getText(),
        format: ZXING_FORMAT_NAMES[fmtNum] || 'BARCODE',
      };
    }
  } catch {
    // ZXing throws NotFoundException when no code is found in that crop
  }
  return null;
}

async function computeSha256Hex(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function detectBarcodeOnCanvas(
  canvas: HTMLCanvasElement
): Promise<{ value: string; format: string } | null> {
  // 1. Cross-browser ZXing multi-format 1D/2D barcode scan on full + cropped regions
  const regions = buildScanCrops(canvas);
  for (const crop of regions) {
    const zRes = decodeWithZxingCanvas(crop);
    if (zRes && zRes.format !== 'QR_CODE') {
      return { value: zRes.text, format: zRes.format };
    }
  }

  // 2. Native Chromium BarcodeDetector fallback (if browser supports it)
  try {
    const Detector = (
      window as unknown as {
        BarcodeDetector?: new (opts?: { formats?: string[] }) => {
          detect: (src: HTMLCanvasElement) => Promise<Array<{ rawValue?: string; format?: string }>>;
        };
      }
    ).BarcodeDetector;
    if (!Detector) return null;
    const detector = new Detector({
      formats: [
        'code_128',
        'code_39',
        'code_93',
        'codabar',
        'ean_13',
        'ean_8',
        'itf',
        'upc_a',
        'upc_e',
        'pdf417',
        'aztec',
        'data_matrix',
      ],
    });
    const results = await detector.detect(canvas);
    if (results[0]?.rawValue) {
      return {
        value: results[0].rawValue,
        format: (results[0].format || 'BARCODE').toUpperCase(),
      };
    }
  } catch {
    // Ignore unsupported browser errors
  }

  return null;
}

function makeScaledCanvas(
  src: HTMLCanvasElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  targetW: number,
  targetH: number,
  enhanceContrast = false
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(targetW));
  c.height = Math.max(1, Math.round(targetH));
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return c;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height);

  if (enhanceContrast) {
    const img = ctx.getImageData(0, 0, c.width, c.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const v = lum > 155 ? 255 : 0;
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
    }
    ctx.putImageData(img, 0, 0);
  }
  return c;
}

function buildScanCrops(canvas: HTMLCanvasElement): HTMLCanvasElement[] {
  const w = canvas.width;
  const h = canvas.height;
  if (w === 0 || h === 0) return [];

  const crops: HTMLCanvasElement[] = [canvas];

  // Normalized downscale (~1000px max edge) helps jsQR/ZXing on large PDF renders
  const maxDim = Math.max(w, h);
  if (maxDim > 1100) {
    const scale = 1000 / maxDim;
    crops.push(makeScaledCanvas(canvas, 0, 0, w, h, w * scale, h * scale));
  }

  // Upscale tiny images
  if (maxDim < 280) {
    const scale = 360 / maxDim;
    crops.push(makeScaledCanvas(canvas, 0, 0, w, h, w * scale, h * scale));
  }

  // 4 corners + bottom banner + center (where certificates embed QR/barcodes)
  if (w >= 240 && h >= 240) {
    const cw = Math.round(w * 0.45);
    const ch = Math.round(h * 0.45);
    const upscale = cw < 420 ? 1.5 : 1;
    const zones = [
      { x: w - cw, y: h - ch, zw: cw, zh: ch }, // Bottom-right (most common on certificates)
      { x: 0, y: h - ch, zw: cw, zh: ch },      // Bottom-left
      { x: w - cw, y: 0, zw: cw, zh: ch },      // Top-right
      { x: 0, y: 0, zw: cw, zh: ch },           // Top-left
      { x: 0, y: Math.round(h * 0.55), zw: w, zh: Math.round(h * 0.45) }, // Bottom strip
    ];
    for (const z of zones) {
      crops.push(makeScaledCanvas(canvas, z.x, z.y, z.zw, z.zh, z.zw * upscale, z.zh * upscale));
    }
  }

  // High-contrast binarized pass for faded scans
  crops.push(makeScaledCanvas(canvas, 0, 0, w, h, Math.min(w, 1100), Math.min(h, Math.round((h / w) * Math.min(w, 1100))), true));

  return crops;
}

export function scanCanvasForMultipleQRs(
  sourceCanvas: HTMLCanvasElement,
  pageNumber = 1
): DetectedQrItem[] {
  if (sourceCanvas.width === 0 || sourceCanvas.height === 0) return [];

  const workCanvas = document.createElement('canvas');
  workCanvas.width = sourceCanvas.width;
  workCanvas.height = sourceCanvas.height;
  const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!workCtx) return [];
  workCtx.drawImage(sourceCanvas, 0, 0);

  const found: DetectedQrItem[] = [];
  const seenData = new Set<string>();

  // Pass 1: Mask-and-rescan loop across full canvas (up to 8 QR codes)
  for (let attempt = 0; attempt < 8; attempt++) {
    const imgData = workCtx.getImageData(0, 0, workCanvas.width, workCanvas.height);
    const code = jsQR(imgData.data, imgData.width, imgData.height, {
      inversionAttempts: 'attemptBoth',
    });
    if (!code || !code.data) break;

    if (!seenData.has(code.data)) {
      seenData.add(code.data);
      found.push({
        id: `p${pageNumber}-qr-${found.length + 1}`,
        data: code.data,
        page: pageNumber,
        regionLabel: `Page ${pageNumber} · QR #${found.length + 1}`,
        format: 'QR_CODE',
      });
    }

    const pts = [
      code.location.topLeftCorner,
      code.location.topRightCorner,
      code.location.bottomRightCorner,
      code.location.bottomLeftCorner,
    ];
    const minX = Math.max(0, Math.floor(Math.min(...pts.map((p) => p.x)) - 10));
    const maxX = Math.min(workCanvas.width, Math.ceil(Math.max(...pts.map((p) => p.x)) + 10));
    const minY = Math.max(0, Math.floor(Math.min(...pts.map((p) => p.y)) - 10));
    const maxY = Math.min(workCanvas.height, Math.ceil(Math.max(...pts.map((p) => p.y)) + 10));

    workCtx.fillStyle = '#FFFFFF';
    workCtx.fillRect(minX, minY, Math.max(1, maxX - minX), Math.max(1, maxY - minY));
  }

  // Pass 2: Multi-scale, corner crops & high-contrast jsQR + ZXing scan for small/faded QR codes
  const crops = buildScanCrops(workCanvas);
  for (const crop of crops) {
    if (found.length >= 8) break;
    const cCtx = crop.getContext('2d', { willReadFrequently: true });
    if (!cCtx) continue;
    const imgData = cCtx.getImageData(0, 0, crop.width, crop.height);
    const code = jsQR(imgData.data, imgData.width, imgData.height, {
      inversionAttempts: 'attemptBoth',
    });
    if (code && code.data && !seenData.has(code.data)) {
      seenData.add(code.data);
      found.push({
        id: `p${pageNumber}-qr-${found.length + 1}`,
        data: code.data,
        page: pageNumber,
        regionLabel: `Page ${pageNumber} · QR #${found.length + 1}`,
        format: 'QR_CODE',
      });
      continue;
    }

    const zRes = decodeWithZxingCanvas(crop);
    if (zRes && zRes.format === 'QR_CODE' && !seenData.has(zRes.text)) {
      seenData.add(zRes.text);
      found.push({
        id: `p${pageNumber}-qr-${found.length + 1}`,
        data: zRes.text,
        page: pageNumber,
        regionLabel: `Page ${pageNumber} · QR #${found.length + 1}`,
        format: 'QR_CODE',
      });
    }
  }

  return found;
}

export async function decodeQRsFromFile(file: File): Promise<DetectedQrItem[]> {
  const signals = await extractClientDocumentSignals(file);
  return signals.detectedQrs;
}

export async function extractClientDocumentSignals(file: File): Promise<ClientDocumentSignals> {
  const sha256Client = await computeSha256Hex(file);
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  if (isPdf) {
    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      const pagesToScan = Math.min(pdf.numPages, 5);
      const textChunks: string[] = [];
      const detectedQrs: DetectedQrItem[] = [];
      const seenValues = new Set<string>();
      let barcodeValue: string | null = null;
      let barcodeFormat: string | null = null;
      let previewDataUrl: string | null = null;

      for (let pageNum = 1; pageNum <= pagesToScan; pageNum++) {
        const page = await pdf.getPage(pageNum);
        const textContent = await page.getTextContent();
        const pageText = textContent.items
          .map((it) => ('str' in it ? it.str : ''))
          .filter(Boolean)
          .join(' ');
        if (pageText) textChunks.push(pageText);

        const viewport = page.getViewport({ scale: 2.5 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport, canvas }).promise;
          if (pageNum === 1) {
            previewDataUrl = canvas.toDataURL('image/png');
          }
          const pageQrs = scanCanvasForMultipleQRs(canvas, pageNum);
          for (const item of pageQrs) {
            if (!seenValues.has(item.data)) {
              seenValues.add(item.data);
              detectedQrs.push(item);
            }
          }
          if (!barcodeValue) {
            const b = await detectBarcodeOnCanvas(canvas);
            if (b) {
              barcodeValue = b.value;
              barcodeFormat = b.format;
            }
          }
        }
      }

      return {
        extractedText: textChunks.join('\n').trim(),
        detectedQr: detectedQrs[0]?.data || null,
        detectedQrs,
        barcodeDetected: Boolean(barcodeValue),
        barcodeValue,
        barcodeFormat,
        previewDataUrl,
        pageCount: pdf.numPages,
        sha256Client,
      };
    } catch {
      return {
        extractedText: '',
        detectedQr: null,
        detectedQrs: [],
        barcodeDetected: false,
        barcodeValue: null,
        barcodeFormat: null,
        previewDataUrl: null,
        pageCount: 0,
        sha256Client,
      };
    }
  }

  // Image file (PNG / JPEG / WebP)
  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = async () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      let detectedQrs: DetectedQrItem[] = [];
      let barcodeValue: string | null = null;
      let barcodeFormat: string | null = null;
      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        detectedQrs = scanCanvasForMultipleQRs(canvas, 1);
        const b = await detectBarcodeOnCanvas(canvas);
        if (b) {
          barcodeValue = b.value;
          barcodeFormat = b.format;
        }
      }
      const previewDataUrl = canvas.toDataURL('image/png');
      URL.revokeObjectURL(objectUrl);
      resolve({
        extractedText: '',
        detectedQr: detectedQrs[0]?.data || null,
        detectedQrs,
        barcodeDetected: Boolean(barcodeValue),
        barcodeValue,
        barcodeFormat,
        previewDataUrl,
        pageCount: 1,
        sha256Client,
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({
        extractedText: '',
        detectedQr: null,
        detectedQrs: [],
        barcodeDetected: false,
        barcodeValue: null,
        barcodeFormat: null,
        previewDataUrl: null,
        pageCount: 0,
        sha256Client,
      });
    };
    img.src = objectUrl;
  });
}
