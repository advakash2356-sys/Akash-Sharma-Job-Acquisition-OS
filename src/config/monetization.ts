/**
 * Config-Driven Revenue & Monetization Engine (Phase 3).
 * Single central config controlling paid tiers, checkout links, managed AI trial flag,
 * B2B pilot pricing, and partner referral URLs via environment flags.
 * Never expose environment variable names to visitors in UI copy.
 *
 * BCI Compliance: No paid referral links to practicing Indian advocates are configured by default.
 * Track C partner cards stay completely hidden unless an explicit URL is set via config.
 */

function envVal(viteVal: unknown, procKey: string): string {
  const fromProc = typeof process !== 'undefined' ? process.env?.[procKey] : undefined;
  return String(viteVal || fromProc || '').trim();
}

export interface OfferActionConfig {
  enabled: boolean;
  label: string;
  priceInr?: number;
  url: string;
  comingSoonNote: string;
  sponsored?: boolean;
}

export interface PartnerItem {
  id: string;
  name: string;
  tagline: string;
  url: string;
  enabled: boolean;
}

export interface EmployerTierConfig {
  id: string;
  badge: string;
  name: string;
  priceLabel: string;
  cadence: string;
  summary: string;
  features: readonly string[];
  payOnInterviewGuaranteeEnabled?: boolean;
}

