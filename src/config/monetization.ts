/**
 * Config-Driven Revenue Modules (Section 5).
 * Keep all prices, feature flags, checkout URLs, and partner affiliate links here
 * so offers can be enabled or swapped without touching UI components.
 *
 * Safe defaults: checkout/partner URLs remain empty ("") until live Razorpay/Dodo/Partner
 * URLs are configured, so no broken checkout links go live.
 */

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

export const MONETIZATION = {
  /** Offer Shield Peak-Anxiety Action Card (shown when >= 1 high-severity clause fires). */
  offerShield: {
    enabled: true,
    triggerKinds: [
      "Service bond",
      "Liquidated damages",
      "Non-compete",
      "Clawback",
      "CTC mismatch",
      "Original documents",
    ] as readonly string[],
    tripwire: {
      enabled: true,
      label: "Get Custom Counter-Offer & Clause Negotiation Script (₹299)",
      priceInr: 299,
      url: "", // Configure Razorpay / Dodo Payments checkout URL when live
      comingSoonNote: "Early-access waitlist — leave your request via Feedback and we'll send your tailored script link.",
    } satisfies OfferActionConfig,
    legalReferral: {
      enabled: true,
      label: "Book a 15-Min Employment Lawyer / CTC Review",
      url: "", // Configure vetted legal/CA partner URL with UTM tracking
      comingSoonNote: "Vetted legal/CA partner slots opening soon.",
      sponsored: true,
    } satisfies OfferActionConfig,
  },

  /** Government Jobs Exam-Prep Partner Strip (/gov-jobs). */
  govJobsPartners: {
    enabled: true,
    heading: "Exam-prep partners",
    disclosure: "Partner links — clearly labelled, optional, and never required to browse official government notices.",
    items: [
      { id: "testbook", name: "Testbook", tagline: "Mock tests for SSC, Banking, Railways & State PSC", url: "https://testbook.com/?utm_source=jaos&utm_medium=partner&utm_campaign=gov_jobs", enabled: true },
      { id: "oliveboard", name: "Oliveboard", tagline: "RBI, SEBI, NABARD & Banking Officer prep", url: "https://www.oliveboard.in/?utm_source=jaos&utm_medium=partner&utm_campaign=gov_jobs", enabled: true },
      { id: "adda247", name: "Adda247", tagline: "Bilingual Hindi/English govt exam batches", url: "https://www.adda247.com/?utm_source=jaos&utm_medium=partner&utm_campaign=gov_jobs", enabled: true },
    ] satisfies PartnerItem[],
  },

  /** Resume / Profile Match Rescue Card (shown when JD fit score < 70%). */
  profileMatchRescue: {
    enabled: true,
    thresholdPct: 70,
    tripwire: {
      enabled: true,
      label: "Shortlist Rescue Pack — One-Time (₹499)",
      priceInr: 499,
      url: "", // Configure Razorpay / Dodo Payments checkout URL when live
      comingSoonNote: "Request early access via Feedback — includes tailored ATS rewrite + keyword audit.",
    } satisfies OfferActionConfig,
    humanReview: {
      enabled: true,
      label: "Book Vetted Human Resume Review",
      url: "", // Configure partner URL when live
      comingSoonNote: "Human review slots opening soon.",
      sponsored: true,
    } satisfies OfferActionConfig,
  },
} as const;
