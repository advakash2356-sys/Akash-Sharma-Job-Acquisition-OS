import { test } from "node:test";
import assert from "node:assert/strict";
import { regionOnly, salaryLine, typeLine, sponsorshipLine, aiRedFlag, verify, PACK_BOARDS } from "../server/sourcePacks.js";
import { cleanSearchProfile } from "../src/lib/searchProfile.js";
import { judgeJob } from "../server/finder.js";

test("source packs: profile fields are validated and default to none", () => {
  const p = cleanSearchProfile({ titles: ["x"], packs: ["wfa", "bogus", "wfa", "ukboards"], allowEU: "yes" });
  assert.deepEqual(p.packs, ["wfa", "ukboards"]); assert.equal(p.allowEU, false);
  assert.deepEqual(cleanSearchProfile({}).packs, []);
  assert.ok(PACK_BOARDS.wfa.length >= 5 && PACK_BOARDS.highpay.length === 5);
});

test("location wording: global accepted, region-only rejected unless allowed / own country", () => {
  for (const l of ["Anywhere", "Remote, Global", "Home based - Worldwide", "Open to applicants globally", "Remote"]) assert.equal(regionOnly(l), "", l);
  for (const l of ["Remote USA", "Remote - US only", "North America only", "Remote (US or Canada)", "USA (Remote)", "Remote - EU only"]) assert.ok(regionOnly(l), l);
  assert.equal(regionOnly("Remote - EU only", true), "");
  assert.equal(regionOnly("Anywhere in the United States"), ""); // handled by the existing hidden home-country gate
  const prof = cleanSearchProfile({ titles: ["Contracts Manager"], countries: ["IN"], modes: ["remote"] });
  const v: any = judgeJob({ id: "1", title: "Contracts Manager", company: "A", url: "https://x", source: "s", location: "Remote USA", workMode: "remote", postedAt: "", description: "Draft MSAs and contracts.", skills: [] } as any, prof, ["Contracts Manager"]);
  assert.ok("drop" in v);
});

test("verification fields: salary, type, sponsorship, missing location", () => {
  assert.equal(salaryLine({ description: "Salary range: $180,000 - $300,000 USD." }), "$180,000 - $300,000");
  assert.equal(salaryLine({ comp: "$$34,000 - $40,000 USD" }), "$34,000 - $40,000 USD");
  assert.equal(salaryLine({ description: "We offer competitive pay." }), "Not listed");
  assert.equal(typeLine({ employmentType: "FullTime" }), "Full-time");
  assert.equal(typeLine({ title: "Counsel (Contract)" }), "Contract");
  assert.match(sponsorshipLine({ description: "We do not offer visa sponsorship for this role." }), /sponsorship/);
  assert.equal(sponsorshipLine({ description: "Great team." }), "Not stated");
  const v = verify({ url: "https://x", location: "" }); assert.deepEqual(v.missing, ["location line"]); assert.equal(v.locationLine, "Not stated");
});

test("AI-training red flags", () => {
  assert.ok(aiRedFlag({ title: "AI trainer", company: "X", description: "Pay a registration fee to join" }));
  assert.ok(aiRedFlag({ title: "Data entry", company: "", description: "" }));
  assert.equal(aiRedFlag({ title: "Legal Expert", company: "Alignerr", description: "Remote hourly contract" }), "");
});
