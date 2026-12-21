import { ApiError } from "../handlers.js";
import { checkOrigin, clientIp } from "../guard.js";
import { detectAts, fetchCompany, type Fetcher } from "../ats/connectors.js";
import { safeFetcher } from "../safeFetch.js";
import { classifyRegion } from "../../src/lib/directJobs.js";

/**
 * POST /api/gov/ats {url}: "Add a company career page". Detects the ATS from the pasted URL and loads that board's live jobs.
 * SSRF-safe: we never fetch the pasted URL itself. We only call the fixed public API host of a recognised ATS, built from a
 * validated slug. Generic career pages (no recognised ATS) are not fetched live; they are only returned for queueing.
 * Nothing is stored server-side. 6 lookups / 60 s per IP. Akash Sync Agent.
 */
const WINDOW = 60_000, MAX = 6; const hits = new Map<string, number[]>();
export function atsLimit(ip: string, now = Date.now()) {
  const list = (hits.get(ip) || []).filter((t) => now - t < WINDOW);
  if (list.length >= MAX) throw new ApiError(429, "Too many company lookups. Wait a minute and try again.", "RATE_LIMIT");
  list.push(now); hits.set(ip, list); if (hits.size > 2000) hits.clear();
}
const LIVE = new Set(["greenhouse", "lever", "ashby", "workday", "smartrecruiters", "workable"]);
const f: Fetcher = (url, init) => safeFetcher(url, init, 12000);
export async function atsLookup(url: string, fetcher: Fetcher = f) {
  if (typeof url !== "string" || url.length > 300) throw new ApiError(400, "Paste an https careers page link (up to 300 characters).", "BAD_URL");
  const c = detectAts(url); if (!c) throw new ApiError(400, "Only https links to public websites are accepted (no internal, IP-address or http links).", "BAD_URL");
  if (!LIVE.has(c.ats)) return { company: c, live: false, jobs: [], errors: ["No public jobs feed recognised for this page (" + c.ats + "). It can still be queued for the next ingest, which reads schema.org JobPosting data where robots.txt allows."] };
  const r = await fetchCompany(c, fetcher, { maxPages: 3 });
  const jobs = r.jobs.slice(0, 200).map((j) => { const k = classifyRegion(j.location, j.remote, j.title); return { id: j.id, company: j.company, title: j.title, location: j.location, url: j.url, postedAt: j.postedAt, department: j.department, region: k.region, why: k.why }; });
  return { company: c, live: true, jobs, errors: r.errors, total: r.meta.total };
}
export async function atsHandler(req: any, res: any) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  try {
    checkOrigin(req.headers); atsLimit(clientIp(req.headers, req.socket?.remoteAddress));
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    res.status(200).json(await atsLookup(body.url));
  } catch (e: any) { res.status(e instanceof ApiError ? e.status : 502).json({ error: e?.message || "Failed" }); }
}
