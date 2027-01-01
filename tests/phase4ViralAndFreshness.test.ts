import test from "node:test";
import assert from "node:assert/strict";
import { encodeQrMatrix } from "../src/lib/qrCode.ts";
import { stripPersonalIdentifiers, buildVerdictShareText, buildWhatsAppShareUrl, buildLinkedInShareUrl, verdictCardUrl } from "../src/lib/verdictCard.ts";
import { normalizedJobKey, badges, isStaleOrReposted, type DJob } from "../src/lib/directJobs.ts";
import { runAts } from "../server/atsIngest.ts";

test("4.1 QR encoder generates valid 33x33 Version 4-M matrix for card_scam and card_offer URLs", () => {
  for (const kind of ["scam", "offer"] as const) {
    const url = verdictCardUrl(kind);
    assert.match(url, /\?src=card_(scam|offer)$/);
    const qr = encodeQrMatrix(url);
    assert.equal(qr.size, 33);
    assert.equal(qr.modules.length, 33);
    // Verify top-left, top-right, bottom-left 7x7 finder outer borders are dark
    for (let i = 0; i < 7; i++) {
      assert.equal(qr.modules[0][i], true);
      assert.equal(qr.modules[6][i], true);
      assert.equal(qr.modules[0][32 - i], true);
      assert.equal(qr.modules[32 - i][0], true);
    }
    // Verify center 3x3 of top-left finder is dark
    assert.equal(qr.modules[3][3], true);
    // Verify dark module at (25, 8)
    assert.equal(qr.modules[25][8], true);
  }
});

test("4.1 Verdict share cards strictly anonymize PII and company names", () => {
  const cleaned = stripPersonalIdentifiers("Mr. Rahul Verma from Acme Technologies Pvt Ltd called +91 9876543210 or rahul@acme.com / pay rahul@okaxis");
  assert.ok(!cleaned.includes("9876543210"));
  assert.ok(!cleaned.includes("rahul@acme.com"));
  assert.ok(!cleaned.includes("rahul@okaxis"));
  assert.ok(!cleaned.includes("Acme Technologies"));
  assert.ok(!cleaned.includes("Rahul Verma"));

  const scamTxt = buildVerdictShareText({ kind: "scam", verdict: "high", riskScore: 85, redFlagCount: 3, cautionCount: 1 });
  assert.match(scamTxt, /85\/100/);
  assert.match(scamTxt, /3 red flags/);
  assert.match(scamTxt, /\?src=card_scam/);

  const offerTxt = buildVerdictShareText({ kind: "offer", statedAnnualCtcInr: 1800000, monthlyInHandInr: 112000, monthlyGrossGapInr: 38000, takeHomePct: 75, highRiskClauseCount: 2 });
  assert.match(offerTxt, /FY 2026-27/);
  assert.match(offerTxt, /\?src=card_offer/);
  assert.match(buildWhatsAppShareUrl({ kind: "scam", verdict: "high", riskScore: 85, redFlagCount: 3, cautionCount: 1 }), /^https:\/\/wa\.me\/\?text=/);
  assert.match(buildLinkedInShareUrl("offer"), /^https:\/\/www\.linkedin\.com\/sharing\/share-offsite\/\?url=/);
});

test("4.2 Freshness, direct-employer, and ghost-risk badges follow exact rules", () => {
  const now = Date.parse("2027-01-02T12:00:00Z");
  const baseJob: DJob = {
    id: "gh:stripe:1", company: "Stripe", title: "Staff Engineer", location: "Bengaluru, India",
    remote: false, department: "Eng", url: "https://boards.greenhouse.io/stripe/jobs/1",
    postedAt: "2027-01-02T06:00:00Z", firstSeenAt: "2027-01-02T06:00:00Z", lastSeenAt: "2027-01-02T12:00:00Z",
    text: "", ats: "greenhouse", region: "india", why: "India",
  };
  const bFresh = badges(baseJob, [baseJob], now);
  assert.ok(bFresh.some((x) => x.id === "fresh" && x.label === "Fresh < 24h · Direct portal"));
  assert.ok(bFresh.some((x) => x.id === "direct" && x.label === "Direct employer · No consultancy"));
  assert.ok(!bFresh.some((x) => x.id === "stale"));

  // Agency must NOT get Direct employer · No consultancy badge
  const agencyJob: DJob = { ...baseJob, id: "gh:randstad:2", company: "Randstad Staffing Services" };
  assert.ok(!badges(agencyJob, [agencyJob], now).some((x) => x.id === "direct"));

  // Stale by age > 30d
  const oldJob: DJob = { ...baseJob, postedAt: "2026-11-25T00:00:00Z", firstSeenAt: "2026-11-25T00:00:00Z" };
  assert.equal(isStaleOrReposted(oldJob, now).stale, true);
  assert.ok(badges(oldJob, [oldJob], now).some((x) => x.id === "stale" && x.label === "Stale / reposted (ghost risk)"));

  // Stale by repostCount >= 3 even if recent
  const repostedJob: DJob = { ...baseJob, repostCount: 3 };
  assert.equal(isStaleOrReposted(repostedJob, now).stale, true);
  assert.ok(badges(repostedJob, [repostedJob], now).some((x) => x.id === "stale" && /Reposted 3 times/.test(x.why)));
});

test("4.2 atsIngest tracks firstSeenAt and repostCount per normalized (company, title, location) key", async () => {
  const k1 = normalizedJobKey({ company: "Stripe", title: "Backend Engineer!", location: "Bengaluru, India" });
  const k2 = normalizedJobKey({ company: "stripe ", title: "backend  engineer", location: "bengaluru india" });
  assert.equal(k1, k2);

  const companies = [{ name: "Stripe", ats: "greenhouse" as const, slug: "stripe" }];
  const mkFetcher = (jobId: number) => async () => ({
    status: 200, ok: true,
    text: async () => JSON.stringify({ jobs: [{ id: jobId, title: "Backend Engineer", location: { name: "Bengaluru, India" }, absolute_url: `https://boards.greenhouse.io/stripe/jobs/${jobId}`, departments: [{ name: "Eng" }] }] }),
  });

  // First run (empty prev): backward-compatible, repostCount = 0, baseline = true
  const t1 = Date.parse("2027-01-01T00:00:00Z");
  const run1 = await runAts({ companies, prev: new Map(), fetcher: mkFetcher(101), now: t1 });
  assert.equal(run1.all.length, 1);
  assert.equal(run1.all[0].repostCount, 0);
  assert.equal(run1.all[0].firstSeenAt, "2027-01-01T00:00:00.000Z");

  // Second run: same role reposted under new requisition ID 202 -> preserves firstSeenAt & increments repostCount
  const prevMap = new Map(run1.all.map((j) => [j.id, j]));
  const t2 = Date.parse("2027-01-02T00:00:00Z");
  const run2 = await runAts({ companies, prev: prevMap, fetcher: mkFetcher(202), now: t2 });
  const active = run2.all.find((j) => !j.removedAt);
  assert.ok(active);
  assert.equal(active.id, "gh:stripe:202");
  assert.equal(active.firstSeenAt, "2027-01-01T00:00:00.000Z");
  assert.equal(active.repostCount, 1);
});
