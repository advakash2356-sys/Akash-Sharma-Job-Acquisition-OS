/**
 * Clean-room connectors for public job-board endpoints (written for JAOS by Akash Sync Agent; no third-party code copied).
 * Every connector returns { jobs, errors, meta } and never throws, so one broken feed never fails a run.
 * Endpoints used are the boards' own public, documented-for-embedding JSON feeds; HTML fallbacks respect robots.txt.
 */
import { httpsUrl, publicHttpsUrl } from "../../src/lib/urlGuard.js";
export type Ats = "greenhouse" | "lever" | "ashby" | "workday" | "smartrecruiters" | "workable" | "darwinbox" | "keka" | "zoho" | "jsonld";
export interface Company { name: string; ats: Ats; slug: string; tenant?: string; site?: string; wd?: number; careersUrl?: string; search?: string; tags?: string[] }
export interface AtsJob { id: string; company: string; title: string; location: string; remote: boolean; department: string; url: string; postedAt?: string; updatedAt?: string; employmentType?: string; text: string; ats: Ats }
export interface SourceResult { jobs: AtsJob[]; errors: string[]; meta: { company: string; ats: Ats; url: string; ms: number; status?: number; total?: number; droppedUrls?: number } }
export type Fetcher = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<{ status: number; ok: boolean; text(): Promise<string> }>;

export const UA_ATS = "JAOS-ats-ingest/1.0 (+https://akash-sharma-job-acquisition-os.vercel.app/about; public job feeds only)";
const SLUG = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/;
export const okSlug = (s: string | undefined) => !!s && SLUG.test(s);

/** Strips HTML (and entity-encoded HTML, as Greenhouse returns) to plain text. */
export function htmlText(h: string | undefined, max = 1200): string {
  let s = String(h || "");
  if (/&lt;\/?[a-z]/i.test(s)) s = s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  s = s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?>|<\/(p|li|h\d|div)>/gi, "\n").replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&rsquo;/g, "'").replace(/&#\d+;/g, " ");
  return s.replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim().slice(0, max);
}
const iso = (v: unknown): string | undefined => { if (v == null || v === "") return undefined; const d = typeof v === "number" ? new Date(v) : new Date(String(v)); return isNaN(+d) ? undefined : d.toISOString(); };
const isRemote = (...s: (string | undefined | boolean)[]) => s.some((x) => x === true || (typeof x === "string" && /\b(remote|anywhere|work from home|wfh|distributed)\b/i.test(x)));

/** Workday says "Posted Today", "Posted Yesterday", "Posted 3 Days Ago", "Posted 30+ Days Ago". */
export function workdayPosted(s: string | undefined, now = Date.now()): string | undefined {
  const t = String(s || "").toLowerCase(); if (!t) return undefined;
  if (/today/.test(t)) return new Date(now).toISOString(); if (/yesterday/.test(t)) return new Date(now - 864e5).toISOString();
  const m = t.match(/(\d+)\+?\s*days?/); return m ? new Date(now - Number(m[1]) * 864e5).toISOString() : undefined;
}

