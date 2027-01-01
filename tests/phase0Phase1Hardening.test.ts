import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { sanitizeCsvCell, sanitizeFormulaCell, toCsvCell } from "../src/lib/csvSafe.js";
import { endpointFor, parseBoardJson, fetchCompany } from "../server/ats/connectors.js";
import { scanOffer, buildHrClarificationEmail } from "../src/lib/offerShield.js";
import { COPYRIGHT } from "../src/lib/brand.js";
import { ENABLE_GMAIL_SYNC, GOODWILL_COPY, SUPPORT_EMAIL } from "../src/config/app.js";
import commentsHandler from "../api/comments.js";
import statusHandler from "../api/status.js";
import gmailSyncHandler from "../api/gmail-sync/[action].js";

function mockRes() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: any = null;
  const res = {
    setHeader(k: string, v: string) { headers[k.toLowerCase()] = v; },
    status(code: number) { statusCode = code; return res; },
    json(data: any) { body = data; return res; },
    get statusCode() { return statusCode; },
    get body() { return body; },
    get headers() { return headers; },
  };
  return res;
}

test("0.4 sanitizeCsvCell neutralizes spreadsheet formulas (CWE-1236)", () => {
  assert.equal(sanitizeCsvCell("=SUM(1,1)"), '"\'=SUM(1,1)"');
  assert.equal(sanitizeCsvCell("+cmd"), "'+cmd");
  assert.equal(sanitizeCsvCell("-2+3"), "'-2+3");
  assert.equal(sanitizeCsvCell("@SUM(A1)"), "'@SUM(A1)");
  assert.equal(sanitizeCsvCell("  =1+1"), "'  =1+1");
  assert.equal(sanitizeCsvCell("\t=HYPERLINK()"), "'\t=HYPERLINK()");
  assert.equal(sanitizeCsvCell("Normal Name"), "Normal Name");
  assert.equal(sanitizeCsvCell('Quote "here"'), '"Quote ""here"""');
  assert.equal(sanitizeFormulaCell("  +cmd"), "'  +cmd");
  assert.equal(toCsvCell("=1+1"), '"\'=1+1"');
});

test("0.3 Greenhouse endpoint omits ?content=true and truncated JSON returns clean error", async () => {
  const ep = endpointFor({ name: "Stripe", ats: "greenhouse", slug: "stripe" });
  assert.ok(ep);
  assert.equal(ep.url, "https://boards-api.greenhouse.io/v1/boards/stripe/jobs");
  assert.ok(!ep.url.includes("content=true"));

  assert.throws(
    () => parseBoardJson('{"jobs":[{"title":"Eng"'),
    /Employer board response was too large to parse live; try opening the direct careers link\./
  );

  const res = await fetchCompany(
    { name: "Stripe", ats: "greenhouse", slug: "stripe" },
    async () => ({ status: 200, ok: true, text: async () => '{"jobs":[{"id":1,"title":"Truncated' })
  );
  assert.equal(res.jobs.length, 0);
  assert.equal(res.errors[0], "Employer board response was too large to parse live; try opening the direct careers link.");
});

test("0.5 /api/status sets Cache-Control with s-maxage=60 and stale-while-revalidate=300", async () => {
  const res = mockRes();
  await statusHandler({}, res);
  assert.equal(res.statusCode, 200);
  assert.match(res.headers["cache-control"] || "", /s-maxage=60/);
  assert.match(res.headers["cache-control"] || "", /stale-while-revalidate=300/);
});

test("0.6 POST /api/comments returns 400 on malformed JSON (not 500)", async () => {
  const req1: any = {
    method: "POST",
    headers: { origin: "https://akash-sharma-job-acquisition-os.vercel.app" },
    get body() { throw new Error("Invalid JSON"); },
  };
  const res1 = mockRes();
  await commentsHandler(req1, res1);
  assert.equal(res1.statusCode, 400);
  assert.equal(res1.body?.code, "BAD_JSON");

  const req2: any = {
    method: "POST",
    headers: { origin: "https://akash-sharma-job-acquisition-os.vercel.app" },
    body: "{bad",
  };
  const res2 = mockRes();
  await commentsHandler(req2, res2);
  assert.equal(res2.statusCode, 400);
  assert.equal(res2.body?.code, "BAD_JSON");
});

test("0.6 Offer Shield flags employer retention of original academic/degree certificates", () => {
  const sample = "Upon joining, you must deposit your original degree certificates and mark sheets with HR for custody during the 2-year tenure.";
  const clauses = scanOffer(sample);
  const hit = clauses.find((c) => c.kind === "Original documents held");
  assert.ok(hit, "Expected Original certificate retention clause to be detected");
  assert.equal(hit.risk, "red");
  assert.match(hit.why, /unfair|challengeable/i);

  const email = buildHrClarificationEmail(clauses);
  assert.match(email, /original certificates/i);
});

test("Phase 1 /api/gmail-sync/auth-url returns generic 503 with no missingEnv/setupGuide when unconfigured", async () => {
  const prevSecret = process.env.GOOGLE_CLIENT_SECRET;
  delete process.env.GOOGLE_CLIENT_SECRET;
  try {
    const req: any = { method: "GET", query: { action: "auth-url" }, headers: {} };
    const res = mockRes();
    await gmailSyncHandler(req, res);
    assert.equal(res.statusCode, 503);
    assert.deepEqual(res.body, { error: "Gmail sync is not enabled" });
    assert.equal("missingEnv" in res.body, false);
    assert.equal("setupGuide" in res.body, false);
  } finally {
    if (prevSecret !== undefined) process.env.GOOGLE_CLIENT_SECRET = prevSecret;
  }
});

test("Phase 0 & 1 config, brand, and vercel.json hygiene", () => {
  assert.equal(COPYRIGHT, `© ${new Date().getFullYear()} Akash Sync Agent`);
  assert.equal(SUPPORT_EMAIL, "");
  assert.equal(ENABLE_GMAIL_SYNC, false);
  assert.equal(GOODWILL_COPY, "");

  const vercel = JSON.parse(fs.readFileSync(path.join(process.cwd(), "vercel.json"), "utf8"));
  const rewriteSources = vercel.rewrites.map((r: any) => r.source);
  assert.ok(rewriteSources.includes("/app"));
  assert.ok(rewriteSources.includes("/app/:path*"));
  assert.ok(rewriteSources.includes("/settings"));
  assert.ok(rewriteSources.includes("/settings/:path*"));

  const allHeadersText = JSON.stringify(vercel.headers);
  assert.ok(!allHeadersText.includes("interest-cohort=()"), "Permissions-Policy must not include interest-cohort=()");
  assert.ok(allHeadersText.includes("max-age=86400, stale-while-revalidate=604800"), "Image cache headers missing");
  assert.ok(allHeadersText.includes("generativelanguage.googleapis.com"), "Offer Shield CSP missing Gemini host");
});
