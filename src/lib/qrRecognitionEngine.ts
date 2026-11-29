export type QRCategory =
  | 'Payment QR'
  | 'Certificate Verification'
  | 'Website URL'
  | 'Contact Card'
  | 'Wi-Fi Network'
  | 'Email'
  | 'Phone Number'
  | 'Barcode / Serial Code'
  | 'Plain Text'
  | 'Unknown QR Format';

export type PlatformId =
  | 'phonepe_upi'
  | 'gpay_upi'
  | 'paytm_upi'
  | 'bhim_upi'
  | 'generic_upi'
  | 'trustchain'
  | 'digilocker'
  | 'nad'
  | 'coursera'
  | 'udemy'
  | 'linkedin_learning'
  | 'edx'
  | 'university'
  | 'company_cert'
  | 'website_url'
  | 'contact_vcard'
  | 'wifi_network'
  | 'email_uri'
  | 'phone_uri'
  | 'barcode_serial'
  | 'plain_text'
  | 'unknown';

export type RecognitionConfidence = 'High' | 'Medium' | 'Low';

export interface UPIData {
  upiId: string | null;
  payeeName: string | null;
  amount: string | null;
  currency: string | null;
  transactionNote: string | null;
  transactionRef: string | null;
  merchantCode: string | null;
  pspHandle: string | null;
}

export interface WiFiData {
  ssid: string | null;
  encryption: string | null;
  password: string | null;
  hidden: boolean;
}

export interface ContactCardData {
  fullName: string | null;
  organization: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
}

export interface EmailData {
  recipient: string | null;
  subject: string | null;
  body: string | null;
}

export interface URLValidationResult {
  valid: boolean;
  normalizedUrl: string | null;
  hostname: string | null;
  protocol: string | null;
  reason: string;
}

export interface DecodedQRPayload {
  raw: string;
  trimmed: string;
  isEmpty: boolean;
  hasControlGarbage: boolean;
  isJson: boolean;
  parsedJson: Record<string, unknown> | null;
  scheme: string | null;
}

export interface PlatformIdentification {
  platformId: PlatformId;
  platformName: string;
  iconKey: string;
  category: QRCategory;
  domain: string | null;
  confidence: RecognitionConfidence;
  identificationReason: string;
  isCertificateQR: boolean;
  isPaymentQR: boolean;
  extractedCertificateId: string | null;
  verificationUrl: string | null;
  safeWebsiteUrl: string | null;
  upiData: UPIData | null;
  wifiData: WiFiData | null;
  contactData: ContactCardData | null;
  emailData: EmailData | null;
  phoneNumber: string | null;
}

export interface UniversalQRVerificationResult {
  detectedAt: string;
  rawContent: string;
  decoded: DecodedQRPayload;
  platform: PlatformIdentification;
  verificationStatus: string;
  safetyNotice: string | null;
  canOpenWebsite: boolean;
  canVerifyCertificate: boolean;
  cryptographicStatus: string | null;
}

export function decodeQRCode(rawInput: string): DecodedQRPayload {
  const raw = typeof rawInput === 'string' ? rawInput : '';
  const trimmed = raw.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  const isEmpty = trimmed.length === 0;
  // Detect binary/control-character corruption (excluding standard tabs/newlines)
  const hasControlGarbage = /[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFD]/.test(trimmed);

  let isJson = false;
  let parsedJson: Record<string, unknown> | null = null;
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const obj = JSON.parse(trimmed);
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        isJson = true;
        parsedJson = obj as Record<string, unknown>;
      }
    } catch {
      isJson = false;
    }
  }

  const schemeMatch = trimmed.match(/^([a-zA-Z][a-zA-Z0-9+.-]{1,20}):/);
  const scheme = schemeMatch ? schemeMatch[1].toLowerCase() : null;

  return {
    raw,
    trimmed,
    isEmpty,
    hasControlGarbage,
    isJson,
    parsedJson,
    scheme,
  };
}