export function fromGreenhouse(c: Company, j: any): AtsJob[] {
  return (j?.jobs || []).map((x: any) => {
    const dept = (x.departments || []).map((d: any) => d.name).filter(Boolean).join(", ");
    const loc = x.location?.name || (x.offices || []).map((o: any) => o.name).join(", ") || "";
    return { id: "gh:" + c.slug + ":" + x.id, company: c.name, title: String(x.title || "").trim(), location: loc, remote: isRemote(loc, x.title), department: dept, url: x.absolute_url || "", postedAt: iso(x.first_published), updatedAt: iso(x.updated_at), text: htmlText(x.content), ats: "greenhouse" as const };
  }).filter((x: AtsJob) => x.title && x.url);
}
export function fromLever(c: Company, j: any): AtsJob[] {
  return (Array.isArray(j) ? j : []).map((x: any) => {
    const loc = x.categories?.location || (x.categories?.allLocations || []).join(", ") || "";
    const text = [x.descriptionPlain, ...(x.lists || []).map((l: any) => l.text + "\n" + htmlText(l.content, 600)), x.additionalPlain].filter(Boolean).join("\n");
    return { id: "lv:" + c.slug + ":" + x.id, company: c.name, title: String(x.text || "").trim(), location: loc, remote: x.workplaceType === "remote" || isRemote(loc), department: [x.categories?.department, x.categories?.team].filter(Boolean).join(" / "), url: x.hostedUrl || "", postedAt: iso(x.createdAt), employmentType: x.categories?.commitment, text: text.slice(0, 1200), ats: "lever" as const };
  }).filter((x: AtsJob) => x.title && x.url);
}
export function fromAshby(c: Company, j: any): AtsJob[] {
  return (j?.jobs || []).filter((x: any) => x.isListed !== false).map((x: any) => {
    const loc = [x.location, ...(x.secondaryLocations || []).map((s: any) => s.location)].filter(Boolean).join(", ");
    return { id: "ab:" + c.slug + ":" + (x.id || x.jobUrl), company: c.name, title: String(x.title || "").trim(), location: loc, remote: !!x.isRemote || x.workplaceType === "Remote" || isRemote(loc), department: [x.department, x.team].filter(Boolean).join(" / "), url: x.jobUrl || "", postedAt: iso(x.publishedAt), employmentType: x.employmentType, text: (x.descriptionPlain || htmlText(x.descriptionHtml)).slice(0, 1200), ats: "ashby" as const };
  }).filter((x: AtsJob) => x.title && x.url);
}
export function fromWorkday(c: Company, j: any, now = Date.now()): AtsJob[] {
  const host = "https://" + c.tenant + ".wd" + (c.wd || 1) + ".myworkdayjobs.com";
  return (j?.jobPostings || []).map((x: any) => ({ id: "wd:" + c.tenant + ":" + (x.bulletFields?.[0] || x.externalPath), company: c.name, title: String(x.title || "").trim(), location: x.locationsText || "", remote: isRemote(x.locationsText, x.remoteType), department: "", url: x.externalPath ? host + "/" + c.site + x.externalPath : "", postedAt: workdayPosted(x.postedOn, now), text: "", ats: "workday" as const }))
    .filter((x: AtsJob) => x.title && x.url);
}
export function fromSmartRecruiters(c: Company, j: any): AtsJob[] {
  return (j?.content || []).map((x: any) => {
    const l = x.location || {}; const loc = l.fullLocation || [l.city, l.region, l.country].filter(Boolean).join(", ");
    return { id: "sr:" + c.slug + ":" + x.id, company: c.name, title: String(x.name || "").trim(), location: loc, remote: !!l.remote || isRemote(loc), department: x.department?.label || x.function?.label || "", url: "https://jobs.smartrecruiters.com/" + c.slug + "/" + x.id, postedAt: iso(x.releasedDate), employmentType: x.typeOfEmployment?.label, text: "", ats: "smartrecruiters" as const };
  }).filter((x: AtsJob) => x.title);
}
export function fromWorkable(c: Company, j: any): AtsJob[] {
  return (j?.jobs || []).map((x: any) => {
    const loc = [x.city, x.state, x.country].filter(Boolean).join(", ");
    return { id: "wk:" + c.slug + ":" + (x.shortcode || x.url), company: c.name, title: String(x.title || "").trim(), location: loc, remote: !!x.telecommuting || isRemote(loc), department: x.department || "", url: x.url || x.application_url || "", postedAt: iso(x.published_on || x.created_at), employmentType: x.employment_type, text: htmlText(x.description), ats: "workable" as const };
  }).filter((x: AtsJob) => x.title && x.url);
}

/** schema.org JobPosting blocks from any HTML page (used for Darwinbox, Keka, Zoho Recruit and plain career pages). */
export function fromJsonLd(c: Company, html: string, pageUrl: string, ats: Ats = "jsonld"): AtsJob[] {
  const out: AtsJob[] = []; const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi; let m: RegExpExecArray | null;
  const walk = (n: any) => { if (!n || typeof n !== "object") return; if (Array.isArray(n)) return n.forEach(walk); if (n["@graph"]) walk(n["@graph"]);
    const t = n["@type"]; if (t === "JobPosting" || (Array.isArray(t) && t.includes("JobPosting"))) out.push(ldJob(c, n, pageUrl, ats, out.length)); };
  while ((m = re.exec(html))) { try { walk(JSON.parse(m[1].trim())); } catch { /* skip a malformed block */ } }
  return out.filter((x) => x.title && x.url);
}
function ldJob(c: Company, n: any, pageUrl: string, ats: Ats, i: number): AtsJob {
  const locs = ([] as any[]).concat(n.jobLocation || []).map((l: any) => { const a = l?.address || {}; return [a.addressLocality, a.addressRegion, a.addressCountry?.name || a.addressCountry].filter(Boolean).join(", "); }).filter(Boolean);
  const remote = /TELECOMMUTE/i.test(String(n.jobLocationType || "")); const url = String(n.url || pageUrl);
  return { id: ats.slice(0, 2) + ":" + (c.slug || c.name) + ":" + (n.identifier?.value || url + "#" + i), company: n.hiringOrganization?.name || c.name, title: htmlText(n.title, 200), location: locs.join(" | ") || (remote ? "Remote" : ""), remote, department: n.occupationalCategory || "", url, postedAt: iso(n.datePosted), employmentType: [].concat(n.employmentType || []).join(", "), text: htmlText(n.description), ats };
}
/** Job-looking URLs from a sitemap.xml (fallback discovery). */
export function sitemapJobUrls(xml: string, max = 40): string[] {
  return [...String(xml).matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1]).filter((u) => /\/(jobs?|careers?|openings?|positions?|vacanc)/i.test(u)).slice(0, max);
}

