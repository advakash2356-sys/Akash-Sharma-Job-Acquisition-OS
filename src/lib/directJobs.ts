/**
 * Direct-employer jobs (JAOS v2): region eligibility, agency filter, hiring velocity, badges, role synonyms,
 * keyword coverage, pre-flight dealbreakers and shareable filter URLs. Clean-room, Akash Sync Agent.
 */
export interface DJob { id: string; company: string; title: string; location: string; remote: boolean; department: string; url: string; postedAt?: string; updatedAt?: string; firstSeenAt: string; lastSeenAt: string; removedAt?: string; baseline?: boolean; repostCount?: number; text: string; ats: string; region: "india" | "remote" | "gov"; why: string; employmentType?: string }

/** Stable normalized (company, title, location) key for tracking firstSeenAt & repostCount across snapshots. */
export function normalizedJobKey(j: { company: string; title: string; location: string }): string {
  const norm = (v: string) => String(v || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return `${norm(j.company)}|${norm(j.title)}|${norm(j.location)}`;
}

const INDIA = /\b(india|bengaluru|bangalore|mumbai|pune|hyderabad|chennai|delhi|new delhi|gurugram|gurgaon|noida|kolkata|ahmedabad|jaipur|kochi|chandigarh|indore|coimbatore|trivandrum|thiruvananthapuram|mysore|mysuru|vadodara|nagpur|lucknow|bhubaneswar)\b/i;
const OPEN_REMOTE = /\b(anywhere|worldwide|global|apac|asia|emea|india)\b/i;
const OTHER_COUNTRY = /\b(us|usa|united states|u\.s\.|canada|uk|united kingdom|ireland|germany|france|spain|netherlands|poland|portugal|australia|new zealand|singapore|japan|brazil|mexico|argentina|colombia|israel|sweden|denmark|norway|finland|switzerland|austria|italy|belgium|uae|dubai|philippines|korea|china|hong kong|taiwan|latam|americas|north america|europe|eu)\b/i;
const US_STATE = /,\s*(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)\b/;

/** Where a job can be done from an Indian address. Returns null (excluded) with the reason when it cannot. */
export function classifyRegion(location: string, remote: boolean, title = ""): { region: "india" | "remote" | null; why: string } {
  const loc = String(location || ""); const all = loc + " " + title;
  if (INDIA.test(loc)) return { region: "india", why: remote ? "Remote or hybrid, India location listed" : "On-site or hybrid in India (" + (loc.match(INDIA)?.[0] || "India") + ")" };
  if (remote || /\bremote\b/i.test(all)) {
    if (OPEN_REMOTE.test(all)) return { region: "remote", why: "Remote, open to " + (all.match(OPEN_REMOTE)?.[0] || "anywhere") };
    if (OTHER_COUNTRY.test(all) || US_STATE.test(loc)) return { region: null, why: "Remote but limited to " + ((all.match(OTHER_COUNTRY)?.[0]) || "a US state") + " (work authorisation)" };
    return { region: "remote", why: "Remote, no country limit stated (check the posting for work authorisation)" };
  }
  return { region: null, why: loc ? "On-site outside India (" + loc.slice(0, 60) + ")" : "No location given" };
}

/** Staffing agencies and job resellers (name patterns). Used by "Direct employers only". */
export const AGENCY_PATTERNS = [/\b(staffing|manpower|recruit(ment|ers|ing)\s+(services|solutions|agency|firm)|placement(s)?\b|consultan(cy|ts)\s+(services|pvt)|talent\s+(solutions|acquisition\s+partners)|search\s+partners|hr\s+solutions|outsourcing\s+services)\b/i,
  /\b(randstad|adecco|manpowergroup|teamlease|michael page|page group|hays|abc consultants|quess|kelly services|robert half|allegis|aerotek|teksystems|ciel hr|careernet|xpheno|spectrum talent|antal|naukri|monster|foundit|indeed|apna)\b/i];
export const isAgency = (company: string) => AGENCY_PATTERNS.some((r) => r.test(company));

const H = 3600e3, D = 24 * H;
export const changedAt = (j: DJob) => j.updatedAt || j.postedAt || (j.baseline ? undefined : j.firstSeenAt);
export const startedAt = (j: DJob) => j.postedAt || (j.baseline ? undefined : j.firstSeenAt);

/** Badges. "Direct portal" is true for every ATS job; we cannot check LinkedIn or Naukri, so we never claim "not on LinkedIn". */
export function isStaleOrReposted(j: DJob, now = Date.now()): { stale: boolean; reason: string } {
  const reposts = j.repostCount ?? 0;
  if (reposts >= 3) {
    return { stale: true, reason: `Reposted ${reposts} times across snapshots (>= 3 reposts threshold)` };
  }
  const c = changedAt(j);
  if (c) {
    const ageDays = Math.floor((now - Date.parse(c)) / D);
    if (now - Date.parse(c) > 30 * D) {
      return { stale: true, reason: `Open / unchanged for ${ageDays} days (> 30 days threshold)` };
    }
  }
  return { stale: false, reason: "" };
}

/** Candidate-intelligence badges with accurate tooltips explaining each rule. */
export function badges(j: DJob, all: DJob[], now = Date.now()): { id: string; label: string; why: string }[] {
  const b: { id: string; label: string; why: string }[] = [];
  const s = startedAt(j);
  if (s && now - Date.parse(s) < D) {
    b.push({
      id: "fresh",
      label: j.region !== "gov" ? "Fresh < 24h · Direct portal" : "Fresh < 24h · Official notice",
      why: j.postedAt
        ? "Posted " + j.postedAt.slice(0, 16).replace("T", " ") + " UTC on the employer's own board (< 24h ago)"
        : "First seen in our snapshot under 24 hours ago",
    });
  }
  if (j.region !== "gov" && !isAgency(j.company)) {
    b.push({
      id: "direct",
      label: "Direct employer · No consultancy",
      why: "Fetched directly from " + j.company + "'s own " + j.ats + " job board (not a staffing agency or consultancy).",
    });
  }
  const dept = (j.department || "").trim();
  if (dept) {
    const n = all.filter((x) => !x.removedAt && x.company === j.company && x.department === dept && (() => { const t = startedAt(x); return !!t && now - Date.parse(t) <= 7 * D; })()).length;
    if (n >= 3) b.push({ id: "surge", label: "Team Surge", why: n + " roles in " + dept + " opened in the last 7 days" });
  }
  const st = isStaleOrReposted(j, now);
  if (st.stale) {
    b.push({ id: "stale", label: "Stale / reposted (ghost risk)", why: st.reason });
  }
  return b;
}

/** Hiring velocity 0-100 per company: openings started in the last 7/30 days vs roles closed, from snapshot diffs. */
export function hiringVelocity(company: string, all: DJob[], now = Date.now()): { score: number; why: string } {
  const mine = all.filter((x) => x.company === company); const open = mine.filter((x) => !x.removedAt);
  const within = (t: string | undefined, d: number) => !!t && now - Date.parse(t) <= d * D;
  const n7 = open.filter((x) => within(startedAt(x), 7)).length, n30 = open.filter((x) => within(startedAt(x), 30)).length, closed30 = mine.filter((x) => within(x.removedAt, 30)).length;
  const known = open.filter((x) => startedAt(x)).length;
  if (!known) return { score: 0, why: "No posting dates yet; velocity needs a few days of snapshots" };
  const score = Math.max(0, Math.min(100, Math.round(12 * n7 + 3 * n30 + 2 * Math.min(closed30, 10) + 15 * Math.min(1, n30 / Math.max(5, open.length)))));
  return { score, why: n7 + " new in 7 days, " + n30 + " in 30 days, " + closed30 + " closed in 30 days, " + open.length + " open" };
}

/** Role synonym graph (undirected). Search for one finds the others. */
export const SYNONYM_GROUPS: string[][] = [
  ["legal counsel", "corporate counsel", "in-house counsel", "legal advisor", "legal manager", "lawyer", "attorney", "associate counsel"],
  ["compliance manager", "compliance officer", "regulatory compliance", "governance risk compliance", "grc"],
  ["contract specialist", "contract manager", "contracts manager", "contract administrator", "commercial contracts", "clm", "contract lifecycle", "contract analyst"],
  ["deal desk", "commercial operations", "revenue operations", "quote to cash", "deal operations", "sales operations"],
  ["legal operations", "legal ops", "legal operations manager", "legal program manager", "legal analyst"],
  ["privacy", "data protection", "dpo", "privacy counsel", "privacy analyst", "privacy program manager", "dpdp", "gdpr"],
  ["paralegal", "legal assistant", "legal associate", "legal executive"],
];
const EDGES: [string, string][] = [["legal counsel", "compliance manager"], ["compliance manager", "contract specialist"], ["contract specialist", "deal desk"], ["legal operations", "contract specialist"], ["privacy", "compliance manager"], ["legal counsel", "paralegal"]];
export function expandQuery(q: string): string[] {
  const t = q.trim().toLowerCase(); if (!t) return [];
  const hit = SYNONYM_GROUPS.findIndex((g) => g.some((s) => s === t || t.includes(s) || (s.length > 4 && s.includes(t))));
  if (hit < 0) return [t];
  const heads = new Set([SYNONYM_GROUPS[hit][0]]); for (const [a, b] of EDGES) { if (a === SYNONYM_GROUPS[hit][0]) heads.add(b); if (b === SYNONYM_GROUPS[hit][0]) heads.add(a); }
  const terms = new Set<string>([t]); for (const g of SYNONYM_GROUPS) if (heads.has(g[0])) g.forEach((s) => terms.add(s));
  return [...terms];
}
const wordRe = (s: string) => new RegExp("\\b" + s.replace(/[.*+?^$()|[\]\\{}]/g, "\\$&") + "\\b", "i");
export function matchesQuery(j: DJob, terms: string[]): boolean { if (!terms.length) return true; const hay = j.title + " " + j.department; return terms.some((t) => wordRe(t).test(hay)); }

export interface Filters { q: string; region: "all" | "india" | "remote" | "gov"; direct: boolean; fresh: "" | "24h" | "7d"; noAgency: boolean; noStale: boolean }
export const DEFAULT_FILTERS: Filters = { q: "", region: "all", direct: false, fresh: "", noAgency: false, noStale: false };
/** "#/app/jobs?q=…&direct=1&fresh=24h&no_agency=1" round-trips. Only filter values go in the URL, never personal data. */
export function filtersToHash(f: Filters): string {
  const p = new URLSearchParams(); if (f.q) p.set("q", f.q); if (f.region !== "all") p.set("region", f.region); if (f.direct) p.set("direct", "1"); if (f.fresh) p.set("fresh", f.fresh); if (f.noAgency) p.set("no_agency", "1"); if (f.noStale) p.set("no_stale", "1");
  const s = p.toString(); return "#/app/jobs" + (s ? "?" + s : "");
}
export function filtersFromHash(hash: string): Filters {
  const i = hash.indexOf("?"); const p = new URLSearchParams(i >= 0 ? hash.slice(i + 1) : ""); const r = p.get("region"); const fr = p.get("fresh");
  return { q: (p.get("q") || "").slice(0, 80), region: r === "india" || r === "remote" || r === "gov" ? r : "all", direct: p.get("direct") === "1", fresh: fr === "24h" || fr === "7d" ? fr : "", noAgency: p.get("no_agency") === "1", noStale: p.get("no_stale") === "1" };
}
export function applyFilters(jobs: DJob[], f: Filters, now = Date.now()): DJob[] {
  const terms = expandQuery(f.q);
  return jobs.filter((j) => {
    if (j.removedAt) return false; if (f.region !== "all" && j.region !== f.region) return false;
    if (f.direct && j.region === "gov") return false; if (f.noAgency && isAgency(j.company)) return false;
    if (f.fresh) { const s = startedAt(j); if (!s || now - Date.parse(s) > (f.fresh === "24h" ? D : 7 * D)) return false; }
    if (f.noStale && isStaleOrReposted(j, now).stale) return false;
    return matchesQuery(j, terms);
  });
}

/** JD keywords (skills/tools/terms) the resume does not contain. Target coverage: 70%. */
const KW = ["contract lifecycle", "clm", "contract management", "contract drafting", "negotiation", "redlining", "nda", "msa", "sow", "dpa", "gdpr", "dpdp", "ccpa", "privacy", "data protection", "compliance", "regulatory", "risk", "governance", "litigation", "ediscovery", "e-discovery", "legal research", "due diligence", "salesforce", "cpq", "deal desk", "quote to cash", "revenue operations", "sql", "excel", "power bi", "tableau", "workflow", "automation", "ironclad", "icertis", "docusign", "agiloft", "conga", "sirion", "spotdraft", "process improvement", "stakeholder management", "vendor management", "procurement", "commercial", "saas", "llb", "ll.b", "llm", "bar council", "intellectual property", "employment law", "corporate law", "policy", "audit", "iso 27001", "soc 2", "team lead", "project management", "six sigma", "lean", "ai", "machine learning", "python"];
export function keywordCoverage(jd: string, resume: string): { pct: number; have: string[]; missing: string[] } {
  const jdl = jd.toLowerCase(), rl = resume.toLowerCase(); const want = KW.filter((k) => wordRe(k).test(jdl));
  const have = want.filter((k) => wordRe(k).test(rl)); const missing = want.filter((k) => !have.includes(k));
  return { pct: want.length ? Math.round((100 * have.length) / want.length) : 100, have, missing };
}

/** Hard blockers read from the JD against the user's own profile. Each says why. */
export function preflight(jd: string, title: string, location: string, p: { years?: number; noticeDays?: number; degrees?: string; city?: string; hasBar?: boolean }): { id: string; label: string; status: "ok" | "block" | "check"; why: string }[] {
  const t = (title + "\n" + jd).toLowerCase(); const out: { id: string; label: string; status: "ok" | "block" | "check"; why: string }[] = [];
  const ym = t.match(/(\d{1,2})\s*\+?\s*(?:-|to|–)?\s*(?:\d{1,2}\s*)?(?:\+\s*)?years?/); const need = ym ? Number(ym[1]) : undefined;
  out.push(need == null ? { id: "exp", label: "Experience", status: "check", why: "No minimum years stated" } : p.years == null ? { id: "exp", label: "Experience", status: "check", why: "Asks for " + need + "+ years; add your years in your profile" } : p.years >= need ? { id: "exp", label: "Experience", status: "ok", why: "Asks " + need + "+ yrs, you have " + p.years } : { id: "exp", label: "Experience", status: "block", why: "Asks " + need + "+ yrs, you have " + p.years });
  const nm = t.match(/(immediate joiner|join immediately|notice period[^.\n]{0,40}?(\d{1,3})\s*days|(\d{1,3})\s*days?\s*notice)/); const nd = nm ? (/immediate/.test(nm[0]) ? 0 : Number(nm[2] || nm[3])) : undefined;
  out.push(nd == null ? { id: "notice", label: "Notice period", status: "ok", why: "No notice limit stated" } : (p.noticeDays ?? 0) <= nd ? { id: "notice", label: "Notice period", status: "ok", why: "Wants ≤" + nd + " days, yours is " + (p.noticeDays ?? 0) } : { id: "notice", label: "Notice period", status: "block", why: "Wants ≤" + nd + " days, yours is " + p.noticeDays });
  const deg = t.match(/\b(ll\.?b|ll\.?m|j\.?d\.?|law degree|cs\b|company secretary|ca\b|chartered accountant|mba|b\.?tech|computer science degree)\b/);
  const mand = deg && /(must|mandatory|required|essential)/.test(t.slice(Math.max(0, (deg.index || 0) - 80), (deg.index || 0) + 80));
  out.push(!deg ? { id: "degree", label: "Mandatory degree", status: "ok", why: "No specific degree demanded" } : !mand ? { id: "degree", label: "Mandatory degree", status: "check", why: deg[0].toUpperCase() + " mentioned (not clearly mandatory)" } : new RegExp(deg[0].replace(/\./g, "\\.?").replace(/\\b/g, ""), "i").test(p.degrees || "") ? { id: "degree", label: "Mandatory degree", status: "ok", why: deg[0].toUpperCase() + " required; on your resume" } : { id: "degree", label: "Mandatory degree", status: "block", why: deg[0].toUpperCase() + " required; not found on your resume" });
  const bar = /(admitted to (the )?(practice|bar)|bar (admission|council|membership)|licensed (attorney|to practi[cs]e)|active (bar|license)|enrolled (as an )?advocate|state bar)/.test(t);
  out.push(!bar ? { id: "bar", label: "Bar / licence", status: "ok", why: "No bar admission or licence required" } : p.hasBar ? { id: "bar", label: "Bar / licence", status: "ok", why: "Bar or licence required; you said you hold one" } : { id: "bar", label: "Bar / licence", status: "block", why: "Requires bar admission or a licence (" + (t.match(/state bar|bar council|admitted to [a-z ]{0,20}bar|licensed attorney|enrolled as an advocate|active (bar|license)/)?.[0] || "bar") + ")" });
  const r = classifyRegion(location, /remote/i.test(location + " " + title));
  out.push(r.region ? { id: "loc", label: "Location", status: "ok", why: r.why } : { id: "loc", label: "Location", status: "block", why: r.why });
  return out;
}
