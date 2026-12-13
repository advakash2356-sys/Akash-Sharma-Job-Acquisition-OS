/**
 * Generic, profile-driven job finder (Akash Sync Agent). No fixed company list: every search
 *  1. expands the profile's titles + synonyms into query terms,
 *  2. queries public, keyless boards per term (Workable global search, Himalayas by country, Jobicy, Remotive) plus the
 *     existing feeds (FreeHire, Remote OK, the 6-hourly ATS snapshot) through searchJobs,
 *  3. DISCOVERS company boards from those results (ATS apply links, Himalayas/Workable company slugs) and reads them live
 *     through the vendored outscal/OpenJobs (MIT) adapters for Greenhouse, Lever, Ashby, Workable and SmartRecruiters,
 *  4. checks eligibility (remote / location / country / visa), drops exclusions, dedupes,
 *  5. scores each job against the profile and says why it matches.
 */
import { searchJobs, type FoundJob } from "./jobsSearch.js";
import { loadSnapshot, matchSnapshot } from "./snapshot.js";
import { expandTitle } from "../src/lib/onestop/clusters.js";
import { cleanSearchProfile, type SearchProfile } from "../src/lib/searchProfile.js";
import * as greenhouse from "../scripts/collect/vendor/openjobs/greenhouse.mjs";
import * as lever from "../scripts/collect/vendor/openjobs/lever.mjs";
import * as ashby from "../scripts/collect/vendor/openjobs/ashby.mjs";
import * as workable from "../scripts/collect/vendor/openjobs/workable.mjs";
import * as smartrecruiters from "../scripts/collect/vendor/openjobs/smartrecruiters.mjs";

