import { db } from '../db/index.ts';
import { integrationSettings } from '../db/schema.ts';
import { eq } from 'drizzle-orm';

export type DigiLockerConnectionStatus =
  | 'Connected'
  | 'Pending Authorization'
  | 'Demo Mode'
  | 'Connection Error';

export interface DigiLockerStatusResponse {
  provider: 'DigiLocker / National Academic Depository (NAD)';
  status: DigiLockerConnectionStatus;
  statusLabel: string;
  isConfigured: boolean;
  isConnected: boolean;
  consentGranted: boolean;
  lastSyncAt: string | null;
  officialPortals: {
    digilocker: string;
    nad: string;
    verifier: string;
  };
  availableCredentialTypes: string[];
  disclaimer: string;
  logs: Array<{ timestamp: string; event: string; status: string }>;
}

const OFFICIAL_PORTALS = {
  digilocker: 'https://www.digilocker.gov.in/',
  nad: 'https://nad.digilocker.gov.in/',
  verifier: 'https://nad.digilocker.gov.in/Verifier',
};

const AVAILABLE_CREDENTIAL_TYPES = [
  'University Degree Certificate (NAD)',
  'Consolidated Academic Marksheet',
  'Provisional Degree Certificate',
  'Diploma / Skill Certification',
  'Migration & Transfer Certificate',
];