export const MONETIZATION = {
  /** Phase 2.2: Optional Free Starter Allowance (3 runs/month per signed-in user).
   *  Off by default. Never uses a personal or server Gemini key. */
  managedAiTrial: {
    enabled: envVal(typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_ENABLE_MANAGED_AI_TRIAL : undefined, 'VITE_ENABLE_MANAGED_AI_TRIAL').toLowerCase() === 'true',
    monthlyAllowance: 3,
    providerConfigured: false,
    comingSoonLabel: 'Free Starter Allowance (3 AI runs/month) — coming soon',
  },

  /** Track A — Offer Shield Pro (₹299 one-time). */
  offerShield: {
    enabled: true,
    triggerKinds: [
      'Service bond',
      'Liquidated damages',
      'Non-compete',
      'Clawback',
      'CTC mismatch',
      'Original documents',
    ] as readonly string[],
    roiHeadline: "Don't lose ₹1.5L+ to a hidden variable-pay gap or service bond — get your tailored negotiation script for ₹299",
    proFeatures: [
      'Clause-by-clause counter-offer email draft',
      'HR negotiation script (notice buyout, bond removal, fixed-vs-variable rebalance)',
      'Downloadable PDF negotiation summary',
    ] as readonly string[],
    tripwire: {
      enabled: true,
      label: 'Offer Shield Pro — ₹299 one-time',
      priceInr: 299,
      url: envVal(typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_OFFER_SHIELD_299_URL : undefined, 'VITE_OFFER_SHIELD_299_URL'),
      comingSoonNote: 'Coming with Pro — join the early-access waitlist via Feedback and we will notify you when checkout opens.',
    } satisfies OfferActionConfig,
    careerCoachReferral: {
      enabled: true,
      label: 'Book a 15-Min Career Coach / CTC Breakdown Session',
      url: envVal(typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_CAREER_COACH_URL : undefined, 'VITE_CAREER_COACH_URL'),
      comingSoonNote: 'Vetted career-coach & HR compensation review partner slots opening soon (non-legal career guidance only).',
      sponsored: true,
    } satisfies OfferActionConfig,
  },

  /** Track A — Managed AI Interview & Resume Sprint Packs (₹199 / ₹399 one-time). */
  sprintPack: {
    enabled: true,
    heading: 'AI Interview & Resume Sprint Packs (No API Key Required)',
    features: [
      '15 tailored ATS resume packs',
      '5 graded voice mock interviews',
      'One-time pack — zero subscription and zero API key setup',
    ] as readonly string[],
    starter: {
      enabled: true,
      label: 'Starter Sprint Pack — ₹199 one-time',
      priceInr: 199,
      url: envVal(typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_SPRINT_PACK_199_URL : undefined, 'VITE_SPRINT_PACK_199_URL'),
      comingSoonNote: 'Coming with Sprint Pack — join the early-access waitlist via Feedback.',
    } satisfies OfferActionConfig,
    pro: {
      enabled: true,
      label: 'Full Sprint Pack — ₹399 one-time',
      priceInr: 399,
      url: envVal(typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_SPRINT_PACK_399_URL : undefined, 'VITE_SPRINT_PACK_399_URL'),
      comingSoonNote: 'Coming with Sprint Pack — join the early-access waitlist via Feedback.',
    } satisfies OfferActionConfig,
  },

  /** Track B — B2B Founding Employer Pilot (/employers). */
  employers: {
    headline: 'Skip 1,000 Easy Apply bots. Get 10–15 notice-period-confirmed, 3-minute voice-verified candidates.',
    tiers: [
      {
        id: 'single-role-pilot',
        badge: 'Pilot Offer',
        name: 'Single Role Pilot',
        priceLabel: '₹4,999',
        cadence: 'flat one-time pilot',
        summary: 'Ideal for hiring teams testing direct-hire candidate quality on one priority role.',
        features: [
          '10–15 opted-in, notice-period-confirmed candidates',
          '3-minute voice practice proof-of-skill badges',
          'Zero consultancy markups or Easy Apply spam',
        ],
        payOnInterviewGuaranteeEnabled: false,
      },
      {
        id: 'founding-employer-monthly',
        badge: 'Pilot Offer',
        name: 'Founding Employer Monthly',
        priceLabel: '₹14,999',
        cadence: 'per month (pilot cohort)',
        summary: 'For active direct-hire teams recruiting across multiple engineering, legal, or ops roles.',
        features: [
          'Up to 4 active roles per month',
          'RDAP / DMARC Verified Direct-Employer Badge',
          'Direct-ATS board sync with live role links',
        ],
      },
    ] satisfies EmployerTierConfig[],
  },

  /** Track C — Contextual Partner Lead Gen (strictly hidden when URL is empty). */
  partners: {
    caCompliance: {
      heading: 'Need a CA to file GST LUT, 44ADA, or FIRA compliance?',
      description: 'Connect with a verified Indian Chartered Accountant partner for export-of-services compliance.',
      ctaLabel: 'Request CA compliance intake',
      url: envVal(typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_PARTNER_CA_URL : undefined, 'VITE_PARTNER_CA_URL'),
    },
    employmentLawyer: {
      heading: 'Need a 15-min Indian employment lawyer review before signing?',
      description: 'Optional external legal review for high-risk service bonds, non-competes, or certificate-retention clauses.',
      ctaLabel: 'Open external review intake',
      /** Must remain empty by default (no paid referral links to practicing advocates). */
      url: envVal(typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_PARTNER_LAWYER_URL : undefined, 'VITE_PARTNER_LAWYER_URL'),
    },
  },

  /** Government Jobs Exam-Prep Partner Strip (/gov-jobs). */
  govJobsPartners: {
    enabled: true,
    heading: 'Exam-prep partners',
    disclosure: 'Partner links — clearly labelled, optional, and never required to browse official government notices.',
    items: [
      { id: 'testbook', name: 'Testbook', tagline: 'Mock tests for SSC, Banking, Railways & State PSC', url: 'https://testbook.com/?utm_source=jaos&utm_medium=partner&utm_campaign=gov_jobs', enabled: true },
      { id: 'oliveboard', name: 'Oliveboard', tagline: 'RBI, SEBI, NABARD & Banking Officer prep', url: 'https://www.oliveboard.in/?utm_source=jaos&utm_medium=partner&utm_campaign=gov_jobs', enabled: true },
      { id: 'adda247', name: 'Adda247', tagline: 'Bilingual Hindi/English govt exam batches', url: 'https://www.adda247.com/?utm_source=jaos&utm_medium=partner&utm_campaign=gov_jobs', enabled: true },
    ] satisfies PartnerItem[],
  },

  /** Resume / Profile Match Rescue Card (shown when JD fit score < 70%). */
  profileMatchRescue: {
    enabled: true,
    thresholdPct: 70,
    tripwire: {
      enabled: true,
      label: 'Shortlist Rescue Pack — One-Time (₹499)',
      priceInr: 499,
      url: envVal(typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_RESCUE_PACK_499_URL : undefined, 'VITE_RESCUE_PACK_499_URL'),
      comingSoonNote: 'Request early access via Feedback — includes tailored ATS rewrite + keyword audit.',
    } satisfies OfferActionConfig,
    humanReview: {
      enabled: true,
      label: 'Book Vetted Human Resume Review',
      url: envVal(typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_HUMAN_REVIEW_URL : undefined, 'VITE_HUMAN_REVIEW_URL'),
      comingSoonNote: 'Human review slots opening soon.',
      sponsored: true,
    } satisfies OfferActionConfig,
  },
} as const;