const ADAPTERS: [string, any][] = [["Greenhouse", greenhouse], ["Lever", lever], ["Ashby", ashby], ["Workable", workable], ["SmartRecruiters", smartrecruiters]];
const UA = { "user-agent": "Mozilla/5.0 (job-acquisition-os finder)", accept: "application/json" };
const strip = (h: unknown) => String(h ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

export async function getJson(url: string, ms = 8000, init: RequestInit = {}): Promise<any> {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try { const r = await fetch(url, { ...init, signal: ctl.signal, headers: { ...UA, ...(init.headers as any) } }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.json(); }
  finally { clearTimeout(t); }
}

export interface Hit extends FoundJob { score: number; reasons: string[]; flags: string[]; discovered?: boolean; lesserKnown?: boolean }

/** Titles + synonyms -> distinct query terms (cluster expansion reused from the snapshot matcher). */
export function queryTerms(p: SearchProfile, max = 12): string[] {
  const base = [...p.titles, ...p.synonyms].map((t) => t.trim()).filter(Boolean);
  const out: string[] = [];
  for (const t of [...base, ...base.flatMap((t) => expandTitle(t))]) { const k = norm(t); if (k && !out.some((o) => norm(o) === k)) out.push(t); }
  return out.slice(0, max);
}

const mk = (o: Partial<FoundJob> & { id: string; title: string; company: string; url: string; source: string }): FoundJob =>
  ({ location: "", postedAt: "", workMode: "", description: "", skills: [], ...o } as FoundJob);

async function workableSearch(q: string, countries: string[]): Promise<FoundJob[]> {
  const loc = countries.includes("IN") ? "India" : "";
  const d = await getJson(`https://jobs.workable.com/api/v1/jobs?query=${encodeURIComponent(q)}${loc ? `&location=${loc}` : ""}&workplace=remote`);
  return (d?.jobs || []).slice(0, 30).map((j: any) => mk({ id: `wk:${j.id}`, title: j.title, company: j.company?.title || "", url: j.url, source: "Workable",
    location: [...(j.locations || []).filter((x: string) => x !== "TELECOMMUTE"), "Remote"].join(", "), workMode: "remote", postedAt: String(j.created || "").slice(0, 10),
    description: strip(j.description).slice(0, 4000), companySlug: j.company?.website ? new URL(j.company.website).hostname.replace(/^www\./, "").split(".")[0] : "" } as any));
}
async function himalayasSearch(q: string, country: string): Promise<FoundJob[]> {
  const d = await getJson(`https://himalayas.app/jobs/api/search?q=${encodeURIComponent(q)}${country ? `&country=${country}` : ""}`);
  return (d?.jobs || []).map((j: any) => { const lr = Array.isArray(j.locationRestrictions) ? j.locationRestrictions : []; const t = Number(j.pubDate) * 1000;
    return mk({ id: `him:${j.guid}`, title: j.title, company: j.companyName, url: j.applicationLink || j.guid, source: "Himalayas", workMode: "remote",
      location: lr.length ? `Remote (${lr.slice(0, 5).join(", ")})` : "Remote (worldwide)", postedAt: t ? new Date(t).toISOString().slice(0, 10) : "",
      description: strip(j.description || j.excerpt).slice(0, 4000), locationRestrictions: lr, companySlug: j.companySlug } as any); });
}
async function jobicySearch(tag: string): Promise<FoundJob[]> {
  const d = await getJson(`https://jobicy.com/api/v2/remote-jobs?count=50&tag=${encodeURIComponent(tag)}`);
  return (d?.jobs || []).map((j: any) => mk({ id: `jcy:${j.id}`, title: strip(j.jobTitle), company: j.companyName, url: j.url, source: "Jobicy", workMode: "remote",
    location: `Remote (${j.jobGeo || "anywhere"})`, postedAt: String(j.pubDate || "").slice(0, 10), description: strip(j.jobExcerpt || j.jobDescription).slice(0, 4000) }));
}
async function remotiveSearch(q: string): Promise<FoundJob[]> {
  const d = await getJson(`https://remotive.com/api/remote-jobs?search=${encodeURIComponent(q)}&limit=40`);
  return (d?.jobs || []).map((j: any) => mk({ id: `rmt:${j.id}`, title: j.title, company: j.company_name, url: j.url, source: "Remotive", workMode: "remote",
    location: `Remote (${j.candidate_required_location || "anywhere"})`, postedAt: String(j.publication_date || "").slice(0, 10), description: strip(j.description).slice(0, 4000) }));
}

/** Boards found in this search's own results: ATS apply links, then company slugs probed on Greenhouse/Lever/Ashby/Workable. */
export function discoverBoards(pool: FoundJob[], maxProbe = 5): { src: string; a: any; h: any; company: string }[] {
  const seen = new Set<string>(); const out: { src: string; a: any; h: any; company: string }[] = [];
  const add = (src: string, a: any, h: any, company: string) => { const id = h?.apiUrl || h?.apiBase || h?.slug; if (id && !seen.has(`${src}:${id}`)) { seen.add(`${src}:${id}`); out.push({ src, a, h, company }); } };
  for (const j of pool) for (const [src, a] of ADAPTERS) { const h = a.detect({ ats_url: j.url, ats_links: [j.url, j.listingUrl].filter(Boolean) }); if (h) add(src, a, h, j.company); }
  const slugs = [...new Set(pool.filter((j: any) => j.companySlug).map((j: any) => j.companySlug).filter((s: string) => /^[a-z0-9-]{3,40}$/.test(s)))].slice(0, maxProbe); // Himalayas/Workable company slugs
  for (const s of slugs) for (const [src, a] of ADAPTERS.slice(0, 4)) { const h = a.detect({ ats_url: src === "Greenhouse" ? `https://boards.greenhouse.io/${s}` : src === "Lever" ? `https://jobs.lever.co/${s}` : src === "Ashby" ? `https://jobs.ashbyhq.com/${s}` : `https://apply.workable.com/${s}/` }); if (h) add(src, a, h, s); }
  return out;
}

/** "Data PM (12 months contract)" / "Ops Manager - Contract Opportunity" are contract-TYPE roles, not contract-management roles. */
export const matchTitle = (t: string) => norm(String(t).replace(/\([^)]*\)/g, " ").replace(/\b\d+\s*(months?|mo)\s*contract\b|\bcontract\s*(opportunity|role|position|basis|to hire|-to-hire)\b|\bon contract\b|[-–|]\s*contract\s*$/gi, " "));
const termHit = (title: string, terms: string[]) => { const t = matchTitle(title); return terms.some((q) => { const w = norm(q).split(" ").filter((x) => x.length > 2); return w.length && w.every((x) => t.includes(x.replace(/s$/, ""))); }); };

const IN_PLACE = /india|\bind\b|delhi|ncr|gurgaon|gurugram|noida|bengaluru|bangalore|mumbai|pune|hyderabad|chennai|kolkata|ahmedabad|jaipur|apac|asia|anywhere|worldwide|global/i;
const VISA = /visa sponsor|sponsorship|relocation (support|assistance|package)|we (will )?sponsor|relocate you/i;
const LVL: [RegExp, string][] = [[/\b(intern|trainee|graduate|entry)\b/i, "entry"], [/\b(junior|jr\.?|associate|coordinator|assistant)\b(?! manager)/i, "mid"], [/\b(senior|sr\.?|lead|principal|specialist)\b/i, "senior"], [/\b(manager|assistant manager|head)\b/i, "manager"], [/\b(director|vp|vice president|chief|general counsel)\b/i, "director"]];
const RANK: Record<string, number> = { entry: 0, mid: 1, senior: 2, manager: 3, director: 4 };
const STARTUP_SRC = /Ashby|Lever|Workable|Recruitee|Breezy|Personio|Himalayas|Jobicy|Remotive|Remote OK/i;

/** Eligibility + score + human reasons. Returns null when the job must be hidden (exclusion or not eligible). */
export function scoreJob(j: FoundJob, p: SearchProfile, terms: string[], today = new Date()): Hit | null {
  const text = `${j.title} ${j.description}`; const loc = `${j.location} ${j.workMode}`;
  const ex = p.exclusions.find((x) => new RegExp(`\\b${x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text));
  if (ex) return null;
  const reasons: string[] = []; const flags: string[] = []; let s = 0;
  // Title (40)
  const tl = matchTitle(j.title);
  const exact = p.titles.find((t) => tl.includes(norm(t))), syn = p.synonyms.find((t) => tl.includes(norm(t)));
  if (exact) { s += 40; reasons.push(`Title matches "${exact}"`); } else if (syn) { s += 32; reasons.push(`Title matches synonym "${syn}"`); }
  else if (termHit(j.title, terms)) { s += 24; reasons.push("Title is a close variant of your target roles"); } else return null;
  // Skills (20)
  const skills = p.skills.filter((k) => new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text));
  if (skills.length) { s += Math.min(20, skills.length * 4); reasons.push(`Skills: ${skills.slice(0, 5).join(", ")}`); }
  // Seniority (15)
  const lvl = LVL.filter(([re]) => re.test(j.title)).map(([, l]) => l).pop();
  if (p.seniority && lvl) { const d = RANK[lvl] - RANK[p.seniority]; if (d === 0) { s += 15; reasons.push(`Level fits (${lvl})`); } else if (Math.abs(d) === 1) s += 8; else { s -= 10; flags.push(d < 0 ? "Below your level" : "Above your level"); } }
  const yrs = Number((text.match(/(\d{1,2})\s*\+?\s*(?:-\s*\d+\s*)?years/i) || [])[1]);
  if (yrs && p.years && yrs > p.years + 3) { s -= 8; flags.push(`Asks ${yrs}+ years`); }
  // Location / eligibility (15)
  const remote = /remote|anywhere|worldwide|telecommute|work from home/i.test(loc) || j.workMode === "remote";
  const local = p.locations.some((c) => new RegExp(`\\b${c}\\b`, "i").test(loc));
  const restricted = (j.locationRestrictions || []) as string[];
  // Remote is open to you when the restriction list / location text names your country (or Asia/APAC/worldwide), or names no place at all.
  const placeText = j.location.replace(/remote|telecommute|work from home|hybrid|on-?site|\(|\)|,|-/gi, " ").trim();
  const inOk = !p.countries.length || (restricted.length ? restricted.some((r) => /india|asia|apac/i.test(r)) : IN_PLACE.test(j.location) || !placeText);
  if (remote && p.modes.includes("remote") && inOk) { s += 15; reasons.push(`Remote, open to ${p.countries.join("/") || "you"}`); }
  else if (!remote && local && (p.modes.includes("onsite") || p.modes.includes("hybrid"))) { s += 12; reasons.push(`In your area (${p.locations.find((c) => new RegExp(`\\b${c}\\b`, "i").test(loc))})`); }
  else if (!remote && IN_PLACE.test(loc) && p.countries.includes("IN")) { s += 5; flags.push("Relocation (outside your cities)"); }
  else if (!j.location.trim()) { flags.push("Location not stated"); }
  else if (p.needsVisa && VISA.test(text)) { s += 3; flags.push("Abroad: visa/relocation mentioned"); }
  else return null; // not eligible (abroad without visa support, or remote limited to other countries)
  // Shift (5)
  if (p.shift === "us" && /\b(us|est|pst|cst|eastern|pacific|night) ?(shift|time|hours|timezone)|overlap with (the )?us|us (clients|hours)/i.test(text)) { s += 5; reasons.push("US-shift / US hours"); }
  // Salary floor
  const lpa = text.match(/(\d{1,2}(?:\.\d)?)\s*(?:-|to)\s*(\d{1,2}(?:\.\d)?)\s*(?:lpa|lakhs?)/i);
  if (lpa && p.currency === "INR" && Number(lpa[2]) * 100000 < p.salaryFloor) { s -= 15; flags.push(`Pay ${lpa[1]}–${lpa[2]} LPA is below your floor`); }
  // Freshness (5)
  const age = j.postedAt ? (today.getTime() - Date.parse(j.postedAt)) / 864e5 : NaN;
  if (age <= 14) { s += 5; reasons.push(`Posted ${j.postedAt}`); } else if (age > 45) { s -= 5; flags.push("Older than 45 days"); }
  const lesserKnown = STARTUP_SRC.test(j.source) || (j as any).discovered;
  if (p.preferStartups && lesserKnown) { s += 3; reasons.push("Lesser-known / startup board"); }
  return { ...j, score: Math.max(0, Math.min(100, s)), reasons, flags, lesserKnown };
}

export interface FinderOut { jobs: Hit[]; terms: string[]; sources: Record<string, number>; boards: string[]; steps: string[]; warnings: string[] }

export async function findJobs(raw: any): Promise<FinderOut> {
  const p = cleanSearchProfile(raw);
  if (!p.titles.length) throw Object.assign(new Error("Add at least one target title to your search profile."), { status: 400, code: "BAD_INPUT" });
  const terms = queryTerms(p); const warnings: string[] = [];
  const country = p.countries[0] || "";
  const safe = (label: string, f: () => Promise<FoundJob[]>) => f().catch((e) => { warnings.push(`${label}: ${e.message || e}`); return [] as FoundJob[]; });
  const top = terms.slice(0, 6);
  const remoteOk = p.modes.includes("remote");
  const lists = await Promise.all([
    safe("Existing feeds", async () => (await searchJobs({ titles: [...p.titles, ...p.synonyms].slice(0, 14), countries: p.countries.slice(0, 3), cities: p.locations.slice(0, 8), remote: remoteOk })).jobs),
    safe("Company career-site snapshot", async () => matchSnapshot((await loadSnapshot()).jobs.filter((x) => termHit(x.t, terms)), terms, 300, false).filter((j) => termHit(j.title, terms))),
    ...(remoteOk ? top.map((q) => safe(`Workable "${q}"`, () => workableSearch(q, p.countries))) : []),
    ...(remoteOk ? top.map((q) => safe(`Himalayas "${q}"`, () => himalayasSearch(q, country))) : []),
    ...(remoteOk ? top.slice(0, 3).map((q) => safe(`Jobicy "${q}"`, () => jobicySearch(q.split(" ").slice(-1)[0]))) : []),
    ...(remoteOk ? top.slice(0, 3).map((q) => safe(`Remotive "${q}"`, () => remotiveSearch(q))) : []),
  ]);
  const pool = lists.flat();
  // Discover company boards from what we just found and read them live (fresh postings + sibling roles).
  const relevant = pool.filter((j) => termHit(j.title, terms) || p.titles.some((t) => norm(j.title).includes(norm(t))));
  const boards = discoverBoards(relevant).slice(0, 20);
  const ctx = { fetchJson: (u: string, init?: RequestInit) => getJson(u, 6000, init), logWarn: () => {} };
  const boardJobs = (await Promise.all(boards.map(async (b) => {
    const list: any[] = await b.a.fetchJobs(b.h, ctx).catch(() => []);
    return list.filter((x) => termHit(x.title || "", terms)).slice(0, 15).map((x) => mk({ id: `b:${x.detail_url || x.apply_url}`, title: x.title, company: b.company, url: x.apply_url || x.detail_url,
      source: `${b.src} board`, location: x.location || (x.remote ? "Remote" : ""), workMode: x.remote ? "remote" : "", postedAt: String(x.posted_date || "").slice(0, 10), description: strip(x.raw?.content || x.raw?.descriptionPlain || "").slice(0, 3000), discovered: true } as any));
  }))).flat();
  const seen = new Set<string>(); const hits: Hit[] = [];
  for (const j of [...boardJobs, ...pool]) {
    const k = `${norm(j.title)}|${norm(j.company)}`; if (!j.url || seen.has(k)) continue; seen.add(k);
    const h = scoreJob(j, p, terms); if (h) hits.push(h);
  }
  hits.sort((a, b) => b.score - a.score);
  const sources: Record<string, number> = {}; for (const h of hits) sources[h.source] = (sources[h.source] || 0) + 1;
  return { jobs: hits.slice(0, 80), terms, sources, boards: boards.map((b) => `${b.src}: ${b.company}`), warnings: warnings.slice(0, 8), steps: [
    `Expanded ${p.titles.length} titles + ${p.synonyms.length} synonyms into ${terms.length} search terms.`,
    `Searched ${remoteOk ? "Workable, Himalayas, Jobicy, Remotive, " : ""}FreeHire, Remote OK and the company-career-site snapshot (Workday, Greenhouse, Lever, Ashby, SmartRecruiters…): ${pool.length} postings.`,
    `Discovered ${boards.length} company job boards from those results and read them live: ${boardJobs.length} matching roles.`,
    `Kept ${hits.length} after eligibility, exclusions and de-duplication; ranked by title, skills, level, location, shift, pay and freshness.`] };
}
