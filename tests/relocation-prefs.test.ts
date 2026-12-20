import test from "node:test";
import assert from "node:assert/strict";
import { judgeJob } from "../server/finder";
import { AKASH_SEARCH_PROFILE as A, EMPTY_SEARCH_PROFILE, cleanSearchProfile } from "../src/lib/searchProfile";

const P = cleanSearchProfile(A);
const job = (o: any) => ({ id: "x", title: "Contracts Manager", company: "Acme", url: "https://x", source: "Ashby board", location: "Remote", workMode: "remote", postedAt: "2026-12-15", description: "Draft and redline MSAs, NDAs.", skills: [], ...o });
const T = new Date("2026-12-20");
const run = (o: any, p: any = P) => judgeJob(job(o) as any, p, ["contracts manager"], T) as any;

test("Akash defaults: relocate in India, abroad with support, Sundays if 45 LPA+, ATS board pack", () => {
  assert.equal(P.relocateIndia, true); assert.equal(P.relocateAbroad, true); assert.equal(P.sundayHighPay, true); assert.equal(P.sundayMinLpa, 45);
  assert.ok(P.packs.includes("atsboards"));
  const e = cleanSearchProfile(EMPTY_SEARCH_PROFILE); assert.equal(e.relocateIndia, false); assert.equal(e.sundayHighPay, false);
  const old = cleanSearchProfile({ titles: ["x"], needsRelocation: true, needsVisa: true }); assert.equal(old.relocateIndia, true); assert.equal(old.relocateAbroad, true);
});
test("other Indian cities: kept with Relocation · India badge when on, hidden when off", () => {
  const v = run({ location: "Bengaluru, India", workMode: "onsite" });
  assert.ok(!v.drop, v.drop); assert.ok(v.badges.includes("Relocation · India"));
  const off = run({ location: "Bengaluru, India", workMode: "onsite" }, { ...P, relocateIndia: false });
  assert.match(off.drop, /relocation in India is off/);
  const home = run({ location: "Gurugram, India", workMode: "hybrid" }); assert.ok(!home.drop && !home.badges.includes("Relocation · India"));
});
test("abroad with sponsorship: Visa / Relocation badge + passport reminder; off hides it; Pakistan excluded", () => {
  const v = run({ location: "Berlin, Germany", workMode: "onsite", description: "Draft MSAs. Visa sponsorship and relocation support provided." });
  assert.ok(!v.drop, v.drop); assert.ok(v.badges.includes("Visa / Relocation")); assert.ok(v.flags.some((f: string) => /Passport/.test(f)));
  const off = run({ location: "Berlin, Germany", workMode: "onsite", description: "Draft MSAs. Visa sponsorship and relocation support provided." }, { ...P, relocateAbroad: false });
  assert.match(off.drop, /relocation abroad is off/);
  assert.match(run({ location: "Karachi, Pakistan", description: "Draft MSAs. Visa sponsorship provided." }).drop, /Pakistan/);
});
test("Sunday rule: high pay keeps with badge, low pay drops, rule off drops", () => {
  const hi = run({ description: "Work 6 days a week. CTC 45-65 LPA." }); assert.ok(!hi.drop, hi.drop); assert.ok(hi.badges.includes("Sundays OK · ₹45 LPA+"));
  assert.match(run({ description: "Work 6 days a week. CTC 20-30 LPA." }).drop, /below ₹45 LPA/);
  assert.match(run({ description: "Sunday working is expected." }, { ...P, sundayHighPay: false }).drop, /4-5 day week/);
});
test("unnamed employers and Jobgether listings are dropped", () => {
  assert.match(run({ company: "Jobgether" }).drop, /Employer not named/);
  assert.match(run({ company: "Confidential" }).drop, /Employer not named/);
  assert.match(run({ company: "" }).drop, /Employer not named/);
  assert.match(run({ url: "https://jobs.lever.co/jobgether/abc" }).drop, /Employer not named/);
});
test("'Anywhere' remote with US-only signals in the description is dropped", () => {
  assert.match(run({ location: "Remote (Anywhere)", description: "Draft MSAs. Candidates must reside in the US. 401(k) matching." }).drop, /home-country only/);
  assert.ok(!run({ location: "Remote (Anywhere)" }).drop);
});
