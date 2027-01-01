import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MONETIZATION } from "../src/config/monetization.ts";
import { encodeCandidateCardLink, decodeCandidateCardHash, formatCandidateCardText, CARD_FRAGMENT_PREFIX } from "../src/lib/candidateCard.ts";

test("Phase 2.2: Managed AI Trial defaults off and never uses a server Gemini key", () => {
  assert.equal(MONETIZATION.managedAiTrial.enabled, false);
  assert.equal(MONETIZATION.managedAiTrial.monthlyAllowance, 3);
  assert.equal(MONETIZATION.managedAiTrial.providerConfigured, false);
});

test("Phase 3 Track A: Offer Shield ₹299 and Sprint Pack ₹199/₹399 config defaults safely with no live checkout URL", () => {
  assert.equal(MONETIZATION.offerShield.tripwire.priceInr, 299);
  assert.equal(MONETIZATION.offerShield.tripwire.url, "");
  assert.equal(MONETIZATION.sprintPack.starter.priceInr, 199);
  assert.equal(MONETIZATION.sprintPack.pro.priceInr, 399);
  assert.equal(MONETIZATION.sprintPack.starter.url, "");
  assert.equal(MONETIZATION.sprintPack.pro.url, "");
});

test("Phase 3 Track B: Employer pilot tiers from config (₹4,999 flat / ₹14,999/mo) with guarantee off by default", () => {
  assert.equal(MONETIZATION.employers.tiers.length, 2);
  assert.equal(MONETIZATION.employers.tiers[0].priceLabel, "₹4,999");
  assert.equal(MONETIZATION.employers.tiers[0].badge, "Pilot Offer");
  assert.equal(MONETIZATION.employers.tiers[0].payOnInterviewGuaranteeEnabled, false);
  assert.equal(MONETIZATION.employers.tiers[1].priceLabel, "₹14,999");
  assert.equal(MONETIZATION.employers.tiers[1].badge, "Pilot Offer");
});

test("Phase 3 Track C: CA and employment lawyer partner URLs default empty so cards stay hidden", () => {
  assert.equal(MONETIZATION.partners.caCompliance.url, "");
  assert.equal(MONETIZATION.partners.employmentLawyer.url, "");
});

test("Phase 3 Track B: Client-side Candidate Card encodes/decodes strictly in URL fragment (#...)", () => {
  const card = {
    v: 1 as const,
    roleSummary: "Senior Legal Ops Lead · 9 yrs",
    experienceYears: "9 years",
    location: "Delhi NCR / Remote",
    noticePeriod: "Immediate" as const,
    buyoutWillingness: "Yes" as const,
    expectedCtcLpa: "₹20-26 LPA",
    skills: "CLM, SaaS Contracts, Redlining",
    voiceLevel: 8,
    voiceScorePct: 80,
    voiceAnswersCount: 5,
    voiceTimestamp: "2027-01-02",
    generatedAt: "2027-01-02 02:00 UTC",
  };
  const link = encodeCandidateCardLink(card, "https://akash-sharma-job-acquisition-os.vercel.app/voice-practice");
  assert.ok(link.includes(CARD_FRAGMENT_PREFIX));
  const hash = link.slice(link.indexOf("#"));
  const decoded = decodeCandidateCardHash(hash);
  assert.ok(decoded);
  assert.equal(decoded.roleSummary, card.roleSummary);
  assert.equal(decoded.noticePeriod, "Immediate");
  assert.equal(decoded.voiceScorePct, 80);
  assert.equal(decodeCandidateCardHash("#bad"), null);

  const txt = formatCandidateCardText(card);
  assert.match(txt, /Self-Reported & Practice-Based/i);
  assert.match(txt, /not third-party verified/i);
});

test("Phase 2 & 3 UI hygiene: no env var names leaked in user-facing components", () => {
  const uiFiles = [
    "src/components/AiAccessBanner.tsx",
    "src/components/CandidateCardBuilder.tsx",
    "src/pages/Employers.tsx",
    "src/pages/OfferShield.tsx",
    "src/pages/RemoteKit.tsx",
    "src/pages/Settings.tsx",
  ];
  for (const f of uiFiles) {
    const txt = readFileSync(f, "utf8");
    assert.ok(!/VITE_[A-Z0-9_]+/.test(txt), `Env var name leaked in ${f}`);
  }
});
