import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ShieldCheck,
  QrCode,
  FileCheck2,
  Blocks,
  Cpu,
  Building2,
  GraduationCap,
  Briefcase,
  Lock,
  ChevronDown,
  ArrowRight,
  Landmark,
} from 'lucide-react';
import { HeroBlockchain3D } from '../components/HeroBlockchain3D.tsx';

interface LandingPageProps {
  onNavigate: (path: string) => void;
}

const FAQS = [
  {
    q: 'Does scanning a QR code automatically mean a certificate is valid?',
    a: 'No. The QR code only encodes the credential lookup URL. TrustChain AI performs real-time cryptographic checks: SHA-256 fingerprint verification, Ed25519 issuer digital signature validation, issuer authorization status, blockchain record verification, and revocation status.',
  },
  {
    q: 'Are student PDFs or personal data stored on the public blockchain?',
    a: 'Never. Only minimal privacy-safe cryptographic hashes, issuer wallet authorizations, timestamps, and revocation flags are stored on-chain. Student PDFs, emails, and private records remain in access-controlled storage.',
  },
  {
    q: 'How does DigiLocker and National Academic Depository (NAD) integration work?',
    a: 'TrustChain AI provides a modular digilockerService engineered for official OAuth consent flows when institutional API credentials are configured. In preview/demo mode without government API credentials, it operates transparently with clearly labelled sample data.',
  },
  {
    q: 'What happens if a student uploads an internship certificate from an unintegrated company?',
    a: 'Uploaded certificates are never marked verified automatically. They receive an "Uploaded — Not Verified" or "Issuer Confirmation Pending" status until an authorized issuer cryptographically signs and confirms the record.',
  },
  {
    q: 'Can AI Risk Intelligence override a failed cryptographic hash check?',
    a: 'Never. Cryptographic verification is deterministic and authoritative. TrustChain AI Risk Intelligence assists human reviewers by screening PDF metadata and explaining verification outcomes in plain language.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({ onNavigate }) => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [quickId, setQuickId] = useState('TC-10001');

  return (
    <div className="bg-[#070B14] text-slate-100">
      {/* HERO SECTION */}
      <section className="mx-auto max-w-7xl px-4 pt-12 pb-16 sm:px-6 lg:pt-16 lg:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="space-y-4"
            >
              <p className="text-xs font-medium tracking-wide text-cyan-400">
                Cryptographic Credential Infrastructure · SHA-256 · Ed25519 · EVM Proof Ledger
              </p>
              <h1
                className="text-4xl sm:text-5xl font-bold tracking-tight text-white leading-[1.08]"
                style={{ textWrap: 'balance' }}
              >
                Trust Every Credential.
                <br />
                Verify Every Achievement.
              </h1>
              <p className="text-base sm:text-lg text-slate-300 max-w-xl leading-relaxed">
                Secure academic, internship and research credentials through cryptographic verification and blockchain technology.
              </p>
            </motion.div>

            {/* Primary & Secondary Hero Actions */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/dashboard')}
                className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/verify')}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0D1424] px-5 py-3 text-sm font-semibold text-white hover:border-slate-600 hover:bg-slate-800/80 transition-colors whitespace-nowrap shrink-0"
              >
                <QrCode className="w-4 h-4" />
                <span>Verify a Credential</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/demo')}
                className="inline-flex items-center gap-2 rounded-lg border border-violet-500/40 bg-violet-500/10 px-5 py-3 text-sm font-semibold text-violet-200 hover:bg-violet-500/20 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Guided Live Demo</span>
              </button>
            </div>

            {/* Instant Verification Lookup Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (quickId.trim()) onNavigate(`/verify/${encodeURIComponent(quickId.trim())}`);
              }}
              className="flex flex-col sm:flex-row gap-2 max-w-lg pt-2"
            >
              <input
                type="text"
                value={quickId}
                onChange={(e) => setQuickId(e.target.value)}
                placeholder="Enter Credential ID (e.g. TC-10001)"
                aria-label="Enter Credential ID"
                className="flex-1 rounded-lg border border-slate-800 bg-[#0D1424] px-3.5 py-2.5 text-sm font-mono text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-4 py-2.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/25 whitespace-nowrap shrink-0"
              >
                Instant Check
              </button>
            </form>
          </div>

          <div className="lg:col-span-6 flex items-stretch">
            <HeroBlockchain3D />
          </div>
        </div>

        {/* Full-width 4-column Architectural Proof Strip */}
        <div className="mt-12 grid grid-cols-2 lg:grid-cols-4 gap-4 border-t border-slate-800/80 pt-8">
          <div>
            <p className="text-2xl font-bold font-mono tabular-nums text-white">SHA-256</p>
            <p className="text-xs text-slate-400 mt-1">Bit-level tamper detection on every PDF</p>
          </div>
          <div>
            <p className="text-2xl font-bold font-mono tabular-nums text-white">Ed25519</p>
            <p className="text-xs text-slate-400 mt-1">Asymmetric institutional issuer signatures</p>
          </div>
          <div>
            <p className="text-2xl font-bold font-mono tabular-nums text-white">Solidity + EVM</p>
            <p className="text-xs text-slate-400 mt-1">Privacy-safe on-chain registry & revocation</p>
          </div>
          <div>
            <p className="text-2xl font-bold font-mono tabular-nums text-white">Sub-Second</p>
            <p className="text-xs text-slate-400 mt-1">Public QR verification without manual emails</p>
          </div>
        </div>
      </section>

      {/* 1. PROBLEM STATEMENT & 2. OUR SOLUTION */}
      <section className="border-t border-slate-800/80 bg-[#0A101F]/70 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-2 gap-10">
          <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-7 space-y-3">
            <p className="text-xs font-semibold text-rose-400">01. The Verification Gap</p>
            <h2 className="text-2xl font-bold text-white">Manual background checks fail modern hiring</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Resumes frequently mix genuine degrees with edited PDF internship certificates or unaccredited courses. HR teams spend weeks waiting for email replies from registrars, while students lack a portable way to prove authenticity during live interviews.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-7 space-y-3">
            <p className="text-xs font-semibold text-cyan-400">02. The TrustChain AI Solution</p>
            <h2 className="text-2xl font-bold text-white">Independent cryptographic proof in one scan</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Institutions sign credentials with Ed25519 keys, fingerprint the PDF via SHA-256, anchor the non-personal proof to our Solidity registry, and embed a verifiable QR code. Anyone can verify authenticity, provenance, and revocation status in real time.
            </p>
          </div>
        </div>
      </section>

      {/* 3. HOW VERIFICATION WORKS */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="max-w-2xl mb-10">
          <p className="text-xs font-semibold text-cyan-400 mb-2">03. Cryptographic Workflow</p>
          <h2 className="text-3xl font-bold text-white">How Verification Works</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              step: '01. Issue & Fingerprint',
              desc: 'Authorized issuers generate or upload certificates. TrustChain AI computes a deterministic SHA-256 hash.',
            },
            {
              step: '02. Sign & Anchor',
              desc: 'The issuer signs the canonical record with an Ed25519 private key and records the hash proof on-chain.',
            },
            {
              step: '03. QR Portfolio Share',
              desc: 'Students receive the credential and share a resume QR code or privacy-controlled public portfolio URL.',
            },
            {
              step: '04. Instant Verification',
              desc: 'Recruiters scan the QR or upload the PDF. Any single-byte edit immediately triggers a TAMPERED alert.',
            },
          ].map((item) => (
            <div key={item.step} className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-2.5">
              <h3 className="text-base font-semibold text-white">{item.step}</h3>
              <p className="text-sm text-slate-300 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 4. FEATURES & 5. USE CASES */}
      <section className="border-t border-slate-800/80 bg-[#0A101F]/70 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-10">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-cyan-400 mb-2">04. Platform Capabilities</p>
            <h2 className="text-3xl font-bold text-white">Built for Enterprise Verification Integrity</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="md:col-span-2 rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-3">
              <div className="flex items-center gap-2.5 text-cyan-400">
                <FileCheck2 className="w-5 h-5" />
                <h3 className="text-lg font-semibold text-white">Multi-Modal Public Verification & Tamper Detection</h3>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">
                Verify via live camera QR scan, QR PNG image upload, Credential ID lookup, or direct PDF upload. Supports Academic degrees, Internships, Research approvals, Projects, Hackathons, and Training certificates with real-time revocation status.
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-3">
              <div className="flex items-center gap-2.5 text-violet-400">
                <Cpu className="w-5 h-5" />
                <h3 className="text-lg font-semibold text-white">TrustChain AI Risk Intelligence</h3>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">
                Screens PDF creator/producer software and timestamp anomalies (0–100 risk score) to assist human reviewers without ever overriding cryptography.
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-3">
              <div className="flex items-center gap-2.5 text-cyan-400">
                <Blocks className="w-5 h-5" />
                <h3 className="text-lg font-semibold text-white">Smart Contract Registry</h3>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">
                TrustChainRegistry.sol records issuer authorizations, credential hashes, and revocations with zero PII on-chain.
              </p>
            </div>

            <div className="md:col-span-2 rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-3">
              <div className="flex items-center gap-2.5 text-emerald-400">
                <ShieldCheck className="w-5 h-5" />
                <h3 className="text-lg font-semibold text-white">Existing Internship Confirmation Workflow</h3>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">
                Students can upload existing company internship certificates for SHA-256 fingerprinting and issuer confirmation requests. Uploads strictly remain "Issuer Confirmation Pending" until signed by an authorized company issuer.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 6. INSTITUTIONS · 7. STUDENTS · 8. RECRUITERS */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <Building2 className="w-6 h-6 text-cyan-400" />
              <h3 className="text-xl font-bold text-white">For Institutions & Issuers</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Issue individual or bulk CSV credentials, embed verification QR codes into PDFs, confirm student internship requests, and revoke compromised records instantly.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="text-left text-xs font-semibold text-cyan-400 hover:text-cyan-300"
            >
              Open Issuer Portal →
            </button>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <GraduationCap className="w-6 h-6 text-cyan-400" />
              <h3 className="text-xl font-bold text-white">For Students</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Manage verified degrees, internships, and research proofs in one place. Share a privacy-safe public portfolio URL and QR code directly on your resume.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/portfolio/aarav-kulkarni')}
              className="text-left text-xs font-semibold text-cyan-400 hover:text-cyan-300"
            >
              View Sample Student Portfolio →
            </button>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <Briefcase className="w-6 h-6 text-cyan-400" />
              <h3 className="text-xl font-bold text-white">For Employers & Recruiters</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Scan candidate QR codes during live interviews, verify PDF originals against registered hashes, and review explainable AI candidate verification summaries.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/verify')}
              className="text-left text-xs font-semibold text-cyan-400 hover:text-cyan-300"
            >
              Verify a Candidate Now →
            </button>
          </div>
        </div>
      </section>

      {/* 9. DIGILOCKER / NAD & 10. SECURITY AND PRIVACY */}
      <section className="border-t border-slate-800/80 bg-[#0A101F]/70 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-7 space-y-4">
            <div className="flex items-center gap-2.5 text-cyan-400">
              <Landmark className="w-5 h-5" />
              <h3 className="text-xl font-bold text-white">DigiLocker & NAD Integration Architecture</h3>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              Engineered with a dedicated modular <code className="font-mono text-cyan-300">digilockerService</code> ready for authorized OAuth 2.0 consent flows with India&apos;s DigiLocker and National Academic Depository (NAD) portals. Never scrapes websites or simulates live government responses.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/digilocker')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <span>Inspect DigiLocker Integration Status</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-7 space-y-4">
            <div className="flex items-center gap-2.5 text-emerald-400">
              <Lock className="w-5 h-5" />
              <h3 className="text-xl font-bold text-white">Security & Privacy by Design</h3>
            </div>
            <ul className="space-y-2 text-sm text-slate-300">
              <li>· Salted scrypt password hashing, Firebase Auth & role-based access control</li>
              <li>· Public verification exposes minimum credential fields—never student emails or private files</li>
              <li>· Rate-limited verification endpoints, MIME/size upload checks & immutable audit logs</li>
              <li>· Server-side private signing keys & API secrets isolated from the browser</li>
            </ul>
          </div>
        </div>
      </section>

      {/* 11. FAQ */}
      <section className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
        <h2 className="text-2xl font-bold text-white mb-6">Frequently Asked Questions</h2>
        <div className="divide-y divide-slate-800 border-y border-slate-800">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="py-4">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-4 text-left text-sm font-semibold text-white"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && <p className="mt-2.5 text-sm text-slate-300 leading-relaxed">{item.a}</p>}
              </div>
            );
          })}
        </div>
      </section>

      {/* 12. FOOTER */}
      <footer className="border-t border-slate-800 bg-[#060911] py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <p className="text-base font-bold text-white">TrustChain AI</p>
            <p className="text-xs text-slate-400 mt-1">
              Decentralized Academic & Research Credential Verification Platform
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-slate-400">
            <button type="button" onClick={() => onNavigate('/verify')} className="hover:text-white">
              Verify Credential
            </button>
            <button type="button" onClick={() => onNavigate('/digilocker')} className="hover:text-white">
              DigiLocker / NAD
            </button>
            <button type="button" onClick={() => onNavigate('/demo')} className="hover:text-white">
              Guided Live Demo
            </button>
            <button type="button" onClick={() => onNavigate('/test-report')} className="hover:text-white">
              Automated Test Report
            </button>
            <button type="button" onClick={() => onNavigate('/login')} className="hover:text-white">
              Sign In
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
