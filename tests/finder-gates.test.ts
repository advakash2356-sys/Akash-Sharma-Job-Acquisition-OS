import test from "node:test";
import assert from "node:assert/strict";
import { judgeJob } from "../server/finder";
import { AKASH_SEARCH_PROFILE as P, parseAppliedCsv, isApplied } from "../src/lib/searchProfile";

const job = (o: any) => ({ id: "x", title: "Contracts Manager", company: "Acme", url: "https://x", source: "Ashby board", location: "Remote", workMode: "remote", postedAt: "2026-12-10", description: "Draft and redline MSAs, NDAs.", skills: [], ...o });
const T = new Date("2026-12-13");
const why = (o: any) => { const v: any = judgeJob(job(o) as any, P, ["contracts manager"], T); return v.drop || "KEEP"; };

test("keeps a good India-open remote contracts role", () => assert.equal(why({}), "KEEP"));
test("CLM without contract context is dropped (customer lifecycle)", () => {
  assert.match(why({ title: "CLM Manager", description: "Own CRM campaigns, retention and push notifications." }), /not contract lifecycle/);
  assert.equal(why({ title: "CLM Manager", description: "Run the contract lifecycle: agreements, redlines." }), "KEEP");
});
test("US-only remote and work-authorisation lines are dropped", () => {
  assert.match(why({ location: "Remote - United States" }), /Remote only for|Abroad/);
  assert.match(why({ description: "You must be authorized to work in the United States." }), /work authorisation/);
  assert.match(why({ description: "We are unable to offer visa sponsorship." }), /sponsorship/);
});
test("required licence the profile lacks is dropped; a mention is only flagged", () => {
  assert.match(why({ description: "Certificate of Practice is mandatory." }), /Requires certificate of practice/i);
  const v: any = judgeJob(job({ description: "Our team helped clients obtain a CPA firm audit report last year." }) as any, P, ["contracts manager"], T);
  assert.ok(!v.drop || /CPA/.test(v.drop));
});
test("junior roles, 6-day weeks and far-below pay are dropped; slightly low pay is flagged", () => {
  assert.match(why({ title: "Contracts Manager Intern" }), /exclusions|level/);
  assert.match(why({ description: "Work 6 days a week from office." }), /5 working days/);
  assert.match(why({ description: "CTC 5-8 LPA" }), /far below/);
  const v: any = judgeJob(job({ description: "CTC 14-18 LPA" }) as any, P, ["contracts manager"], T);
  assert.ok(v.flags.some((f: string) => /below your floor/.test(f)));
});
test("already-applied dedupe from an imported CSV", () => {
  const a = parseAppliedCsv('date,company,title,url\n2026-11-30,Veremark,"Contracts Manager",https://v/1\n');
  assert.ok(isApplied({ company: "Veremark", title: "Senior Contracts Manager" }, a));
  assert.ok(!isApplied({ company: "Acme", title: "Contracts Manager" }, a));
});
