// JAOS v2 ATS + gov shard ingest core, shared by scripts/ingest-ats.mjs (local/CI) and the daily Vercel cron (api/gov/ingest?part=ats). Clean-room, Akash Sync Agent.
import { gzipSync, gunzipSync } from "node:zlib";
import { fetchCompany, UA_ATS, type Company, type Fetcher } from "./ats/connectors.js";
import { classifyRegion, normalizedJobKey } from "../src/lib/directJobs.js";
import { httpsUrl } from "../src/lib/urlGuard.js";
export const KEEP_REMOVED_DAYS = 30;
export type Row = Record<string, any>;
export const gz = (o: unknown) => gzipSync(JSON.stringify(o));
export const ungz = (b: Buffer | Uint8Array): any => { try { return JSON.parse(gunzipSync(b).toString("utf8")); } catch { return null; } };
export function shardBuf(jobs: Row[], nowIso: string, extra: Row = {}) { return gz({ generatedAt: nowIso, count: jobs.length, ...extra, jobs }); }
/** robots.txt-respecting allow check (never bypasses a Disallow; unreachable robots = not allowed). */
export function makeRobots(fetcher: Fetcher) {
const robotsCache = new Map<string, Promise<any>>();
const robotsOk = async function robotsOk(url: string): Promise<boolean> {
  const u = new URL(url); if (!robotsCache.has(u.origin)) robotsCache.set(u.origin, (async () => {
    try { const r = await fetcher(u.origin + "/robots.txt", { headers: { "user-agent": UA_ATS } }); if (r.status >= 500) return null; if (!r.ok) return [];
      const rules: any[] = []; let group = false, inUa = false;
      for (const l of (await r.text()).split(/\r?\n/)) { const i = l.indexOf(":"); if (i < 0) continue; const key = l.slice(0, i).trim().toLowerCase(), val = l.slice(i + 1).split("#")[0].trim();
        if (key === "user-agent") { if (!inUa) group = false; inUa = true; if (val === "*" || /jaos/i.test(val)) group = true; continue; }
        inUa = false; if (group && (key === "disallow" || key === "allow") && val) rules.push([key, new RegExp("^" + val.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"))]); }
      return rules; } catch { return null; } })());
  const rules = await robotsCache.get(u.origin); if (rules === null) return false;
  let best = null; for (const [k, re] of rules) { const m = u.pathname.match(re); if (m && (!best || m[0].length > best[1])) best = [k, m[0].length]; }
  return !best || best[0] === "allow";
}
  return robotsOk;
}
export async function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> { const out: R[] = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } })); return out; }
export interface AtsRun { all: Row[]; firstRun: boolean; removedNow: number; excluded: Record<string, number>; perConnector: Row; perCompany: Row[]; timedOut: number }
/** Run every company feed (pool of 6, shared deadline), classify to india/remote, diff with the previous rows. A feed that fails or misses the deadline keeps its old rows. */
export async function runAts(o: { companies: Company[]; prev: Map<string, Row>; fetcher: Fetcher; now?: number; maxPages?: number; budgetMs?: number }): Promise<AtsRun> {
  const NOW = o.now ?? Date.now(), NOW_ISO = new Date(NOW).toISOString(), deadline = o.budgetMs ? Date.now() + o.budgetMs : Infinity;
  const robots = makeRobots(o.fetcher); let timedOut = 0;
  const results = await pool(o.companies, 6, async (c) => {
    const left = deadline - Date.now();
    const late = { jobs: [], errors: ["deadline: not fetched in this run"], meta: { company: c.name, ats: c.ats, url: "", ms: 0 } } as any;
    if (left <= 0) { timedOut++; return late; }
    const job = fetchCompany(c, o.fetcher, { now: NOW, maxPages: o.maxPages ?? 10, searchText: (c as any).search, robots });
    if (!Number.isFinite(left)) return job; // no budget: wait for the feed (its own fetch timeout applies)
    let t: any; const timer = new Promise<any>((res) => { t = setTimeout(() => { timedOut++; res(late); }, left); });
    try { return await Promise.race([job, timer]); } finally { clearTimeout(t); }
  });
  const prev = o.prev, firstRun = prev.size === 0;
  const prevByKey = new Map<string, Row>();
  for (const p of prev.values()) {
    const k = normalizedJobKey({ company: p.company, title: p.title, location: p.location });
    const existing = prevByKey.get(k);
    if (!existing || String(p.firstSeenAt || "") < String(existing.firstSeenAt || "")) {
      prevByKey.set(k, p);
    }
  }
  const cur = new Map<string, Row>(); const excluded: Record<string, number> = {}; const perConnector: Row = {}; const perCompany: Row[] = [];
  for (const r of results) {
    const pc = (perConnector[r.meta.ats] ||= { companies: 0, companiesOk: 0, jobsFetched: 0, jobsKept: 0, errors: 0 });
    pc.companies++; if (!r.errors.length) pc.companiesOk++; pc.jobsFetched += r.jobs.length; pc.errors += r.errors.length;
    let kept = 0;
    for (const j of r.jobs) {
      if (!httpsUrl(j.url)) continue;
      const c = classifyRegion(j.location, j.remote, j.title); const reason = c.why.split(" (")[0];
      if (!c.region) { excluded[reason] = (excluded[reason] || 0) + 1; continue; }
      const p = prev.get(j.id);
      const nk = normalizedJobKey({ company: j.company, title: j.title, location: j.location });
      const pk = prevByKey.get(nk);
      const basePrev = p || pk;
      const wasRemovedAndReturned = Boolean(p?.removedAt);
      const isNewIdRepost = !p && Boolean(pk && pk.id !== j.id);
      const prevReposts = Number(basePrev?.repostCount || 0);
      const repostCount = wasRemovedAndReturned || isNewIdRepost ? prevReposts + 1 : prevReposts;
      kept++;
      cur.set(j.id, { ...j, region: c.region, why: c.why, firstSeenAt: basePrev?.firstSeenAt || NOW_ISO, baseline: basePrev ? basePrev.baseline : firstRun || undefined, repostCount, lastSeenAt: NOW_ISO, removedAt: undefined });
    }
    pc.jobsKept += kept; perCompany.push({ company: r.meta.company, ats: r.meta.ats, status: r.meta.status, fetched: r.jobs.length, kept, errors: r.errors, ms: r.meta.ms, droppedUrls: r.meta.droppedUrls || 0 });
  }
  // A job missing now is "removed" only if its company answered cleanly this run (a failed feed never causes false removals).
  const okCompanies = new Set(results.filter((r) => !r.errors.length).map((r) => r.meta.company)); let removedNow = 0;
  for (const [id, p] of prev) if (!cur.has(id)) {
    if (p.removedAt) { if (NOW - Date.parse(p.removedAt) < KEEP_REMOVED_DAYS * 864e5) cur.set(id, p); continue; }
    if (okCompanies.has(p.company)) { cur.set(id, { ...p, removedAt: NOW_ISO }); removedNow++; } else cur.set(id, p);
  }
  return { all: [...cur.values()].filter((j) => httpsUrl(j.url)), firstRun, removedNow, excluded, perConnector, perCompany, timedOut };
}
/** Map the official-source feed to the shared job shape (https notice links only). */
export function govRows(postings: any[], prevGov: Map<string, Row>, nowIso: string): Row[] {
  return (postings || []).map((p) => { const id = "gov:" + (p.id || p.noticeUrl); const o = prevGov.get(id);
      return { id, company: p.org || p.organisation || p.department || "Government of India", title: p.title, location: p.state || "India", remote: false, department: "", url: p.noticeUrl || p.url, firstSeenAt: o?.firstSeenAt || nowIso, baseline: o ? o.baseline : prevGov.size === 0 || undefined, lastSeenAt: nowIso, text: "", ats: "gov", region: "gov", why: "Indian government notice" + (p.lastDate ? ", last date " + p.lastDate : "") + (p.linkHealth ? ", link " + p.linkHealth : ""), lastDate: p.lastDate, linkHealth: p.linkHealth, source: p.source }; }).filter((j) => httpsUrl(j.url));
}