export function validateURL(input: string): URLValidationResult {
  const trimmed = (input || '').trim();
  if (!trimmed) {
    return { valid: false, normalizedUrl: null, hostname: null, protocol: null, reason: 'Empty URL.' };
  }

  const lower = trimmed.toLowerCase();
  const blockedSchemes = ['javascript:', 'data:', 'vbscript:', 'file:', 'blob:', 'about:'];
  if (blockedSchemes.some((s) => lower.startsWith(s))) {
    return {
      valid: false,
      normalizedUrl: null,
      hostname: null,
      protocol: null,
      reason: 'Blocked unsafe URI scheme.',
    };
  }

  if (!/^https?:\/\//i.test(trimmed)) {
    return {
      valid: false,
      normalizedUrl: null,
      hostname: null,
      protocol: null,
      reason: 'Only http:// and https:// URLs are permitted for navigation.',
    };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        valid: false,
        normalizedUrl: null,
        hostname: null,
        protocol: parsed.protocol,
        reason: 'Unsupported URL protocol.',
      };
    }
    if (parsed.username || parsed.password) {
      return {
        valid: false,
        normalizedUrl: null,
        hostname: parsed.hostname,
        protocol: parsed.protocol,
        reason: 'URLs containing embedded credentials are blocked for security.',
      };
    }
    const hostname = parsed.hostname.toLowerCase();
    if (!hostname || (!hostname.includes('.') && hostname !== 'localhost')) {
      return {
        valid: false,
        normalizedUrl: null,
        hostname,
        protocol: parsed.protocol,
        reason: 'Invalid or incomplete hostname.',
      };
    }
    return {
      valid: true,
      normalizedUrl: parsed.toString(),
      hostname,
      protocol: parsed.protocol,
      reason: 'Safe HTTP/HTTPS URL validated.',
    };
  } catch {
    return {
      valid: false,
      normalizedUrl: null,
      hostname: null,
      protocol: null,
      reason: 'Malformed URL syntax.',
    };
  }
}

export function extractUPIData(raw: string): UPIData | null {
  const trimmed = (raw || '').trim();
  if (!/^upi:\/\/pay\b/i.test(trimmed)) return null;

  try {
    const queryIndex = trimmed.indexOf('?');
    const queryStr = queryIndex >= 0 ? trimmed.slice(queryIndex + 1) : '';
    const params = new URLSearchParams(queryStr);

    const upiId = params.get('pa')?.trim() || null;
    const payeeName = params.get('pn')?.trim() || null;
    const amount = params.get('am')?.trim() || null;
    const currency = params.get('cu')?.trim() || null;
    const transactionNote = params.get('tn')?.trim() || null;
    const transactionRef = params.get('tr')?.trim() || null;
    const merchantCode = params.get('mc')?.trim() || null;

    let pspHandle: string | null = null;
    if (upiId && upiId.includes('@')) {
      pspHandle = `@${upiId.split('@')[1].toLowerCase()}`;
    }

    return {
      upiId,
      payeeName,
      amount,
      currency,
      transactionNote,
      transactionRef,
      merchantCode,
      pspHandle,
    };
  } catch {
    return null;
  }
}

function extractWiFiData(raw: string): WiFiData | null {
  const trimmed = raw.trim();
  if (!/^WIFI:/i.test(trimmed)) return null;
  const body = trimmed.slice(5);
  const getField = (key: string): string | null => {
    const match = body.match(new RegExp(`(?:^|;)${key}:([^;]*)`, 'i'));
    return match && match[1] ? match[1].replace(/\\([\\;,:])/g, '$1').trim() : null;
  };
  const hiddenRaw = getField('H');
  return {
    ssid: getField('S'),
    encryption: getField('T') || 'Open',
    password: getField('P'),
    hidden: hiddenRaw?.toLowerCase() === 'true',
  };
}

function extractContactData(raw: string): ContactCardData | null {
  const trimmed = raw.trim();
  if (/^BEGIN:VCARD/i.test(trimmed)) {
    const lines = trimmed.split(/\r?\n/);
    const findLine = (prefix: RegExp): string | null => {
      const found = lines.find((l) => prefix.test(l));
      if (!found) return null;
      const idx = found.indexOf(':');
      return idx >= 0 ? found.slice(idx + 1).trim() || null : null;
    };
    return {
      fullName: findLine(/^FN[;:]/i) || findLine(/^N[;:]/i)?.replace(/;/g, ' ').trim() || null,
      organization: findLine(/^ORG[;:]/i),
      phone: findLine(/^TEL[;:]/i),
      email: findLine(/^EMAIL[;:]/i),
      website: findLine(/^URL[;:]/i),
    };
  }
  if (/^MECARD:/i.test(trimmed)) {
    const body = trimmed.slice(7);
    const getField = (key: string) => {
      const m = body.match(new RegExp(`(?:^|;)${key}:([^;]*)`, 'i'));
      return m && m[1] ? m[1].trim() : null;
    };
    return {
      fullName: getField('N'),
      organization: getField('ORG'),
      phone: getField('TEL'),
      email: getField('EMAIL'),
      website: getField('URL'),
    };
  }
  return null;
}

