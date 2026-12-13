import test from "node:test";
import assert from "node:assert/strict";
import { urlLocation } from "../server/snapshot";
// @ts-ignore vendored .mjs
import { workdayPathLocation } from "../scripts/collect/vendor/openjobs/workday.mjs";
import { cleanSearchProfile, defaultSearchProfile } from "../src/lib/searchProfile";

test("workday blank location falls back to URL slug", () => {
  assert.equal(workdayPathLocation("/job/Remote-IND/Legal-Counsel_R123", "Legal Counsel"), "Remote IND");
  assert.match(urlLocation("https://vertx.wd1.myworkdayjobs.com/en-US/careers/job/Remote-IND/Contract-Manager_R1", "Contract Manager"), /Remote IND/);
});

test("search profile: demo account gets the Akash preset, others start empty", () => {
  assert.ok(defaultSearchProfile("sharmatakash2@gmail.com").titles.length > 0);
  assert.equal(defaultSearchProfile("someone@example.com").titles.length, 0);
  assert.ok(Array.isArray(cleanSearchProfile({ titles: "x" } as any).titles));
});