export const digilockerService = {
  isOfficiallyConfigured(): boolean {
    return Boolean(
      process.env.DIGILOCKER_CLIENT_ID &&
        process.env.DIGILOCKER_CLIENT_SECRET &&
        process.env.DIGILOCKER_REDIRECT_URI
    );
  },

  async ensureRow() {
    const existing = await db
      .select()
      .from(integrationSettings)
      .where(eq(integrationSettings.provider, 'digilocker_nad'));

    if (existing.length > 0) return existing[0];

    const configured = this.isOfficiallyConfigured();
    const initialLogs = [
      {
        timestamp: new Date().toISOString(),
        event: configured
          ? 'DigiLocker API credentials detected; awaiting institutional OAuth authorization.'
          : 'No official DigiLocker/NAD API client credentials configured. Running in Demo / Pending Authorization mode.',
        status: configured ? 'Pending Authorization' : 'Demo Mode',
      },
    ];

    const inserted = await db
      .insert(integrationSettings)
      .values({
        provider: 'digilocker_nad',
        status: configured ? 'Pending Authorization' : 'Demo Mode',
        isConfigured: configured,
        isConnected: false,
        consentGranted: false,
        logs: initialLogs,
      })
      .returning();

    return inserted[0];
  },

  async getStatus(): Promise<DigiLockerStatusResponse> {
    const row = await this.ensureRow();
    const isConfigured = this.isOfficiallyConfigured();

    let status: DigiLockerConnectionStatus = 'Pending Authorization';
    if (!isConfigured) {
      status = 'Demo Mode';
    } else if (row.isConnected && row.consentGranted) {
      status = 'Connected';
    } else {
      status = 'Pending Authorization';
    }

    const statusLabelMap: Record<DigiLockerConnectionStatus, string> = {
      Connected: 'Connected — Authorized official integration',
      'Pending Authorization': 'Pending Authorization — API access not configured',
      'Demo Mode': 'Demo Mode — Sample data is being used',
      'Connection Error': 'Connection Error — Integration temporarily unavailable',
    };

    return {
      provider: 'DigiLocker / National Academic Depository (NAD)',
      status,
      statusLabel: statusLabelMap[status],
      isConfigured,
      isConnected: isConfigured && row.isConnected,
      consentGranted: row.consentGranted,
      lastSyncAt: row.lastSyncAt ? row.lastSyncAt.toISOString() : null,
      officialPortals: OFFICIAL_PORTALS,
      availableCredentialTypes: AVAILABLE_CREDENTIAL_TYPES,
      disclaimer:
        'TrustChain AI is an independent verification architecture designed for compatibility with official DigiLocker/NAD consent workflows. It is not officially partnered with DigiLocker or NAD, and demo mode records are strictly sample data.',
      logs: Array.isArray(row.logs) ? row.logs : [],
    };
  },

  async initiateConnection(userEmail: string) {
    const configured = this.isOfficiallyConfigured();
    const row = await this.ensureRow();
    const logs = Array.isArray(row.logs) ? [...row.logs] : [];

    if (!configured) {
      logs.unshift({
        timestamp: new Date().toISOString(),
        event: `Connect attempt by ${userEmail} blocked: DIGILOCKER_CLIENT_ID and DIGILOCKER_CLIENT_SECRET are not configured.`,
        status: 'Pending Authorization',
      });

      await db
        .update(integrationSettings)
        .set({ logs: logs.slice(0, 25), updatedAt: new Date() })
        .where(eq(integrationSettings.provider, 'digilocker_nad'));

      return {
        connected: false,
        requiresConfiguration: true,
        message:
          'Official DigiLocker/NAD API credentials (DIGILOCKER_CLIENT_ID, DIGILOCKER_CLIENT_SECRET, DIGILOCKER_REDIRECT_URI) are not configured. Live government authorization cannot proceed without approved API access.',
      };
    }

    const baseUrl = process.env.DIGILOCKER_API_BASE_URL || 'https://api.digitallocker.gov.in/public/oauth2';
    const state = Buffer.from(JSON.stringify({ ts: Date.now(), userEmail })).toString('base64url');
    const authUrl = `${baseUrl}/1/authorize?response_type=code&client_id=${encodeURIComponent(
      process.env.DIGILOCKER_CLIENT_ID!
    )}&redirect_uri=${encodeURIComponent(process.env.DIGILOCKER_REDIRECT_URI!)}&state=${state}`;

    logs.unshift({
      timestamp: new Date().toISOString(),
      event: `OAuth authorization URL generated for ${userEmail}.`,
      status: 'Pending Authorization',
    });

    await db
      .update(integrationSettings)
      .set({ logs: logs.slice(0, 25), updatedAt: new Date() })
      .where(eq(integrationSettings.provider, 'digilocker_nad'));

    return {
      connected: false,
      requiresConfiguration: false,
      authorizationUrl: authUrl,
      message: 'Redirect user to official DigiLocker OAuth consent portal.',
    };
  },

  async handleCallback(code?: string) {
    const configured = this.isOfficiallyConfigured();
    if (!configured || !code) {
      return {
        success: false,
        message:
          'Official DigiLocker OAuth callback cannot verify tokens because API credentials or authorization code are unavailable.',
      };
    }

    // Modular token exchange structure for authorized DigiLocker integration
    return {
      success: false,
      message:
        'Authorization code received. Complete institutional MeriPehchaan / DigiLocker token exchange endpoint verification in production.',
    };
  },

  async disconnect(userEmail: string) {
    const row = await this.ensureRow();
    const logs = Array.isArray(row.logs) ? [...row.logs] : [];
    logs.unshift({
      timestamp: new Date().toISOString(),
      event: `Integration disconnected by ${userEmail}.`,
      status: this.isOfficiallyConfigured() ? 'Pending Authorization' : 'Demo Mode',
    });

    await db
      .update(integrationSettings)
      .set({
        isConnected: false,
        consentGranted: false,
        status: this.isOfficiallyConfigured() ? 'Pending Authorization' : 'Demo Mode',
        logs: logs.slice(0, 25),
        updatedAt: new Date(),
      })
      .where(eq(integrationSettings.provider, 'digilocker_nad'));

    return this.getStatus();
  },

  async verifySampleRecord(credentialCode: string) {
    // Strictly returns clearly labelled demo data — NEVER claims government-verified status
    return {
      isLiveGovernmentResponse: false,
      source: 'Demo Dataset',
      label: 'DEMO DATA — NOT AN OFFICIAL GOVERNMENT VERIFICATION',
      credentialCode,
      nadMetadataSchema: {
        docType: 'DGCER',
        issuerId: 'DEMO-UNIV-NAD-01',
        consentStatus: 'Sample Simulation Only (No Official DigiLocker Token)',
        verifiedAt: new Date().toISOString(),
      },
      message:
        'DigiLocker/NAD API access is not configured. Displaying clearly labelled sample schema response for architecture demonstration only.',
    };
  },
};
