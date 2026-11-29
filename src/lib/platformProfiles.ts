import type { PlatformId } from './qrRecognitionEngine.ts';

export interface PlatformProfileInfo {
  platformId: PlatformId;
  name: string;
  tagline: string;
  description: string;
  trustModel: string;
  supportedStandards: string[];
  officialWebsite: string | null;
  categoryLabel: string;
}

const PLATFORM_PROFILES: Record<PlatformId, PlatformProfileInfo> = {
  trustchain: {
    platformId: 'trustchain',
    name: 'TrustChain AI Registry',
    tagline: 'Decentralized Academic & Research Credential Verification Platform',
    description:
      'TrustChain AI issues and verifies tamper-evident academic degrees, internships, and research credentials using SHA-256 document hashing, Ed25519 digital signatures, and immutable blockchain ledger proofs.',
    trustModel: 'Full Cryptographic Verification (SHA-256 + Ed25519 + Blockchain Registry)',
    supportedStandards: ['Ed25519 Signatures', 'SHA-256 Digest', 'TrustChain EVM Registry', 'W3C Verifiable Pattern'],
    officialWebsite: null,
    categoryLabel: 'Cryptographic Credential Platform',
  },
  phonepe_upi: {
    platformId: 'phonepe_upi',
    name: 'PhonePe / UPI',
    tagline: 'NPCI Unified Payments Interface (PhonePe PSP Handle)',
    description:
      'PhonePe is one of India’s largest UPI payment apps operating on the NPCI Unified Payments Interface network. QR codes with @ybl, @ibl, or @axl VPA handles are typically routed through PhonePe partner banks, though the underlying QR uses the open NPCI UPI URI format.',
    trustModel: 'NPCI UPI Payment URI — Read-Only Inspection (No Auto-Pay)',
    supportedStandards: ['NPCI BharatQR / UPI URI (upi://pay)', 'VPA Handle Routing (@ybl/@ibl/@axl)'],
    officialWebsite: 'https://www.phonepe.com',
    categoryLabel: 'Digital Payment Network',
  },
  gpay_upi: {
    platformId: 'gpay_upi',
    name: 'Google Pay / UPI',
    tagline: 'NPCI Unified Payments Interface (Google Pay PSP Handle)',
    description:
      'Google Pay (India) operates over NPCI’s UPI rails using partner bank handles such as @okaxis, @okicici, @oksbi, and @okhdfcbank. TrustChain AI inspects the payee VPA and encoded amount safely without initiating any financial transaction.',
    trustModel: 'NPCI UPI Payment URI — Read-Only Inspection (No Auto-Pay)',
    supportedStandards: ['NPCI UPI URI (upi://pay)', 'Partner Bank PSP Handles (@ok*)'],
    officialWebsite: 'https://pay.google.com',
    categoryLabel: 'Digital Payment Network',
  },
  paytm_upi: {
    platformId: 'paytm_upi',
    name: 'Paytm / UPI',
    tagline: 'Paytm Merchant & Consumer UPI Payment Network',
    description:
      'Paytm merchant QR codes encode NPCI UPI payment parameters alongside Paytm-specific merchant VPA handles (@paytm or paytmqr*). Scanning decodes merchant identity and payment amounts for transparency before using a payment app.',
    trustModel: 'NPCI UPI Payment URI — Read-Only Inspection (No Auto-Pay)',
    supportedStandards: ['NPCI UPI URI', 'Paytm Merchant QR (@paytm / paytmqr)'],
    officialWebsite: 'https://paytm.com',
    categoryLabel: 'Digital Payment Network',
  },
  bhim_upi: {
    platformId: 'bhim_upi',
    name: 'BHIM UPI',
    tagline: 'National Payments Corporation of India (NPCI) BHIM App',
    description:
      'BHIM (Bharat Interface for Money) is NPCI’s official UPI reference application using @upi virtual payment addresses for bank-to-bank instant transfers.',
    trustModel: 'NPCI UPI Payment URI — Read-Only Inspection',
    supportedStandards: ['NPCI UPI URI', 'BHIM @upi Handle'],
    officialWebsite: 'https://www.bhimupi.org.in',
    categoryLabel: 'Digital Payment Network',
  },
  generic_upi: {
    platformId: 'generic_upi',
    name: 'UPI Payment QR',
    tagline: 'Standard NPCI Unified Payments Interface QR',
    description:
      'Generic NPCI UPI QR code interoperable across all UPI-enabled banking and fintech apps. Because every UPI app shares the same URI specification, TrustChain AI reports only the verified VPA handle without guessing a specific brand.',
    trustModel: 'NPCI UPI Payment URI — Read-Only Inspection',
    supportedStandards: ['NPCI UPI URI (upi://pay)'],
    officialWebsite: 'https://www.npci.org.in',
    categoryLabel: 'Digital Payment Network',
  },
  digilocker: {
    platformId: 'digilocker',
    name: 'DigiLocker',
    tagline: 'Ministry of Electronics & IT (MeitY) Digital Document Wallet',
    description:
      'DigiLocker is the Government of India’s cloud platform for issuing and verifying official digital certificates, marksheets, and identity records directly from registered government and educational issuers.',
    trustModel: 'Official Citizen Consent API Architecture (External Verification Link)',
    supportedStandards: ['DigiLocker Consent API', 'Signed XML / PDF Credentials', 'URI Document Identifiers'],
    officialWebsite: 'https://www.digilocker.gov.in',
    categoryLabel: 'Government Credential Wallet',
  },
  nad: {
    platformId: 'nad',
    name: 'National Academic Depository (NAD)',
    tagline: 'UGC / DigiLocker Academic Degree & Marksheet Registry',
    description:
      'The National Academic Depository (NAD) is an official 24x7 online storehouse of academic awards (degrees, diplomas, certificates, marksheets) lodged directly by universities and higher-education boards in India.',
    trustModel: 'Institutional NAD API / University Confirmation Required',
    supportedStandards: ['NAD / ABC Academic Credit IDs', 'DigiLocker Issuer Registry'],
    officialWebsite: 'https://nad.gov.in',
    categoryLabel: 'National Academic Registry',
  },
  coursera: {
    platformId: 'coursera',
    name: 'Coursera',
    tagline: 'Global Online Learning & University Certificate Platform',
    description:
      'Coursera partners with leading universities and technology companies to issue verified course, specialization, and professional certificates backed by unique accomplishment verification URLs.',
    trustModel: 'External Browser Verification Portal (Issuer-Hosted URL)',
    supportedStandards: ['Coursera Accomplishment Verification URL', 'Unique Alphanumeric Certificate ID'],
    officialWebsite: 'https://www.coursera.org',
    categoryLabel: 'MOOC & Professional Learning',
  },
  udemy: {
    platformId: 'udemy',
    name: 'Udemy',
    tagline: 'Online Skills & Technical Course Marketplace',
    description:
      'Udemy issues certificates of completion identified by UC-* certificate codes and short ude.my verification URLs for technical, business, and creative courses.',
    trustModel: 'External Verification URL (UC-* Certificate Code)',
    supportedStandards: ['Udemy Certificate URL', 'UC-* Identifier'],
    officialWebsite: 'https://www.udemy.com',
    categoryLabel: 'Online Course Platform',
  },
  linkedin_learning: {
    platformId: 'linkedin_learning',
    name: 'LinkedIn Learning',
    tagline: 'Professional Skill Development & Career Certification',
    description:
      'LinkedIn Learning issues completion certificates linked to professional member profiles and enterprise learning portals.',
    trustModel: 'Authenticated External Platform Link',
    supportedStandards: ['LinkedIn Learning Certificate URI'],
    officialWebsite: 'https://www.linkedin.com/learning',
    categoryLabel: 'Professional Learning',
  },
  edx: {
    platformId: 'edx',
    name: 'edX',
    tagline: 'University-Backed Online Courses & MicroCredentials',
    description:
      'edX delivers online university-level courses, MicroMasters, and Professional Certificates with hosted credential verification pages.',
    trustModel: 'External Hosted Verification URL',
    supportedStandards: ['edX Verified Certificate URL'],
    officialWebsite: 'https://www.edx.org',
    categoryLabel: 'MOOC & University Learning',
  },
  university: {
    platformId: 'university',
    name: 'University Verification Portal',
    tagline: 'Higher Education Institutional Verification System',
    description:
      'Academic institutions and universities embed verification QR codes and serial barcodes on transcripts, provisional degrees, and convocation certificates pointing to their official registrar portal.',
    trustModel: 'External Institutional Portal / Direct Registrar Confirmation',
    supportedStandards: ['Institutional Verification URL', 'Registrar Certificate Serial / Barcode'],
    officialWebsite: null,
    categoryLabel: 'Academic Institution',
  },
  company_cert: {
    platformId: 'company_cert',
    name: 'Company / Issuer Certificate',
    tagline: 'Corporate Training, Internship & Industry Badge Issuer',
    description:
      'Organizations and employers issue internship letters, training completions, and industry badges with embedded verification links or JSON credential metadata.',
    trustModel: 'Corporate Issuer Confirmation / Authorized Signing Required',
    supportedStandards: ['Hosted Verification Route', 'Signed Credential Metadata'],
    officialWebsite: null,
    categoryLabel: 'Corporate Credential Issuer',
  },
  website_url: {
    platformId: 'website_url',
    name: 'Website URL QR',
    tagline: 'Standard Web Hyperlink (HTTP / HTTPS)',
    description:
      'A standard web URL QR code pointing to an external website. TrustChain AI validates the protocol and domain syntax before enabling the Open Website button and never auto-redirects.',
    trustModel: 'Safe HTTP/HTTPS URL Validation Only — Not a Credential',
    supportedStandards: ['RFC 3986 HTTP/HTTPS URI'],
    officialWebsite: null,
    categoryLabel: 'Web Navigation QR',
  },
  contact_vcard: {
    platformId: 'contact_vcard',
    name: 'Contact Card (vCard / MeCard)',
    tagline: 'Digital Business Card Interchange Format',
    description:
      'Encodes structured contact information such as full name, organization, phone number, and email address using standard vCard or MeCard schemas.',
    trustModel: 'Local Structured Payload Decode',
    supportedStandards: ['RFC 6350 vCard', 'NTT DoCoMo MeCard'],
    officialWebsite: null,
    categoryLabel: 'Contact Interchange',
  },
  wifi_network: {
    platformId: 'wifi_network',
    name: 'Wi-Fi Configuration QR',
    tagline: 'Wireless Network Credential Provisioning',
    description:
      'Stores Wi-Fi SSID, encryption type (WPA/WPA2/WEP), and network passphrase in standard WIFI: format. Passwords remain masked by default for shoulder-surfing protection.',
    trustModel: 'Local Structured Decode (Password Masked by Default)',
    supportedStandards: ['ZXing / Android / iOS WIFI: Schema'],
    officialWebsite: null,
    categoryLabel: 'Network Provisioning',
  },
  email_uri: {
    platformId: 'email_uri',
    name: 'Email QR',
    tagline: 'Pre-filled Email Composition Link',
    description: 'Encodes recipient email address, subject, and optional message body via mailto: or MATMSG: format.',
    trustModel: 'Local Structured Decode',
    supportedStandards: ['RFC 6068 mailto:', 'MATMSG'],
    officialWebsite: null,
    categoryLabel: 'Communication Utility',
  },
  phone_uri: {
    platformId: 'phone_uri',
    name: 'Phone Number QR',
    tagline: 'Telephone Dialing URI',
    description: 'Encodes a telephone number using the RFC 3966 tel: URI scheme for quick call dialing.',
    trustModel: 'Local Structured Decode',
    supportedStandards: ['RFC 3966 tel:'],
    officialWebsite: null,
    categoryLabel: 'Communication Utility',
  },
  plain_text: {
    platformId: 'plain_text',
    name: 'Plain Text QR',
    tagline: 'Unstructured UTF-8 Text Payload',
    description:
      'Contains plain human-readable text, reference numbers, or offline tokens with no URL, payment URI, or verifiable digital signature.',
    trustModel: 'Raw Text Decoded — Not a Verifiable Credential',
    supportedStandards: ['UTF-8 / ISO-8859-1 QR Byte Mode'],
    officialWebsite: null,
    categoryLabel: 'Plain Text Payload',
  },
  barcode_serial: {
    platformId: 'barcode_serial',
    name: 'Barcode / Serial Identifier',
    tagline: '1D / 2D Industrial, Academic Roll, or Document Tracking Barcode',
    description:
      'Linear (Code 128, Code 39, EAN-13, UPC-A, ITF) or stacked 2D (PDF417, Data Matrix, Aztec) barcodes are commonly printed on university marksheets, admit cards, library books, and retail items to encode document serial numbers or registry IDs.',
    trustModel: 'Barcode Serial Decoded — Registry Cross-Check Required for Authenticity',
    supportedStandards: ['Code 128 / Code 39', 'EAN-13 / UPC-A', 'PDF417 / Data Matrix / Aztec'],
    officialWebsite: null,
    categoryLabel: '1D / 2D Barcode Format',
  },
  unknown: {
    platformId: 'unknown',
    name: 'Unrecognized / Blocked Format',
    tagline: 'Unknown, Damaged, or Blocked URI Payload',
    description:
      'The scanned payload either contains corrupted bytes, an unsupported URI scheme, or insufficient data to safely identify a known platform or format.',
    trustModel: 'Untrusted / Blocked — Manual Inspection Only',
    supportedStandards: [],
    officialWebsite: null,
    categoryLabel: 'Unrecognized Format',
  },
};

export function getPlatformProfile(
  platformId: PlatformId,
  fallbackName?: string,
  domain?: string | null
): PlatformProfileInfo {
  const base = PLATFORM_PROFILES[platformId] || PLATFORM_PROFILES.unknown;
  return {
    ...base,
    name: fallbackName || base.name,
    officialWebsite:
      base.officialWebsite ||
      (domain && !domain.startsWith('upi://') && domain.includes('.') ? `https://${domain}` : null),
  };
}
