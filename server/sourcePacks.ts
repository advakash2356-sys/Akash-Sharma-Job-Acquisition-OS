/**
 * Source packs from the reel-based job brief (17 Dec 2026). Generic: nothing here is tied to one person.
 * A pack is an optional, opt-in set of company boards / job boards that the finder reads live, on top of its normal search.
 * Also holds the brief's location-wording rules, the verification fields shown on every result, and the AI-training red flags.
 */
import { getJson } from "./finder.js";
import type { FoundJob } from "./jobsSearch.js";
import * as greenhouse from "../scripts/collect/vendor/openjobs/greenhouse.mjs";
import * as ashby from "../scripts/collect/vendor/openjobs/ashby.mjs";
import { ATS_BOARDS, readAtsBoard, fillSrDetails } from "./atsBoards.js";

export type PackId = "wfa" | "highpay" | "ukboards" | "aitrain" | "atsboards";
export const PACK_IDS: PackId[] = ["wfa", "highpay", "ukboards", "aitrain", "atsboards"];
export const PACK_LABELS: Record<PackId, string> = {
  wfa: "Work-from-anywhere companies",
  highpay: "Remote high-pay companies",
  ukboards: "UK startup boards (sponsor check)",
  aitrain: "AI training platforms (red-flag filter)",
  atsboards: "SmartRecruiters & Workable company boards",
};
type Board = { company: string; ats: "gh" | "ashby" | "rippling" | "deel"; slug: string };
/** Public boards verified live on 17 Dec 2026. Sources without a public feed are listed in PACK_MANUAL. */
export const PACK_BOARDS: Record<PackId, Board[]> = {
  wfa: [
    { company: "Supabase", ats: "ashby", slug: "supabase" }, { company: "Oyster", ats: "ashby", slug: "oyster" },
    { company: "Buffer", ats: "ashby", slug: "buffer" }, { company: "Zapier", ats: "ashby", slug: "zapier" },
    { company: "Canonical", ats: "gh", slug: "canonical" }, { company: "Chess.com", ats: "rippling", slug: "chess" },
    { company: "Deel", ats: "deel", slug: "deel" },
  ],
  highpay: [
    { company: "Wikimedia Foundation", ats: "gh", slug: "wikimedia" }, { company: "Algolia", ats: "gh", slug: "algolia" },
    { company: "Elastic", ats: "gh", slug: "elastic" }, { company: "Mural", ats: "ashby", slug: "mural" }, { company: "Kalepa", ats: "gh", slug: "kalepa" },
  ],
  ukboards: [],
  atsboards: [],
  aitrain: [
    { company: "Appen", ats: "gh", slug: "appen" }, { company: "Scale AI", ats: "gh", slug: "scaleai" },
    { company: "Invisible Technologies", ats: "gh", slug: "invisible" }, { company: "Mercor", ats: "ashby", slug: "mercor" },
  ],
};
/** Sources in a pack that the server cannot read (JS-only pages, login, or bot protection): the user checks them by hand. */
export const PACK_MANUAL: Partial<Record<PackId, string[]>> = {
  wfa: ["Automattic (automattic.com/work-with-us/jobs)", "Doist (doist.com/careers)", "Remote (remote.com/openings)"],
  ukboards: ["Wellfound", "Welcome to the Jungle", "WorkInStartups", "YC Work at a Startup (login; public list used instead: ycombinator.com/jobs)"],
  aitrain: ["Mercor expert projects (work.mercor.com)", "Outlier", "DataAnnotation", "micro1 expert roles", "Alignerr"],
};

