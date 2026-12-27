/**
 * Generates pre-hydration static HTML entry shells in dist/<route>/index.html
 * with unique <title>, <meta name='description'>, Open Graph tags, and canonical URL.
 * Zero extra serverless functions; zero CSP changes; works identically on Vercel static hosting.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const SITE_URL = (process.env.VITE_APP_BASE_URL || 'https://akash-sharma-job-acquisition-os.vercel.app').replace(/\/+$/, '');
const ROUTES = {
  privacy: ['Privacy & security · Job Acquisition OS', 'What Job Acquisition OS stores (only in your browser), what is sent to Google Gemini and FreeHire, and how to download or erase your data.'],
  security: ['Security and breach procedure · Job Acquisition OS', 'How to report a security problem in Job Acquisition OS, and what happens if personal data is exposed.'],
  accessibility: ['Accessibility statement · Job Acquisition OS', 'Accessibility target (WCAG 2.2 AA), known issues and how to report a barrier.'],
  'refund-policy': ['Refund Policy · Job Acquisition OS', '7-day refund policy for duplicate charges or verified delivery failure on optional paid add-ons, plus B2B hiring pilot terms. Core job-seeker tools remain 100% free.'],
  contact: ['Contact & Grievance Officer · Job Acquisition OS', 'Contact Job Acquisition OS / Akash Sync Agent support, Grievance Officer (India DPDP Act, 2023), 48-hour response SLA, and content takedown requests.'],
  'scam-shield': ['Scam Shield: verify suspicious HR domains & recruiter messages · Job Acquisition OS', 'Free check for job-offer risk indicators: interview fee asks, live RDAP domain-age & DMARC checks, look-alike HR emails, and overseas agent fee caps.'],
  'offer-shield': ['Offer Shield: check an offer letter and in-hand pay · Job Acquisition OS', 'Free browser-only check of an Indian offer letter: bond, non-compete, notice period, clawback, and a CTC to in-hand estimate. Educational awareness only — not legal advice.'],
  'gov-jobs': ['Government Jobs: live postings & eligibility finder · Job Acquisition OS', 'Free live government job postings and eligibility finder for UPSC, SSC, banking, railways, defence and state roles across all 36 Indian States and UTs.'],
  feedback: ['Share feedback · Job Acquisition OS', 'Tell Akash Sync Agent what worked, what did not, and what you wish Job Acquisition OS did. PII is auto-stripped from submissions.'],
  about: ['About Job Acquisition OS · Made by Akash Sync Agent', 'Who made Job Acquisition OS, the licence in plain words, and the open-source parts it is built with.'],
  terms: ['Terms of use · Job Acquisition OS', 'Plain-language terms for Job Acquisition OS: provided as is, Google Gemini API terms apply, 18+, verify every job and AI draft.'],
  employers: ['For Employers · Verified Direct-Hire Talent Pool · Job Acquisition OS', 'Reach opted-in, scam-filtered candidates via double-opt-in introductions. Built privacy-first by Akash Sync Agent.'],
  'voice-practice': ['Voice interview practice (beta) · Job Acquisition OS', 'Free voice & timed text interview practice in your browser: hear questions, answer aloud or in text, get content and delivery scores. Saved only in your browser.'],
  'remote-kit': ['Remote-Ready India kit: LUT, FIRA, 44ADA, export invoice · Job Acquisition OS', 'Free checklist and estimates for Indians paid by foreign clients: LUT, FIRA, section 44ADA and an export invoice PDF. Not CA advice.'],
  'h1b-sprint': ['H-1B 60-day sprint: grace period countdown and checklist · Job Acquisition OS', 'Free countdown for the H-1B up to 60-day grace period from both possible end dates, a day-by-day checklist with official USCIS links, and an employer filter for public DOL LCA data. Information only.'],
};

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const base = readFileSync(path.resolve('dist/index.html'), 'utf8');
for (const [route, [title, desc]] of Object.entries(ROUTES)) {
  const url = `${SITE_URL}/${route}`;
  const html = base
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(desc)}" />`)
    .replace(/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${esc(title)}" />`)
    .replace(/<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${esc(desc)}" />`)
    .replace(/<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${esc(url)}" />`)
    .replace(/<meta name="twitter:title" content="[^"]*" \/>/, `<meta name="twitter:title" content="${esc(title)}" />`)
    .replace(/<meta name="twitter:description" content="[^"]*" \/>/, `<meta name="twitter:description" content="${esc(desc)}" />`)
    .replace(/<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${esc(url)}" />`);
  const dir = path.resolve('dist', route);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'index.html'), html, 'utf8');
}
console.log(`Generated ${Object.keys(ROUTES).length} route HTML shells.`);
