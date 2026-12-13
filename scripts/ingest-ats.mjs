#!/usr/bin/env node
/**
 * JAOS v2 ATS ingest, manual / local run (clean-room, Akash Sync Agent). Run: npx tsx scripts/ingest-ats.mjs [--no-gov] [--trust-network]
 * The same code runs daily on Vercel (cron -> /api/gov/ingest?part=ats, results in Blob); this script is for running it by hand and for
 * refreshing the committed fallback shards. It reads data/companies.json + data/discovered_slugs.json, diffs against the previous shards
 * and writes public/data/jobs-india.json.gz, jobs-remote.json.gz, jobs-gov.json.gz and data/ingest-report.json.
 * Every fetch goes through the SSRF-guarded fetcher (https only, public IPs, re-validated redirects). --trust-network uses plain fetch instead, ONLY for
 * sandboxes whose DNS returns fake private IPs (198.18.x.x); the job feeds are fixed public hosts from data/companies.json.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { runAts, govRows, shardBuf, ungz } from "../server/atsIngest.ts";
import { safeFetcher } from "../server/safeFetch.ts";

const NOW = Date.now(), NOW_ISO = new Date(NOW).toISOString();
const read = (p, d) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return d; } };
const readShard = (p) => { try { return ungz(readFileSync(p)); } catch { return null; } };
const seed = read("data/companies.json", { companies: [] }).companies, queued = read("data/discovered_slugs.json", { companies: [] }).companies;
const seen = new Set(); const companies = [...seed, ...queued].filter((c) => { const k = c.ats + ":" + (c.tenant || c.slug); if (seen.has(k)) return false; seen.add(k); return true; });
const prev = new Map();
for (const f of ["india", "remote"]) for (const j of readShard("public/data/jobs-" + f + ".json.gz")?.jobs || []) prev.set(j.id, j);

const run = await runAts({ companies, prev, fetcher: process.argv.includes("--trust-network") ? (u, i = {}) => fetch(u, { ...i, redirect: "follow", signal: AbortSignal.timeout(15000) }) : (u, i) => safeFetcher(u, i, 15000), now: NOW, maxPages: 10 });
mkdirSync("public/data", { recursive: true });
const write = (name, jobs, extra = {}) => { const buf = shardBuf(jobs, NOW_ISO, extra); writeFileSync("public/data/" + name, buf); return buf.length; };
const sizes = { india: write("jobs-india.json.gz", run.all.filter((j) => j.region === "india")), remote: write("jobs-remote.json.gz", run.all.filter((j) => j.region === "remote")) };

let gov = { skipped: true };
if (!process.argv.includes("--no-gov")) {
  try {
    const { govPostings } = await import("../server/govPostings.ts");
    const f = await govPostings(NOW, true);
    const prevGov = new Map((readShard("public/data/jobs-gov.json.gz")?.jobs || []).map((j) => [j.id, j]));
    const jobs = govRows(f.postings || [], prevGov, NOW_ISO);
    sizes.gov = write("jobs-gov.json.gz", jobs, { stats: f.stats }); gov = { count: jobs.length, stats: f.stats };
  } catch (e) { gov = { error: String(e?.message || e).slice(0, 200) }; }
}
const report = { generatedAt: NOW_ISO, firstRun: run.firstRun, companies: companies.length, perConnector: run.perConnector, perCompany: run.perCompany, kept: run.all.filter((j) => !j.removedAt).length, removedThisRun: run.removedNow, excluded: run.excluded, gzipBytes: sizes, gov };
writeFileSync("data/ingest-report.json", JSON.stringify(report, null, 1) + "\n");
console.log(JSON.stringify({ perConnector: run.perConnector, kept: report.kept, excluded: run.excluded, sizes, gov: gov.count ?? gov.error ?? "skipped" }));
