import {
  identifyPlatform,
  validateURL,
  type PlatformIdentification,
} from '../lib/qrRecognitionEngine.ts';

export type AdapterAvailabilityStatus =
  | 'TRUSTCHAIN_NATIVE'
  | 'EXTERNAL_PUBLIC_FORMAT'
  | 'EXTERNAL_UNAVAILABLE_ISSUER_REQUIRED'
  | 'NON_CERTIFICATE_QR'
  | 'DEMO_SAMPLE'
  | 'UNRECOGNIZED';

export interface NormalizedPlatformResult {
  adapterName: string;
  platformName: string;
  domain: string | null;
  contentType:
    | 'TRUSTCHAIN_URL'
    | 'CREDENTIAL_ID'
    | 'EXTERNAL_URL'
    | 'UPI_PAYMENT_URI'
    | 'WIFI_CONFIG'
    | 'CONTACT_VCARD'
    | 'EMAIL_URI'
    | 'PHONE_URI'
    | 'JSON_PAYLOAD'
    | 'RAW_TEXT';
  extractedCredentialId: string | null;
  verificationUrl: string | null;
  verificationSupported: boolean;
  availabilityStatus: AdapterAvailabilityStatus;
  explanation: string;
  normalizedStatusHint:
    | 'VERIFIED_CHECK_REQUIRED'
    | 'PENDING_ISSUER_CONFIRMATION'
    | 'PLATFORM_UNAVAILABLE'
    | 'NON_CERTIFICATE_DECODED'
    | 'QR_CODE_NOT_RECOGNIZED';
}

export interface PlatformAdapterInput {
  qrContent?: string;
  url?: string;
  credentialCode?: string;
  text?: string;
  issuerName?: string;
}

const ADAPTER_NAME_MAP: Record<PlatformIdentification['platformId'], string> = {
  trustchain: 'TrustChainAdapter',
  digilocker: 'DigiLockerAdapter',
  nad: 'NADAdapter',
  coursera: 'CourseraAdapter',
  udemy: 'UdemyAdapter',
  linkedin_learning: 'LinkedInLearningAdapter',
  edx: 'EdXAdapter',
  university: 'UniversityAdapter',
  company_cert: 'CompanyIssuerAdapter',
  phonepe_upi: 'UPIPaymentAdapter',
  gpay_upi: 'UPIPaymentAdapter',
  paytm_upi: 'UPIPaymentAdapter',
  bhim_upi: 'UPIPaymentAdapter',
  generic_upi: 'UPIPaymentAdapter',
  website_url: 'WebsiteURLAdapter',
  contact_vcard: 'ContactCardAdapter',
  wifi_network: 'WiFiConfigAdapter',
  email_uri: 'EmailURIAdapter',
  phone_uri: 'PhoneURIAdapter',
  barcode_serial: 'BarcodeSerialAdapter',
  plain_text: 'PlainTextAdapter',
  unknown: 'GenericVerificationAdapter',
};

