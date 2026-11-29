import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import dotenv from 'dotenv';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { createServer as createViteServer } from 'vite';
import { eq, desc, or } from 'drizzle-orm';

import { db } from './src/db/index.ts';
import {
  aiRiskReports,
  auditLogs,
  credentialFiles,
  credentials,
  credentialVerifications,
  institutions,
  issuerAuthorizations,
  issuers,
  notifications,
  platformReviews,
  portfolioSettings,
  qrCodes,
  revokedCredentials,
  studentProfiles,
  users,
  verificationLogs,
} from './src/db/schema.ts';
import { requireAuth, optionalAuth, requireRole, type AuthRequest } from './src/middleware/auth.ts';
import {
  createSessionToken,
  generateIssuerKeyPair,
  hashPassword,
  sha256Buffer,
  signCredentialRecord,
  verifyPassword,
} from './src/services/cryptoService.ts';
import {
  extractPdfMetadata,
  generateCertificatePdf,
  generateVerificationReportPdf,
} from './src/services/pdfService.ts';
import { generateQrDataUrl, generateQrSvg, getPublicAppUrl } from './src/services/qrService.ts';
import {
  generateIssuerWalletAddress,
  getBlockchainStatus,
  getRecentBlockchainTransactions,
  recordBlockchainAction,
} from './src/services/blockchainService.ts';
import { digilockerService } from './src/services/digilockerService.ts';
import {
  analyzeDocumentMetadata,
  explainVerificationResult,
  generateRecruiterSummary,
  generateStudentRecommendations,
  runSideAiAssistant,
} from './src/services/aiService.ts';
import { analyzeUploadedCertificateBuffer } from './src/services/documentAnalyzerService.ts';
import { getRegisteredAdaptersMetadata, identifyPlatformAndRoute } from './src/services/platformAdapters.ts';
import { getVerificationResult, type PlatformId } from './src/lib/qrRecognitionEngine.ts';
import { getPlatformProfile } from './src/lib/platformProfiles.ts';
import { verifyCredential } from './src/services/verificationService.ts';
import {
  ensureSeeded,
  getCredentialFileBuffer,
  resetAndSeedDemoEnvironment,
  UPLOAD_DIR,
} from './src/services/seedService.ts';
import { runAutomatedTestSuite } from './src/services/testRunnerService.ts';
import { broadcastRealtimeEvent, initRealtimeWebSocket } from './src/services/realtimeService.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB limit
  fileFilter: (_req, file, cb) => {
    const allowed = ['application/pdf', 'image/png', 'image/jpeg'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type. Only PDF, PNG, and JPEG certificates are permitted.'));
    }
  },
});

let seedPromise: Promise<void> | null = null;
async function ensureDatabaseReady(req?: express.Request) {
  if (!seedPromise) {
    const baseUrl = req ? getPublicAppUrl(req.get('host'), req.protocol) : getPublicAppUrl();
    seedPromise = ensureSeeded(baseUrl)
      .then(() => undefined)
      .catch((err) => {
        seedPromise = null;
        throw err;
      });
  }
  return seedPromise;
}

function parseCredentialCodeFromInput(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/TC-[A-Z0-9-]+/i);
  if (match) return match[0].toUpperCase();
  return trimmed.toUpperCase();
}