function extractEmailData(raw: string): EmailData | null {
  const trimmed = raw.trim();
  if (/^mailto:/i.test(trimmed)) {
    const rest = trimmed.slice(7);
    const [addrPart, queryPart] = rest.split('?');
    const params = new URLSearchParams(queryPart || '');
    return {
      recipient: addrPart ? decodeURIComponent(addrPart) : null,
      subject: params.get('subject') || null,
      body: params.get('body') || null,
    };
  }
  if (/^MATMSG:/i.test(trimmed)) {
    const to = trimmed.match(/TO:([^;]*)/i)?.[1]?.trim() || null;
    const sub = trimmed.match(/SUB:([^;]*)/i)?.[1]?.trim() || null;
    const body = trimmed.match(/BODY:([^;]*)/i)?.[1]?.trim() || null;
    return { recipient: to, subject: sub, body };
  }
  return null;
}

export function extractTrustChainCodeFromQR(raw: string): string | null {
  const match = raw.match(/\bTC-[A-Z0-9-]{3,20}\b/i);
  return match ? match[0].toUpperCase() : null;
}

export function extractCertificateURL(raw: string): string | null {
  const urlRes = validateURL(raw);
  if (!urlRes.valid || !urlRes.normalizedUrl) {
    // Check JSON payload for verificationUrl
    const decoded = decodeQRCode(raw);
    if (decoded.parsedJson) {
      const candidate =
        decoded.parsedJson.verificationUrl ||
        decoded.parsedJson.verifyUrl ||
        decoded.parsedJson.url;
      if (typeof candidate === 'string') {
        const inner = validateURL(candidate);
        if (inner.valid) return inner.normalizedUrl;
      }
    }
    return null;
  }
  return urlRes.normalizedUrl;
}

export function extractCertificateID(raw: string): string | null {
  const trimmed = (raw || '').trim();
  const tc = extractTrustChainCodeFromQR(trimmed);
  if (tc) return tc;

  const decoded = decodeQRCode(trimmed);
  if (decoded.parsedJson) {
    const candidate =
      decoded.parsedJson.credentialCode ||
      decoded.parsedJson.certificateId ||
      decoded.parsedJson.certId ||
      decoded.parsedJson.id;
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
  }

  const udemyMatch = trimmed.match(/\bUC-[A-Z0-9-]{6,40}\b/i);
  if (udemyMatch) return udemyMatch[0].toUpperCase();

  const courseraMatch = trimmed.match(
    /coursera\.org\/(?:account\/accomplishments\/(?:verify|certificate|specialization)\/|verify\/)([A-Z0-9_-]+)/i
  );
  if (courseraMatch) return courseraMatch[1];

  const urlRes = validateURL(trimmed);
  if (urlRes.valid && urlRes.normalizedUrl) {
    try {
      const u = new URL(urlRes.normalizedUrl);
      const queryId =
        u.searchParams.get('uri') ||
        u.searchParams.get('id') ||
        u.searchParams.get('certId') ||
        u.searchParams.get('certificateId') ||
        u.searchParams.get('credentialId');
      if (queryId) return queryId;

      const segments = u.pathname.split('/').filter(Boolean);
      const last = segments[segments.length - 1];
      if (
        last &&
        segments.some((s) => /verify|certificate|certificates|credential|credentials|accomplishments|badge/i.test(s)) &&
        last.length >= 4 &&
        !/^(verify|certificate|certificates|credential|credentials)$/i.test(last)
      ) {
        return last;
      }
    } catch {
      // ignore
    }
  }

  return null;
}

function classifyHostAsCertificate(hostname: string, pathname: string, fullText: string): boolean {
  const h = hostname.toLowerCase();
  const p = pathname.toLowerCase();
  if (
    h.includes('digilocker.gov.in') ||
    h.includes('coursera.org') ||
    h.includes('udemy.com') ||
    h.includes('ude.my') ||
    h.includes('edx.org') ||
    (h.includes('linkedin.com') && p.includes('learning')) ||
    h.includes('credly.com') ||
    h.includes('accredible.com')
  ) {
    return true;
  }
  if (h.endsWith('.edu') || h.includes('.ac.') || h.includes('univ') || h.includes('institute')) {
    return true;
  }
  if (
    /\/(verify|certificate|certificates|credential|credentials|accomplishments|diploma|transcript)\b/i.test(p)
  ) {
    return true;
  }
  if (/\bTC-[A-Z0-9-]{3,20}\b/i.test(fullText)) return true;
  return false;
}

