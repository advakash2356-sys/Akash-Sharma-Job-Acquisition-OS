/**
 * Official-source ingest, run inside the bom1 (Mumbai) function so official sites see an Indian IP (t488u follow-up). Akash Sync Agent.
 * Parsers for Employment News, ISRO and District Courts (S3WaaS) come from PR #39 (server/govOfficial.ts, Akash Sync Agent, same repo).
 * SSC: its public notice-board JSON (the same endpoint ssc.gov.in's own page calls). Everything else: the generic official listing
 * parser in scripts/gov-ingest. robots.txt is respected for every host; a 403 or a robots "Disallow" is recorded and the source skipped,
 * never worked around. Job facts only, nothing personal.
 */
import { fromEmploymentNews, fromIsro, fromS3waas, S3_SITES, EN_URL, ISRO_URL, S3_PATH } from "./govOfficial.js";
import { SOURCES } from "../scripts/gov-ingest/sources.js";
import { allowed, fetchText, parseLinks, datesIn } from "../scripts/gov-ingest/ingest.js";
import { checkHealthSafe } from "./safeFetch.js";
import { cleanTitle, isJobNotice, NOT_A_JOB } from "../src/lib/gov/entities.js";
import { inDomain } from "../src/lib/gov/domain.js";
import type { GovPosting } from "./govPostings.js";

export const UA_GOV = "JAOS-gov-ingest/1.0 (+https://akash-sharma-job-acquisition-os.vercel.app/about; job facts only)";
export interface SourceReport { id: string; name: string; status: "ingested" | "skipped"; found: number; reason: string }
export async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) { let i = 0; await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const x = items[i++]; try { await fn(x); } catch { /* recorded by fn */ } } })); }

export async function page(url: string, ms = 12000): Promise<{ ok: boolean; body: string; why: string }> {
  try { const rb = await allowed(url); if (!rb.ok) return { ok: false, body: "", why: rb.why }; const r = await fetchText(url, ms); return r.status === 200 ? { ok: true, body: r.body, why: "" } : { ok: false, body: "", why: "HTTP " + r.status + " (not bypassed)" }; }
  catch (e: any) { return { ok: false, body: "", why: e?.name === "TimeoutError" ? "no answer within " + ms / 1000 + " s" : "network error: " + String(e?.cause?.code || e?.message || e) }; }
}
export const SSC_API = "https://ssc.gov.in/api/general-website/portal/notice-boards?page=1&limit=50&order=DESC&isAttachment=true&language=english&attributes=id,headline,startDate,endDate,language";
/** SSC notice-board JSON: open recruitment notices with an end date (or a date in the headline) that has not passed. */
export function fromSsc(j: any, today: string): GovPosting[] {
  return (Array.isArray(j?.data) ? j.data : []).flatMap((x: any): GovPosting[] => {
    const title = cleanTitle(String(x?.headline || "")); if (!title || !isJobNotice(title) || NOT_A_JOB.test(title)) return [];
    const end = String(x?.endDate || "").slice(0, 10); const last = end >= today ? end : datesIn(title).filter((d) => d >= today).sort().pop() || "";
    if (!last) return [];
    return [{ id: "ssc:" + x.id, title, org: "Staff Selection Commission", state: "All India", location: "", lastDate: last, pay: "", vacancies: "", eligibility: "", noticeUrl: "https://ssc.gov.in/home/notice-board", linkKind: "site", official: true, postedAt: String(x?.createdAt || "").slice(0, 10), source: "SSC notice board (official)", lesserKnown: false, verifiedAt: today }];
  });
}
const DEDICATED = new Set(["empnews", "isro", "ssc", "sarkarimap"]);
export async function officialIngest(today: string): Promise<{ postings: GovPosting[]; report: SourceReport[] }> {
  const report: SourceReport[] = []; const out: GovPosting[] = [];
  const add = (id: string, name: string, got: GovPosting[] | null, why = "") => { if (got) out.push(...got); report.push({ id, name, status: got ? "ingested" : "skipped", found: got?.length || 0, reason: got ? (got.length ? "" : "read; no open notice with a future last date") : why }); };
  const tasks: Promise<void>[] = [];
  tasks.push(page(EN_URL).then((r) => add("empnews", "Employment News (All Jobs)", r.ok ? fromEmploymentNews(r.body, today) : null, r.ok ? "" : r.why)));
  tasks.push(page(ISRO_URL).then((r) => add("isro", "ISRO opportunities", r.ok ? fromIsro(r.body, today) : null, r.ok ? "" : r.why)));
  tasks.push((async () => { const rb = await allowed(SSC_API).catch(() => ({ ok: false, why: "robots.txt unreachable" })); if (!rb.ok) return add("ssc", "SSC notice board (JSON)", null, rb.why);
    try { const r = await fetch(SSC_API, { headers: { "user-agent": UA_GOV, accept: "application/json" }, signal: AbortSignal.timeout(12000) }); add("ssc", "SSC notice board (JSON)", r.ok ? fromSsc(await r.json(), today) : null, "HTTP " + r.status); } catch (e: any) { add("ssc", "SSC notice board (JSON)", null, "network error: " + String(e?.cause?.code || e?.message)); } })());
  for (const s of SOURCES.filter((x) => x.kind === "links" && !DEDICATED.has(x.id) && !x.id.startsWith("s3-"))) tasks.push(page(s.url).then((r) => add(s.id, s.name, r.ok ? parseLinks(r.body, s, today).map((it): GovPosting => ({ id: it.id, title: it.title, org: it.org, state: it.state, location: it.state, lastDate: it.lastDate, pay: "", vacancies: "", eligibility: "", noticeUrl: it.noticeUrl, official: inDomain(it.noticeUrl).trusted, postedAt: it.postedAt, source: "Official: " + s.name, lesserKnown: /court|aiims|iit|nit|isro|ntpc|ongc|powergrid/i.test(s.org), verifiedAt: today })) : null, r.ok ? "" : r.why)));
  // District courts (75 S3WaaS sites from PR #39), 12 at a time.
  let dcOk = 0, dcN = 0; const dcWhy: Record<string, number> = {};
  tasks.push(pool(S3_SITES, 12, async (site) => { const r = await page("https://" + site.host + S3_PATH, 8000); if (r.ok) { dcOk++; const got = fromS3waas(r.body, site, today); dcN += got.length; out.push(...got); } else dcWhy[r.why.slice(0, 40)] = (dcWhy[r.why.slice(0, 40)] || 0) + 1; })
    .then(() => { report.push({ id: "dcourts", name: "District Courts (S3WaaS, " + S3_SITES.length + " courts)", status: dcOk ? "ingested" : "skipped", found: dcN, reason: dcOk + " of " + S3_SITES.length + " read" + (Object.keys(dcWhy).length ? "; others: " + Object.entries(dcWhy).map(([k, v]) => v + "× " + k).join(", ") : "") }); }));
  await Promise.all(tasks);
  return { postings: out, report };
}
/** HEAD then GET, 5 s, once per unique URL, only for https official-domain URLs, through the SSRF guard (server/safeFetch.ts).
 *  Marks linkHealth ("live" | "unknown" | "dead" | "unchecked") and drops 404 / 410 / 5xx. Anything else is never requested ("unchecked"). */