async function generateUniqueCredentialCode(): Promise<string> {
  const existing = await db.select({ id: credentials.id }).from(credentials).orderBy(desc(credentials.id)).limit(1);
  const nextNum = 10001 + (existing[0]?.id || 0) + Math.floor(Math.random() * 50);
  return `TC-${nextNum}`;
}

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  initRealtimeWebSocket(server);

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Basic security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication requests. Please wait a few minutes.' },
  });

  const verifyLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Rate limit exceeded on verification endpoint.' },
  });

  // Lazy DB seed check on /api routes
  app.use('/api', async (req, res, next) => {
    try {
      await ensureDatabaseReady(req);
      next();
    } catch (err) {
      console.error('Database initialization error:', err);
      res.status(503).json({ error: 'Database temporarily unavailable. Please retry shortly.' });
    }
  });

  // ==========================================
  // 1. AUTHENTICATION ENDPOINTS
  // ==========================================

  app.post('/api/auth/register', authLimiter, async (req, res) => {
    try {
      const {
        fullName,
        email,
        password,
        role,
        studentCode,
        institutionName,
        graduationYear,
        institutionType,
        address,
        website,
        registrationDetails,
        contactPerson,
        companyName,
      } = req.body;

      if (!fullName || !email || !password) {
        return res.status(400).json({ error: 'Full name, email, and password are required.' });
      }
      if (String(password).length < 8) {
        return res.status(400).json({ error: 'Password must be at least 8 characters.' });
      }

      const normalizedEmail = String(email).trim().toLowerCase();
      const allowedRoles = ['student', 'institution_admin', 'authorized_issuer', 'employer'];
      const chosenRole = allowedRoles.includes(role) ? role : 'student';

      const existing = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);
      if (existing.length > 0) {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }

      const orgName =
        chosenRole === 'employer'
          ? companyName || institutionName || 'Employer Organization'
          : institutionName || 'Independent';

      const [newUser] = await db
        .insert(users)
        .values({
          email: normalizedEmail,
          passwordHash: hashPassword(String(password)),
          fullName: String(fullName).trim(),
          role: chosenRole,
          organizationName: orgName,
          isActive: true,
          isDemo: false,
        })
        .returning();

      if (chosenRole === 'student') {
        await db.insert(studentProfiles).values({
          userId: newUser.id,
          studentCode: studentCode || null,
          institutionName: institutionName || null,
          graduationYear: graduationYear ? Number(graduationYear) : null,
          careerGoal: 'Verified Career Portfolio',
          skills: [],
        });

        const slug = `${String(fullName)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')}-${newUser.id}`;

        await db.insert(portfolioSettings).values({
          userId: newUser.id,
          slug,
          isPublic: true,
          showEmail: false,
          showStudentId: false,
        });
      }

      if (chosenRole === 'institution_admin' || chosenRole === 'authorized_issuer') {
        const [inst] = await db
          .insert(institutions)
          .values({
            name: institutionName || `${fullName}'s Organization`,
            officialEmail: normalizedEmail,
            institutionType: institutionType || 'University',
            address: address || 'Pending Address Verification',
            website: website || null,
            registrationDetails: registrationDetails || 'Submitted at registration',
            contactPerson: contactPerson || fullName,
            authorizationStatus: 'pending', // Unverified orgs cannot issue verified credentials
            isDemo: false,
          })
          .returning();

        const keys = generateIssuerKeyPair();
        const issuerCode = `ISS-${newUser.id}-${Date.now().toString().slice(-4)}`;
        const walletAddress = generateIssuerWalletAddress(issuerCode);

        await db.insert(issuers).values({
          userId: newUser.id,
          institutionId: inst.id,
          issuerCode,
          issuerName: inst.name,
          issuerEmail: normalizedEmail,
          issuerType: institutionType || 'Institution',
          walletAddress,
          publicKeyPem: keys.publicKeyPem,
          privateKeyPem: keys.privateKeyPem,
          authorizationStatus: 'pending',
          onChainRegistered: false,
          isDemo: false,
        });

        await db.insert(notifications).values({
          targetRole: 'platform_admin',
          type: 'issuer_pending',
          title: `New Organization Registration: ${inst.name}`,
          message: `${inst.name} (${normalizedEmail}) registered and awaits platform admin approval.`,
        });
      }

      await db.insert(auditLogs).values({
        actorUserId: newUser.id,
        actorEmail: newUser.email,
        action: 'USER_REGISTERED',
        targetType: 'user',
        targetId: String(newUser.id),
        details: `Registered with role ${chosenRole}`,
      });

      const token = createSessionToken({
        userId: newUser.id,
        email: newUser.email,
        role: newUser.role,
      });

      res.status(201).json({
        token,
        user: {
          id: newUser.id,
          email: newUser.email,
          fullName: newUser.fullName,
          role: newUser.role,
          organizationName: newUser.organizationName,
          isDemo: newUser.isDemo,
        },
      });
    } catch (error) {
      console.error('Register error:', error);
      res.status(500).json({ error: 'Registration failed. Please check your details.' });
    }
  });

  app.post('/api/auth/login', authLimiter, async (req, res) => {
    try {
      const { email, password } = req.body;
      if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required.' });
      }
      const normalizedEmail = String(email).trim().toLowerCase();
      const found = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);
      if (found.length === 0 || !found[0].passwordHash) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }
      const user = found[0];
      const storedHash = user.passwordHash;
      if (!storedHash) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }
      if (!user.isActive) {
        return res.status(403).json({ error: 'This account has been suspended by an administrator.' });
      }
      if (!verifyPassword(String(password), storedHash)) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      const token = createSessionToken({
        userId: user.id,
        email: user.email,
        role: user.role,
      });

      res.json({
        token,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          organizationName: user.organizationName,
          isDemo: user.isDemo,
        },
      });
    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({ error: 'Login failed.' });
    }
  });

  app.post('/api/auth/demo-login', authLimiter, async (req, res) => {
    try {
      const { email } = req.body;
      if (!email) {
        return res.status(400).json({ error: 'Demo account email is required.' });
      }
      const found = await db
        .select()
        .from(users)
        .where(eq(users.email, String(email).trim().toLowerCase()))
        .limit(1);

      if (found.length === 0 || !found[0].isDemo) {
        return res.status(403).json({ error: 'One-click login is strictly restricted to demo accounts.' });
      }

      const user = found[0];
      const token = createSessionToken({
        userId: user.id,
        email: user.email,
        role: user.role,
      });

      res.json({
        token,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          organizationName: user.organizationName,
          isDemo: user.isDemo,
        },
      });
    } catch (error) {
      console.error('Demo login error:', error);
      res.status(500).json({ error: 'Demo login failed.' });
    }
  });

  app.post('/api/auth/firebase-sync', authLimiter, requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = req.user!;
      // Ensure student profile & portfolio exist if student
      if (user.role === 'student') {
        const prof = await db.select().from(studentProfiles).where(eq(studentProfiles.userId, user.id)).limit(1);
        if (prof.length === 0) {
          await db.insert(studentProfiles).values({
            userId: user.id,
            careerGoal: 'Academic & Career Credential Verification',
            skills: [],
          });
          await db.insert(portfolioSettings).values({
            userId: user.id,
            slug: `user-${user.id}`,
            isPublic: true,
          });
        }
      }
      res.json({ user });
    } catch (error) {
      console.error('Firebase sync error:', error);
      res.status(500).json({ error: 'Failed to synchronize account.' });
    }
  });

  app.post('/api/auth/forgot-password', authLimiter, async (req, res) => {
    try {
      const { email } = req.body;
      if (!email) return res.status(400).json({ error: 'Email is required.' });
      const normalized = String(email).trim().toLowerCase();
      const found = await db.select().from(users).where(eq(users.email, normalized)).limit(1);

      let demoPreviewToken: string | undefined;
      if (found.length > 0) {
        const resetToken = crypto.randomBytes(16).toString('hex');
        await db
          .update(users)
          .set({
            resetToken,
            resetTokenExpiresAt: new Date(Date.now() + 1000 * 60 * 30),
          })
          .where(eq(users.id, found[0].id));
        if (found[0].isDemo && process.env.NODE_ENV !== 'production') {
          demoPreviewToken = resetToken;
        }
      }

      res.json({
        message:
          'If an account exists for that email, a password reset code has been generated. External SMTP email delivery is not configured in preview mode.',
        ...(demoPreviewToken ? { demoPreviewToken } : {}),
      });
    } catch (error) {
      console.error('Forgot password error:', error);
      res.status(500).json({ error: 'Unable to process password reset request.' });
    }
  });

  app.post('/api/auth/reset-password', authLimiter, async (req, res) => {
    try {
      const { email, resetToken, newPassword } = req.body || {};
      if (!email || !resetToken || !newPassword) {
        return res.status(400).json({ error: 'Email, reset token, and new password are required.' });
      }
      if (String(newPassword).length < 8) {
        return res.status(400).json({ error: 'New password must be at least 8 characters.' });
      }
      const normalized = String(email).trim().toLowerCase();
      const found = await db.select().from(users).where(eq(users.email, normalized)).limit(1);
      if (found.length === 0 || !found[0].resetToken || found[0].resetToken !== String(resetToken).trim()) {
        return res.status(400).json({ error: 'Invalid or expired reset token.' });
      }
      if (!found[0].resetTokenExpiresAt || found[0].resetTokenExpiresAt.getTime() < Date.now()) {
        return res.status(400).json({ error: 'Reset token has expired. Request a new reset code.' });
      }

      await db
        .update(users)
        .set({
          passwordHash: hashPassword(String(newPassword)),
          resetToken: null,
          resetTokenExpiresAt: null,
          updatedAt: new Date(),
        })
        .where(eq(users.id, found[0].id));

      await db.insert(auditLogs).values({
        actorUserId: found[0].id,
        actorEmail: found[0].email,
        action: 'PASSWORD_RESET',
        targetType: 'user',
        targetId: String(found[0].id),
        details: 'Password reset completed using verified reset token.',
      });

      res.json({ success: true, message: 'Password updated successfully. You may now sign in.' });
    } catch (error) {
      console.error('Reset password error:', error);
      res.status(500).json({ error: 'Failed to reset password.' });
    }
  });

  app.post('/api/auth/change-password', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { currentPassword, newPassword } = req.body || {};
      if (!currentPassword || !newPassword) {
        return res.status(400).json({ error: 'Current password and new password are required.' });
      }
      if (String(newPassword).length < 8) {
        return res.status(400).json({ error: 'New password must be at least 8 characters.' });
      }
      const found = await db.select().from(users).where(eq(users.id, req.user!.id)).limit(1);
      if (found.length === 0 || !found[0].passwordHash) {
        return res.status(400).json({ error: 'Password change is unavailable for passwordless OAuth accounts.' });
      }
      if (!verifyPassword(String(currentPassword), found[0].passwordHash)) {
        return res.status(401).json({ error: 'Current password is incorrect.' });
      }

      await db
        .update(users)
        .set({ passwordHash: hashPassword(String(newPassword)), updatedAt: new Date() })
        .where(eq(users.id, req.user!.id));

      await db.insert(auditLogs).values({
        actorUserId: req.user!.id,
        actorEmail: req.user!.email,
        action: 'PASSWORD_CHANGED',
        targetType: 'user',
        targetId: String(req.user!.id),
        details: 'User changed account password.',
      });

      res.json({ success: true, message: 'Password changed successfully.' });
    } catch (error) {
      console.error('Change password error:', error);
      res.status(500).json({ error: 'Failed to change password.' });
    }
  });

  app.get('/api/auth/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.user!.id;
      const [userRows, profRows, portRows, issRows] = await Promise.all([
        db.select().from(users).where(eq(users.id, userId)).limit(1),
        db.select().from(studentProfiles).where(eq(studentProfiles.userId, userId)).limit(1),
        db.select().from(portfolioSettings).where(eq(portfolioSettings.userId, userId)).limit(1),
        db.select().from(issuers).where(eq(issuers.userId, userId)).limit(1),
      ]);
      const u = userRows[0];
      res.json({
        user: {
          id: u.id,
          email: u.email,
          fullName: u.fullName,
          role: u.role,
          organizationName: u.organizationName,
          isDemo: u.isDemo,
          createdAt: u.createdAt,
        },
        studentProfile: profRows[0] || null,
        portfolio: portRows[0] || null,
        issuer: issRows[0]
          ? {
              issuerCode: issRows[0].issuerCode,
              issuerName: issRows[0].issuerName,
              authorizationStatus: issRows[0].authorizationStatus,
              officialDomain: issRows[0].officialDomain,
              walletAddress: issRows[0].walletAddress,
            }
          : null,
      });
    } catch (error) {
      console.error('Profile fetch error:', error);
      res.status(500).json({ error: 'Failed to load profile.' });
    }
  });

  app.put('/api/auth/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.user!.id;
      const { fullName, organizationName, studentCode, institutionName, graduationYear, careerGoal, bio, skills } =
        req.body || {};

      if (fullName || organizationName !== undefined) {
        await db
          .update(users)
          .set({
            ...(fullName ? { fullName: String(fullName).trim() } : {}),
            ...(organizationName !== undefined ? { organizationName: String(organizationName).trim() } : {}),
            updatedAt: new Date(),
          })
          .where(eq(users.id, userId));
      }

      const profRows = await db.select().from(studentProfiles).where(eq(studentProfiles.userId, userId)).limit(1);
      if (profRows.length > 0) {
        await db
          .update(studentProfiles)
          .set({
            ...(studentCode !== undefined ? { studentCode: String(studentCode).trim() || null } : {}),
            ...(institutionName !== undefined ? { institutionName: String(institutionName).trim() || null } : {}),
            ...(graduationYear !== undefined ? { graduationYear: graduationYear ? Number(graduationYear) : null } : {}),
            ...(careerGoal !== undefined ? { careerGoal: String(careerGoal).trim() || null } : {}),
            ...(bio !== undefined ? { bio: String(bio).trim() || null } : {}),
            ...(Array.isArray(skills) ? { skills: skills.map((s) => String(s).trim()).filter(Boolean) } : {}),
          })
          .where(eq(studentProfiles.userId, userId));
      }

      const updatedUser = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      res.json({
        success: true,
        user: {
          id: updatedUser[0].id,
          email: updatedUser[0].email,
          fullName: updatedUser[0].fullName,
          role: updatedUser[0].role,
          organizationName: updatedUser[0].organizationName,
          isDemo: updatedUser[0].isDemo,
        },
      });
    } catch (error) {
      console.error('Update profile error:', error);
      res.status(500).json({ error: 'Failed to update profile.' });
    }
  });

  app.post('/api/auth/logout', (_req, res) => {
    res.json({ success: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
    res.json({ user: req.user });
  });

  // ==========================================
  // 2. PUBLIC VERIFICATION ENDPOINTS (No Login Required)
  // ==========================================

  app.get('/api/verify/:credentialId', verifyLimiter, optionalAuth, async (req: AuthRequest, res) => {
    try {
      const code = parseCredentialCodeFromInput(String(req.params.credentialId));
      const result = await verifyCredential({
        credentialCode: code,
        method: 'ID_LOOKUP',
        verifierUserId: req.user?.id,
        verifierLabel: req.user ? `${req.user.fullName} (${req.user.role})` : 'Public Verifier',
      });
      res.json(result);
    } catch (error) {
      console.error('Verify lookup error:', error);
      res.status(500).json({ error: 'Verification engine encountered an unexpected error.' });
    }
  });

  app.post('/api/verify/qr', verifyLimiter, optionalAuth, async (req: AuthRequest, res) => {
    try {
      const { qrData, credentialCode, codeFormat } = req.body;
      const raw = String(credentialCode || qrData || '').trim();
      if (!raw) {
        return res.status(400).json({ error: 'QR content, URL, or credential ID is required.' });
      }
      const formatStr = codeFormat ? String(codeFormat).trim() : undefined;
      const adapterInfo = identifyPlatformAndRoute({ qrContent: raw });
      const initialUniversal = getVerificationResult(raw, undefined, { codeFormat: formatStr });

      if (!initialUniversal.platform.isCertificateQR) {
        return res.json({
          status: 'NON_CERTIFICATE',
          verifiedAt: initialUniversal.detectedAt,
          isDemo: false,
          demoBanner: null,
          credential: null,
          checks: {
            recordExists: false,
            hashMatched: null,
            signatureValid: false,
            issuerAuthorized: false,
            blockchainVerified: false,
            notRevoked: false,
            notExpired: false,
          },
          blockchain: null,
          revocation: { revoked: false, reason: null, revokedAt: null, revocationTxHash: null },
          aiExplanation: initialUniversal.platform.identificationReason,
          aiEngineUsed: 'Universal QR & Barcode Recognition Engine',
          platformAdapter: adapterInfo,
          aiRiskReport: null,
          qrAnalysis: adapterInfo,
          universalQr: initialUniversal,
          rawQrContent: raw,
        });
      }

      const parsedCode = adapterInfo.extractedCredentialId || parseCredentialCodeFromInput(raw);
      const result = await verifyCredential({
        credentialCode: adapterInfo.adapterName === 'TrustChainAdapter' ? parsedCode : undefined,
        rawInput: raw,
        method: 'QR_SCAN',
        verifierUserId: req.user?.id,
        verifierLabel: req.user ? `${req.user.fullName} (${req.user.role})` : 'QR Scanner',
      });
      const universalQr = getVerificationResult(
        raw,
        {
          status: result.status,
          credentialFound: Boolean(result.credential),
        },
        { codeFormat: formatStr }
      );

      res.json({
        ...result,
        qrAnalysis: adapterInfo,
        universalQr,
        rawQrContent: raw,
      });
    } catch (error) {
      console.error('Verify QR error:', error);
      res.status(500).json({ error: 'QR verification failed.' });
    }
  });

  app.post('/api/verify/batch', verifyLimiter, optionalAuth, async (req: AuthRequest, res) => {
    try {
      const { inputs } = req.body as { inputs?: string[] };
      if (!Array.isArray(inputs) || inputs.length === 0) {
        return res.status(400).json({ error: 'Provide an array of Credential IDs or verification URLs.' });
      }
      const limited = inputs.map((i) => String(i).trim()).filter(Boolean).slice(0, 20);
      const results = [];
      for (const item of limited) {
        const adapter = identifyPlatformAndRoute({ qrContent: item });
        const code = adapter.extractedCredentialId || parseCredentialCodeFromInput(item);
        const r = await verifyCredential({
          credentialCode: adapter.adapterName === 'TrustChainAdapter' ? code : undefined,
          rawInput: item,
          method: 'LINK_PASTE',
          verifierUserId: req.user?.id,
          verifierLabel: req.user ? `${req.user.fullName} (Batch Verifier)` : 'Batch Verifier',
        });
        results.push({ input: item, ...r });
      }
      res.json({ count: results.length, results });
    } catch (error) {
      console.error('Batch verify error:', error);
      res.status(500).json({ error: 'Batch verification failed.' });
    }
  });

  app.get('/api/verify/:credentialId/report-pdf', verifyLimiter, optionalAuth, async (req: AuthRequest, res) => {
    try {
      const code = parseCredentialCodeFromInput(String(req.params.credentialId));
      const result = await verifyCredential({
        credentialCode: code,
        method: 'ID_LOOKUP',
        verifierUserId: req.user?.id,
        verifierLabel: req.user ? `${req.user.fullName} (Report PDF)` : 'Verification Report Download',
      });

      const pdfBuffer = await generateVerificationReportPdf({
        credentialCode: result.credential?.credentialCode || code,
        status: result.status,
        studentName: result.credential?.studentName || 'N/A',
        title: result.credential?.title || 'Record Not Found',
        issuerName: result.credential?.issuerName || 'N/A',
        sourcePlatform: result.platformAdapter?.platformName || result.credential?.source || 'TrustChain AI',
        issueDate: result.credential?.issueDate || 'N/A',
        verifiedAt: result.verifiedAt,
        verificationMethod: 'TrustChain Cryptographic + Registry Inspection',
        issuerAuthorized: result.checks.issuerAuthorized,
        hashMatched: result.checks.hashMatched,
        signatureValid: result.checks.signatureValid,
        blockchainVerified: result.checks.blockchainVerified,
        notRevoked: result.checks.notRevoked,
        certificateHash: result.credential?.certificateHash || 'N/A',
        txHash: result.blockchain?.txHash,
        network: result.blockchain?.network,
        aiExplanation: result.aiExplanation,
        riskSummary: result.aiRiskReport
          ? `${result.aiRiskReport.riskScore}/100 (${result.aiRiskReport.riskCategory})`
          : null,
      });

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="Verification-Report-${code}.pdf"`);
      res.send(pdfBuffer);
    } catch (error) {
      console.error('Report PDF error:', error);
      res.status(500).json({ error: 'Failed to generate verification report PDF.' });
    }
  });

  app.post('/api/verify/upload', verifyLimiter, optionalAuth, upload.single('file'), async (req: AuthRequest, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Please upload a PDF or certificate image file.' });
      }
      const codeRaw = req.body.credentialId || req.body.credentialCode;
      const code = codeRaw ? parseCredentialCodeFromInput(String(codeRaw)) : undefined;

      const result = await verifyCredential({
        credentialCode: code,
        rawInput: codeRaw ? String(codeRaw) : req.file.originalname,
        uploadedBuffer: req.file.buffer,
        uploadedFileName: req.file.originalname,
        uploadedMimeType: req.file.mimetype,
        method: 'FILE_UPLOAD',
        verifierUserId: req.user?.id,
        verifierLabel: req.user ? `${req.user.fullName} (${req.user.role})` : 'Document Upload Verifier',
      });

      res.json({
        ...result,
        uploadedFileSha256: sha256Buffer(req.file.buffer),
      });
    } catch (error) {
      console.error('Verify upload error:', error);
      res.status(500).json({ error: 'Uploaded certificate verification failed.' });
    }
  });

  app.post('/api/documents/analyze', verifyLimiter, optionalAuth, upload.single('file'), async (req: AuthRequest, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Please upload a PDF, PNG, or JPEG certificate document.' });
      }
      const clientExtractedText = req.body?.extractedText ? String(req.body.extractedText) : undefined;
      const clientDetectedQr = req.body?.detectedQr ? String(req.body.detectedQr) : undefined;
      const barcodeDetected = req.body?.barcodeDetected === 'true';
      const barcodeValue = req.body?.barcodeValue ? String(req.body.barcodeValue) : undefined;
      const barcodeFormat = req.body?.barcodeFormat ? String(req.body.barcodeFormat) : undefined;

      const analysis = await analyzeUploadedCertificateBuffer({
        buffer: req.file.buffer,
        fileName: req.file.originalname,
        mimeType: req.file.mimetype,
        clientExtractedText,
        clientDetectedQr,
        barcodeDetected,
        barcodeValue,
        barcodeFormat,
      });

      await db.insert(aiRiskReports).values({
        credentialCode: analysis.fields.certificateId,
        fileName: req.file.originalname,
        riskScore: analysis.aiRiskReport.riskScore,
        riskCategory: analysis.aiRiskReport.riskCategory,
        explanation: analysis.aiRiskReport.explanation,
        flaggedIndicators: analysis.aiRiskReport.flaggedIndicators,
        recommendation: analysis.aiRiskReport.recommendation,
        engineUsed: analysis.aiRiskReport.engineUsed,
        metadataSnapshot: analysis.pdfMetadata as unknown as Record<string, unknown>,
      });

      res.json({ analysis });
    } catch (error) {
      console.error('Document analysis error:', error);
      res.status(500).json({ error: 'Failed to analyze uploaded certificate document.' });
    }
  });

  // ==========================================
  // 2B. PLATFORM DESCRIPTION, REVIEWS & AI SIDE ASSISTANT
  // ==========================================

  app.get('/api/platforms/:platformId/reviews', async (req, res) => {
    try {
      const platformId = String(req.params.platformId || 'unknown').trim() as PlatformId;
      const domain = req.query.domain ? String(req.query.domain) : null;
      const name = req.query.name ? String(req.query.name) : undefined;
      const profile = getPlatformProfile(platformId, name, domain);

      const rows = await db
        .select()
        .from(platformReviews)
        .where(eq(platformReviews.platformId, platformId))
        .orderBy(desc(platformReviews.createdAt))
        .limit(30);

      const totalReviews = rows.length;
      const averageRating =
        totalReviews > 0
          ? Number((rows.reduce((sum, r) => sum + r.rating, 0) / totalReviews).toFixed(1))
          : null;

      res.json({
        profile,
        stats: {
          averageRating,
          totalReviews,
        },
        reviews: rows,
      });
    } catch (error) {
      console.error('Fetch platform reviews error:', error);
      res.status(500).json({ error: 'Failed to load platform profile and reviews.' });
    }
  });

  app.post('/api/platforms/:platformId/reviews', verifyLimiter, optionalAuth, async (req: AuthRequest, res) => {
    try {
      const platformId = String(req.params.platformId || 'unknown').trim();
      const { platformName, reviewerName, rating, comment } = req.body as {
        platformName?: string;
        reviewerName?: string;
        rating?: number;
        comment?: string;
      };

      const numRating = Math.round(Number(rating));
      if (!Number.isFinite(numRating) || numRating < 1 || numRating > 5) {
        return res.status(400).json({ error: 'Rating must be between 1 and 5 stars.' });
      }
      const cleanComment = String(comment || '').trim();
      if (cleanComment.length < 5) {
        return res.status(400).json({ error: 'Please write at least 5 characters in your review.' });
      }

      const cleanAuthor =
        req.user?.fullName || String(reviewerName || '').trim() || 'Community Verifier';
      const cleanRole = req.user?.role ? req.user.role.replace(/_/g, ' ') : 'Verifier';
      const cleanPlatformName = String(platformName || platformId).trim().slice(0, 120);

      const [inserted] = await db
        .insert(platformReviews)
        .values({
          platformId: platformId.slice(0, 64),
          platformName: cleanPlatformName,
          reviewerName: cleanAuthor.slice(0, 80),
          reviewerRole: cleanRole,
          rating: numRating,
          comment: cleanComment.slice(0, 800),
          isSeeded: false,
        })
        .returning();

      res.status(201).json({ review: inserted });
    } catch (error) {
      console.error('Create platform review error:', error);
      res.status(500).json({ error: 'Failed to save platform review.' });
    }
  });

  app.post('/api/ai/assistant', verifyLimiter, optionalAuth, async (req: AuthRequest, res) => {
    try {
      const { messages, context } = req.body || {};
      if (!Array.isArray(messages) || messages.length === 0) {
        return res.status(400).json({ error: 'Provide at least one user message.' });
      }

      const result = await runSideAiAssistant({
        messages: messages.map((m: { role?: string; content?: string }) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: String(m.content || '').slice(0, 2000),
        })),
        context,
      });

      res.json(result);
    } catch (error: unknown) {
      console.error('AI assistant error:', error);
      const errObj = error as { status?: number; message?: string } | null;
      const errStatus = errObj?.status;
      const rawMsg =
        error instanceof Error
          ? error.message
          : typeof errObj?.message === 'string'
          ? errObj.message
          : JSON.stringify(error || '');
      if (
        errStatus === 429 ||
        rawMsg.includes('RESOURCE_EXHAUSTED') ||
        rawMsg.includes('429') ||
        rawMsg.toLowerCase().includes('quota')
      ) {
        return res.status(429).json({
          error:
            'Gemini API rate or daily quota limit reached (429 RESOURCE_EXHAUSTED). Wait and retry, or select a billing-enabled API key in Settings > Secrets.',
        });
      }
      if (
        errStatus === 403 ||
        errStatus === 400 ||
        rawMsg.includes('not configured') ||
        rawMsg.includes('API_KEY_INVALID') ||
        rawMsg.includes('PERMISSION_DENIED')
      ) {
        return res.status(503).json({
          error:
            'Gemini API key is missing or unauthorized. Please check your GEMINI_API_KEY in Settings > Secrets.',
        });
      }
      res.status(500).json({ error: 'Unable to complete AI Assistant request right now. Please try again.' });
    }
  });

  // ==========================================
  // 3. STUDENT DASHBOARD & PORTFOLIO
  // ==========================================

  app.get('/api/student/dashboard', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.user!.id;
      const [profileRows, portfolioRows, myCreds, myNotifs] = await Promise.all([
        db.select().from(studentProfiles).where(eq(studentProfiles.userId, userId)).limit(1),
        db.select().from(portfolioSettings).where(eq(portfolioSettings.userId, userId)).limit(1),
        db
          .select()
          .from(credentials)
          .where(eq(credentials.studentUserId, userId))
          .orderBy(desc(credentials.createdAt)),
        db
          .select()
          .from(notifications)
          .where(eq(notifications.userId, userId))
          .orderBy(desc(notifications.createdAt))
          .limit(15),
      ]);

      const verifiedCount = myCreds.filter(
        (c) =>
          !c.revoked &&
          (c.verificationStatus === 'Blockchain Verified' ||
            c.verificationStatus === 'Cryptographically Verified' ||
            c.verificationStatus === 'Issuer Verified')
      ).length;
      const pendingCount = myCreds.filter(
        (c) =>
          !c.revoked &&
          (c.verificationStatus === 'Issuer Confirmation Pending' ||
            c.verificationStatus === 'Uploaded — Not Verified')
      ).length;
      const revokedCount = myCreds.filter((c) => c.revoked).length;

      res.json({
        profile: profileRows[0] || null,
        portfolio: portfolioRows[0] || null,
        stats: {
          total: myCreds.length,
          verified: verifiedCount,
          pending: pendingCount,
          revoked: revokedCount,
        },
        credentials: myCreds,
        notifications: myNotifs,
      });
    } catch (error) {
      console.error('Student dashboard error:', error);
      res.status(500).json({ error: 'Failed to load student dashboard.' });
    }
  });

  app.get('/api/student/credentials', requireAuth, async (req: AuthRequest, res) => {
    try {
      const myCreds = await db
        .select()
        .from(credentials)
        .where(eq(credentials.studentUserId, req.user!.id))
        .orderBy(desc(credentials.createdAt));
      res.json({ credentials: myCreds });
    } catch (error) {
      console.error('Student credentials error:', error);
      res.status(500).json({ error: 'Failed to load credentials.' });
    }
  });

  app.get('/api/student/portfolio', requireAuth, async (req: AuthRequest, res) => {
    try {
      const [settingsRows, profileRows, creds] = await Promise.all([
        db.select().from(portfolioSettings).where(eq(portfolioSettings.userId, req.user!.id)).limit(1),
        db.select().from(studentProfiles).where(eq(studentProfiles.userId, req.user!.id)).limit(1),
        db
          .select()
          .from(credentials)
          .where(eq(credentials.studentUserId, req.user!.id))
          .orderBy(desc(credentials.createdAt)),
      ]);

      res.json({
        settings: settingsRows[0] || null,
        profile: profileRows[0] || null,
        credentials: creds,
      });
    } catch (error) {
      console.error('Portfolio fetch error:', error);
      res.status(500).json({ error: 'Failed to load portfolio settings.' });
    }
  });

  app.put('/api/student/portfolio', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isPublic, showEmail, showStudentId, headline } = req.body;
      const existing = await db
        .select()
        .from(portfolioSettings)
        .where(eq(portfolioSettings.userId, req.user!.id))
        .limit(1);

      if (existing.length === 0) {
        const slug = `portfolio-${req.user!.id}`;
        const [created] = await db
          .insert(portfolioSettings)
          .values({
            userId: req.user!.id,
            slug,
            isPublic: Boolean(isPublic ?? true),
            showEmail: Boolean(showEmail ?? false),
            showStudentId: Boolean(showStudentId ?? false),
            headline: headline ? String(headline).slice(0, 140) : 'Verified Academic & Technical Credentials',
          })
          .returning();
        return res.json({ settings: created });
      }

      const [updated] = await db
        .update(portfolioSettings)
        .set({
          isPublic: isPublic !== undefined ? Boolean(isPublic) : existing[0].isPublic,
          showEmail: showEmail !== undefined ? Boolean(showEmail) : existing[0].showEmail,
          showStudentId: showStudentId !== undefined ? Boolean(showStudentId) : existing[0].showStudentId,
          headline: headline !== undefined ? String(headline).slice(0, 140) : existing[0].headline,
          updatedAt: new Date(),
        })
        .where(eq(portfolioSettings.userId, req.user!.id))
        .returning();

      res.json({ settings: updated });
    } catch (error) {
      console.error('Update portfolio error:', error);
      res.status(500).json({ error: 'Failed to update portfolio settings.' });
    }
  });

  // Public Student Portfolio (never exposes private PII without consent)
  app.get('/api/portfolio/:slug', async (req, res) => {
    try {
      const slug = String(req.params.slug).trim().toLowerCase();
      const settingsRows = await db
        .select()
        .from(portfolioSettings)
        .where(eq(portfolioSettings.slug, slug))
        .limit(1);

      if (settingsRows.length === 0) {
        return res.status(404).json({ error: 'Portfolio not found.' });
      }
      const settings = settingsRows[0];
      if (!settings.isPublic) {
        return res.status(403).json({ error: 'This student portfolio is currently set to private.' });
      }

      const [userRows, profileRows, credRows] = await Promise.all([
        db.select().from(users).where(eq(users.id, settings.userId)).limit(1),
        db.select().from(studentProfiles).where(eq(studentProfiles.userId, settings.userId)).limit(1),
        db
          .select()
          .from(credentials)
          .where(eq(credentials.studentUserId, settings.userId))
          .orderBy(desc(credentials.createdAt)),
      ]);

      const owner = userRows[0];
      const profile = profileRows[0];
      const publicCreds = credRows
        .filter((c) => c.inPortfolio && !c.revoked)
        .map((c) => ({
          credentialCode: c.credentialCode,
          title: c.title,
          category: c.category,
          issuerName: c.issuerName,
          source: c.source,
          issueDate: c.issueDate,
          verificationStatus: c.verificationStatus,
          qrUrl: c.qrUrl,
          certificateHash: c.certificateHash,
          isDemo: c.isDemo,
        }));

      res.json({
        portfolio: {
          slug: settings.slug,
          headline: settings.headline,
          studentName: owner?.fullName || 'Student',
          institutionName: profile?.institutionName || owner?.organizationName || null,
          graduationYear: profile?.graduationYear || null,
          bio: profile?.bio || null,
          skills: profile?.skills || [],
          email: settings.showEmail ? owner?.email : null,
          studentCode: settings.showStudentId ? profile?.studentCode : null,
          isDemo: owner?.isDemo ?? false,
        },
        credentials: publicCreds,
      });
    } catch (error) {
      console.error('Public portfolio error:', error);
      res.status(500).json({ error: 'Failed to load public portfolio.' });
    }
  });

  // ==========================================
  // 4. CREDENTIAL MANAGEMENT, ISSUANCE & QR
  // ==========================================

  app.post(
    '/api/credentials',
    requireAuth,
    requireRole('institution_admin', 'authorized_issuer', 'platform_admin'),
    upload.single('file'),
    async (req: AuthRequest, res) => {
      try {
        const user = req.user!;
        const {
          studentName,
          studentEmail,
          studentCode,
          title,
          category,
          courseOrProgram,
          internshipCompany,
          internshipRole,
          projectTitle,
          researchTitle,
          startDate,
          completionDate,
          issueDate,
          expiryDate,
          description,
          source,
        } = req.body;

        if (!studentName || !title || !category) {
          return res.status(400).json({ error: 'Student name, credential title, and category are required.' });
        }

        // Lookup issuer record for this user (or first approved issuer if platform_admin)
        let issuerRows = await db.select().from(issuers).where(eq(issuers.userId, user.id)).limit(1);
        if (issuerRows.length === 0 && user.role === 'platform_admin') {
          issuerRows = await db
            .select()
            .from(issuers)
            .where(eq(issuers.authorizationStatus, 'approved'))
            .limit(1);
        }

        if (issuerRows.length === 0) {
          return res.status(403).json({ error: 'No issuer profile is linked to this account.' });
        }

        const issuer = issuerRows[0];
        if (issuer.authorizationStatus !== 'approved') {
          return res.status(403).json({
            error:
              'Unverified organizations cannot issue officially verified credentials. Your issuer authorization status is: ' +
              issuer.authorizationStatus,
          });
        }

        const credentialCode = await generateUniqueCredentialCode();
        const baseUrl = getPublicAppUrl(req.get('host'), req.protocol);
        const qrUrl = `${baseUrl}/verify/${credentialCode}`;
        const finalIssueDate = issueDate || new Date().toISOString().slice(0, 10);

        // Link to existing student user if email provided
        let studentUserId: number | null = null;
        if (studentEmail) {
          const st = await db
            .select()
            .from(users)
            .where(eq(users.email, String(studentEmail).trim().toLowerCase()))
            .limit(1);
          if (st.length > 0) studentUserId = st[0].id;
        }

        // Use uploaded file buffer or generate official verifiable PDF with embedded QR
        let fileBuffer: Buffer;
        let fileName = `${credentialCode}.pdf`;
        let mimeType = 'application/pdf';

        if (req.file) {
          fileBuffer = req.file.buffer;
          fileName = req.file.originalname;
          mimeType = req.file.mimetype;
        } else {
          fileBuffer = await generateCertificatePdf({
            credentialCode,
            studentName: String(studentName).trim(),
            studentCode: studentCode || null,
            title: String(title).trim(),
            category: String(category),
            issuerName: issuer.issuerName,
            courseOrProgram,
            internshipCompany,
            internshipRole,
            issueDate: finalIssueDate,
            description,
            qrUrl,
            isDemo: user.isDemo,
          });
        }

        if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
        const safePath = path.join(UPLOAD_DIR, `${credentialCode}-${Date.now()}.pdf`);
        fs.writeFileSync(safePath, fileBuffer);

        const certificateHash = sha256Buffer(fileBuffer);
        const signature = signCredentialRecord(
          {
            credentialCode,
            studentName: String(studentName).trim(),
            title: String(title).trim(),
            issuerCode: issuer.issuerCode,
            issueDate: finalIssueDate,
            certificateHash,
          },
          issuer.privateKeyPem
        );

        const tx = await recordBlockchainAction({
          actionType: 'ISSUE_CREDENTIAL',
          credentialCode,
          credentialHash: certificateHash,
          issuerWallet: issuer.walletAddress,
        });

        const derivedSource =
          source || (issuer.issuerType === 'Company' ? 'Company Issued' : 'Institution Issued');

        const [created] = await db
          .insert(credentials)
          .values({
            credentialCode,
            studentUserId,
            studentName: String(studentName).trim(),
            studentCode: studentCode || null,
            issuerId: issuer.id,
            institutionId: issuer.institutionId,
            issuerName: issuer.issuerName,
            title: String(title).trim(),
            category: String(category),
            source: derivedSource,
            courseOrProgram: courseOrProgram || null,
            internshipCompany: internshipCompany || null,
            internshipRole: internshipRole || null,
            projectTitle: projectTitle || null,
            researchTitle: researchTitle || null,
            description: description || null,
            startDate: startDate || null,
            completionDate: completionDate || null,
            issueDate: finalIssueDate,
            expiryDate: expiryDate || null,
            certificateHash,
            signature,
            verificationStatus: 'Blockchain Verified',
            blockchainTxHash: tx.txHash,
            qrUrl,
            revoked: false,
            inPortfolio: true,
            isDemo: user.isDemo,
          })
          .returning();

        const pdfMeta = await extractPdfMetadata(fileBuffer, mimeType);
        await db.insert(credentialFiles).values({
          credentialId: created.id,
          fileName,
          mimeType,
          fileSize: fileBuffer.length,
          sha256Hash: certificateHash,
          storagePath: safePath,
          pdfMetadata: pdfMeta as unknown as Record<string, unknown>,
        });

        await db.insert(qrCodes).values({
          credentialId: created.id,
          credentialCode,
          qrUrl,
          payload: JSON.stringify({ credentialCode, url: qrUrl, issuer: issuer.issuerCode }),
        });

        await db.insert(auditLogs).values({
          actorUserId: user.id,
          actorEmail: user.email,
          action: 'CREDENTIAL_ISSUED',
          targetType: 'credential',
          targetId: credentialCode,
          details: `Issued "${created.title}" to ${created.studentName} with TX ${tx.txHash.slice(0, 14)}...`,
        });

        if (studentUserId) {
          await db.insert(notifications).values({
            userId: studentUserId,
            targetRole: 'student',
            type: 'credential_issued',
            title: `New Credential Issued: ${created.title}`,
            message: `${issuer.issuerName} issued ${credentialCode} with cryptographic & blockchain verification.`,
            credentialCode,
          });
        }

        broadcastRealtimeEvent('credential:issued', {
          credentialCode,
          title: created.title,
          issuerName: issuer.issuerName,
          txHash: tx.txHash,
        });

        res.status(201).json({ credential: created, blockchainTx: tx });
      } catch (error) {
        console.error('Issue credential error:', error);
        res.status(500).json({ error: 'Failed to issue credential.' });
      }
    }
  );

  // Bulk CSV issuance
  app.post(
    '/api/credentials/bulk',
    requireAuth,
    requireRole('institution_admin', 'authorized_issuer', 'platform_admin'),
    async (req: AuthRequest, res) => {
      try {
        const user = req.user!;
        const { rows } = req.body as {
          rows: Array<{
            studentName: string;
            studentEmail?: string;
            studentCode?: string;
            title: string;
            category: string;
            issueDate?: string;
          }>;
        };

        if (!Array.isArray(rows) || rows.length === 0) {
          return res.status(400).json({ error: 'Provide at least one credential row.' });
        }
        if (rows.length > 25) {
          return res.status(400).json({ error: 'Bulk issuance batch is limited to 25 rows per request.' });
        }

        let issuerRows = await db.select().from(issuers).where(eq(issuers.userId, user.id)).limit(1);
        if (issuerRows.length === 0 && user.role === 'platform_admin') {
          issuerRows = await db.select().from(issuers).where(eq(issuers.authorizationStatus, 'approved')).limit(1);
        }
        if (issuerRows.length === 0 || issuerRows[0].authorizationStatus !== 'approved') {
          return res.status(403).json({ error: 'Only authorized issuers can bulk-issue credentials.' });
        }

        const issuer = issuerRows[0];
        const baseUrl = getPublicAppUrl(req.get('host'), req.protocol);
        const createdList = [];

        for (const row of rows) {
          if (!row.studentName || !row.title) continue;
          const credentialCode = await generateUniqueCredentialCode();
          const qrUrl = `${baseUrl}/verify/${credentialCode}`;
          const issueDate = row.issueDate || new Date().toISOString().slice(0, 10);

          const pdfBuffer = await generateCertificatePdf({
            credentialCode,
            studentName: row.studentName.trim(),
            studentCode: row.studentCode || null,
            title: row.title.trim(),
            category: row.category || 'Course',
            issuerName: issuer.issuerName,
            issueDate,
            qrUrl,
            isDemo: user.isDemo,
          });

          if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
          const safePath = path.join(UPLOAD_DIR, `${credentialCode}-${Date.now()}.pdf`);
          fs.writeFileSync(safePath, pdfBuffer);

          const certificateHash = sha256Buffer(pdfBuffer);
          const signature = signCredentialRecord(
            {
              credentialCode,
              studentName: row.studentName.trim(),
              title: row.title.trim(),
              issuerCode: issuer.issuerCode,
              issueDate,
              certificateHash,
            },
            issuer.privateKeyPem
          );
          const tx = await recordBlockchainAction({
            actionType: 'ISSUE_CREDENTIAL',
            credentialCode,
            credentialHash: certificateHash,
            issuerWallet: issuer.walletAddress,
          });

          let studentUserId: number | null = null;
          if (row.studentEmail) {
            const st = await db
              .select()
              .from(users)
              .where(eq(users.email, row.studentEmail.trim().toLowerCase()))
              .limit(1);
            if (st.length > 0) studentUserId = st[0].id;
          }

          const [created] = await db
            .insert(credentials)
            .values({
              credentialCode,
              studentUserId,
              studentName: row.studentName.trim(),
              studentCode: row.studentCode || null,
              issuerId: issuer.id,
              institutionId: issuer.institutionId,
              issuerName: issuer.issuerName,
              title: row.title.trim(),
              category: row.category || 'Course',
              source: issuer.issuerType === 'Company' ? 'Company Issued' : 'Institution Issued',
              issueDate,
              certificateHash,
              signature,
              verificationStatus: 'Blockchain Verified',
              blockchainTxHash: tx.txHash,
              qrUrl,
              revoked: false,
              inPortfolio: true,
              isDemo: user.isDemo,
            })
            .returning();

          await db.insert(credentialFiles).values({
            credentialId: created.id,
            fileName: `${credentialCode}.pdf`,
            mimeType: 'application/pdf',
            fileSize: pdfBuffer.length,
            sha256Hash: certificateHash,
            storagePath: safePath,
          });

          createdList.push(created);
        }

        res.status(201).json({ issuedCount: createdList.length, credentials: createdList });
      } catch (error) {
        console.error('Bulk issuance error:', error);
        res.status(500).json({ error: 'Bulk issuance failed.' });
      }
    }
  );

  // Student uploads existing internship/external certificate (NEVER auto-verified!)
  app.post('/api/credentials/upload', requireAuth, upload.single('file'), async (req: AuthRequest, res) => {
    try {
      const user = req.user!;
      if (!req.file) {
        return res.status(400).json({ error: 'Please attach the certificate PDF or image file.' });
      }
      const { title, category, issuerName, internshipCompany, internshipRole, issueDate, description } = req.body;
      if (!title || !issuerName) {
        return res.status(400).json({ error: 'Certificate title and issuer/company name are required.' });
      }

      const credentialCode = await generateUniqueCredentialCode();
      const baseUrl = getPublicAppUrl(req.get('host'), req.protocol);
      const qrUrl = `${baseUrl}/verify/${credentialCode}`;
      const shaHash = sha256Buffer(req.file.buffer);
      const pdfMeta = await extractPdfMetadata(req.file.buffer, req.file.mimetype);

      // Check if issuer exists & is approved
      const matchedIssuers = await db
        .select()
        .from(issuers)
        .where(eq(issuers.issuerName, String(issuerName).trim()))
        .limit(1);

      const matchedIssuer = matchedIssuers[0] || null;
      const statusLabel = matchedIssuer ? 'Issuer Confirmation Pending' : 'Uploaded — Not Verified';

      if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      const safePath = path.join(UPLOAD_DIR, `${credentialCode}-upload-${Date.now()}.bin`);
      fs.writeFileSync(safePath, req.file.buffer);

      const [created] = await db
        .insert(credentials)
        .values({
          credentialCode,
          studentUserId: user.id,
          studentName: user.fullName,
          issuerId: matchedIssuer ? matchedIssuer.id : null,
          institutionId: matchedIssuer ? matchedIssuer.institutionId : null,
          issuerName: String(issuerName).trim(),
          title: String(title).trim(),
          category: category || 'Internship',
          source: 'Student Uploaded',
          internshipCompany: internshipCompany || String(issuerName).trim(),
          internshipRole: internshipRole || null,
          description: description || null,
          issueDate: issueDate || new Date().toISOString().slice(0, 10),
          certificateHash: shaHash,
          signature: null,
          verificationStatus: statusLabel,
          blockchainTxHash: null,
          qrUrl,
          revoked: false,
          inPortfolio: false, // Held from verified portfolio until issuer confirms!
          isDemo: user.isDemo,
        })
        .returning();

      await db.insert(credentialFiles).values({
        credentialId: created.id,
        fileName: req.file.originalname,
        mimeType: req.file.mimetype,
        fileSize: req.file.buffer.length,
        sha256Hash: shaHash,
        storagePath: safePath,
        pdfMetadata: pdfMeta as unknown as Record<string, unknown>,
      });

      const riskReport = await analyzeDocumentMetadata(pdfMeta, {
        fileName: req.file.originalname,
      });

      await db.insert(aiRiskReports).values({
        credentialId: created.id,
        credentialCode,
        fileName: req.file.originalname,
        riskScore: riskReport.riskScore,
        riskCategory: riskReport.riskCategory,
        explanation: riskReport.explanation,
        flaggedIndicators: riskReport.flaggedIndicators,
        recommendation: riskReport.recommendation,
        engineUsed: riskReport.engineUsed,
        metadataSnapshot: pdfMeta as unknown as Record<string, unknown>,
      });

      if (matchedIssuer && matchedIssuer.userId) {
        await db.insert(notifications).values({
          userId: matchedIssuer.userId,
          targetRole: 'authorized_issuer',
          type: 'confirmation_request',
          title: `Issuer Confirmation Request: ${credentialCode}`,
          message: `${user.fullName} uploaded "${created.title}" requesting official issuer confirmation.`,
          credentialCode,
        });
      }

      res.status(201).json({
        credential: created,
        aiRiskReport: riskReport,
        message:
          'Certificate uploaded with SHA-256 fingerprint. Status remains unverified until confirmed by an authorized issuer.',
      });
    } catch (error) {
      console.error('Upload credential error:', error);
      res.status(500).json({ error: 'Failed to upload certificate.' });
    }
  });

  app.get('/api/credentials/:id', async (req, res) => {
    try {
      const param = String(req.params.id).trim();
      const rows = /^\d+$/.test(param)
        ? await db.select().from(credentials).where(eq(credentials.id, Number(param))).limit(1)
        : await db.select().from(credentials).where(eq(credentials.credentialCode, param.toUpperCase())).limit(1);

      if (rows.length === 0) {
        return res.status(404).json({ error: 'Credential not found.' });
      }
      const cred = rows[0];
      const logs = await db
        .select()
        .from(verificationLogs)
        .where(eq(verificationLogs.credentialCode, cred.credentialCode))
        .orderBy(desc(verificationLogs.createdAt))
        .limit(15);

      res.json({ credential: cred, history: logs });
    } catch (error) {
      console.error('Get credential error:', error);
      res.status(500).json({ error: 'Failed to retrieve credential.' });
    }
  });

  app.get('/api/credentials/:id/pdf', async (req, res) => {
    try {
      const param = String(req.params.id).trim();
      const tampered = req.query.tampered === 'true';
      const rows = /^\d+$/.test(param)
        ? await db.select().from(credentials).where(eq(credentials.id, Number(param))).limit(1)
        : await db.select().from(credentials).where(eq(credentials.credentialCode, param.toUpperCase())).limit(1);

      if (rows.length === 0) {
        return res.status(404).json({ error: 'Credential not found.' });
      }
      const cred = rows[0];

      if (tampered) {
        const tamperedPdf = await generateCertificatePdf({
          credentialCode: cred.credentialCode,
          studentName: cred.studentName,
          studentCode: cred.studentCode,
          title: cred.title,
          category: cred.category,
          issuerName: cred.issuerName,
          courseOrProgram: cred.courseOrProgram,
          internshipCompany: cred.internshipCompany,
          internshipRole: cred.internshipRole,
          issueDate: cred.issueDate,
          description: cred.description,
          qrUrl: cred.qrUrl,
          isDemo: cred.isDemo,
          tamperedText: 'MODIFIED COPY — UNVERIFIED EDIT',
        });
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${cred.credentialCode}-TAMPERED.pdf"`);
        return res.send(tamperedPdf);
      }

      const fileData = await getCredentialFileBuffer(cred.id);
      if (fileData) {
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${fileData.fileName}"`);
        return res.send(fileData.buffer);
      }

      const generated = await generateCertificatePdf({
        credentialCode: cred.credentialCode,
        studentName: cred.studentName,
        studentCode: cred.studentCode,
        title: cred.title,
        category: cred.category,
        issuerName: cred.issuerName,
        issueDate: cred.issueDate,
        qrUrl: cred.qrUrl,
        isDemo: cred.isDemo,
      });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${cred.credentialCode}.pdf"`);
      return res.send(generated);
    } catch (error) {
      console.error('PDF download error:', error);
      res.status(500).json({ error: 'Failed to generate certificate PDF.' });
    }
  });

  app.get('/api/credentials/:id/qr', async (req, res) => {
    try {
      const param = String(req.params.id).trim();
      const baseUrl = getPublicAppUrl(req.get('host'), req.protocol);
      const targetUrl = param.startsWith('portfolio:')
        ? `${baseUrl}/portfolio/${param.replace('portfolio:', '')}`
        : `${baseUrl}/verify/${param.toUpperCase()}`;

      const [pngDataUrl, svg] = await Promise.all([
        generateQrDataUrl(targetUrl),
        generateQrSvg(targetUrl),
      ]);
      res.json({ url: targetUrl, pngDataUrl, svg });
    } catch (error) {
      console.error('QR generation error:', error);
      res.status(500).json({ error: 'Failed to generate QR code.' });
    }
  });

  app.post(
    '/api/credentials/:id/issue',
    requireAuth,
    requireRole('institution_admin', 'authorized_issuer', 'platform_admin'),
    async (req: AuthRequest, res) => {
      try {
        const param = String(req.params.id).trim();
        const rows = /^\d+$/.test(param)
          ? await db.select().from(credentials).where(eq(credentials.id, Number(param))).limit(1)
          : await db.select().from(credentials).where(eq(credentials.credentialCode, param.toUpperCase())).limit(1);

        if (rows.length === 0) return res.status(404).json({ error: 'Credential not found.' });
        const cred = rows[0];

        let issuerRows = await db.select().from(issuers).where(eq(issuers.userId, req.user!.id)).limit(1);
        if (issuerRows.length === 0 && req.user!.role === 'platform_admin') {
          issuerRows = await db.select().from(issuers).where(eq(issuers.authorizationStatus, 'approved')).limit(1);
        }
        const issuer = issuerRows[0];
        if (!issuer || issuer.authorizationStatus !== 'approved') {
          return res.status(403).json({ error: 'Authorized issuer required to confirm and sign credentials.' });
        }
        if (req.user!.role !== 'platform_admin' && cred.issuerId && cred.issuerId !== issuer.id) {
          return res.status(403).json({ error: 'You can only confirm credentials requested from your organization.' });
        }

        const signature = signCredentialRecord(
          {
            credentialCode: cred.credentialCode,
            studentName: cred.studentName,
            title: cred.title,
            issuerCode: issuer.issuerCode,
            issueDate: cred.issueDate,
            certificateHash: cred.certificateHash,
          },
          issuer.privateKeyPem
        );

        const tx = await recordBlockchainAction({
          actionType: 'ISSUE_CREDENTIAL',
          credentialCode: cred.credentialCode,
          credentialHash: cred.certificateHash,
          issuerWallet: issuer.walletAddress,
        });

        const [updated] = await db
          .update(credentials)
          .set({
            issuerId: issuer.id,
            institutionId: issuer.institutionId,
            issuerName: issuer.issuerName,
            signature,
            blockchainTxHash: tx.txHash,
            verificationStatus: 'Blockchain Verified',
            inPortfolio: true,
            updatedAt: new Date(),
          })
          .where(eq(credentials.id, cred.id))
          .returning();

        if (cred.studentUserId) {
          await db.insert(notifications).values({
            userId: cred.studentUserId,
            targetRole: 'student',
            type: 'credential_issued',
            title: `Issuer Confirmed: ${cred.credentialCode}`,
            message: `${issuer.issuerName} digitally signed and anchored "${cred.title}" on-chain.`,
            credentialCode: cred.credentialCode,
          });
        }

        broadcastRealtimeEvent('credential:issued', { credentialCode: cred.credentialCode, txHash: tx.txHash });
        res.json({ credential: updated, blockchainTx: tx });
      } catch (error) {
        console.error('Issue confirmation error:', error);
        res.status(500).json({ error: 'Failed to confirm and issue credential.' });
      }
    }
  );

  app.post(
    '/api/credentials/:id/revoke',
    requireAuth,
    requireRole('institution_admin', 'authorized_issuer', 'platform_admin'),
    async (req: AuthRequest, res) => {
      try {
        const param = String(req.params.id).trim();
        const reason = String(req.body.reason || 'Revoked by authorized issuer').trim();

        const rows = /^\d+$/.test(param)
          ? await db.select().from(credentials).where(eq(credentials.id, Number(param))).limit(1)
          : await db.select().from(credentials).where(eq(credentials.credentialCode, param.toUpperCase())).limit(1);

        if (rows.length === 0) return res.status(404).json({ error: 'Credential not found.' });
        const cred = rows[0];
        if (cred.revoked) return res.status(400).json({ error: 'Credential is already revoked.' });

        if (req.user!.role !== 'platform_admin') {
          const callerIssuers = await db.select().from(issuers).where(eq(issuers.userId, req.user!.id)).limit(1);
          if (callerIssuers.length === 0 || (cred.issuerId && callerIssuers[0].id !== cred.issuerId)) {
            return res.status(403).json({ error: 'You can only revoke credentials issued by your organization.' });
          }
        }

        const issuerRows = cred.issuerId
          ? await db.select().from(issuers).where(eq(issuers.id, cred.issuerId)).limit(1)
          : [];
        const issuerWallet =
          issuerRows[0]?.walletAddress || generateIssuerWalletAddress(cred.issuerName || 'ADMIN');

        const tx = await recordBlockchainAction({
          actionType: 'REVOKE_CREDENTIAL',
          credentialCode: cred.credentialCode,
          credentialHash: cred.certificateHash,
          issuerWallet,
        });

        const [updated] = await db
          .update(credentials)
          .set({
            revoked: true,
            verificationStatus: 'Revoked',
            updatedAt: new Date(),
          })
          .where(eq(credentials.id, cred.id))
          .returning();

        await db.insert(revokedCredentials).values({
          credentialId: cred.id,
          credentialCode: cred.credentialCode,
          revokedByUserId: req.user!.id,
          reason,
          revocationTxHash: tx.txHash,
        });

        await db.insert(auditLogs).values({
          actorUserId: req.user!.id,
          actorEmail: req.user!.email,
          action: 'CREDENTIAL_REVOKED',
          targetType: 'credential',
          targetId: cred.credentialCode,
          details: reason,
        });

        if (cred.studentUserId) {
          await db.insert(notifications).values({
            userId: cred.studentUserId,
            targetRole: 'student',
            type: 'credential_revoked',
            title: `Credential Revoked: ${cred.credentialCode}`,
            message: `"${cred.title}" was revoked. Reason: ${reason}`,
            credentialCode: cred.credentialCode,
          });
        }

        broadcastRealtimeEvent('credential:revoked', {
          credentialCode: cred.credentialCode,
          reason,
          txHash: tx.txHash,
        });

        res.json({ credential: updated, revocationTx: tx });
      } catch (error) {
        console.error('Revoke credential error:', error);
        res.status(500).json({ error: 'Failed to revoke credential.' });
      }
    }
  );

  app.post(
    '/api/credentials/:id/reissue',
    requireAuth,
    requireRole('institution_admin', 'authorized_issuer', 'platform_admin'),
    async (req: AuthRequest, res) => {
      try {
        const param = String(req.params.id).trim();
        const { title, studentName, issueDate, description, reason } = req.body || {};

        const rows = /^\d+$/.test(param)
          ? await db.select().from(credentials).where(eq(credentials.id, Number(param))).limit(1)
          : await db.select().from(credentials).where(eq(credentials.credentialCode, param.toUpperCase())).limit(1);

        if (rows.length === 0) return res.status(404).json({ error: 'Original credential not found.' });
        const orig = rows[0];

        let issuerRows = await db.select().from(issuers).where(eq(issuers.userId, req.user!.id)).limit(1);
        if (issuerRows.length === 0 && req.user!.role === 'platform_admin') {
          issuerRows = orig.issuerId
            ? await db.select().from(issuers).where(eq(issuers.id, orig.issuerId)).limit(1)
            : await db.select().from(issuers).where(eq(issuers.authorizationStatus, 'approved')).limit(1);
        }
        const issuer = issuerRows[0];
        if (!issuer || issuer.authorizationStatus !== 'approved') {
          return res.status(403).json({ error: 'Approved issuer profile required to reissue credentials.' });
        }
        if (req.user!.role !== 'platform_admin' && orig.issuerId && orig.issuerId !== issuer.id) {
          return res.status(403).json({ error: 'You can only reissue credentials belonging to your organization.' });
        }

        // Revoke original if still active
        if (!orig.revoked) {
          const revokeTx = await recordBlockchainAction({
            actionType: 'REVOKE_CREDENTIAL',
            credentialCode: orig.credentialCode,
            credentialHash: orig.certificateHash,
            issuerWallet: issuer.walletAddress,
          });
          await db
            .update(credentials)
            .set({ revoked: true, verificationStatus: 'Revoked', updatedAt: new Date() })
            .where(eq(credentials.id, orig.id));
          await db.insert(revokedCredentials).values({
            credentialId: orig.id,
            credentialCode: orig.credentialCode,
            revokedByUserId: req.user!.id,
            reason: String(reason || `Superseded by corrected credential reissue`),
            revocationTxHash: revokeTx.txHash,
          });
        }

        const newCode = await generateUniqueCredentialCode();
        const baseUrl = getPublicAppUrl(req.get('host'), req.protocol);
        const qrUrl = `${baseUrl}/verify/${newCode}`;
        const finalTitle = String(title || orig.title).trim();
        const finalStudentName = String(studentName || orig.studentName).trim();
        const finalIssueDate = String(issueDate || new Date().toISOString().slice(0, 10));
        const finalDescription = description !== undefined ? String(description) : orig.description;

        const pdfBuffer = await generateCertificatePdf({
          credentialCode: newCode,
          studentName: finalStudentName,
          studentCode: orig.studentCode,
          title: finalTitle,
          category: orig.category,
          issuerName: issuer.issuerName,
          courseOrProgram: orig.courseOrProgram,
          internshipCompany: orig.internshipCompany,
          internshipRole: orig.internshipRole,
          issueDate: finalIssueDate,
          description: finalDescription,
          qrUrl,
          isDemo: req.user!.isDemo,
        });

        if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
        const safePath = path.join(UPLOAD_DIR, `${newCode}-${Date.now()}.pdf`);
        fs.writeFileSync(safePath, pdfBuffer);

        const certificateHash = sha256Buffer(pdfBuffer);
        const signature = signCredentialRecord(
          {
            credentialCode: newCode,
            studentName: finalStudentName,
            title: finalTitle,
            issuerCode: issuer.issuerCode,
            issueDate: finalIssueDate,
            certificateHash,
          },
          issuer.privateKeyPem
        );
        const tx = await recordBlockchainAction({
          actionType: 'ISSUE_CREDENTIAL',
          credentialCode: newCode,
          credentialHash: certificateHash,
          issuerWallet: issuer.walletAddress,
        });

        const [reissued] = await db
          .insert(credentials)
          .values({
            credentialCode: newCode,
            studentUserId: orig.studentUserId,
            studentName: finalStudentName,
            studentCode: orig.studentCode,
            issuerId: issuer.id,
            institutionId: issuer.institutionId,
            issuerName: issuer.issuerName,
            title: finalTitle,
            category: orig.category,
            source: orig.source,
            courseOrProgram: orig.courseOrProgram,
            internshipCompany: orig.internshipCompany,
            internshipRole: orig.internshipRole,
            projectTitle: orig.projectTitle,
            researchTitle: orig.researchTitle,
            description: finalDescription,
            startDate: orig.startDate,
            completionDate: orig.completionDate,
            issueDate: finalIssueDate,
            expiryDate: orig.expiryDate,
            certificateHash,
            signature,
            verificationStatus: 'Blockchain Verified',
            blockchainTxHash: tx.txHash,
            qrUrl,
            revoked: false,
            inPortfolio: true,
            isDemo: req.user!.isDemo,
          })
          .returning();

        const pdfMeta = await extractPdfMetadata(pdfBuffer, 'application/pdf');
        await db.insert(credentialFiles).values({
          credentialId: reissued.id,
          fileName: `${newCode}.pdf`,
          mimeType: 'application/pdf',
          fileSize: pdfBuffer.length,
          sha256Hash: certificateHash,
          storagePath: safePath,
          pdfMetadata: pdfMeta as unknown as Record<string, unknown>,
        });

        await db.insert(auditLogs).values({
          actorUserId: req.user!.id,
          actorEmail: req.user!.email,
          action: 'CREDENTIAL_REISSUED',
          targetType: 'credential',
          targetId: newCode,
          details: `Reissued ${orig.credentialCode} as ${newCode}`,
        });

        if (orig.studentUserId) {
          await db.insert(notifications).values({
            userId: orig.studentUserId,
            targetRole: 'student',
            type: 'credential_issued',
            title: `Corrected Credential Reissued: ${newCode}`,
            message: `${issuer.issuerName} reissued "${finalTitle}" (superseding ${orig.credentialCode}).`,
            credentialCode: newCode,
          });
        }

        broadcastRealtimeEvent('credential:issued', {
          credentialCode: newCode,
          supersededCode: orig.credentialCode,
          txHash: tx.txHash,
        });

        res.status(201).json({ credential: reissued, supersededCode: orig.credentialCode, blockchainTx: tx });
      } catch (error) {
        console.error('Reissue credential error:', error);
        res.status(500).json({ error: 'Failed to reissue credential.' });
      }
    }
  );

  app.post('/api/credentials/:id/toggle-portfolio', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isFinite(id) || id <= 0) return res.status(400).json({ error: 'Invalid credential ID.' });
      const rows = await db.select().from(credentials).where(eq(credentials.id, id)).limit(1);
      if (rows.length === 0) return res.status(404).json({ error: 'Credential not found.' });
      const cred = rows[0];
      if (cred.studentUserId !== req.user!.id && req.user!.role !== 'platform_admin') {
        return res.status(403).json({ error: 'You can only update your own credentials.' });
      }
      const [updated] = await db
        .update(credentials)
        .set({ inPortfolio: !cred.inPortfolio, updatedAt: new Date() })
        .where(eq(credentials.id, id))
        .returning();
      res.json({ credential: updated });
    } catch (error) {
      console.error('Toggle portfolio error:', error);
      res.status(500).json({ error: 'Failed to update portfolio visibility.' });
    }
  });

  // ==========================================
  // 5. ISSUER DASHBOARD
  // ==========================================

  app.get(
    '/api/issuer/dashboard',
    requireAuth,
    requireRole('institution_admin', 'authorized_issuer', 'platform_admin'),
    async (req: AuthRequest, res) => {
      try {
        const user = req.user!;
        const issuerRows = await db.select().from(issuers).where(eq(issuers.userId, user.id)).limit(1);
        const myIssuer = issuerRows[0] || null;

        const allCreds =
          user.role === 'platform_admin' || !myIssuer
            ? await db.select().from(credentials).orderBy(desc(credentials.createdAt))
            : await db
                .select()
                .from(credentials)
                .where(
                  or(
                    eq(credentials.issuerId, myIssuer.id),
                    eq(credentials.verificationStatus, 'Issuer Confirmation Pending')
                  )
                )
                .orderBy(desc(credentials.createdAt));

        const verifications = await db
          .select()
          .from(credentialVerifications)
          .orderBy(desc(credentialVerifications.verifiedAt))
          .limit(20);

        const txs = await getRecentBlockchainTransactions(15);

        res.json({
          issuer: myIssuer
            ? {
                id: myIssuer.id,
                issuerCode: myIssuer.issuerCode,
                issuerName: myIssuer.issuerName,
                authorizationStatus: myIssuer.authorizationStatus,
                walletAddress: myIssuer.walletAddress,
                onChainRegistered: myIssuer.onChainRegistered,
              }
            : null,
          blockchain: getBlockchainStatus(),
          stats: {
            totalIssued: allCreds.length,
            active: allCreds.filter((c) => !c.revoked && c.verificationStatus === 'Blockchain Verified').length,
            revoked: allCreds.filter((c) => c.revoked).length,
            pendingApprovals: allCreds.filter(
              (c) =>
                c.verificationStatus === 'Issuer Confirmation Pending' ||
                c.verificationStatus === 'Uploaded — Not Verified'
            ).length,
            totalVerifications: verifications.length,
          },
          credentials: allCreds,
          recentVerifications: verifications,
          recentTransactions: txs,
        });
      } catch (error) {
        console.error('Issuer dashboard error:', error);
        res.status(500).json({ error: 'Failed to load issuer dashboard.' });
      }
    }
  );

  app.get(
    '/api/issuer/credentials',
    requireAuth,
    requireRole('institution_admin', 'authorized_issuer', 'platform_admin'),
    async (req: AuthRequest, res) => {
      try {
        const list = await db.select().from(credentials).orderBy(desc(credentials.createdAt));
        res.json({ credentials: list });
      } catch (error) {
        console.error('Issuer credentials error:', error);
        res.status(500).json({ error: 'Failed to fetch issuer credentials.' });
      }
    }
  );

  app.post(
    '/api/issuer/approve',
    requireAuth,
    requireRole('institution_admin', 'authorized_issuer', 'platform_admin'),
    async (req: AuthRequest, res) => {
      try {
        const { credentialCode, approve } = req.body;
        if (!credentialCode) return res.status(400).json({ error: 'credentialCode is required.' });
        const rows = await db
          .select()
          .from(credentials)
          .where(eq(credentials.credentialCode, String(credentialCode).toUpperCase()))
          .limit(1);
        if (rows.length === 0) return res.status(404).json({ error: 'Credential not found.' });
        const cred = rows[0];

        if (!approve) {
          const [rejected] = await db
            .update(credentials)
            .set({ verificationStatus: 'Rejected', updatedAt: new Date() })
            .where(eq(credentials.id, cred.id))
            .returning();
          return res.json({ credential: rejected });
        }

        let issuerRows = await db.select().from(issuers).where(eq(issuers.userId, req.user!.id)).limit(1);
        if (issuerRows.length === 0 && req.user!.role === 'platform_admin') {
          issuerRows = await db.select().from(issuers).where(eq(issuers.authorizationStatus, 'approved')).limit(1);
        }
        const issuer = issuerRows[0];
        if (!issuer || issuer.authorizationStatus !== 'approved') {
          return res.status(403).json({ error: 'Issuer must be approved before confirming credentials.' });
        }
        if (req.user!.role !== 'platform_admin' && cred.issuerId && cred.issuerId !== issuer.id) {
          return res.status(403).json({ error: 'You can only approve credentials associated with your organization.' });
        }

        const signature = signCredentialRecord(
          {
            credentialCode: cred.credentialCode,
            studentName: cred.studentName,
            title: cred.title,
            issuerCode: issuer.issuerCode,
            issueDate: cred.issueDate,
            certificateHash: cred.certificateHash,
          },
          issuer.privateKeyPem
        );
        const tx = await recordBlockchainAction({
          actionType: 'ISSUE_CREDENTIAL',
          credentialCode: cred.credentialCode,
          credentialHash: cred.certificateHash,
          issuerWallet: issuer.walletAddress,
        });

        const [updated] = await db
          .update(credentials)
          .set({
            issuerId: issuer.id,
            issuerName: issuer.issuerName,
            signature,
            blockchainTxHash: tx.txHash,
            verificationStatus: 'Blockchain Verified',
            inPortfolio: true,
            updatedAt: new Date(),
          })
          .where(eq(credentials.id, cred.id))
          .returning();

        broadcastRealtimeEvent('credential:issued', { credentialCode: cred.credentialCode, txHash: tx.txHash });
        res.json({ credential: updated, blockchainTx: tx });
      } catch (error) {
        console.error('Issuer approve error:', error);
        res.status(500).json({ error: 'Failed to process approval.' });
      }
    }
  );

  // ==========================================
  // 6. RECRUITER / EMPLOYER PORTAL
  // ==========================================

  app.get('/api/recruiter/candidates', requireAuth, async (_req, res) => {
    try {
      const studentUsers = await db.select().from(users).where(eq(users.role, 'student'));
      const allProfiles = await db.select().from(studentProfiles);
      const allPortfolios = await db.select().from(portfolioSettings);
      const allCreds = await db.select().from(credentials);

      const candidates = studentUsers.map((st) => {
        const profile = allProfiles.find((p) => p.userId === st.id);
        const portfolio = allPortfolios.find((p) => p.userId === st.id);
        const creds = allCreds
          .filter((c) => c.studentUserId === st.id)
          .map((c) => ({
            credentialCode: c.credentialCode,
            title: c.title,
            category: c.category,
            issuerName: c.issuerName,
            source: c.source,
            issueDate: c.issueDate,
            verificationStatus: c.verificationStatus,
            revoked: c.revoked,
            qrUrl: c.qrUrl,
          }));
        return {
          id: st.id,
          fullName: st.fullName,
          institutionName: profile?.institutionName || st.organizationName,
          graduationYear: profile?.graduationYear || null,
          careerGoal: profile?.careerGoal || null,
          portfolioSlug: portfolio?.isPublic ? portfolio.slug : null,
          credentials: creds,
        };
      });

      res.json({ candidates });
    } catch (error) {
      console.error('Recruiter candidates error:', error);
      res.status(500).json({ error: 'Failed to load candidate directory.' });
    }
  });

  // ==========================================
  // 7. BLOCKCHAIN, DIGILOCKER & AI ENDPOINTS
  // ==========================================

  app.get('/api/blockchain/status', (_req, res) => {
    res.json(getBlockchainStatus());
  });

  app.get('/api/blockchain/transactions', async (_req, res) => {
    try {
      const transactions = await getRecentBlockchainTransactions(40);
      res.json({ transactions });
    } catch (error) {
      console.error('Blockchain transactions error:', error);
      res.status(500).json({ error: 'Failed to load blockchain transactions.' });
    }
  });

  app.get('/api/integrations/digilocker/status', async (_req, res) => {
    try {
      const status = await digilockerService.getStatus();
      res.json(status);
    } catch (error) {
      console.error('DigiLocker status error:', error);
      res.status(500).json({ error: 'Failed to inspect DigiLocker integration status.' });
    }
  });

  app.post('/api/integrations/digilocker/connect', requireAuth, async (req: AuthRequest, res) => {
    try {
      const result = await digilockerService.initiateConnection(req.user!.email);
      res.json(result);
    } catch (error) {
      console.error('DigiLocker connect error:', error);
      res.status(500).json({ error: 'DigiLocker connection attempt failed.' });
    }
  });

  app.post('/api/integrations/digilocker/callback', async (req, res) => {
    try {
      const result = await digilockerService.handleCallback(req.body?.code);
      res.status(result.success ? 200 : 400).json(result);
    } catch (error) {
      console.error('DigiLocker callback error:', error);
      res.status(500).json({ error: 'DigiLocker callback failed.' });
    }
  });

  app.post('/api/integrations/digilocker/disconnect', requireAuth, async (req: AuthRequest, res) => {
    try {
      const status = await digilockerService.disconnect(req.user!.email);
      res.json(status);
    } catch (error) {
      console.error('DigiLocker disconnect error:', error);
      res.status(500).json({ error: 'Failed to disconnect DigiLocker.' });
    }
  });

  app.post('/api/integrations/digilocker/verify', async (req, res) => {
    try {
      const code = String(req.body?.credentialCode || 'TC-10004');
      const result = await digilockerService.verifySampleRecord(code);
      res.json(result);
    } catch (error) {
      console.error('DigiLocker verify sample error:', error);
      res.status(500).json({ error: 'Failed to run sample schema preview.' });
    }
  });

  app.post('/api/ai/analyze-document', upload.single('file'), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Please upload a PDF or certificate image to analyze.' });
      }
      const meta = await extractPdfMetadata(req.file.buffer, req.file.mimetype);
      const report = await analyzeDocumentMetadata(meta, { fileName: req.file.originalname });
      await db.insert(aiRiskReports).values({
        fileName: req.file.originalname,
        riskScore: report.riskScore,
        riskCategory: report.riskCategory,
        explanation: report.explanation,
        flaggedIndicators: report.flaggedIndicators,
        recommendation: report.recommendation,
        engineUsed: report.engineUsed,
        metadataSnapshot: meta as unknown as Record<string, unknown>,
      });
      res.json({ report, metadata: meta });
    } catch (error) {
      console.error('AI document analysis error:', error);
      res.status(500).json({ error: 'Document metadata analysis failed.' });
    }
  });

  app.post('/api/ai/recommendations', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.user!.id;
      const [profRows, credRows] = await Promise.all([
        db.select().from(studentProfiles).where(eq(studentProfiles.userId, userId)).limit(1),
        db.select().from(credentials).where(eq(credentials.studentUserId, userId)),
      ]);
      const result = await generateStudentRecommendations({
        studentName: req.user!.fullName,
        careerGoal: profRows[0]?.careerGoal || 'Software & AI Engineering',
        credentials: credRows.map((c) => ({
          title: c.title,
          category: c.category,
          verificationStatus: c.verificationStatus,
          inPortfolio: c.inPortfolio,
          expiryDate: c.expiryDate,
        })),
      });
      res.json(result);
    } catch (error) {
      console.error('AI recommendations error:', error);
      res.status(500).json({ error: 'Failed to generate AI recommendations.' });
    }
  });

  app.post('/api/ai/explain-verification', async (req, res) => {
    try {
      const result = await explainVerificationResult(req.body);
      res.json(result);
    } catch (error) {
      console.error('AI explain error:', error);
      res.status(500).json({ error: 'Failed to explain verification result.' });
    }
  });

  app.post('/api/ai/recruiter-summary', requireAuth, async (req, res) => {
    try {
      const { candidateName, credentials: creds } = req.body;
      if (!candidateName || !Array.isArray(creds)) {
        return res.status(400).json({ error: 'candidateName and credentials array are required.' });
      }
      const result = await generateRecruiterSummary({ candidateName, credentials: creds });
      res.json(result);
    } catch (error) {
      console.error('AI recruiter summary error:', error);
      res.status(500).json({ error: 'Failed to generate recruiter summary.' });
    }
  });

  // ==========================================
  // 8. ADMIN PANEL ENDPOINTS
  // ==========================================

  app.get(
    '/api/admin/dashboard',
    requireAuth,
    requireRole('platform_admin'),
    async (_req, res) => {
      try {
        const [allUsers, allInsts, allIssuers, allCreds, allVerifs, allTxs, allRisks, allAudits, dlStatus] =
          await Promise.all([
            db.select().from(users).orderBy(desc(users.createdAt)),
            db.select().from(institutions).orderBy(desc(institutions.createdAt)),
            db.select().from(issuers).orderBy(desc(issuers.createdAt)),
            db.select().from(credentials).orderBy(desc(credentials.createdAt)),
            db.select().from(credentialVerifications).orderBy(desc(credentialVerifications.verifiedAt)).limit(25),
            getRecentBlockchainTransactions(25),
            db.select().from(aiRiskReports).orderBy(desc(aiRiskReports.createdAt)).limit(20),
            db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(30),
            digilockerService.getStatus(),
          ]);

        // Strip sensitive fields before returning
        const safeUsers = allUsers.map((u) => ({
          id: u.id,
          email: u.email,
          fullName: u.fullName,
          role: u.role,
          organizationName: u.organizationName,
          isActive: u.isActive,
          isDemo: u.isDemo,
          createdAt: u.createdAt,
        }));

        const safeIssuers = allIssuers.map((i) => ({
          id: i.id,
          institutionId: i.institutionId,
          issuerCode: i.issuerCode,
          issuerName: i.issuerName,
          issuerEmail: i.issuerEmail,
          issuerType: i.issuerType,
          walletAddress: i.walletAddress,
          authorizationStatus: i.authorizationStatus,
          onChainRegistered: i.onChainRegistered,
          isDemo: i.isDemo,
          createdAt: i.createdAt,
        }));

        res.json({
          stats: {
            totalUsers: safeUsers.length,
            totalInstitutions: allInsts.length,
            totalIssuers: safeIssuers.length,
            totalCredentials: allCreds.length,
            verificationRequests: allVerifs.length,
            pendingIssuerApprovals: safeIssuers.filter((i) => i.authorizationStatus === 'pending').length,
            revokedCredentials: allCreds.filter((c) => c.revoked).length,
            aiRiskAlerts: allRisks.filter((r) => r.riskScore > 30).length,
          },
          blockchain: getBlockchainStatus(),
          digilocker: dlStatus,
          users: safeUsers,
          institutions: allInsts,
          issuers: safeIssuers,
          credentials: allCreds,
          transactions: allTxs,
          riskReports: allRisks,
          auditLogs: allAudits,
        });
      } catch (error) {
        console.error('Admin dashboard error:', error);
        res.status(500).json({ error: 'Failed to load admin dashboard.' });
      }
    }
  );

  app.get('/api/admin/issuers', requireAuth, requireRole('platform_admin'), async (_req, res) => {
    const allIssuers = await db.select().from(issuers).orderBy(desc(issuers.createdAt));
    res.json({
      issuers: allIssuers.map(({ privateKeyPem: _pk, ...safe }) => safe),
    });
  });

  app.post(
    '/api/admin/issuers/:id/approve',
    requireAuth,
    requireRole('platform_admin'),
    async (req: AuthRequest, res) => {
      try {
        const id = Number(req.params.id);
        const rows = await db.select().from(issuers).where(eq(issuers.id, id)).limit(1);
        if (rows.length === 0) return res.status(404).json({ error: 'Issuer not found.' });
        const iss = rows[0];

        const tx = await recordBlockchainAction({
          actionType: 'REGISTER_ISSUER',
          issuerWallet: iss.walletAddress,
          issuerCode: iss.issuerCode,
        });

        const [updated] = await db
          .update(issuers)
          .set({ authorizationStatus: 'approved', onChainRegistered: true })
          .where(eq(issuers.id, id))
          .returning();

        if (iss.institutionId) {
          await db
            .update(institutions)
            .set({ authorizationStatus: 'approved' })
            .where(eq(institutions.id, iss.institutionId));
        }

        await db.insert(issuerAuthorizations).values({
          issuerId: iss.id,
          institutionId: iss.institutionId,
          action: 'approved',
          reviewedByUserId: req.user!.id,
          notes: 'Approved by Platform Administrator',
        });

        await db.insert(auditLogs).values({
          actorUserId: req.user!.id,
          actorEmail: req.user!.email,
          action: 'ISSUER_APPROVED',
          targetType: 'issuer',
          targetId: iss.issuerCode,
          details: `Approved ${iss.issuerName} on-chain (${tx.txHash.slice(0, 12)}...)`,
        });

        if (iss.userId) {
          await db.insert(notifications).values({
            userId: iss.userId,
            targetRole: 'authorized_issuer',
            type: 'issuer_approved',
            title: 'Issuer Authorization Approved',
            message: `${iss.issuerName} is now authorized to sign and anchor credentials on TrustChain AI.`,
          });
        }

        broadcastRealtimeEvent('issuer:updated', { issuerCode: iss.issuerCode, status: 'approved' });
        const { privateKeyPem: _pk, ...safeIssuer } = updated;
        res.json({ issuer: safeIssuer, blockchainTx: tx });
      } catch (error) {
        console.error('Approve issuer error:', error);
        res.status(500).json({ error: 'Failed to approve issuer.' });
      }
    }
  );

  app.post(
    '/api/admin/issuers/:id/suspend',
    requireAuth,
    requireRole('platform_admin'),
    async (req: AuthRequest, res) => {
      try {
        const id = Number(req.params.id);
        const rows = await db.select().from(issuers).where(eq(issuers.id, id)).limit(1);
        if (rows.length === 0) return res.status(404).json({ error: 'Issuer not found.' });
        const iss = rows[0];

        const tx = await recordBlockchainAction({
          actionType: 'SUSPEND_ISSUER',
          issuerWallet: iss.walletAddress,
          issuerCode: iss.issuerCode,
        });

        const [updated] = await db
          .update(issuers)
          .set({ authorizationStatus: 'suspended' })
          .where(eq(issuers.id, id))
          .returning();

        if (iss.institutionId) {
          await db
            .update(institutions)
            .set({ authorizationStatus: 'suspended' })
            .where(eq(institutions.id, iss.institutionId));
        }

        await db.insert(auditLogs).values({
          actorUserId: req.user!.id,
          actorEmail: req.user!.email,
          action: 'ISSUER_SUSPENDED',
          targetType: 'issuer',
          targetId: iss.issuerCode,
          details: `Suspended ${iss.issuerName}`,
        });

        broadcastRealtimeEvent('issuer:updated', { issuerCode: iss.issuerCode, status: 'suspended' });
        const { privateKeyPem: _pk, ...safeIssuer } = updated;
        res.json({ issuer: safeIssuer, blockchainTx: tx });
      } catch (error) {
        console.error('Suspend issuer error:', error);
        res.status(500).json({ error: 'Failed to suspend issuer.' });
      }
    }
  );

  app.post(
    '/api/admin/users/:id/toggle-active',
    requireAuth,
    requireRole('platform_admin'),
    async (req: AuthRequest, res) => {
      try {
        const id = Number(req.params.id);
        if (id === req.user!.id) {
          return res.status(400).json({ error: 'You cannot suspend your own active admin session.' });
        }
        const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
        if (rows.length === 0) return res.status(404).json({ error: 'User not found.' });
        const [updated] = await db
          .update(users)
          .set({ isActive: !rows[0].isActive, updatedAt: new Date() })
          .where(eq(users.id, id))
          .returning();
        res.json({
          user: { id: updated.id, email: updated.email, isActive: updated.isActive },
        });
      } catch (error) {
        console.error('Toggle user error:', error);
        res.status(500).json({ error: 'Failed to update user status.' });
      }
    }
  );

  // ==========================================
  // 9. NOTIFICATIONS, DEMO & TEST RUNNER
  // ==========================================

  app.get('/api/notifications', requireAuth, async (req: AuthRequest, res) => {
    try {
      const list = await db
        .select()
        .from(notifications)
        .where(or(eq(notifications.userId, req.user!.id), eq(notifications.targetRole, req.user!.role)))
        .orderBy(desc(notifications.createdAt))
        .limit(25);
      res.json({ notifications: list });
    } catch (error) {
      console.error('Notifications error:', error);
      res.status(500).json({ error: 'Failed to load notifications.' });
    }
  });

  app.post('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isFinite(id) || id <= 0) return res.status(400).json({ error: 'Invalid notification ID.' });
      const found = await db.select().from(notifications).where(eq(notifications.id, id)).limit(1);
      if (found.length === 0) return res.status(404).json({ error: 'Notification not found.' });
      const n = found[0];
      if (n.userId !== req.user!.id && n.targetRole !== req.user!.role && req.user!.role !== 'platform_admin') {
        return res.status(403).json({ error: 'Access denied.' });
      }
      await db.update(notifications).set({ isRead: true }).where(eq(notifications.id, id));
      res.json({ success: true });
    } catch {
      res.status(500).json({ error: 'Failed to mark notification read.' });
    }
  });

  app.get('/api/dashboard/overview', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = req.user!;
      const [allCreds, allVerifs, allIssuers, allRisks, allTxs, myNotifs] = await Promise.all([
        db.select().from(credentials).orderBy(desc(credentials.createdAt)),
        db.select().from(credentialVerifications).orderBy(desc(credentialVerifications.verifiedAt)).limit(100),
        db.select().from(issuers).orderBy(desc(issuers.createdAt)),
        db.select().from(aiRiskReports).orderBy(desc(aiRiskReports.createdAt)).limit(30),
        getRecentBlockchainTransactions(12),
        db
          .select()
          .from(notifications)
          .where(or(eq(notifications.userId, user.id), eq(notifications.targetRole, user.role)))
          .orderBy(desc(notifications.createdAt))
          .limit(12),
      ]);

      const scopedCreds =
        user.role === 'student'
          ? allCreds.filter((c) => c.studentUserId === user.id)
          : allCreds;

      const verifiedCount = scopedCreds.filter(
        (c) =>
          !c.revoked &&
          (c.verificationStatus === 'Blockchain Verified' ||
            c.verificationStatus === 'Cryptographically Verified' ||
            c.verificationStatus === 'Issuer Verified')
      ).length;
      const pendingCount = scopedCreds.filter(
        (c) =>
          !c.revoked &&
          (c.verificationStatus === 'Issuer Confirmation Pending' ||
            c.verificationStatus === 'Uploaded — Not Verified')
      ).length;
      const revokedCount = scopedCreds.filter((c) => c.revoked).length;
      const suspiciousCount = allRisks.filter((r) => r.riskScore > 30).length;

      const validVerifs = allVerifs.filter((v) => v.resultStatus === 'VALID').length;
      const successRate =
        allVerifs.length > 0 ? Math.round((validVerifs / allVerifs.length) * 100) : 100;

      // Build category chart from real DB credentials
      const categoryCountsMap = new Map<string, number>();
      for (const c of scopedCreds) {
        categoryCountsMap.set(c.category, (categoryCountsMap.get(c.category) || 0) + 1);
      }
      const categoryChart = Array.from(categoryCountsMap.entries()).map(([category, count]) => ({
        category,
        count,
      }));

      // Build verification outcome trend breakdown from real DB verifications
      const outcomeStatuses = ['VALID', 'TAMPERED', 'REVOKED', 'PENDING_VERIFICATION', 'UNTRUSTED_ISSUER', 'NOT_FOUND'];
      const verificationBreakdown = outcomeStatuses.map((status) => ({
        status,
        count: allVerifs.filter((v) => v.resultStatus === status).length,
      }));

      const securityAlerts = [
        ...allRisks
          .filter((r) => r.riskScore > 30)
          .slice(0, 4)
          .map((r) => ({
            id: `risk-${r.id}`,
            severity: r.riskScore > 60 ? 'HIGH' : 'MEDIUM',
            title: `Document Risk (${r.riskScore}/100): ${r.fileName}`,
            detail: r.explanation,
            credentialCode: r.credentialCode,
            timestamp: r.createdAt,
          })),
        ...allVerifs
          .filter((v) => v.resultStatus === 'TAMPERED' || v.resultStatus === 'REVOKED')
          .slice(0, 4)
          .map((v) => ({
            id: `verif-${v.id}`,
            severity: v.resultStatus === 'TAMPERED' ? 'HIGH' : 'MEDIUM',
            title: `${v.resultStatus} Attempt on ${v.credentialCode}`,
            detail: v.aiExplanation || `Detected via ${v.method}`,
            credentialCode: v.credentialCode,
            timestamp: v.verifiedAt,
          })),
      ];

      res.json({
        kpis: {
          totalCredentials: scopedCreds.length,
          verifiedCredentials: verifiedCount,
          pendingVerification: pendingCount,
          revokedCredentials: revokedCount,
          suspiciousCredentials: suspiciousCount,
          totalVerificationRequests: allVerifs.length,
          approvedIssuers: allIssuers.filter((i) => i.authorizationStatus === 'approved').length,
          pendingIssuers: allIssuers.filter((i) => i.authorizationStatus === 'pending').length,
          verificationSuccessRate: successRate,
        },
        recentVerifications: allVerifs.slice(0, 8),
        recentCredentials: scopedCreds.slice(0, 8),
        blockchainActivity: allTxs,
        blockchainStatus: getBlockchainStatus(),
        securityAlerts,
        verificationBreakdown,
        categoryChart,
        notifications: myNotifs,
      });
    } catch (error) {
      console.error('Overview dashboard error:', error);
      res.status(500).json({ error: 'Failed to load overview dashboard.' });
    }
  });

  app.get('/api/issuers/directory', async (_req, res) => {
    try {
      const [allIssuers, allInsts] = await Promise.all([
        db.select().from(issuers).orderBy(desc(issuers.createdAt)),
        db.select().from(institutions).orderBy(desc(institutions.createdAt)),
      ]);
      const directory = allIssuers.map((i) => {
        const inst = allInsts.find((ins) => ins.id === i.institutionId);
        return {
          id: i.id,
          issuerCode: i.issuerCode,
          issuerName: i.issuerName,
          institutionName: inst?.name || i.issuerName,
          issuerType: i.issuerType,
          officialDomain: i.officialDomain || (inst?.website ? inst.website.replace(/^https?:\/\//, '') : 'N/A'),
          verificationMethod: i.verificationMethod || 'Ed25519 + Blockchain Registry',
          authorizationStatus: i.authorizationStatus,
          trustStatus: i.authorizationStatus === 'approved' ? 'Trusted' : i.authorizationStatus === 'pending' ? 'Pending Review' : 'Suspended',
          onChainRegistered: i.onChainRegistered,
          walletAddress: i.walletAddress,
          isDemo: i.isDemo,
        };
      });
      res.json({
        issuers: directory,
        adapters: getRegisteredAdaptersMetadata(),
      });
    } catch (error) {
      console.error('Issuer directory error:', error);
      res.status(500).json({ error: 'Failed to load issuer directory.' });
    }
  });

  app.get('/api/ai/risk-reports', requireAuth, async (_req, res) => {
    try {
      const reports = await db.select().from(aiRiskReports).orderBy(desc(aiRiskReports.createdAt)).limit(50);
      res.json({
        reports,
        summary: {
          totalScreened: reports.length,
          lowRisk: reports.filter((r) => r.riskScore <= 30).length,
          mediumRisk: reports.filter((r) => r.riskScore > 30 && r.riskScore <= 60).length,
          highRisk: reports.filter((r) => r.riskScore > 60).length,
        },
      });
    } catch (error) {
      console.error('AI risk reports error:', error);
      res.status(500).json({ error: 'Failed to load AI risk reports.' });
    }
  });

  app.get('/api/analytics/overview', requireAuth, async (_req, res) => {
    try {
      const [allCreds, allVerifs, allAudits, allRisks, allTxs] = await Promise.all([
        db.select().from(credentials).orderBy(desc(credentials.createdAt)),
        db.select().from(credentialVerifications).orderBy(desc(credentialVerifications.verifiedAt)).limit(100),
        db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(50),
        db.select().from(aiRiskReports).orderBy(desc(aiRiskReports.createdAt)).limit(30),
        getRecentBlockchainTransactions(30),
      ]);
      res.json({
        totals: {
          credentials: allCreds.length,
          verifications: allVerifs.length,
          blockchainTxs: allTxs.length,
          riskReports: allRisks.length,
          auditEvents: allAudits.length,
        },
        verifications: allVerifs,
        auditLogs: allAudits,
        riskReports: allRisks,
      });
    } catch (error) {
      console.error('Analytics error:', error);
      res.status(500).json({ error: 'Failed to load platform analytics.' });
    }
  });

  app.get('/api/analytics/export-csv', requireAuth, async (_req, res) => {
    try {
      const allCreds = await db.select().from(credentials).orderBy(desc(credentials.createdAt));
      const header = 'CredentialCode,StudentName,Title,Category,IssuerName,Source,IssueDate,VerificationStatus,Revoked';
      const rows = allCreds.map((c) =>
        [
          c.credentialCode,
          `"${(c.studentName || '').replace(/"/g, '""')}"`,
          `"${(c.title || '').replace(/"/g, '""')}"`,
          c.category,
          `"${(c.issuerName || '').replace(/"/g, '""')}"`,
          c.source,
          c.issueDate,
          c.verificationStatus,
          c.revoked ? 'true' : 'false',
        ].join(',')
      );
      const csv = [header, ...rows].join('\n');
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="trustchain-credentials-report.csv"');
      res.send(csv);
    } catch (error) {
      console.error('Export CSV error:', error);
      res.status(500).json({ error: 'Failed to export CSV report.' });
    }
  });

  app.get('/api/demo/accounts', async (_req, res) => {
    try {
      const demoUsers = await db.select().from(users).where(eq(users.isDemo, true));
      res.json({
        accounts: demoUsers.map((u) => ({
          id: u.id,
          email: u.email,
          fullName: u.fullName,
          role: u.role,
          organizationName: u.organizationName,
        })),
      });
    } catch (error) {
      res.status(500).json({ error: 'Failed to load demo accounts.' });
    }
  });

  app.post('/api/demo/reset', async (req, res) => {
    try {
      const baseUrl = getPublicAppUrl(req.get('host'), req.protocol);
      await resetAndSeedDemoEnvironment(baseUrl);
      broadcastRealtimeEvent('demo:reset', { timestamp: new Date().toISOString() });
      res.json({ success: true, message: 'Demo environment restored to initial clean dataset.' });
    } catch (error) {
      console.error('Demo reset error:', error);
      res.status(500).json({ error: 'Failed to reset demo environment.' });
    }
  });

  app.get('/api/tests/run', async (_req, res) => {
    try {
      const report = await runAutomatedTestSuite();
      res.json(report);
    } catch (error) {
      console.error('Test runner error:', error);
      res.status(500).json({ error: 'Automated test suite failed to execute.' });
    }
  });

  // ==========================================
  // 10. VITE DEV MIDDLEWARE / PRODUCTION STATIC
  // ==========================================

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`TrustChain AI full-stack server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