export function identifyQRCategory(raw: string): QRCategory {
  return identifyPlatform(raw).category;
}

export function identifyPlatform(raw: string, options?: { codeFormat?: string }): PlatformIdentification {
  const decoded = decodeQRCode(raw);
  const trimmed = decoded.trimmed;
  const lower = trimmed.toLowerCase();
  const codeFormat = options?.codeFormat;
  const isNonQrBarcode = Boolean(codeFormat && codeFormat.toUpperCase() !== 'QR_CODE');

  if (decoded.isEmpty || decoded.hasControlGarbage || trimmed.length < 3) {
    return {
      platformId: 'unknown',
      platformName: 'Unrecognized / Damaged QR Format',
      iconKey: 'unknown',
      category: 'Unknown QR Format',
      domain: null,
      confidence: 'Low',
      identificationReason: decoded.isEmpty
        ? 'No readable payload was present in the QR input.'
        : 'Payload is too short or contains corrupted control bytes.',
      isCertificateQR: false,
      isPaymentQR: false,
      extractedCertificateId: null,
      verificationUrl: null,
      safeWebsiteUrl: null,
      upiData: null,
      wifiData: null,
      contactData: null,
      emailData: null,
      phoneNumber: null,
    };
  }

  // 1. UPI Payment QRs
  const upiData = extractUPIData(trimmed);
  if (upiData) {
    const handle = upiData.pspHandle || '';
    const paLower = (upiData.upiId || '').toLowerCase();

    if (handle === '@ybl' || handle === '@ibl' || handle === '@axl') {
      return {
        platformId: 'phonepe_upi',
        platformName: 'PhonePe / UPI',
        iconKey: 'phonepe',
        category: 'Payment QR',
        domain: 'upi://pay',
        confidence: 'High',
        identificationReason: `UPI payment URI (upi://pay) with VPA handle "${handle}" registered to PhonePe PSP. Underlying QR uses standard NPCI UPI specification (not exclusive to PhonePe).`,
        isCertificateQR: false,
        isPaymentQR: true,
        extractedCertificateId: null,
        verificationUrl: null,
        safeWebsiteUrl: null,
        upiData,
        wifiData: null,
        contactData: null,
        emailData: null,
        phoneNumber: null,
      };
    }

    if (handle === '@okicici' || handle === '@okaxis' || handle === '@oksbi' || handle === '@okhdfcbank') {
      return {
        platformId: 'gpay_upi',
        platformName: 'Google Pay / UPI',
        iconKey: 'gpay',
        category: 'Payment QR',
        domain: 'upi://pay',
        confidence: 'High',
        identificationReason: `UPI payment URI (upi://pay) with VPA handle "${handle}" issued via Google Pay partner bank PSP.`,
        isCertificateQR: false,
        isPaymentQR: true,
        extractedCertificateId: null,
        verificationUrl: null,
        safeWebsiteUrl: null,
        upiData,
        wifiData: null,
        contactData: null,
        emailData: null,
        phoneNumber: null,
      };
    }

    if (handle === '@paytm' || paLower.startsWith('paytmqr') || paLower.includes('paytm')) {
      return {
        platformId: 'paytm_upi',
        platformName: 'Paytm / UPI',
        iconKey: 'paytm',
        category: 'Payment QR',
        domain: 'upi://pay',
        confidence: 'High',
        identificationReason: `UPI payment URI (upi://pay) containing Paytm merchant identifier / PSP handle (${handle || 'paytmqr'}).`,
        isCertificateQR: false,
        isPaymentQR: true,
        extractedCertificateId: null,
        verificationUrl: null,
        safeWebsiteUrl: null,
        upiData,
        wifiData: null,
        contactData: null,
        emailData: null,
        phoneNumber: null,
      };
    }

    if (handle === '@upi') {
      return {
        platformId: 'bhim_upi',
        platformName: 'BHIM UPI',
        iconKey: 'bhim',
        category: 'Payment QR',
        domain: 'upi://pay',
        confidence: 'High',
        identificationReason: 'UPI payment URI (upi://pay) with NPCI BHIM "@upi" Virtual Payment Address handle.',
        isCertificateQR: false,
        isPaymentQR: true,
        extractedCertificateId: null,
        verificationUrl: null,
        safeWebsiteUrl: null,
        upiData,
        wifiData: null,
        contactData: null,
        emailData: null,
        phoneNumber: null,
      };
    }

    return {
      platformId: 'generic_upi',
      platformName: 'UPI Payment QR',
      iconKey: 'upi',
      category: 'Payment QR',
      domain: 'upi://pay',
      confidence: upiData.upiId ? 'High' : 'Medium',
      identificationReason: `Standard NPCI UPI payment URI (upi://pay) with VPA "${upiData.upiId || 'unspecified'}". Because all UPI apps share the same URI format, no specific app brand is claimed.`,
      isCertificateQR: false,
      isPaymentQR: true,
      extractedCertificateId: null,
      verificationUrl: null,
      safeWebsiteUrl: null,
      upiData,
      wifiData: null,
      contactData: null,
      emailData: null,
      phoneNumber: null,
    };
  }

  // 2. Wi-Fi, Contact, Email, Phone Utility QRs
  const wifiData = extractWiFiData(trimmed);
  if (wifiData) {
    return {
      platformId: 'wifi_network',
      platformName: 'Wi-Fi Configuration QR',
      iconKey: 'wifi',
      category: 'Wi-Fi Network',
      domain: null,
      confidence: 'High',
      identificationReason: `Matched standard WPA/WEP Wi-Fi provisioning payload ("WIFI:T:...;S:..."). SSID: "${wifiData.ssid || 'Hidden'}".`,
      isCertificateQR: false,
      isPaymentQR: false,
      extractedCertificateId: null,
      verificationUrl: null,
      safeWebsiteUrl: null,
      upiData: null,
      wifiData,
      contactData: null,
      emailData: null,
      phoneNumber: null,
    };
  }

  const contactData = extractContactData(trimmed);
  if (contactData) {
    return {
      platformId: 'contact_vcard',
      platformName: 'Contact Card (vCard / MeCard)',
      iconKey: 'contact',
      category: 'Contact Card',
      domain: null,
      confidence: 'High',
      identificationReason: `Matched ${/^BEGIN:VCARD/i.test(trimmed) ? 'RFC vCard' : 'MeCard'} structured contact interchange format.`,
      isCertificateQR: false,
      isPaymentQR: false,
      extractedCertificateId: null,
      verificationUrl: null,
      safeWebsiteUrl: null,
      upiData: null,
      wifiData: null,
      contactData,
      emailData: null,
      phoneNumber: null,
    };
  }

  const emailData = extractEmailData(trimmed);
  if (emailData) {
    return {
      platformId: 'email_uri',
      platformName: 'Email QR',
      iconKey: 'email',
      category: 'Email',
      domain: null,
      confidence: 'High',
      identificationReason: `Matched ${/^mailto:/i.test(trimmed) ? 'mailto:' : 'MATMSG:'} email composition scheme.`,
      isCertificateQR: false,
      isPaymentQR: false,
      extractedCertificateId: null,
      verificationUrl: null,
      safeWebsiteUrl: null,
      upiData: null,
      wifiData: null,
      contactData: null,
      emailData,
      phoneNumber: null,
    };
  }

  if (/^tel:/i.test(trimmed)) {
    const phone = trimmed.slice(4).trim();
    return {
      platformId: 'phone_uri',
      platformName: 'Phone Number QR',
      iconKey: 'phone',
      category: 'Phone Number',
      domain: null,
      confidence: 'High',
      identificationReason: 'Matched RFC 3966 telephone URI scheme ("tel:").',
      isCertificateQR: false,
      isPaymentQR: false,
      extractedCertificateId: null,
      verificationUrl: null,
      safeWebsiteUrl: null,
      upiData: null,
      wifiData: null,
      contactData: null,
      emailData: null,
      phoneNumber: phone || null,
    };
  }

  // 3. TrustChain AI Native Credentials (URL, ID, or JSON payload)
  const tcCode = extractTrustChainCodeFromQR(trimmed);
  const urlValidation = validateURL(trimmed);
  const certUrl = extractCertificateURL(trimmed);
  const certId = extractCertificateID(trimmed);

  if (tcCode) {
    return {
      platformId: 'trustchain',
      platformName: 'TrustChain AI Registry',
      iconKey: 'trustchain',
      category: 'Certificate Verification',
      domain: urlValidation.hostname || 'trustchain.local',
      confidence: 'High',
      identificationReason: `Matched TrustChain AI canonical credential identifier (${tcCode})${urlValidation.hostname ? ` at ${urlValidation.hostname}` : ''}. Eligible for full cryptographic Ed25519 + SHA-256 + blockchain verification.`,
      isCertificateQR: true,
      isPaymentQR: false,
      extractedCertificateId: tcCode,
      verificationUrl: urlValidation.valid ? urlValidation.normalizedUrl : certUrl,
      safeWebsiteUrl: urlValidation.valid ? urlValidation.normalizedUrl : certUrl,
      upiData: null,
      wifiData: null,
      contactData: null,
      emailData: null,
      phoneNumber: null,
    };
  }

  // 4. URL-based Platform & Certificate Detection
  if (urlValidation.valid && urlValidation.hostname && urlValidation.normalizedUrl) {
    const h = urlValidation.hostname;
    const u = new URL(urlValidation.normalizedUrl);

    if (h.includes('nad.digilocker.gov.in')) {
      return {
        platformId: 'nad',
        platformName: 'National Academic Depository (NAD)',
        iconKey: 'nad',
        category: 'Certificate Verification',
        domain: h,
        confidence: 'High',
        identificationReason: `Domain "${h}" matches official National Academic Depository (NAD) portal.`,
        isCertificateQR: true,
        isPaymentQR: false,
        extractedCertificateId: certId,
        verificationUrl: urlValidation.normalizedUrl,
        safeWebsiteUrl: urlValidation.normalizedUrl,
        upiData: null,
        wifiData: null,
        contactData: null,
        emailData: null,
        phoneNumber: null,
      };
    }

    if (h === 'digilocker.gov.in' || h.endsWith('.digilocker.gov.in')) {
      return {
        platformId: 'digilocker',
        platformName: 'DigiLocker',
        iconKey: 'digilocker',
        category: 'Certificate Verification',
        domain: h,
        confidence: 'High',
        identificationReason: `Domain "${h}" and verification query parameters match official Government of India DigiLocker verification portal.`,
        isCertificateQR: true,
        isPaymentQR: false,
        extractedCertificateId: certId,
        verificationUrl: urlValidation.normalizedUrl,
        safeWebsiteUrl: urlValidation.normalizedUrl,
        upiData: null,
        wifiData: null,
        contactData: null,
        emailData: null,
        phoneNumber: null,
      };
    }

    if (h === 'coursera.org' || h.endsWith('.coursera.org')) {
      return {
        platformId: 'coursera',
        platformName: 'Coursera',
        iconKey: 'coursera',
        category: 'Certificate Verification',
        domain: h,
        confidence: 'High',
        identificationReason: `URL domain "${h}" and path "${u.pathname}" match Coursera accomplishment verification endpoint.`,
        isCertificateQR: true,
        isPaymentQR: false,
        extractedCertificateId: certId,
        verificationUrl: urlValidation.normalizedUrl,
        safeWebsiteUrl: urlValidation.normalizedUrl,
        upiData: null,
        wifiData: null,
        contactData: null,
        emailData: null,
        phoneNumber: null,
      };
    }

    if (h === 'udemy.com' || h.endsWith('.udemy.com') || h === 'ude.my') {
      return {
        platformId: 'udemy',
        platformName: 'Udemy',
        iconKey: 'udemy',
        category: 'Certificate Verification',
        domain: h,
        confidence: 'High',
        identificationReason: `URL domain "${h}" matches Udemy certificate verification host.`,
        isCertificateQR: true,
        isPaymentQR: false,
        extractedCertificateId: certId,
        verificationUrl: urlValidation.normalizedUrl,
        safeWebsiteUrl: urlValidation.normalizedUrl,
        upiData: null,
        wifiData: null,
        contactData: null,
        emailData: null,
        phoneNumber: null,
      };
    }

    if ((h === 'linkedin.com' || h.endsWith('.linkedin.com')) && u.pathname.toLowerCase().includes('/learning')) {
      return {
        platformId: 'linkedin_learning',
        platformName: 'LinkedIn Learning',
        iconKey: 'linkedin',
        category: 'Certificate Verification',
        domain: h,
        confidence: 'High',
        identificationReason: `URL domain "${h}" with "/learning" path matches LinkedIn Learning certificate link.`,
        isCertificateQR: true,
        isPaymentQR: false,
        extractedCertificateId: certId,
        verificationUrl: urlValidation.normalizedUrl,
        safeWebsiteUrl: urlValidation.normalizedUrl,
        upiData: null,
        wifiData: null,
        contactData: null,
        emailData: null,
        phoneNumber: null,
      };
    }

    if (h === 'edx.org' || h.endsWith('.edx.org')) {
      return {
        platformId: 'edx',
        platformName: 'edX',
        iconKey: 'edx',
        category: 'Certificate Verification',
        domain: h,
        confidence: 'High',
        identificationReason: `URL domain "${h}" matches edX verified certificate domain.`,
        isCertificateQR: true,
        isPaymentQR: false,
        extractedCertificateId: certId,
        verificationUrl: urlValidation.normalizedUrl,
        safeWebsiteUrl: urlValidation.normalizedUrl,
        upiData: null,
        wifiData: null,
        contactData: null,
        emailData: null,
        phoneNumber: null,
      };
    }

    if (h.endsWith('.edu') || h.includes('.ac.') || h.includes('univ') || h.includes('institute')) {
      return {
        platformId: 'university',
        platformName: 'University Verification Portal',
        iconKey: 'university',
        category: 'Certificate Verification',
        domain: h,
        confidence: 'High',
        identificationReason: `Academic domain suffix/pattern ("${h}") and verification path "${u.pathname}" indicate a university or higher-education credential portal.`,
        isCertificateQR: true,
        isPaymentQR: false,
        extractedCertificateId: certId,
        verificationUrl: urlValidation.normalizedUrl,
        safeWebsiteUrl: urlValidation.normalizedUrl,
        upiData: null,
        wifiData: null,
        contactData: null,
        emailData: null,
        phoneNumber: null,
      };
    }

    if (classifyHostAsCertificate(h, u.pathname, trimmed)) {
      return {
        platformId: 'company_cert',
        platformName: `Company / Issuer Certificate (${h})`,
        iconKey: 'company',
        category: 'Certificate Verification',
        domain: h,
        confidence: 'Medium',
        identificationReason: `URL path "${u.pathname}" on "${h}" matches standard certificate/credential verification route patterns.`,
        isCertificateQR: true,
        isPaymentQR: false,
        extractedCertificateId: certId,
        verificationUrl: urlValidation.normalizedUrl,
        safeWebsiteUrl: urlValidation.normalizedUrl,
        upiData: null,
        wifiData: null,
        contactData: null,
        emailData: null,
        phoneNumber: null,
      };
    }

    // General Website URL QR
    return {
      platformId: 'website_url',
      platformName: `Website (${h})`,
      iconKey: 'website',
      category: 'Website URL',
      domain: h,
      confidence: 'High',
      identificationReason: `Valid HTTPS/HTTP web URL pointing to "${h}" with no payment URI or certificate portal indicators.`,
      isCertificateQR: false,
      isPaymentQR: false,
      extractedCertificateId: null,
      verificationUrl: null,
      safeWebsiteUrl: urlValidation.normalizedUrl,
      upiData: null,
      wifiData: null,
      contactData: null,
      emailData: null,
      phoneNumber: null,
    };
  }

  // 5. Blocked unsafe scheme (e.g. javascript:, data:)
  if (decoded.scheme && !['http', 'https'].includes(decoded.scheme)) {
    return {
      platformId: 'unknown',
      platformName: 'Unsupported / Blocked URI Scheme',
      iconKey: 'unknown',
      category: 'Unknown QR Format',
      domain: null,
      confidence: 'Low',
      identificationReason: `URI scheme "${decoded.scheme}:" is not a recognized safe web, payment, or utility QR format and navigation is blocked.`,
      isCertificateQR: false,
      isPaymentQR: false,
      extractedCertificateId: null,
      verificationUrl: null,
      safeWebsiteUrl: null,
      upiData: null,
      wifiData: null,
      contactData: null,
      emailData: null,
      phoneNumber: null,
    };
  }

  // 6. JSON or Text certificate indicator without URL
  if (
    decoded.isJson &&
    (lower.includes('certificate') || lower.includes('credential') || lower.includes('issuer'))
  ) {
    return {
      platformId: 'company_cert',
      platformName: 'Structured JSON Credential Payload',
      iconKey: 'company',
      category: 'Certificate Verification',
      domain: null,
      confidence: 'Medium',
      identificationReason: 'JSON object contains credential/certificate metadata fields without an online verification domain.',
      isCertificateQR: true,
      isPaymentQR: false,
      extractedCertificateId: certId,
      verificationUrl: certUrl,
      safeWebsiteUrl: certUrl,
      upiData: null,
      wifiData: null,
      contactData: null,
      emailData: null,
      phoneNumber: null,
    };
  }

  // 7. 1D / 2D Barcode Serial Identifier (if decoded from a non-QR barcode format or standard serial)
  if (isNonQrBarcode) {
    return {
      platformId: 'barcode_serial',
      platformName: `Barcode (${codeFormat})`,
      iconKey: 'barcode',
      category: 'Barcode / Serial Code',
      domain: null,
      confidence: 'High',
      identificationReason: `Decoded ${codeFormat} barcode containing serial/identifier "${trimmed}".`,
      isCertificateQR: false,
      isPaymentQR: false,
      extractedCertificateId: /^[A-Z0-9-]{5,30}$/i.test(trimmed) ? trimmed : null,
      verificationUrl: null,
      safeWebsiteUrl: null,
      upiData: null,
      wifiData: null,
      contactData: null,
      emailData: null,
      phoneNumber: null,
    };
  }

  // 8. Plain Text QR
  return {
    platformId: 'plain_text',
    platformName: 'Plain Text QR',
    iconKey: 'text',
    category: 'Plain Text',
    domain: null,
    confidence: 'Medium',
    identificationReason: 'Decoded readable UTF-8 text without a URL, UPI payment URI, Wi-Fi, or structured contact header.',
    isCertificateQR: false,
    isPaymentQR: false,
    extractedCertificateId: null,
    verificationUrl: null,
    safeWebsiteUrl: null,
    upiData: null,
    wifiData: null,
    contactData: null,
    emailData: null,
    phoneNumber: null,
  };
}