/** Recognises a careers URL's ATS and slug, so "Add a company career page" can load live jobs. */
export function detectAts(raw: string): Company | null {
  const safe = publicHttpsUrl(raw.trim()); if (!safe) return null; // https only, public host, no credentials/ports: internal and IP URLs are refused up front
  const u = new URL(safe);
  const h = u.hostname.toLowerCase(), p = u.pathname.split("/").filter(Boolean), q = u.searchParams;
  const name = (s: string) => s.replace(/[-_]+/g, " ").replace(/\b\w/g, (x) => x.toUpperCase());
  const mk = (ats: Ats, slug: string, extra: Partial<Company> = {}): Company | null => (okSlug(slug) ? { name: name(slug), ats, slug, ...extra } : null);
  if (/(^|\.)greenhouse\.io$/.test(h)) return mk("greenhouse", q.get("for") || (h.startsWith("boards-api") ? p[2] : p[0]) || "");
  if (h === "jobs.lever.co" || h === "jobs.eu.lever.co") return mk("lever", p[0] || "");
  if (h === "jobs.ashbyhq.com") return mk("ashby", p[0] || "");
  let m = h.match(/^([a-z0-9-]+)\.wd(\d{1,2})\.myworkdayjobs\.com$/);
  if (m) { const site = (p[0] && /^[a-z]{2}-[A-Z]{2}$/.test(p[0]) ? p[1] : p[0]) || ""; return okSlug(site) ? mk("workday", m[1], { tenant: m[1], wd: Number(m[2]), site }) : null; }
  if (h === "jobs.smartrecruiters.com" || h === "careers.smartrecruiters.com") return mk("smartrecruiters", p[0] || "");
  if (h === "apply.workable.com") return mk("workable", p[0] || "");
  if ((m = h.match(/^([a-z0-9-]+)\.workable\.com$/)) && m[1] !== "apply" && m[1] !== "www") return mk("workable", m[1]);
  if ((m = h.match(/^([a-z0-9-]+)\.darwinbox\.(in|com)$/))) return mk("darwinbox", m[1], { careersUrl: u.origin + "/ms/candidate/careers" });
  if ((m = h.match(/^([a-z0-9-]+)\.keka\.com$/))) return mk("keka", m[1], { careersUrl: u.origin + "/careers/" });
  if ((m = h.match(/^([a-z0-9-]+)\.zohorecruit\.(com|in|eu)$/))) return mk("zoho", m[1], { careersUrl: u.origin + "/jobs/Careers" });
  return { name: name(h.replace(/^www\./, "").split(".")[0]), ats: "jsonld", slug: h.replace(/^www\./, ""), careersUrl: u.origin + u.pathname };
}