export function identifyPlatformAndRoute(input: PlatformAdapterInput): NormalizedPlatformResult {
  const primaryInput = (input.qrContent || input.url || input.credentialCode || input.text || '').trim();
  const combinedRaw = [input.qrContent, input.url, input.credentialCode, input.issuerName, input.text]
    .filter(Boolean)
    .join(' ')
    .trim();

  // Prefer primary input for clean QR classification; fall back to combined metadata if needed
  const identified = identifyPlatform(primaryInput || combinedRaw);
  const adapterName = ADAPTER_NAME_MAP[identified.platformId] || 'GenericVerificationAdapter';

  let contentType: NormalizedPlatformResult['contentType'] = 'RAW_TEXT';
  if (identified.platformId === 'trustchain') {
    contentType = validateURL(primaryInput).valid ? 'TRUSTCHAIN_URL' : 'CREDENTIAL_ID';
  } else if (identified.isPaymentQR) {
    contentType = 'UPI_PAYMENT_URI';
  } else if (identified.platformId === 'wifi_network') {
    contentType = 'WIFI_CONFIG';
  } else if (identified.platformId === 'contact_vcard') {
    contentType = 'CONTACT_VCARD';
  } else if (identified.platformId === 'email_uri') {
    contentType = 'EMAIL_URI';
  } else if (identified.platformId === 'phone_uri') {
    contentType = 'PHONE_URI';
  } else if (identified.safeWebsiteUrl) {
    contentType = 'EXTERNAL_URL';
  } else if (primaryInput.startsWith('{')) {
    contentType = 'JSON_PAYLOAD';
  }

  if (identified.platformId === 'unknown') {
    return {
      adapterName,
      platformName: identified.platformName,
      domain: null,
      contentType,
      extractedCredentialId: null,
      verificationUrl: null,
      verificationSupported: false,
      availabilityStatus: 'UNRECOGNIZED',
      explanation: identified.identificationReason,
      normalizedStatusHint: 'QR_CODE_NOT_RECOGNIZED',
    };
  }

  if (identified.platformId === 'trustchain') {
    return {
      adapterName,
      platformName: 'TrustChain AI Registry',
      domain: identified.domain || 'trustchain.local',
      contentType,
      extractedCredentialId: identified.extractedCertificateId,
      verificationUrl: identified.verificationUrl,
      verificationSupported: true,
      availabilityStatus: 'TRUSTCHAIN_NATIVE',
      explanation:
        'Matched TrustChain AI credential identifier. Proceeding with cryptographic SHA-256, Ed25519 signature, issuer trust, and blockchain verification.',
      normalizedStatusHint: 'VERIFIED_CHECK_REQUIRED',
    };
  }

  if (!identified.isCertificateQR) {
    return {
      adapterName,
      platformName: identified.platformName,
      domain: identified.domain,
      contentType,
      extractedCredentialId: null,
      verificationUrl: identified.safeWebsiteUrl,
      verificationSupported: false,
      availabilityStatus: 'NON_CERTIFICATE_QR',
      explanation: identified.identificationReason,
      normalizedStatusHint: 'NON_CERTIFICATE_DECODED',
    };
  }

  const digiConfigured = Boolean(process.env.DIGILOCKER_CLIENT_ID && process.env.DIGILOCKER_CLIENT_SECRET);
  const isDigi = identified.platformId === 'digilocker';

  return {
    adapterName,
    platformName: isDigi ? 'DigiLocker (Consent API Architecture)' : identified.platformName,
    domain: identified.domain,
    contentType,
    extractedCredentialId: identified.extractedCertificateId,
    verificationUrl: identified.verificationUrl,
    verificationSupported: isDigi ? digiConfigured : false,
    availabilityStatus:
      isDigi && digiConfigured ? 'EXTERNAL_PUBLIC_FORMAT' : 'EXTERNAL_UNAVAILABLE_ISSUER_REQUIRED',
    explanation:
      isDigi && digiConfigured
        ? 'DigiLocker consent API credentials detected. Official citizen consent token required to pull issuer-signed records.'
        : `External Verification Unavailable — Issuer Confirmation Required. ${identified.identificationReason}`,
    normalizedStatusHint: 'PENDING_ISSUER_CONFIRMATION',
  };
}

export function getRegisteredAdaptersMetadata() {
  return [
    { name: 'TrustChainAdapter', platformName: 'TrustChain AI Registry', nativeCryptographicVerification: true },
    { name: 'DigiLockerAdapter', platformName: 'DigiLocker', nativeCryptographicVerification: false },
    { name: 'NADAdapter', platformName: 'National Academic Depository (NAD)', nativeCryptographicVerification: false },
    { name: 'CourseraAdapter', platformName: 'Coursera', nativeCryptographicVerification: false },
    { name: 'UdemyAdapter', platformName: 'Udemy', nativeCryptographicVerification: false },
    { name: 'LinkedInLearningAdapter', platformName: 'LinkedIn Learning', nativeCryptographicVerification: false },
    { name: 'EdXAdapter', platformName: 'edX', nativeCryptographicVerification: false },
    { name: 'UniversityAdapter', platformName: 'University Verification Portal', nativeCryptographicVerification: false },
    { name: 'CompanyIssuerAdapter', platformName: 'Company Certificate QR', nativeCryptographicVerification: false },
    { name: 'UPIPaymentAdapter', platformName: 'UPI Payment QR (PhonePe / GPay / Paytm / BHIM / Generic)', nativeCryptographicVerification: false },
    { name: 'WebsiteURLAdapter', platformName: 'Website URL QR', nativeCryptographicVerification: false },
    { name: 'ContactCardAdapter', platformName: 'Contact Card (vCard / MeCard)', nativeCryptographicVerification: false },
    { name: 'WiFiConfigAdapter', platformName: 'Wi-Fi Network QR', nativeCryptographicVerification: false },
    { name: 'EmailURIAdapter', platformName: 'Email QR', nativeCryptographicVerification: false },
    { name: 'PhoneURIAdapter', platformName: 'Phone Number QR', nativeCryptographicVerification: false },
    { name: 'PlainTextAdapter', platformName: 'Plain Text QR', nativeCryptographicVerification: false },
  ];
}