export function getVerificationResult(
  rawInput: string,
  backendOutcome?: {
    status?: string;
    credentialFound?: boolean;
  },
  options?: { codeFormat?: string }
): UniversalQRVerificationResult {
  const detectedAt = new Date().toISOString();
  const decoded = decodeQRCode(rawInput);
  const platform = identifyPlatform(rawInput, options);

  let verificationStatus = 'UNKNOWN PLATFORM — QR CONTENT DECODED';
  let safetyNotice: string | null = null;

  if (platform.isPaymentQR) {
    verificationStatus = 'QR CONTENT DECODED — NOT PAYMENT AUTHENTICATION';
    safetyNotice = 'PAYMENT QR — NOT A CERTIFICATE. Payment is never initiated automatically.';
  } else if (platform.platformId === 'trustchain') {
    if (backendOutcome?.status === 'VALID') {
      verificationStatus = 'VERIFIED';
    } else if (backendOutcome?.status === 'REVOKED') {
      verificationStatus = 'REVOKED';
    } else if (backendOutcome?.status === 'TAMPERED') {
      verificationStatus = 'TAMPERED';
    } else if (backendOutcome?.status === 'UNTRUSTED_ISSUER') {
      verificationStatus = 'UNTRUSTED ISSUER';
    } else if (backendOutcome?.status === 'PENDING_VERIFICATION') {
      verificationStatus = 'PENDING';
    } else if (backendOutcome?.status === 'NOT_FOUND') {
      verificationStatus = 'INVALID / NOT FOUND';
    } else {
      verificationStatus = 'PENDING';
    }
  } else if (platform.isCertificateQR) {
    verificationStatus = 'PLATFORM IDENTIFIED — EXTERNAL VERIFICATION UNAVAILABLE';
    safetyNotice =
      'External certificate platform recognized from decoded QR payload. TrustChain AI only displays VERIFIED after cryptographic or official API confirmation.';
  } else if (platform.category === 'Website URL') {
    verificationStatus = 'QR CONTENT DECODED';
    safetyNotice = 'WEBSITE URL QR — NOT A CERTIFICATE. External link will only open if you explicitly click Open Website.';
  } else if (
    platform.category === 'Contact Card' ||
    platform.category === 'Wi-Fi Network' ||
    platform.category === 'Email' ||
    platform.category === 'Phone Number' ||
    platform.category === 'Plain Text'
  ) {
    verificationStatus = 'QR CONTENT DECODED';
    safetyNotice = `${platform.category.toUpperCase()} — NOT A CERTIFICATE.`;
  } else {
    verificationStatus = 'UNKNOWN PLATFORM — QR CONTENT DECODED';
    safetyNotice = 'Unrecognized or blocked QR format. Review raw payload carefully before taking action.';
  }

  return {
    detectedAt,
    rawContent: decoded.trimmed || decoded.raw,
    decoded,
    platform,
    verificationStatus,
    safetyNotice,
    canOpenWebsite: Boolean(platform.safeWebsiteUrl),
    canVerifyCertificate: platform.isCertificateQR,
    cryptographicStatus: backendOutcome?.status || null,
  };
}