/** The one public endpoint we call for a company (built only from validated parts, never from a user-supplied URL host). */
export function endpointFor(c: Company): { url: string; method: "GET" | "POST"; body?: string } | null {
  if (c.ats !== "jsonld" && !okSlug(c.slug)) return null;
  switch (c.ats) {
    case "greenhouse": return { url: "https://boards-api.greenhouse.io/v1/boards/" + c.slug + "/jobs", method: "GET" };
    case "lever": return { url: "https://api.lever.co/v0/postings/" + c.slug + "?mode=json", method: "GET" };
    case "ashby": return { url: "https://api.ashbyhq.com/posting-api/job-board/" + c.slug + "?includeCompensation=false", method: "GET" };
    case "workday": return okSlug(c.tenant) && okSlug(c.site) && (c.wd || 1) >= 1 && (c.wd || 1) <= 12 ? { url: "https://" + c.tenant + ".wd" + (c.wd || 1) + ".myworkdayjobs.com/wday/cxs/" + c.tenant + "/" + c.site + "/jobs", method: "POST" } : null;
    case "smartrecruiters": return { url: "https://api.smartrecruiters.com/v1/companies/" + c.slug + "/postings?limit=100", method: "GET" };
    case "workable": return { url: "https://apply.workable.com/api/v1/widget/accounts/" + c.slug + "?details=true", method: "GET" };
    case "darwinbox": return { url: "https://" + c.slug + ".darwinbox.in/ms/candidate/careers", method: "GET" };
    case "keka": return { url: "https://" + c.slug + ".keka.com/careers/", method: "GET" };
    case "zoho": return { url: "https://" + c.slug + ".zohorecruit.com/jobs/Careers", method: "GET" };
    case "jsonld": { const s = publicHttpsUrl(c.careersUrl); return s ? { url: s, method: "GET" } : null; }
  }
}

const LARGE_BOARD_JSON_ERR = "Employer board response was too large to parse live; try opening the direct careers link.";
export function parseBoardJson(body: string): any {
  try {
    return JSON.parse(body);
  } catch {
    throw new Error(LARGE_BOARD_JSON_ERR);
  }
}

/** Fetch one company. Never throws. Workday is paged (20 per page, up to maxPages). */
export async function fetchCompany(c: Company, f: Fetcher, opts: { now?: number; maxPages?: number; searchText?: string; robots?: (url: string) => Promise<boolean> } = {}): Promise<SourceResult> {
  const t0 = Date.now(); const ep = endpointFor(c); const meta: SourceResult["meta"] = { company: c.name, ats: c.ats, url: ep?.url || "", ms: 0 };
  // Only https job links are kept (data:, javascript:, http: and the like are dropped at ingest).
  const done = (all: AtsJob[], errors: string[]) => { const jobs = all.map((j) => ({ ...j, url: httpsUrl(j.url) })).filter((j) => j.url); return { jobs, errors, meta: { ...meta, ms: Date.now() - t0, total: meta.total ?? jobs.length, droppedUrls: all.length - jobs.length } }; };
  if (!ep) return done([], ["invalid or unsupported company config"]);
  const H = { "user-agent": UA_ATS, accept: "application/json, text/html;q=0.8" };
  try {
    if (c.ats === "workday") {
      const jobs: AtsJob[] = []; const errors: string[] = [];
      for (let page = 0; page < (opts.maxPages ?? 10); page++) {
        const r = await f(ep.url, { method: "POST", headers: { ...H, "content-type": "application/json" }, body: JSON.stringify({ appliedFacets: {}, limit: 20, offset: page * 20, searchText: opts.searchText || "" }) });
        meta.status = r.status; if (!r.ok) { errors.push("HTTP " + r.status + (r.status === 403 ? " (not bypassed)" : "")); break; }
        const j = parseBoardJson(await r.text()); if (page === 0) meta.total = j.total; const got = fromWorkday(c, j, opts.now); jobs.push(...got);
        if (got.length < 20 || jobs.length >= (j.total || 0)) break;
      }
      return done(jobs, errors);
    }
    const html = c.ats === "darwinbox" || c.ats === "keka" || c.ats === "zoho" || c.ats === "jsonld";
    if (html && opts.robots && !(await opts.robots(ep.url))) return done([], ["robots.txt disallows " + ep.url]);
    const r = await f(ep.url, { headers: H }); meta.status = r.status;
    if (!r.ok) return done([], ["HTTP " + r.status + (r.status === 403 ? " (not bypassed)" : r.status === 404 ? " (board not found; check the slug)" : "")]);
    const body = await r.text();
    if (html) { const jobs = fromJsonLd(c, body, ep.url, c.ats); return done(jobs, jobs.length ? [] : ["no schema.org JobPosting data on the page (JS-rendered or none published)"]); }
    const j = parseBoardJson(body);
    const jobs = c.ats === "greenhouse" ? fromGreenhouse(c, j) : c.ats === "lever" ? fromLever(c, j) : c.ats === "ashby" ? fromAshby(c, j) : c.ats === "smartrecruiters" ? fromSmartRecruiters(c, j) : fromWorkable(c, j);
    if (c.ats === "smartrecruiters") meta.total = j.totalFound;
    return done(jobs, []);
  } catch (e: any) { return done([], [String(e?.name === "TimeoutError" ? "timeout" : e?.message || e).slice(0, 160)]); }
}
