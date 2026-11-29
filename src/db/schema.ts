import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// 1. users
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').unique(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  fullName: text('full_name').notNull(),
  role: text('role').notNull().default('student'), // student | institution_admin | authorized_issuer | employer | platform_admin
  organizationName: text('organization_name'),
  isActive: boolean('is_active').notNull().default(true),
  isDemo: boolean('is_demo').notNull().default(false),
  resetToken: text('reset_token'),
  resetTokenExpiresAt: timestamp('reset_token_expires_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 2. institutions
export const institutions = pgTable('institutions', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  officialEmail: text('official_email').notNull(),
  institutionType: text('institution_type').notNull(), // University | College | Research Institute | Company | Training Provider
  address: text('address').notNull(),
  website: text('website'),
  officialDomain: text('official_domain'),
  registrationDetails: text('registration_details'),
  contactPerson: text('contact_person').notNull(),
  authorizationStatus: text('authorization_status').notNull().default('pending'), // pending | approved | rejected | suspended
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 3. issuers
export const issuers = pgTable('issuers', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id),
  institutionId: integer('institution_id').references(() => institutions.id),
  issuerCode: text('issuer_code').notNull().unique(),
  issuerName: text('issuer_name').notNull(),
  issuerEmail: text('issuer_email').notNull(),
  issuerType: text('issuer_type').notNull().default('Institution'), // Institution | Company | Research Lab | Government
  officialDomain: text('official_domain'),
  verificationMethod: text('verification_method').default('Ed25519 + Blockchain Registry'),
  walletAddress: text('wallet_address').notNull(),
  publicKeyPem: text('public_key_pem').notNull(),
  privateKeyPem: text('private_key_pem').notNull(), // Server-side only; never returned to client
  authorizationStatus: text('authorization_status').notNull().default('pending'), // pending | approved | suspended | rejected
  onChainRegistered: boolean('on_chain_registered').notNull().default(false),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 4. student_profiles
export const studentProfiles = pgTable('student_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull()
    .unique(),
  studentCode: text('student_code'),
  institutionName: text('institution_name'),
  graduationYear: integer('graduation_year'),
  careerGoal: text('career_goal'),
  bio: text('bio'),
  skills: jsonb('skills').$type<string[]>().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 5. portfolio_settings
export const portfolioSettings = pgTable('portfolio_settings', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull()
    .unique(),
  slug: text('slug').notNull().unique(),
  isPublic: boolean('is_public').notNull().default(true),
  showEmail: boolean('show_email').notNull().default(false),
  showStudentId: boolean('show_student_id').notNull().default(false),
  headline: text('headline').default('Verified Academic & Technical Credentials'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 6. credentials
export const credentials = pgTable('credentials', {
  id: serial('id').primaryKey(),
  credentialCode: text('credential_code').notNull().unique(), // e.g. TC-10001
  studentUserId: integer('student_user_id').references(() => users.id),
  studentName: text('student_name').notNull(),
  studentCode: text('student_code'),
  issuerId: integer('issuer_id').references(() => issuers.id),
  institutionId: integer('institution_id').references(() => institutions.id),
  issuerName: text('issuer_name').notNull(),
  title: text('title').notNull(),
  category: text('category').notNull(), // Academic | Internship | Research | Project | Course | Training | Hackathon | Workshop | Other
  source: text('source').notNull(), // DigiLocker/NAD | Institution Issued | Company Issued | Authorized API | Student Uploaded | Demo Dataset
  courseOrProgram: text('course_or_program'),
  internshipCompany: text('internship_company'),
  internshipRole: text('internship_role'),
  projectTitle: text('project_title'),
  researchTitle: text('research_title'),
  description: text('description'),
  startDate: text('start_date'),
  completionDate: text('completion_date'),
  issueDate: text('issue_date').notNull(),
  expiryDate: text('expiry_date'),
  certificateHash: text('certificate_hash').notNull(),
  signature: text('signature'),
  verificationStatus: text('verification_status').notNull().default('Issuer Confirmation Pending'),
  // Uploaded — Not Verified | Issuer Confirmation Pending | Issuer Verified | Cryptographically Verified | Blockchain Verified | Revoked | Rejected | Demo Credential
  blockchainTxHash: text('blockchain_tx_hash'),
  qrUrl: text('qr_url').notNull(),
  revoked: boolean('revoked').notNull().default(false),
  inPortfolio: boolean('in_portfolio').notNull().default(true),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 7. credential_files
export const credentialFiles = pgTable('credential_files', {
  id: serial('id').primaryKey(),
  credentialId: integer('credential_id')
    .references(() => credentials.id)
    .notNull(),
  fileName: text('file_name').notNull(),
  mimeType: text('mime_type').notNull(),
  fileSize: integer('file_size').notNull(),
  sha256Hash: text('sha256_hash').notNull(),
  storagePath: text('storage_path').notNull(),
  pdfMetadata: jsonb('pdf_metadata').$type<Record<string, unknown>>(),
  extractedFields: jsonb('extracted_fields').$type<Record<string, unknown>>(),
  detectedQrPayload: text('detected_qr_payload'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 8. credential_verifications
export const credentialVerifications = pgTable('credential_verifications', {
  id: serial('id').primaryKey(),
  credentialId: integer('credential_id').references(() => credentials.id),
  credentialCode: text('credential_code').notNull(),
  verifierUserId: integer('verifier_user_id').references(() => users.id),
  verifierLabel: text('verifier_label').default('Public Verifier'),
  method: text('method').notNull(), // QR_SCAN | ID_LOOKUP | LINK_PASTE | FILE_UPLOAD | DIGILOCKER_API
  sourcePlatform: text('source_platform').default('TrustChain AI'),
  resultStatus: text('result_status').notNull(), // VALID | TAMPERED | REVOKED | NOT_FOUND | UNTRUSTED_ISSUER | PENDING_VERIFICATION | PLATFORM_UNAVAILABLE
  hashMatched: boolean('hash_matched').notNull().default(false),
  signatureValid: boolean('signature_valid').notNull().default(false),
  blockchainVerified: boolean('blockchain_verified').notNull().default(false),
  issuerAuthorized: boolean('issuer_authorized').notNull().default(false),
  revokedCheck: boolean('revoked_check').notNull().default(false),
  aiExplanation: text('ai_explanation'),
  verifiedAt: timestamp('verified_at').defaultNow().notNull(),
});

// 9. verification_logs
export const verificationLogs = pgTable('verification_logs', {
  id: serial('id').primaryKey(),
  credentialCode: text('credential_code').notNull(),
  action: text('action').notNull(),
  status: text('status').notNull(),
  details: text('details'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 10. blockchain_transactions
export const blockchainTransactions = pgTable('blockchain_transactions', {
  id: serial('id').primaryKey(),
  txHash: text('tx_hash').notNull().unique(),
  network: text('network').notNull(),
  contractAddress: text('contract_address').notNull(),
  blockNumber: integer('block_number').notNull(),
  actionType: text('action_type').notNull(), // REGISTER_ISSUER | SUSPEND_ISSUER | ISSUE_CREDENTIAL | REVOKE_CREDENTIAL
  credentialCode: text('credential_code'),
  credentialHash: text('credential_hash'),
  issuerWallet: text('issuer_wallet').notNull(),
  status: text('status').notNull().default('confirmed'),
  isDemo: boolean('is_demo').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 11. revoked_credentials
export const revokedCredentials = pgTable('revoked_credentials', {
  id: serial('id').primaryKey(),
  credentialId: integer('credential_id')
    .references(() => credentials.id)
    .notNull(),
  credentialCode: text('credential_code').notNull(),
  revokedByUserId: integer('revoked_by_user_id').references(() => users.id),
  reason: text('reason').notNull(),
  revocationTxHash: text('revocation_tx_hash'),
  revokedAt: timestamp('revoked_at').defaultNow().notNull(),
});

// 12. issuer_authorizations
export const issuerAuthorizations = pgTable('issuer_authorizations', {
  id: serial('id').primaryKey(),
  issuerId: integer('issuer_id').references(() => issuers.id),
  institutionId: integer('institution_id').references(() => institutions.id),
  action: text('action').notNull(), // approved | rejected | suspended | reinstated
  reviewedByUserId: integer('reviewed_by_user_id').references(() => users.id),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 13. notifications
export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id),
  targetRole: text('target_role'),
  type: text('type').notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  credentialCode: text('credential_code'),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 14. ai_risk_reports
export const aiRiskReports = pgTable('ai_risk_reports', {
  id: serial('id').primaryKey(),
  credentialId: integer('credential_id').references(() => credentials.id),
  credentialCode: text('credential_code'),
  fileName: text('file_name').notNull(),
  riskScore: integer('risk_score').notNull(),
  riskCategory: text('risk_category').notNull(), // Low Risk | Review Recommended | High Risk
  explanation: text('explanation').notNull(),
  flaggedIndicators: jsonb('flagged_indicators').$type<string[]>().default([]),
  recommendation: text('recommendation').notNull(),
  engineUsed: text('engine_used').notNull(),
  metadataSnapshot: jsonb('metadata_snapshot').$type<Record<string, unknown>>(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 15. integration_settings
export const integrationSettings = pgTable('integration_settings', {
  id: serial('id').primaryKey(),
  provider: text('provider').notNull().unique(), // digilocker_nad
  status: text('status').notNull().default('Pending Authorization'),
  isConfigured: boolean('is_configured').notNull().default(false),
  isConnected: boolean('is_connected').notNull().default(false),
  consentGranted: boolean('consent_granted').notNull().default(false),
  lastSyncAt: timestamp('last_sync_at'),
  logs: jsonb('logs').$type<Array<{ timestamp: string; event: string; status: string }>>().default([]),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 16. audit_logs
export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorUserId: integer('actor_user_id').references(() => users.id),
  actorEmail: text('actor_email').notNull(),
  action: text('action').notNull(),
  targetType: text('target_type').notNull(),
  targetId: text('target_id').notNull(),
  details: text('details'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 17. qr_codes
export const qrCodes = pgTable('qr_codes', {
  id: serial('id').primaryKey(),
  credentialId: integer('credential_id').references(() => credentials.id),
  credentialCode: text('credential_code').notNull().unique(),
  qrUrl: text('qr_url').notNull(),
  payload: text('payload').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 18. platform_reviews
export const platformReviews = pgTable('platform_reviews', {
  id: serial('id').primaryKey(),
  platformId: text('platform_id').notNull(),
  platformName: text('platform_name').notNull(),
  reviewerName: text('reviewer_name').notNull(),
  reviewerRole: text('reviewer_role').notNull().default('Verifier'),
  rating: integer('rating').notNull(), // 1 to 5
  comment: text('comment').notNull(),
  isSeeded: boolean('is_seeded').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});


