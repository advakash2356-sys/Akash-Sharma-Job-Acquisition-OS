import { APP_BASE_URL, SUPPORT_EMAIL } from '../config/app';

export const SITE_NAME = 'Job Acquisition OS';
export const SITE_URL = APP_BASE_URL;
export const CREDIT = 'Made by Akash Sync Agent';
export const COPYRIGHT = `© ${new Date().getFullYear()} Akash Sync Agent`;
export const REPO = 'advakash2356-sys/Akash-Sharma-Job-Acquisition-OS';
export const OWNER_EMAIL = SUPPORT_EMAIL;
/** Real numbers only. Leave null to hide the social-proof slot on the landing page. Update by hand from the analytics dashboard. */
export const PROOF: { users: number; asOf: string } | null = null;
const CREDIT_KEY = 'jaos_export_credit';
export const AI_LABEL = 'AI-generated (Google Gemini) — review before use';
/** Footer for every exported AI document: the AI label always, plus the credit unless switched off. */
export const aiFooter = () => AI_LABEL + (exportCreditOn() ? `  ·  ${CREDIT}` : '');
export const exportCreditOn = () => { try { return localStorage.getItem(CREDIT_KEY) !== '0'; } catch { return true; } };
export const setExportCredit = (on: boolean) => { try { localStorage.setItem(CREDIT_KEY, on ? '1' : '0'); } catch { /* ignore */ } };

/** Owner's public GoatCounter site code (not a secret). Override with VITE_GOATCOUNTER_CODE; set it to "off" to disable. */
export const GOATCOUNTER_CODE = 'akashsyncagent';

/** Pages that also have a clean public URL (served by a rewrite in vercel.json). */
export const PUBLIC_PAGES = [
  'about', 'terms', 'feedback', 'privacy', 'security', 'accessibility',
  'scam-shield', 'offer-shield', 'remote-kit', 'h1b-sprint', 'gov-jobs',
  'voice-practice', 'overview', 'employers', 'refund-policy', 'contact',
] as const;
/** Launch channels. Each link carries ref=<channel>, which GoatCounter records as the source of the visit. */
export const CHANNELS = ['instagram', 'youtube', 'facebook', 'linkedin', 'x', 'whatsapp'] as const;
export const CAMPAIGN = 'launch-oct26';
export const channelLink = (c: string) => `${SITE_URL}/?ref=${c}&utm_campaign=${CAMPAIGN}`;
/** Title and description per page (set at runtime; crawlers that run JS see them). */
export const PAGE_META: Record<string, [string, string]> = {
  'offer-shield': ['Offer Shield: check an offer letter and in-hand pay · Job Acquisition OS', 'Free browser-only check of an Indian offer letter: bond, non-compete, notice period, clawback, and a CTC to in-hand estimate. Automated career-tech educational awareness only — not legal advice.'],
  'remote-kit': ['Remote-Ready India kit: LUT, FIRA, 44ADA, export invoice · Job Acquisition OS', 'Free checklist and estimates for Indians paid by foreign clients: LUT, FIRA, section 44ADA and an export invoice PDF. Not CA advice.'],
  'voice-practice': ['Voice interview practice (beta) · Job Acquisition OS', 'Free voice & timed text interview practice in your browser: hear questions, answer aloud or in text, get content and delivery scores. Saved only in your browser.'],
  'gov-jobs': ['Government Jobs: live postings & eligibility finder · Job Acquisition OS', 'Free live government job postings and eligibility finder for UPSC, SSC, banking, railways, defence and state roles across all 36 Indian States and UTs. Information only.'],
  'h1b-sprint': ['H-1B 60-day sprint: grace period countdown and checklist · Job Acquisition OS', 'Free countdown for the H-1B up to 60-day grace period from both possible end dates, a day-by-day checklist with official USCIS links, and an employer filter for public DOL LCA data. Information only.'],
  'scam-shield': ['Scam Shield: verify suspicious HR domains & recruiter messages · Job Acquisition OS', 'Free check for job-offer risk indicators: interview fee asks, live RDAP domain-age & DMARC checks, look-alike HR emails, and overseas agent fee caps.'],
  landing: ['No Bots. No Scams. Just Direct Hires. · Job Acquisition OS', '100% free for job seekers. Audit sketchy offer letters & service bonds, verify suspicious HR domains live, bypass Easy Apply black holes, and tailor your resume in 2 minutes.'],
  employers: ['For Employers · Verified Direct-Hire Talent Pool · Job Acquisition OS', 'Reach opted-in, scam-filtered candidates via double-opt-in introductions. Built privacy-first by Akash Sync Agent.'],
  'refund-policy': ['Refund Policy · Job Acquisition OS', '7-day refund policy for duplicate charges or verified delivery failure on optional paid add-ons, plus B2B hiring pilot terms. Core job-seeker tools remain 100% free.'],
  contact: ['Contact & Grievance Officer · Job Acquisition OS', 'Contact Job Acquisition OS / Akash Sync Agent support, Grievance Officer (India DPDP Act, 2023), 48-hour response SLA, and content takedown requests.'],
  about: ['About Job Acquisition OS · Made by Akash Sync Agent', 'Who made Job Acquisition OS, the licence in plain words, and the open-source parts it is built with.'],
  security: ['Security and breach procedure · Job Acquisition OS', 'How to report a security problem in Job Acquisition OS, and what happens if personal data is exposed.'],
  accessibility: ['Accessibility statement · Job Acquisition OS', 'Accessibility target (WCAG 2.2 AA), known issues and how to report a barrier.'],
  terms: ['Terms of use · Job Acquisition OS', 'Plain-language terms for Job Acquisition OS: provided as is, Google Gemini API terms apply, 18+, verify every job and AI draft.'],
  feedback: ['Share feedback · Job Acquisition OS', 'Tell Akash Sync Agent what worked, what did not, and what you wish Job Acquisition OS did. PII is auto-stripped from submissions.'],
  privacy: ['Privacy & security · Job Acquisition OS', 'What Job Acquisition OS stores (only in your browser), what is sent to Google Gemini and FreeHire, and how to download or erase your data.'],
  app: ['Your workspace · Job Acquisition OS', 'Your job search workspace: jobs, resume, tailoring, outreach and interviews. Your resume and jobs are saved in your browser.'],
};