const strip = (h: unknown) => String(h ?? "").replace(/&mdash;|&#8212;/g, " - ").replace(/&ndash;|&#8211;/g, "-").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const mk = (o: Partial<FoundJob> & { id: string; title: string; company: string; url: string; source: string }): FoundJob =>
  ({ location: "", postedAt: "", workMode: "", description: "", skills: [], ...o } as FoundJob);

async function getText(url: string, ms = 15000): Promise<string> {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try { const r = await fetch(url, { signal: ctl.signal, headers: { "user-agent": "Mozilla/5.0 (job-acquisition-os finder)", accept: "text/html" } }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.text(); }
  finally { clearTimeout(t); }
}

async function readBoard(b: Board): Promise<FoundJob[]> {
  const ctx = { fetchJson: (u: string, init?: RequestInit) => getJson(u, 20000, init), logWarn: () => {} };
  if (b.ats === "gh" || b.ats === "ashby") {
    const a: any = b.ats === "gh" ? greenhouse : ashby;
    const h = a.detect({ ats_url: b.ats === "gh" ? `https://boards.greenhouse.io/${b.slug}` : `https://jobs.ashbyhq.com/${b.slug}` });
    const hh = b.ats === "gh" && h?.apiUrl ? { ...h, apiUrl: `${h.apiUrl}?content=true` } : h;
    const list: any[] = await a.fetchJobs(hh, ctx);
    return list.map((x) => mk({ id: `pk:${x.detail_url || x.apply_url}`, title: x.title, company: b.company, url: x.apply_url || x.detail_url, source: `${b.ats === "gh" ? "Greenhouse" : "Ashby"} board`,
      location: x.location || (x.remote ? "Remote" : ""), workMode: x.remote ? "remote" : "", postedAt: String(x.posted_date || "").slice(0, 10),
      description: strip(x.raw?.content || x.raw?.descriptionPlain || x.raw?.descriptionHtml || "").slice(0, 8000), discovered: true, employmentType: x.employment_type || "",
      comp: x.raw?.compensation?.compensationTierSummary || x.raw?.compensation?.scrapeableCompensationSalarySummary || "" } as any));
  }
  if (b.ats === "rippling") {
    const d = await getJson(`https://api.rippling.com/platform/api/ats/v2/board/${b.slug}/jobs?pageSize=200&groupJobsByLocation=true`, 9000);
    const items: any[] = Array.isArray(d) ? d : d?.items || [];
    return items.map((j) => { const locs = (j.locations || []).map((l: any) => (typeof l === "string" ? l : l?.name || "")).filter(Boolean);
      return mk({ id: `pk:${j.url}`, title: String(j.name || "").trim(), company: b.company, url: j.url, source: "Rippling board", location: locs.join("; "), workMode: locs.some((l: string) => /remote/i.test(l)) ? "remote" : "", discovered: true } as any); });
  }
  // Deel: jobs are embedded in the careers page data (the public Ashby API for "deel" is empty).
  const html = (await getText("https://www.deel.com/careers/")).replace(/\\"/g, '"');
  const out: FoundJob[] = []; const seen = new Set<string>();
  for (const m of html.matchAll(/"title":"([^"]+)","department_name":"([^"]*)"/g)) {
    const seg = html.slice(m.index!, m.index! + 1800);
    const link = /"external_link":"([^"]+)"/.exec(seg)?.[1]; if (!link || seen.has(link)) continue; seen.add(link);
    const locs = /"all_locations":\[([^\]]*)\]/.exec(seg)?.[1] || ""; const comp = /"compensation_tier_summary":"([^"]*)"/.exec(seg)?.[1] || "";
    const et = /"employment_type":"([^"]*)"/.exec(seg)?.[1] || ""; const pub = /"ashby_published_date":"([^"]*)"/.exec(seg)?.[1] || "";
    out.push(mk({ id: `pk:${link}`, title: m[1].replace(/\\u0026/g, "&"), company: b.company, url: link, source: "Deel careers", postedAt: pub.slice(0, 10),
      location: [...locs.matchAll(/"([^"]+)"/g)].map((x) => x[1]).join("; "), discovered: true, employmentType: et, comp: comp.replace(/^\$\$/, "$").replace(/\$undefined/, "") } as any));
  }
  return out;
}

/** YC public legal jobs list (server-rendered links; JSON-LD on each job page). */
async function readYcLegal(): Promise<FoundJob[]> {
  const list = await getText("https://www.ycombinator.com/jobs/role/legal");
  const links = [...new Set([...list.matchAll(/href="(\/companies\/[^"]+\/jobs\/[^"]+)"/g)].map((m) => m[1]))].slice(0, 12);
  const pages = await Promise.all(links.map(async (l) => {
    try {
      const s = await getText(`https://www.ycombinator.com${l}`);
      for (const ld of s.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
        let d: any; try { d = JSON.parse(ld[1]); } catch { continue; }
        if (d?.["@type"] !== "JobPosting") continue;
        const places = ([] as any[]).concat(d.jobLocation || []).map((p: any) => [p?.address?.addressLocality, p?.address?.addressCountry].filter(Boolean).join(", ")).filter(Boolean);
        const req = d.applicantLocationRequirements?.name;
        const remote = d.jobLocationType === "TELECOMMUTE" ? `Remote${req ? ` (${req})` : ""}` : "";
        const v = d.baseSalary?.value; const sal = v && (v.minValue || v.maxValue) ? `${d.baseSalary.currency || ""} ${v.minValue ?? ""}${v.maxValue ? ` - ${v.maxValue}` : ""} / ${String(v.unitText || "").toLowerCase()}`.trim() : "";
        return mk({ id: `pk:yc:${l}`, title: d.title, company: d.hiringOrganization?.name || "", url: `https://www.ycombinator.com${l}`, source: "YC jobs", location: [remote, ...places].filter(Boolean).join("; "),
          workMode: remote ? "remote" : "", postedAt: String(d.datePosted || "").slice(0, 10), description: strip(d.description).slice(0, 8000), discovered: true,
          employmentType: String(d.employmentType || "").replace(/_/g, "-").toLowerCase(), comp: sal, closed: /no longer available/i.test(s) } as any);
      }
    } catch { /* skip one job page */ }
    return null;
  }));
  return pages.filter((p): p is FoundJob => !!p && !(p as any).closed);
}

export interface PackRead { jobs: (FoundJob & { pack: PackId })[]; notes: string[] }
/** Read every board of the chosen packs live. Failures become notes, never errors. */
export async function readPacks(packs: PackId[], titleOk: (title: string) => boolean = () => true): Promise<PackRead> {
  const notes: string[] = []; const jobs: (FoundJob & { pack: PackId })[] = [];
  const tasks: Promise<void>[] = [];
  for (const p of packs) {
    for (const b of PACK_BOARDS[p]) tasks.push(readBoard(b).then((js) => { for (const j of js) jobs.push({ ...j, pack: p }); notes.push(`${PACK_LABELS[p]}: ${b.company} ${js.length} postings`); })
      .catch((e) => { notes.push(`${b.company}: could not read (${e?.message || e})`); }));
    if (p === "ukboards") tasks.push(readYcLegal().then((js) => { for (const j of js) jobs.push({ ...j, pack: p }); notes.push(`UK startup boards: YC legal list ${js.length} postings`); }).catch((e) => { notes.push(`YC jobs: could not read (${e?.message || e})`); }));
    if (p === "atsboards") for (const b of ATS_BOARDS) tasks.push(readAtsBoard(b).then(async (js) => {
      if (b.ats === "smartrecruiters") await fillSrDetails(js, titleOk);
      for (const j of js) jobs.push({ ...j, pack: p }); notes.push(PACK_LABELS[p] + ": " + b.company + " (" + b.ats + ") " + js.length + " postings");
    }).catch((e) => { notes.push(b.company + ": could not read (" + (e?.message || e) + ")"); }));
    const manual = PACK_MANUAL[p]; if (manual?.length) notes.push(`${PACK_LABELS[p]}: check by hand (no public feed): ${manual.join(", ")}`);
  }
  await Promise.all(tasks);
  return { jobs, notes };
}

// ---------- Location wording rules (brief, Track A) ----------
const GLOBAL = /\b(anywhere|worldwide|world[- ]wide|globally|open to applicants globally|work from anywhere)\b|\bremote,? global\b/i;
const NOT_GLOBAL_ANYWHERE = /anywhere in (?!the world)|anywhere,? (?:us|u\.s\.|usa|united states|north america|europe|eu|uk|emea|canada)\b/i;
/** "Remote - US only", "North America only", "EU only", "Remote USA" etc. Returns the restriction text, or "". */
export function regionOnly(location: string, allowEU = false): string {
  const l = location || "";
  if (GLOBAL.test(l) && !NOT_GLOBAL_ANYWHERE.test(l)) return "";
  const m = /\b(us|u\.s\.|usa|united states|north america|namer|americas|emea|uk|united kingdom|canada|latam|apac)\b[^;|]{0,20}\bonly\b|\bonly\b[^;|]{0,10}\b(us|usa|united states|north america)\b|\bremote\s*[-–(,·]\s*(us|usa|u\.s\.|united states|north america|namer)\b|\b(us|usa|united states|north america)\s*[-–(]?\s*remote\b|\bremote\s+(us|usa|united states)\b/i.exec(l);
  if (m) return m[0];
  if (!allowEU) { const e = /\b(eu|europe|european union)\b[^;|]{0,15}\bonly\b|\bremote\s*[-–(,·]\s*(eu|europe)\b/i.exec(l); if (e) return e[0]; }
  return "";
}

// ---------- Verification fields (brief, Section 6) ----------
export interface Verify { locationLine: string; salary: string; type: string; sponsorship: string; checkedOn: string; missing: string[] }
const CUR = "(?:(?:US|USD|CA|AU)?\\$|£|€|₹|INR|USD|GBP|EUR)";
const SAL = new RegExp(`${CUR}\\s?\\d[\\d,.]*\\s*(?:k|K|L|lakhs?)?\\s*(?:-|–|to)\\s*${CUR}?\\s?\\d[\\d,.]*\\s*(?:k|K|L|lakhs?)?(?:\\s*(?:\\/|per)\\s*(?:hour|hr|year|yr|month|annum))?|${CUR}\\s?\\d[\\d,.]*\\+?\\s*(?:\\/|per)\\s*(?:hour|hr)|\\d{1,3}(?:\\.\\d+)?\\s*(?:-|–|to)\\s*\\d{1,3}(?:\\.\\d+)?\\s*(?:LPA|lakhs?)`);
export function salaryLine(j: any): string {
  const comp = String(j.comp || "").replace(/^\$\$/, "$").trim(); if (comp && /\d/.test(comp)) return comp;
  const text = String(j.description || "");
  const labelled = new RegExp(`(?:salary|compensation|pay)(?: range| band)?[^.$£€₹]{0,80}?(${CUR}\\s?\\d[\\d,.]*\\s*(?:k|K)?\\s*(?:-|–|to)\\s*${CUR}?\\s?\\d[\\d,.]*\\s*(?:k|K)?)`, "i").exec(text);
  if (labelled) return labelled[1].trim();
  const m = SAL.exec(text); return m ? m[0].trim() : "Not listed";
}
export function typeLine(j: any): string {
  let t = `${j.employmentType || ""} ${j.title || ""}`; const d = String(j.description || "").slice(0, 8000);
  t = t.replace(/\bcontracts\b|\bcontract\s+(?:manager|management|specialist|analyst|operations|lifecycle|administrator|lead|counsel|negotiator)s?\b/gi, " "); // "Contracts Manager" is the job, not the employment type
  if (/part[- ]time/i.test(t)) return "Part-time";
  if (/freelance/i.test(t)) return "Freelance";
  if (/contract|contractor|temporary|fixed[- ]term/i.test(t)) return "Contract";
  if (/full[- ]?time/i.test(t)) return "Full-time";
  const m = /\b(full[- ]time|part[- ]time|freelance|independent contractor|hourly contract|fixed[- ]term contract)\b/i.exec(d);
  return m ? m[1].replace(/^./, (c) => c.toUpperCase()) : "Not stated";
}
const clean = (x: string) => x.replace(/&nbsp;|&#160;/g, " ").replace(/\s+/g, " ").trim().slice(0, 180);
export function sponsorshipLine(j: any): string {
  const text = `${j.location || ""} ${j.description || ""}`;
  const m = /[^.\n]{0,80}\b(?:visa sponsorship|sponsor(?:s|ship)? (?:visas?|work visas?)|visa (?:support|assistance)|relocation (?:support|assistance|package)|no sponsorship|unable to sponsor|not (?:able to )?sponsor)\b[^.\n]{0,80}/i.exec(text);
  if (m) return clean(m[0]);
  const a = /[^.\n]{0,60}\b(?:must be (?:legally )?(?:authorized|authorised|eligible) to work|right to work|legally eligible to work)\b[^.\n]{0,80}/i.exec(text);
  return a ? clean(a[0]) : "Not stated";
}
export function verify(j: any, today = new Date()): Verify {
  const locationLine = String(j.location || "").trim();
  const missing: string[] = [];
  if (!j.url) missing.push("live URL");
  if (!locationLine) missing.push("location line");
  return { locationLine: locationLine || "Not stated", salary: salaryLine(j), type: typeLine(j), sponsorship: sponsorshipLine(j), checkedOn: today.toISOString().slice(0, 10), missing };
}

// ---------- AI-training red flags (brief, Track D) ----------
const RED_FLAGS: [RegExp, string][] = [
  [/\b(?:pay|fee|payment|charge)\b[^.\n]{0,40}\b(?:to join|for (?:training|test|registration|kit|access)|registration)\b|\b(?:registration|training|joining|onboarding) fee\b|\bpay (?:a|the) fee\b/i, "Asks for a fee to join / train / take the test"],
  [/\bwhats\s?app\b|\bdm (?:us|me)\b|\btelegram\b/i, "Contact only by DM / WhatsApp / Telegram"],
  [/\bguarantee[sd]? (?:income|earnings|pay)\b/i, "Guaranteed income claim"],
];
export function aiRedFlag(j: any): string {
  const text = `${j.title || ""} ${j.company || ""} ${j.description || ""}`;
  for (const [re, why] of RED_FLAGS) if (re.test(text)) return why;
  if (!String(j.company || "").trim()) return "No company name";
  return "";
}

