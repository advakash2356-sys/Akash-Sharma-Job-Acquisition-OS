/**
 * SmartRecruiters + Workable public company boards, and a daily per-board cache (20 Dec 2026 discovery run).
 * Generic: a board is just { company, ats, slug }; nothing here is tied to one person.
 * Endpoints (public, keyless):
 *   Workable:        GET https://apply.workable.com/api/v1/widget/accounts/{slug}?details=true
 *   SmartRecruiters: GET https://api.smartrecruiters.com/v1/companies/{slug}/postings?limit=100&offset=N
 *                    GET https://api.smartrecruiters.com/v1/companies/{slug}/postings/{id}   (description, only for title matches)
 */
import type { FoundJob } from "./jobsSearch.js";

export type AtsBoard = { company: string; ats: "smartrecruiters" | "workable"; slug: string };

/** Boards seen live in the 20 Dec 2026 run. */
export const ATS_BOARDS: AtsBoard[] = [
  { company: "Turner & Townsend", ats: "smartrecruiters", slug: "TurnerTownsend" },
  { company: "Freshworks", ats: "smartrecruiters", slug: "Freshworks" },
  { company: "PhonePe", ats: "smartrecruiters", slug: "PHONEPELIMITED" },
  { company: "NielsenIQ", ats: "smartrecruiters", slug: "NielsenIQ" },
  { company: "Smiths Group", ats: "smartrecruiters", slug: "SmithsGroup2" },
  { company: "Louis Dreyfus Company", ats: "smartrecruiters", slug: "LouisDreyfusCompany" },
  { company: "AECOM", ats: "smartrecruiters", slug: "AECOM2" },
  { company: "Bosch", ats: "smartrecruiters", slug: "BoschGroup" },
  { company: "ixigo", ats: "smartrecruiters", slug: "ixigo" },
  { company: "Veremark", ats: "smartrecruiters", slug: "Veremark" },
  { company: "PriceLabs", ats: "workable", slug: "pricelabs" },
  { company: "Innovaccer", ats: "workable", slug: "innovaccer-analytics" },
  { company: "Hugging Face", ats: "workable", slug: "huggingface" },
  { company: "CoverGo", ats: "workable", slug: "covergo" },
  { company: "Mercari", ats: "workable", slug: "mercari" },
  { company: "Nuvei", ats: "workable", slug: "nuvei" },
  { company: "Celsius", ats: "workable", slug: "celsius" },
  { company: "Kestra", ats: "workable", slug: "kestra" },
  { company: "Elevation Capital", ats: "workable", slug: "elevation-capital-3" },
  { company: "Envalior", ats: "workable", slug: "envalior" },
  { company: "Human Made", ats: "workable", slug: "humanmade" },
];

