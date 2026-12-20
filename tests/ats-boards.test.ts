import { test } from "node:test";
import assert from "node:assert/strict";
import { parseWorkable, parseSmartRecruiters, srDetailText, dailyCached, clearBoardCache, utcDay, ATS_BOARDS } from "../server/atsBoards.js";
import { cleanSearchProfile, EMPTY_SEARCH_PROFILE } from "../src/lib/searchProfile.js";
import { judgeJob } from "../server/finder.js";

const wk = { company: "PriceLabs", ats: "workable" as const, slug: "pricelabs" };
const sr = { company: "Turner & Townsend", ats: "smartrecruiters" as const, slug: "TurnerTownsend" };

test("Workable widget parsing: location, remote flag, date, description", () => {
  const d = { name: "PriceLabs", jobs: [
    { title: "Legal Counsel", shortcode: "ABC", url: "https://apply.workable.com/j/ABC", telecommuting: true, city: "Bengaluru", country: "India",
      locations: [{ city: "Bengaluru", country: "India" }, { city: "Hidden", country: "X", hidden: true }], published_on: "2026-12-07", created_at: "2026-10-14",
      description: "<p>Draft &amp; review <b>contracts</b>.</p>", requirements: "<ul><li>5 years</li></ul>", employment_type: "Full-time" },
    { title: "", shortcode: "NO" },
  ] };
  const out = parseWorkable(d, wk);
  assert.equal(out.length, 1);
  assert.equal(out[0].company, "PriceLabs");
  assert.equal(out[0].location, "Bengaluru, India | Remote");
  assert.equal(out[0].workMode, "remote");
  assert.equal(out[0].postedAt, "2026-12-07");
  assert.equal(out[0].description, "Draft & review contracts . 5 years");
  assert.equal(out[0].url, "https://apply.workable.com/j/ABC");
  assert.deepEqual(parseWorkable(null, wk), []);
});

test("SmartRecruiters list parsing: fullLocation, remote/hybrid, releasedDate, posting URL", () => {
  const out: any[] = parseSmartRecruiters([
    { id: "744000167594494", name: "Contract Reviewer", company: { name: "Turner & Townsend" }, releasedDate: "2026-12-17T05:00:00.000Z",
      location: { city: "Gurugram", region: "Haryana", country: "in", remote: false, hybrid: false, fullLocation: "Gurugram, Haryana, India" } },
    { id: "2", name: "Contracts Manager", location: { city: "London", country: "gb", hybrid: true }, releasedDate: "2026-11-01T00:00:00Z" },
  ], sr);
  assert.equal(out.length, 2);
  assert.equal(out[0].location, "Gurugram, Haryana, India");
  assert.equal(out[0].postedAt, "2026-12-17");
  assert.equal(out[0].url, "https://jobs.smartrecruiters.com/TurnerTownsend/744000167594494");
  assert.equal(out[0].company, "Turner & Townsend");
  assert.equal(out[1].location, "London, gb | Hybrid");
  assert.equal(out[1].workMode, "hybrid");
  assert.equal(srDetailText({ jobAd: { sections: { jobDescription: { text: "<p>Review contracts</p>" }, qualifications: { text: "<p>LLB</p>" } } } }), "Review contracts LLB");
  assert.ok(ATS_BOARDS.some((b) => b.slug === "TurnerTownsend") && ATS_BOARDS.some((b) => b.ats === "workable"));
});

test("daily board cache: second read same UTC day is reused; next day refetches; empty reads are not cached", async () => {
  clearBoardCache();
  let calls = 0;
  const load = async () => { calls++; return [{ id: String(calls) }]; };
  const d1 = new Date("2026-12-20T05:00:00Z"), d1late = new Date("2026-12-20T23:00:00Z"), d2 = new Date("2026-12-21T01:00:00Z");
  assert.equal(utcDay(d1), "2026-12-20");
  await dailyCached("k", load, d1);
  await dailyCached("k", load, d1late);
  assert.equal(calls, 1);
  await dailyCached("k", load, d2);
  assert.equal(calls, 2);
  let empty = 0;
  await dailyCached("e", async () => { empty++; return []; }, d1);
  await dailyCached("e", async () => { empty++; return []; }, d1);
  assert.equal(empty, 2);
});

test("60-day age gate: default 60, configurable in the profile, 0 = off, clear reason", () => {
  assert.equal(EMPTY_SEARCH_PROFILE.maxAgeDays, 60);
  assert.equal(cleanSearchProfile({}).maxAgeDays, 60);
  assert.equal(cleanSearchProfile({ maxAgeDays: "30" }).maxAgeDays, 30);
  assert.equal(cleanSearchProfile({ maxAgeDays: 0 }).maxAgeDays, 0);
  assert.equal(cleanSearchProfile({ maxAgeDays: "abc" }).maxAgeDays, 60);
  assert.equal(cleanSearchProfile({ maxAgeDays: 9999 }).maxAgeDays, 365);
  assert.deepEqual(cleanSearchProfile({ packs: ["atsboards", "wfa"] }).packs, ["atsboards", "wfa"]);
  const today = new Date("2026-12-20T00:00:00Z");
  const job = (postedAt: string) => ({ id: "1", title: "Contracts Manager", company: "A", url: "https://x", source: "s", location: "Gurugram, India", workMode: "", postedAt, description: "Draft contracts.", skills: [] } as any);
  const p = (o: any = {}) => cleanSearchProfile({ titles: ["Contracts Manager"], countries: ["IN"], locations: ["Gurugram"], modes: ["remote", "hybrid", "onsite"], ...o });
  const old: any = judgeJob(job("2026-09-01"), p(), ["Contracts Manager"], today);
  assert.equal(old.drop, "Older than 60 days (2026-09-01)");
  assert.ok(!("drop" in (judgeJob(job("2026-11-01"), p(), ["Contracts Manager"], today) as any)));
  assert.ok(!("drop" in (judgeJob(job("2026-09-01"), p({ maxAgeDays: 0 }), ["Contracts Manager"], today) as any)));
  assert.equal((judgeJob(job("2026-11-01"), p({ maxAgeDays: 30 }), ["Contracts Manager"], today) as any).drop, "Older than 30 days (2026-11-01)");
  // The "why hidden" panel groups by reason with the bracketed date removed.
  assert.equal(old.drop.replace(/\(.*\)|".*"/g, "").trim(), "Older than 60 days");
});
