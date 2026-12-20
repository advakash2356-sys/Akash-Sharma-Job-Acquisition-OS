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
  const wf: any = judgeJob(job({ description: "Work 6 days a week from office." }) as any, P, ["contracts manager"], T);
  assert.ok(!wf.drop && wf.flags.some((f: string) => /Sunday schedule; pay not listed/.test(f))); // Akash: high-pay Sunday rule on, pay unknown -> kept with a flag
  const wk: any = judgeJob(job({ description: "Work 6 days a week from office." }) as any, { ...P, sundayHighPay: false }, ["contracts manager"], T);
  assert.match(wk.drop, /4-5 day week/);
  assert.match(why({ description: "CTC 5-8 LPA" }), /far below/);
  const v: any = judgeJob(job({ description: "CTC 14-18 LPA" }) as any, P, ["contracts manager"], T);
  assert.ok(v.flags.some((f: string) => /below your floor/.test(f)));
});
test("already-applied dedupe from an imported CSV", () => {
  const a = parseAppliedCsv('date,company,title,url\n2026-11-30,Veremark,"Contracts Manager",https://v/1\n');
  assert.ok(isApplied({ company: "Veremark", title: "Senior Contracts Manager" }, a));
  assert.ok(!isApplied({ company: "Acme", title: "Contracts Manager" }, a));
});

test("generic words never decide the title match", () => {
  assert.match(why({ title: "Senior Product Manager" }), /not one of your target roles/);
  assert.match(why({ title: "Senior Commercial Account Manager" }), /not one of your target roles/);
  assert.equal(why({ title: "Manager of Contract Operations", location: "Remote (India)" }), "KEEP");
});

test("hidden home-country-only remote and 'anywhere in X' are dropped; contractor is not a contract role", () => {
  assert.match(why({ description: "Draft MSAs. Benefits: 401(k) match, medical." }), /home-country only/);
  assert.match(why({ location: "Anywhere in France" }), /Remote only for|Abroad/);
  assert.match(why({ title: "Inside Sales Contractor" }), /not one of your target roles/);
});

test("employment-type 'contract' and early-career are not matches; Associate Counsel is not junior", () => {
  assert.match(why({ title: "Global HR Operations Specialist [Contract]" }), /not one of your target roles/);
  assert.match(why({ title: "Contract Technical Recruiter" }), /not one of your target roles/);
  assert.match(why({ title: "Legal Operations and Contracts Specialist", description: "We're hiring an early-career specialist to draft NDAs." }), /Below your level/);
  assert.match(why({ description: "Remote anywhere in the United States. Draft MSAs." }), /home-country only/);
});

test("requisition-number prefixes do not defeat applied dedupe", () => {
  assert.ok(isApplied({ company: "innovaccer-analytics", title: "4424 - Senior Legal Expert" }, [{ company: "Innovaccer", title: "Senior Legal Expert" }]));
});