export async function healthAll<T extends { noticeUrl: string; linkHealth?: string }>(list: T[]): Promise<{ kept: T[]; dead: number }> {
  const urls = [...new Set(list.map((p) => p.noticeUrl))]; const h = new Map<string, string>();
  await pool(urls, 16, async (u) => { h.set(u, (await checkHealthSafe(u, UA_GOV)).state); });
  for (const p of list) p.linkHealth = h.get(p.noticeUrl) || "unknown";
  const kept = list.filter((p) => p.linkHealth !== "dead"); return { kept, dead: list.length - kept.length };
}


/** Search-index discovery (t488u follow-up): Bing News RSS (robots.txt allows /news/search; Google News RSS is disallowed by its
 *  robots.txt, so it is not used). Only items whose real link lands on an official domain are kept, marked "official URL, found via
 *  search index". News-site links are dropped. Akash Sync Agent. */
export const SEARCH_QUERIES: { org: string; q: string }[] = [
  { org: "Union Public Service Commission", q: "site:upsc.gov.in recruitment advertisement" },
  { org: "Union Public Service Commission", q: "site:upsconline.gov.in vacancy" },
  { org: "Department of Legal Affairs", q: "site:legalaffairs.gov.in vacancy" },
  { org: "Ministry of Law and Justice", q: "site:lawmin.gov.in vacancy recruitment" },
];
export function unwrapSearchLink(u: string): string {
  try { const x = new URL(u.replace(/&amp;/g, "&")); const inner = x.searchParams.get("url"); return inner ? decodeURIComponent(inner) : x.href; } catch { return u; }
}
export function fromSearchRss(xml: string, org: string, today: string): { found: number; postings: GovPosting[] } {
  const items = [...String(xml).matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => m[1]); const postings: GovPosting[] = []; let found = 0;
  for (const it of items) {
    const title = cleanTitle(((it.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || "").replace(/<!\[CDATA\[|\]\]>/g, ""));
    const link = unwrapSearchLink(((it.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || "").trim());
    if (!title || !inDomain(link).trusted) continue; found++;
    const last = datesIn(title + " " + ((it.match(/<description>([\s\S]*?)<\/description>/) || [])[1] || "")).filter((d) => d >= today).sort().pop();
    if (!last || !isJobNotice(title)) continue;
    postings.push({ id: "si:" + link, title, org, state: "All India", location: "All India", lastDate: last, pay: "", vacancies: "", eligibility: "", noticeUrl: link, official: true, postedAt: today, source: "official URL, found via search index (Bing News RSS)", lesserKnown: false, verifiedAt: today } as GovPosting);
  }
  return { found, postings };
}
export async function searchIndexDiscovery(today: string): Promise<{ postings: GovPosting[]; report: SourceReport }> {
  const all: GovPosting[] = []; let found = 0; const why: string[] = [];
  await Promise.all(SEARCH_QUERIES.map(async (s) => {
    const r = await page("https://www.bing.com/news/search?q=" + encodeURIComponent(s.q) + "&format=rss", 8000);
    if (!r.ok) { why.push(s.q + ": " + r.why); return; } const x = fromSearchRss(r.body, s.org, today); found += x.found; all.push(...x.postings);
  }));
  return { postings: all, report: { id: "searchindex", name: "Search index (Bing News RSS) for UPSC / Legal Affairs / Law Ministry", status: why.length === SEARCH_QUERIES.length ? "skipped" : "ingested", found: all.length,
    reason: found + " official-domain links in results, " + all.length + " with an open last date" + (why.length ? "; " + why.join("; ") : "") } as SourceReport };
}