const UA = { "user-agent": "Mozilla/5.0 (job-acquisition-os finder)", accept: "application/json" };
const strip = (h: unknown) => String(h ?? "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const mk = (o: Partial<FoundJob> & { id: string; title: string; company: string; url: string; source: string }): FoundJob =>
  ({ location: "", postedAt: "", workMode: "", description: "", skills: [], ...o } as FoundJob);

// ---------- Daily board cache ----------
/** Kept in the memory of a warm serverless instance, keyed by UTC day: a repeat search on the same day reuses the board. */
const store = new Map<string, { day: string; jobs: any[] }>();
export const cacheStats = { hits: 0, misses: 0 };
export const utcDay = (now = new Date()) => now.toISOString().slice(0, 10);
export function clearBoardCache() { store.clear(); cacheStats.hits = 0; cacheStats.misses = 0; }

export async function dailyCached<T>(key: string, load: () => Promise<T[]>, now = new Date()): Promise<T[]> {
  const day = utcDay(now); const hit = store.get(key);
  if (hit && hit.day === day) { cacheStats.hits++; return hit.jobs as T[]; }
  cacheStats.misses++;
  const jobs = await load();
  // Never cache an empty read: it is usually a timeout or a temporary error, and would hide the board all day.
  if (jobs.length) {
    if (store.size > 300) for (const [k, v] of store) if (v.day !== day) store.delete(k);
    store.set(key, { day, jobs });
  }
  return jobs;
}

async function getJson(url: string, ms = 10000): Promise<any> {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try { const r = await fetch(url, { signal: ctl.signal, headers: UA }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.json(); }
  finally { clearTimeout(t); }
}

// ---------- Parsers (pure, unit-tested) ----------
export function parseWorkable(d: any, b: AtsBoard): FoundJob[] {
  return (Array.isArray(d?.jobs) ? d.jobs : []).filter((j: any) => j?.title).map((j: any) => {
    const places: string[] = (Array.isArray(j.locations) ? j.locations : []).filter((l: any) => l && !l.hidden)
      .map((l: any) => [l.city, l.region, l.country].filter(Boolean).join(", "));
    const place = [...new Set(places.length ? places : [[j.city, j.state, j.country].filter(Boolean).join(", ")])].filter(Boolean).join("; ");
    const remote = j.telecommuting === true || /remote/i.test(String(j.workplace_type || ""));
    return mk({ id: `ats:wk:${b.slug}:${j.shortcode || j.url}`, title: String(j.title).trim(), company: d?.name || b.company,
      url: j.url || j.shortlink || j.application_url || "", source: "Workable board",
      location: [place, remote ? "Remote" : ""].filter(Boolean).join(" | "), workMode: remote ? "remote" : "",
      postedAt: String(j.published_on || j.created_at || "").slice(0, 10),
      description: [strip(j.description), strip(j.requirements), strip(j.benefits)].filter(Boolean).join(" ").slice(0, 8000),
      discovered: true, employmentType: j.employment_type || "" } as any);
  });
}

export function parseSmartRecruiters(list: any[], b: AtsBoard): FoundJob[] {
  return (Array.isArray(list) ? list : []).filter((p: any) => p?.name || p?.title).map((p: any) => {
    const l = p.location || {};
    const place = l.fullLocation || [l.city, l.region, l.country].filter(Boolean).join(", ");
    const mode = l.remote ? "Remote" : l.hybrid ? "Hybrid" : "";
    const id = String(p.id || p.uuid || "");
    return { ...mk({ id: `ats:sr:${b.slug}:${id}`, title: String(p.name || p.title).trim(), company: p.company?.name || b.company,
      url: `https://jobs.smartrecruiters.com/${b.slug}/${id}`, source: "SmartRecruiters board",
      location: [place, mode].filter(Boolean).join(" | "), workMode: l.remote ? "remote" : l.hybrid ? "hybrid" : "",
      postedAt: String(p.releasedDate || p.createdOn || "").slice(0, 10), discovered: true, employmentType: p.typeOfEmployment?.label || "" } as any),
      srId: id, srSlug: b.slug } as FoundJob;
  });
}

/** Description text from a SmartRecruiters posting detail. */
export function srDetailText(d: any): string {
  const s = d?.jobAd?.sections || {};
  return ["jobDescription", "qualifications", "additionalInformation"].map((k) => strip(s[k]?.text)).filter(Boolean).join(" ").slice(0, 8000);
}

// ---------- Readers ----------
const SR_PAGE = 100, SR_MAX_PAGES = 40;
async function loadSmartRecruiters(b: AtsBoard): Promise<FoundJob[]> {
  const base = `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(b.slug)}/postings`;
  const first = await getJson(`${base}?limit=${SR_PAGE}&offset=0`);
  const all: any[] = [...(first?.content || [])];
  const pages = Math.min(SR_MAX_PAGES, Math.ceil((Number(first?.totalFound) || all.length) / SR_PAGE));
  if (pages > 1) {
    const rest = await Promise.all(Array.from({ length: pages - 1 }, (_, i) => getJson(`${base}?limit=${SR_PAGE}&offset=${(i + 1) * SR_PAGE}`).catch(() => null)));
    for (const r of rest) all.push(...(r?.content || []));
  }
  return parseSmartRecruiters(all, b);
}
async function loadWorkable(b: AtsBoard): Promise<FoundJob[]> {
  return parseWorkable(await getJson(`https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(b.slug)}?details=true`, 15000), b);
}

/** One board, from today's cache when it was already read today. */
export function readAtsBoard(b: AtsBoard): Promise<FoundJob[]> {
  return dailyCached(`${b.ats}:${b.slug}`, () => (b.ats === "smartrecruiters" ? loadSmartRecruiters(b) : loadWorkable(b)));
}

/** Fill descriptions for SmartRecruiters postings whose title matches (the list API has no description). At most max per board. */
export async function fillSrDetails(jobs: FoundJob[], titleOk: (title: string) => boolean, max = 12): Promise<void> {
  const todo = jobs.filter((j: any) => j.srId && !j.description && titleOk(j.title)).slice(0, max);
  await Promise.all(todo.map(async (j: any) => {
    try {
      const key = `srd:${j.srSlug}:${j.srId}`;
      const [text] = await dailyCached(key, async () => { const t = srDetailText(await getJson(`https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(j.srSlug)}/postings/${encodeURIComponent(j.srId)}`, 8000)); return t ? [t] : []; });
      if (text) j.description = text;
    } catch { /* keep without description */ }
  }));
}
