#!/usr/bin/env node
/**
 * JAOS v2 ATS ingest (clean-room, Akash Sync Agent). Run: npx tsx scripts/ingest-ats.mjs [--no-gov]
 * Reads data/companies.json + data/discovered_slugs.json, calls each employer's public job-board feed,
 * diffs against the previous shards (firstSeenAt / lastSeenAt / removedAt) and writes
 * public/data/jobs-india.json.gz, jobs-remote.json.gz, jobs-gov.json.gz and data/ingest-report.json.
 * One broken feed never fails the run: each source returns { jobs, errors, meta }.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
import { fetchCompany, UA_ATS } from "../server/ats/connectors.ts";
import { classifyRegion } from "../src/lib/directJobs.ts";

const NOW = Date.now(), NOW_ISO = new Date(NOW).toISOString(), KEEP_REMOVED_DAYS = 30;
const read = (p, d) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return d; } };
const readShard = (p) => { try { return JSON.parse(gunzipSync(readFileSync(p)).toString("utf8")); } catch { return null; } };
const fetcher = (url, init = {}) => fetch(url, { ...init, redirect: "follow", signal: AbortSignal.timeout(15000) });

const robotsCache = new Map();
async function robotsOk(url) {
  const u = new URL(url); if (!robotsCache.has(u.origin)) robotsCache.set(u.origin, (async () => {
    try { const r = await fetcher(u.origin + "/robots.txt", { headers: { "user-agent": UA_ATS } }); if (r.status >= 500) return null; if (!r.ok) return [];
      const rules = []; let group = false, inUa = false;
      for (const l of (await r.text()).split(/\r?\n/)) { const i = l.indexOf(":"); if (i < 0) continue; const key = l.slice(0, i).trim().toLowerCase(), val = l.slice(i + 1).split("#")[0].trim();
        if (key === "user-agent") { if (!inUa) group = false; inUa = true; if (val === "*" || /jaos/i.test(val)) group = true; continue; }
        inUa = false; if (group && (key === "disallow" || key === "allow") && val) rules.push([key, new RegExp("^" + val.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"))]); }
      return rules; } catch { return null; } })());
  const rules = await robotsCache.get(u.origin); if (rules === null) return false;
  let best = null; for (const [k, re] of rules) { const m = u.pathname.match(re); if (m && (!best || m[0].length > best[1])) best = [k, m[0].length]; }
  return !best || best[0] === "allow";
}
async function pool(items, n, fn) { const out = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } })); return out; }

const seed = read("data/companies.json", { companies: [] }).companies, queued = read("data/discovered_slugs.json", { companies: [] }).companies;
const seen = new Set(); const companies = [...seed, ...queued].filter((c) => { const k = c.ats + ":" + (c.tenant || c.slug); if (seen.has(k)) return false; seen.add(k); return true; });
const results = await pool(companies, 6, (c) => fetchCompany(c, fetcher, { now: NOW, maxPages: 10, searchText: c.search, robots: robotsOk }));

const prev = new Map();
for (const f of ["india", "remote"]) for (const j of readShard("public/data/jobs-" + f + ".json.gz")?.jobs || []) prev.set(j.id, j);
const firstRun = prev.size === 0;
const cur = new Map(); const excluded = {}; const perConnector = {}; const perCompany = [];
for (const r of results) {
  const pc = (perConnector[r.meta.ats] ||= { companies: 0, companiesOk: 0, jobsFetched: 0, jobsKept: 0, errors: 0 });
  pc.companies++; if (!r.errors.length) pc.companiesOk++; pc.jobsFetched += r.jobs.length; pc.errors += r.errors.length;
  let kept = 0;
  for (const j of r.jobs) {
    const c = classifyRegion(j.location, j.remote, j.title); const reason = c.why.split(" (")[0];
    if (!c.region) { excluded[reason] = (excluded[reason] || 0) + 1; continue; }
    const p = prev.get(j.id); kept++;
    cur.set(j.id, { ...j, region: c.region, why: c.why, firstSeenAt: p?.firstSeenAt || NOW_ISO, baseline: p ? p.baseline : firstRun || undefined, lastSeenAt: NOW_ISO, removedAt: undefined });
  }
  pc.jobsKept += kept; perCompany.push({ company: r.meta.company, ats: r.meta.ats, status: r.meta.status, fetched: r.jobs.length, kept, errors: r.errors, ms: r.meta.ms });
}
// Diff: a job missing now is "removed" only if its company answered cleanly this run (a failed feed never causes false removals).
const okCompanies = new Set(results.filter((r) => !r.errors.length).map((r) => r.meta.company));
let removedNow = 0;
for (const [id, p] of prev) if (!cur.has(id)) {
  if (p.removedAt) { if (NOW - Date.parse(p.removedAt) < KEEP_REMOVED_DAYS * 864e5) cur.set(id, p); continue; }
  if (okCompanies.has(p.company)) { cur.set(id, { ...p, removedAt: NOW_ISO }); removedNow++; } else cur.set(id, p);
}
mkdirSync("public/data", { recursive: true });
const all = [...cur.values()];
const write = (name, jobs, extra = {}) => { const buf = gzipSync(JSON.stringify({ generatedAt: NOW_ISO, count: jobs.length, ...extra, jobs })); writeFileSync("public/data/" + name, buf); return buf.length; };
const sizes = { india: write("jobs-india.json.gz", all.filter((j) => j.region === "india")), remote: write("jobs-remote.json.gz", all.filter((j) => j.region === "remote")) };

let gov = { skipped: true };
if (!process.argv.includes("--no-gov")) {
  try {
    const { govPostings } = await import("../server/govPostings.ts");
    const f = await govPostings(NOW, true);
    const prevGov = new Map((readShard("public/data/jobs-gov.json.gz")?.jobs || []).map((j) => [j.id, j]));
    const jobs = (f.postings || []).map((p) => { const id = "gov:" + (p.id || p.noticeUrl); const o = prevGov.get(id);
      return { id, company: p.org || p.organisation || p.department || "Government of India", title: p.title, location: p.state || "India", remote: false, department: "", url: p.noticeUrl || p.url, firstSeenAt: o?.firstSeenAt || NOW_ISO, baseline: o ? o.baseline : prevGov.size === 0 || undefined, lastSeenAt: NOW_ISO, text: "", ats: "gov", region: "gov", why: "Indian government notice" + (p.lastDate ? ", last date " + p.lastDate : "") + (p.linkHealth ? ", link " + p.linkHealth : ""), lastDate: p.lastDate, linkHealth: p.linkHealth, source: p.source }; });
    sizes.gov = write("jobs-gov.json.gz", jobs, { stats: f.stats }); gov = { count: jobs.length, stats: f.stats };
  } catch (e) { gov = { error: String(e?.message || e).slice(0, 200) }; }
}
const report = { generatedAt: NOW_ISO, firstRun, companies: companies.length, perConnector, perCompany, kept: all.filter((j) => !j.removedAt).length, removedThisRun: removedNow, excluded, gzipBytes: sizes, gov };
writeFileSync("data/ingest-report.json", JSON.stringify(report, null, 1) + "\n");
console.log(JSON.stringify({ perConnector, kept: report.kept, excluded, sizes, gov: gov.count ?? gov.error ?? "skipped" }));
