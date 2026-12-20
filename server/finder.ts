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
import { readPacks, regionOnly, verify, aiRedFlag, PACK_LABELS, type Verify } from "./sourcePacks.js";
import { cacheStats, dailyCached } from "./atsBoards.js";

const ADAPTERS: [string, any][] = [["Greenhouse", greenhouse], ["Lever", lever], ["Ashby", ashby], ["Workable", workable], ["SmartRecruiters", smartrecruiters]];
const UA = { "user-agent": "Mozilla/5.0 (job-acquisition-os finder)", accept: "application/json" };
const strip = (h: unknown) => String(h ?? "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

export async function getJson(url: string, ms = 8000, init: RequestInit = {}): Promise<any> {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try { const r = await fetch(url, { ...init, signal: ctl.signal, headers: { ...UA, ...(init.headers as any) } }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.json(); }
  finally { clearTimeout(t); }
}

export interface Hit extends FoundJob { score: number; reasons: string[]; flags: string[]; badges?: string[]; discovered?: boolean; lesserKnown?: boolean; verify?: Verify; needsCheck?: string[]; pack?: string }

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
export const matchTitle = (t: string) => norm(String(t).replace(/\([^)]*\)|\[[^\]]*\]/g, " ").replace(/\bcontract(?=[ -]+(?:technical |senior )?(?:recruiter|engineer|developer|designer|writer|nurse|teacher|facilitator))|,\s*contract\s*$/gi, " ").replace(/\b\d+\s*(months?|mo)\s*contract\b|\bcontract\s*(opportunity|role|position|basis|to hire|-to-hire)\b|\bon contract\b|[-–|]\s*contract\s*$/gi, " "));
const termHit = (title: string, terms: string[]) => { const t = matchTitle(title); return terms.some((q) => { const w = norm(q).split(" ").filter((x) => x.length > 2); return w.length && w.every((x) => t.includes(x.replace(/s$/, ""))); }); };

const IN_PLACE = /india|\bind\b|delhi|ncr|gurgaon|gurugram|noida|bengaluru|bangalore|mumbai|pune|hyderabad|chennai|kolkata|ahmedabad|jaipur|apac|asia|anywhere|worldwide|global/i;
const INDIA_CITY = /india|\bind\b|delhi|ncr|gurgaon|gurugram|noida|bengaluru|bangalore|mumbai|pune|hyderabad|chennai|kolkata|ahmedabad|jaipur|kochi|cochin|chandigarh|indore|coimbatore|lucknow|surat|nagpur|vadodara|thiruvananthapuram|trivandrum|bhubaneswar|mysuru|mysore|visakhapatnam|mohali|thane|navi mumbai/i;
const LVL: [RegExp, string][] = [[/\b(intern|trainee|graduate|entry)\b/i, "entry"], [/\b(junior|jr\.?|associate|coordinator|assistant)\b(?! manager)(?! (?:corporate |general |legal )?counsel)/i, "mid"], [/\b(senior|sr\.?|lead|principal|specialist)\b/i, "senior"], [/\b(manager|assistant manager|head)\b/i, "manager"], [/\b(director|vp|vice president|chief|general counsel)\b/i, "director"]];
const RANK: Record<string, number> = { entry: 0, mid: 1, senior: 2, manager: 3, director: 4 };
const STARTUP_SRC = /Ashby|Lever|Workable|Recruitee|Breezy|Personio|Himalayas|Jobicy|Remotive|Remote OK/i;

const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Phrase -> word-bounded, case-insensitive regex (works for "J.D." and "B.Tech" too). */
const phraseRe = (x: string) => new RegExp(`(^|[^a-z0-9])${esc(x.trim())}(?![a-z0-9])`, "i");
const COUNTRY: Record<string, RegExp> = { IN: /india/i, US: /united states|\bu\.?s\.?a?\b|america/i, GB: /united kingdom|\buk\b|britain/i, CA: /canada/i, AU: /australia/i, DE: /germany/i, SG: /singapore/i, AE: /emirates|\buae\b|dubai/i, IE: /ireland/i, NL: /netherlands/i };
const AUTH = /(?:must|need to|needs to|required to|should)\s+(?:be\s+|have\s+)?(?:legally\s+)?(?:authori[sz]ed|eligible|permitted|the right)\s+to\s+work\s+in\s+(?:the\s+)?([a-z .]{2,40})/i;
const NO_SPONSOR = /\b(?:u\.?s\.? citizens? only|green card|w-?2 only|(?:no|without|unable to (?:provide|offer)|not (?:able to )?(?:provide|offer)) (?:visa )?sponsorship|security clearance)\b/i;
const REQ = /requir|must|mandatory|essential|need|qualif|minimum|eligib|should (have|be|hold)|only/i;
const CLOSED = /no longer (accepting|available|open)|position (has been )?(filled|closed)|job (is )?(closed|expired)|this job has expired|posting (is )?closed/i;

/** Generic words never decide a title match ("Product Manager" must not match "Contract Manager"). */
const GENERIC = new Set("manager managers senior sr lead head specialist analyst associate assistant director officer executive principal staff of and the for i ii iii iv global".split(" "));
/** Every non-generic word of one of the user's own titles/synonyms appears in the job title (any order): "Manager of Contract Operations" fits "Contract Operations Manager". */
export function coreTitleHit(title: string, mine: string[]): string | null {
  const t = matchTitle(title).split(" ").map((w) => w.replace(/s$/, ""));
  for (const m of mine) { const w = norm(m).split(" ").filter((x) => x && !GENERIC.has(x)).map((x) => x.replace(/s$/, "")); if (w.length && w.every((x) => t.some((y) => y === x || (x.length > 3 && y.startsWith(x) && !/^contract(or|ing|ual)/.test(y)) || (x === "op" && y.startsWith("operation"))))) return m; }
  return null;
}
export type Verdict = Hit | { drop: string };
/** Hard gates first (each drop says why), then score + reasons. Generic: everything comes from the profile. */
export function judgeJob(j: FoundJob, p: SearchProfile, terms: string[], today = new Date()): Verdict {
  const text = `${j.title} ${j.description}`; const desc = j.description || ""; const loc = `${j.location} ${j.workMode}`;
  const drop = (why: string) => ({ drop: why });
  // Gate: title must be one of the target roles
  const tl = matchTitle(j.title);
  const exact = p.titles.find((t) => tl.includes(norm(t))), syn = p.synonyms.find((t) => tl.includes(norm(t)));
  const core = !exact && !syn && coreTitleHit(j.title, [...p.titles, ...p.synonyms]);
  if (!exact && !syn && !core) return drop("Title is not one of your target roles");
  // Gate: exclusions + learned rules (negative phrases, ambiguous-term context checks)
  const ex = p.exclusions.find((x) => phraseRe(x).test(text)); if (ex) return drop(`Mentions "${ex}" (your exclusions)`);
  const flags: string[] = []; const reasons: string[] = []; let s = 0;
  // Workweek: 6-7 day / Sunday schedules. Default is a 4-5 day week; with the high-pay Sunday rule on, such roles stay only if the posted pay reaches sundayMinLpa.
  const badges: string[] = [];
  const longWeek = /\b(?:6|six|7|seven)[- ]days?\s*(?:a|per|\/)\s*week\b|\b(?:6|six|7|seven)[- ]day (?:work ?)?week\b|\b(?:work(?:ing)?|including|incl\.?)\s+(?:on\s+)?sundays\b|\bsundays?\s+(?:are|is)\s+(?:a\s+)?working|\bworking\s+sundays\b|\bsunday\s+working\b/i.test(text);
  const lpaTop = text.match(/(\d{1,2}(?:\.\d+)?)\s*(?:-|to|–)\s*(\d{1,2}(?:\.\d+)?)\s*(?:lpa|lakhs?|l p a)/i);
  const lpaOne = text.match(/(?:₹|inr|rs\.?)\s*(\d{1,2}(?:\.\d+)?)\s*(?:lpa|lakhs?)|(\d{1,2}(?:\.\d+)?)\s*(?:lpa|lakhs?)\b/i);
  const topLpa = lpaTop ? Number(lpaTop[2]) : lpaOne ? Number(lpaOne[1] || lpaOne[2]) : 0;
  const weekRule = (r: { phrase: string; note?: string }) => /\b(6|six|7|seven)[- ]days?\b|sunday/i.test(r.phrase + " " + (r.note || ""));
  if (longWeek) {
    if (!p.sundayHighPay) return drop("6-7 day / Sunday schedule (you prefer a 4-5 day week)");
    if (topLpa && topLpa < p.sundayMinLpa) return drop("6-7 day / Sunday schedule and posted pay below ₹" + p.sundayMinLpa + " LPA");
    if (topLpa) { badges.push("Sundays OK · ₹" + p.sundayMinLpa + " LPA+"); reasons.push("6-7 day / Sunday schedule, but posted pay reaches ₹" + p.sundayMinLpa + " LPA"); }
    else flags.push("6-7 day / Sunday schedule; pay not listed, confirm ₹" + p.sundayMinLpa + " LPA+");
  }
  for (const r of p.rules) {
    if (!phraseRe(r.phrase).test(text)) continue;
    if (weekRule(r)) { if (longWeek) continue; if (r.kind === "drop") return drop(r.note || 'Mentions "' + r.phrase + '"'); }
    if (r.kind === "drop") return drop(r.note || `Mentions "${r.phrase}"`);
    if (r.kind === "needs") { const ctx = (r.context || "").split(",").map((c) => c.trim()).filter(Boolean); if (ctx.length && !ctx.some((c) => new RegExp(esc(c), "i").test(desc))) return drop(r.note || `"${r.phrase}" without ${ctx.join("/")} context`); }
    if (r.kind === "penalty") { s -= 10; flags.push(r.note || `Mentions "${r.phrase}"`); }
  }
  // Gate: employer not named (Jobgether and similar intermediary / hidden-employer listings)
  const co = String(j.company || "").trim();
  if (!co || /^(?:jobgether|confidential|undisclosed|stealth(?: mode)?(?: startup)?|anonymous|company confidential|hiring company|a leading (?:company|organi[sz]ation))$/i.test(co) || /jobgether/i.test(co + " " + j.url)
    || /\bon behalf of (?:a |our |one of our )?(?:partner|client)s?(?: company| companies)?\b|\b(?:client|partner) (?:company )?name (?:is )?(?:not disclosed|withheld|confidential)\b/i.test(text)) return drop("Employer not named (Jobgether / hidden-employer listing)");
  // Abroad relocation: Pakistan is always excluded.
  if (/\bpakistan\b/i.test(j.location + " " + co)) return drop("Located in Pakistan (excluded)");
  // Gate: requires a licence / degree / document you lack (a passport mention is only a reminder: you can apply for one)
  for (const l of p.lacks) {
    if (/passport/i.test(l)) continue;
    const m = phraseRe(l).exec(text); if (!m) continue;
    const at = m.index; const win = text.slice(Math.max(0, at - 120), at + l.length + 40);
    if (phraseRe(l).test(j.title) || REQ.test(win)) return drop(`Requires ${l} (you don't have it)`);
    flags.push(`Mentions ${l}`);
  }
  // Gate: seniority
  const lvl = /\b(early[- ]career|entry[- ]level|new grad)/i.test(desc) ? "entry" : LVL.filter(([re]) => re.test(j.title)).map(([, l]) => l).pop();
  const d = p.seniority && lvl ? RANK[lvl] - RANK[p.seniority] : 0;
  if (d <= -2) return drop(`Below your level (${lvl})`);
  // Gate: location / work authorisation
  const myPlaces = p.countries.map((c) => COUNTRY[c]).filter(Boolean);
  const placeOk = (t0: string): boolean => { const inside = /anywhere in ([a-z ,]+)/i.exec(t0); const t = inside ? inside[1] : t0; return !p.countries.length || myPlaces.some((re) => re.test(t)) || (!inside && /anywhere|worldwide|global/i.test(t)) || (p.countries.includes("IN") && IN_PLACE.test(t)); };
  const auth = AUTH.exec(desc);
  const sponsor = (p.needsVisa || !!p.relocateAbroad) && /visa sponsor|sponsorship (is )?(available|provided|offered)|we (will )?sponsor|relocation (support|assistance|package)/i.test(desc) && !NO_SPONSOR.test(desc);
  if (auth && !placeOk(auth[1]) && !sponsor) return drop(`Needs work authorisation in ${auth[1].trim().split(/\s+/).slice(0, 3).join(" ")}`);
  const remote = /remote|anywhere|worldwide|telecommute|work from home/i.test(loc) || j.workMode === "remote";
  const local = p.locations.some((c) => new RegExp(`\\b${esc(c)}\\b`, "i").test(loc));
  const restricted = (j.locationRestrictions || []) as string[];
  const placeText = j.location.replace(/remote|telecommute|work from home|hybrid|on-?site|\(|\)|,|-/gi, " ").trim();
  const inOk = restricted.length ? restricted.some((r) => placeOk(r) || /asia|apac/i.test(r)) : !placeText || placeOk(j.location);
  if (NO_SPONSOR.test(desc) && !(placeText && placeOk(placeText) && !/anywhere|worldwide|global/i.test(placeText))) return drop("Says no visa sponsorship / citizens only");
  // "Remote" with no place on a foreign company board is often home-country only: US benefits / time zones / export rules give it away.
  const homeOnly = /anywhere in the (us|u\.s\.|united states)|401\(?k\)?|\bITAR\b|u\.s\. persons?|within the (us|u\.s\.|united states)|(us|u\.s\.)[- ]based (candidates|applicants)|(eastern|central|mountain|pacific) time( zone)? (preferred|required)|must reside in/i;
  const globalWording = /^(?:anywhere|worldwide|globally|global|world|the world)$/i.test(placeText.replace(/\s+/g, " "));
  if (remote && (!placeText || globalWording) && !restricted.length && homeOnly.test(desc) && !(p.countries.length && myPlaces.some((re) => re.test(desc)))) return drop("Remote looks home-country only (US benefits / time zone / export rules)");
  if (remote && p.modes.includes("remote") && inOk) { s += 15; reasons.push(`Remote, open to ${p.countries.join("/") || "you"}`); }
  else if (remote && !inOk) return drop(`Remote only for ${(restricted.length ? restricted.join(", ") : placeText).slice(0, 60)}`);
  else if (local && (p.modes.includes("onsite") || p.modes.includes("hybrid"))) { s += 12; reasons.push(`In your area (${p.locations.find((c) => new RegExp(`\\b${esc(c)}\\b`, "i").test(loc))})`); }
  else if (placeText && placeOk(placeText)) {
    const inIndia = p.countries.includes("IN") && INDIA_CITY.test(placeText);
    if (inIndia ? !(p.relocateIndia ?? p.needsRelocation) : (!p.needsRelocation && !p.modes.includes("onsite"))) return drop(inIndia ? "On-site / hybrid in another Indian city (relocation in India is off)" : "On-site outside your cities");
    s += 5; if (inIndia) badges.push("Relocation · India"); else flags.push("Relocation (outside your cities)");
  }
  else if (!j.location.trim()) flags.push("Location not stated");
  else if (sponsor) {
    if (!(p.relocateAbroad ?? p.needsVisa)) return drop("Abroad (" + placeText.slice(0, 40) + "), relocation abroad is off");
    s += 3; badges.push("Visa / Relocation"); reasons.push("Abroad: visa sponsorship / relocation mentioned");
    if (!remote) flags.push(p.lacks.some((l) => /passport/i.test(l)) ? "Passport needed for the visa / relocation (you don't have one yet)" : "Passport may be needed for the visa / relocation");
  }
  else return drop(`Abroad (${placeText.slice(0, 40)}) without visa sponsorship`);
  const region = remote ? regionOnly(j.location, p.allowEU) : "";
  const regionOkForMe = !!region && p.countries.some((c) => COUNTRY[c]?.test(region));
  if (region && !regionOkForMe) return drop(`Remote restricted by location wording ("${region.slice(0, 40)}")`);
  // Gate + flag: pay floor (drop only when far below, else flag)
  const lpa = text.match(/(\d{1,2}(?:\.\d+)?)\s*(?:-|to|–)\s*(\d{1,2}(?:\.\d+)?)\s*(?:lpa|lakhs?|l p a)/i);
  const usd = text.match(/\$\s?(\d{2,3})[,k](?:\d{3})?\s*(?:-|to|–)\s*\$?\s?(\d{2,3})[,k]/i);
  const payMax = lpa ? Number(lpa[2]) * 1e5 : usd ? Number(usd[2]) * 1000 * (p.currency === "INR" ? 85 : 1) : 0;
  const floor = p.currency === "INR" || !usd ? p.salaryFloor : p.salaryFloor;
  if (payMax && floor) { if (payMax < floor * 0.6) return drop(`Pay ${lpa ? `${lpa[1]}–${lpa[2]} LPA` : `$${usd![1]}k–$${usd![2]}k`} is far below your floor`); if (payMax < floor) { s -= 10; flags.push(`Pay ${lpa ? `${lpa[1]}–${lpa[2]} LPA` : `$${usd![1]}k–$${usd![2]}k`} is below your floor`); } else { s += 5; reasons.push("Posted pay meets your floor"); } }
  // Score
  if (exact) { s += 40; reasons.unshift(`Title matches "${exact}"`); } else if (syn) { s += 32; reasons.unshift(`Title matches synonym "${syn}"`); } else { s += 28; reasons.unshift(`Title has the key words of "${core}"`); }
  const skills = p.skills.filter((k) => phraseRe(k).test(text));
  if (skills.length) { s += Math.min(20, skills.length * 4); reasons.push(`Skills: ${skills.slice(0, 5).join(", ")}`); }
  if (p.seniority && lvl) { if (d === 0) { s += 15; reasons.push(`Level fits (${lvl})`); } else if (Math.abs(d) === 1) s += 8; else { s -= 10; flags.push("Above your level"); } }
  const yrs = Number((text.match(/(\d{1,2})\s*\+?\s*(?:-\s*\d+\s*)?years/i) || [])[1]);
  if (yrs && p.years && yrs > p.years + 3) { s -= 8; flags.push(`Asks ${yrs}+ years`); }
  if (p.shift === "us" && /\b(us|est|pst|cst|eastern|pacific|night) ?(shift|time|hours|timezone)|overlap with (the )?us|us (clients|hours)/i.test(text)) { s += 5; reasons.push("US-shift / US hours"); }
  const age = j.postedAt ? (today.getTime() - Date.parse(j.postedAt)) / 864e5 : NaN;
  if (age <= 14) { s += 5; reasons.push(`Posted ${j.postedAt}`); } else if (p.maxAgeDays > 0 && age > p.maxAgeDays) return drop(`Older than ${p.maxAgeDays} days (${j.postedAt})`); else if (age > 45) { s -= 5; flags.push("Older than 45 days"); }
  const lesserKnown = STARTUP_SRC.test(j.source) || (j as any).discovered;
  if (p.preferStartups && lesserKnown) { s += 3; reasons.push("Lesser-known / startup board"); }
  return { ...j, score: Math.max(0, Math.min(100, s)), reasons, flags, badges, lesserKnown };
}
/** Back-compat: the hit, or null when hidden. */
export function scoreJob(j: FoundJob, p: SearchProfile, terms: string[], today = new Date()): Hit | null { const v = judgeJob(j, p, terms, today); return "drop" in v ? null : v; }

/** Gate: the posting is still live (re-fetch; drop 404/410 or "no longer accepting"). Unreachable pages are kept with a flag. */
export async function checkLive(url: string, ms = 6000): Promise<"live" | "closed" | "unknown"> {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try { const r = await fetch(url, { signal: ctl.signal, redirect: "follow", headers: { "user-agent": UA["user-agent"], accept: "text/html" } });
    if (r.status === 404 || r.status === 410) return "closed"; if (!r.ok) return "unknown";
    return CLOSED.test((await r.text()).slice(0, 200000)) ? "closed" : "live"; }
  catch { return "unknown"; } finally { clearTimeout(t); }
}

export interface Dropped { title: string; company: string; url: string; source: string; reason: string }
let stepsPack = "";
export interface FinderOut { needsCheck?: Hit[]; packNotes?: string[]; dropped: Dropped[]; jobs: Hit[]; terms: string[]; sources: Record<string, number>; boards: string[]; steps: string[]; warnings: string[] }

export async function findJobs(raw: any): Promise<FinderOut> {
  stepsPack = "";
  const cache0 = { ...cacheStats };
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
    // Greenhouse lists omit descriptions unless asked; the gates need them (location / work-authorisation lines).
    const h = b.src === "Greenhouse" && b.h?.apiUrl && !/content=true/.test(b.h.apiUrl) ? { ...b.h, apiUrl: `${b.h.apiUrl}?content=true` } : b.h;
    const list: any[] = await dailyCached(`disc:${b.src}:${h?.apiUrl || h?.apiBase || h?.slug || b.company}`, async () => (await b.a.fetchJobs(h, ctx).catch(() => [])) as any[]);
    return list.filter((x) => termHit(x.title || "", terms)).slice(0, 15).map((x) => mk({ id: `b:${x.detail_url || x.apply_url}`, title: x.title, company: b.company, url: x.apply_url || x.detail_url,
      source: `${b.src} board`, location: x.location || (x.remote ? "Remote" : ""), workMode: x.remote ? "remote" : "", postedAt: String(x.posted_date || "").slice(0, 10), description: strip(x.raw?.content || x.raw?.descriptionPlain || "").slice(0, 8000), discovered: true } as any));
  }))).flat();
  const packNotes: string[] = [];
  if (p.packs.length) {
    const pr = await readPacks(p.packs, (t) => termHit(t, terms) || !!coreTitleHit(t, [...p.titles, ...p.synonyms]));
    packNotes.push(...pr.notes);
    for (const j of pr.jobs) boardJobs.push(j);
    stepsPack = `Source packs (${p.packs.map((x) => PACK_LABELS[x]).join(", ")}): read ${pr.jobs.length} postings from the pack boards (${cacheStats.hits - cache0.hits} board reads reused from today's cache, ${cacheStats.misses - cache0.misses} fetched live).`;
  }
  const seen = new Set<string>(); const hits: Hit[] = []; const dropped: Dropped[] = [];
  const dropIt = (j: FoundJob, reason: string) => dropped.push({ title: j.title, company: j.company, url: j.url, source: j.source, reason });
  for (const j of [...boardJobs, ...pool]) {
    const k = `${norm(j.title)}|${norm(j.company)}`; if (!j.url || seen.has(k)) continue; seen.add(k);
    const pack = (j as any).pack as string | undefined;
    const red = p.packs.includes("aitrain") ? aiRedFlag(j) : "";
    const v: Verdict = red ? { drop: `AI-training red flag: ${red}` } : judgeJob(j, p, terms);
    if ("drop" in v) { if (v.drop !== "Title is not one of your target roles") dropIt(j, v.drop); continue; }
    const vf = verify(j);
    if (pack === "ukboards" || /united kingdom|\buk\b|london/i.test(j.location)) { vf.sponsorship = vf.sponsorship === "Not stated" ? "Not verified: check the UK Register of Licensed Sponsors (gov.uk)" : vf.sponsorship + " (UK: confirm on the Register of Licensed Sponsors)"; vf.missing.push("UK sponsorship (register not checked by the app)"); }
    v.verify = vf; v.needsCheck = vf.missing; if (pack) v.pack = PACK_LABELS[pack as keyof typeof PACK_LABELS];
    hits.push(v);
  }
  hits.sort((a, b) => b.score - a.score);
  // Live check on the top aggregator results (company-board results were just read live).
  const live = await Promise.all(hits.slice(0, 25).map((h) => (h as any).discovered ? "live" : checkLive(h.url)));
  live.forEach((st, i) => { if (st === "unknown") hits[i].flags.push("Could not re-check that the posting is live"); });
  for (let i = live.length - 1; i >= 0; i--) if (live[i] === "closed") { dropIt(hits[i], "Posting is closed or removed"); hits.splice(i, 1); }
  const sources: Record<string, number> = {}; for (const h of hits) sources[h.source] = (sources[h.source] || 0) + 1;
  const needsCheck = hits.filter((h) => h.needsCheck?.length);
  return { needsCheck: needsCheck.slice(0, 40), packNotes: packNotes.slice(0, 30), dropped: dropped.slice(0, 150), jobs: hits.filter((h) => !h.needsCheck?.length).slice(0, 80), terms, sources, boards: boards.map((b) => `${b.src}: ${b.company}`), warnings: warnings.slice(0, 8), steps: [
    `Expanded ${p.titles.length} titles + ${p.synonyms.length} synonyms into ${terms.length} search terms.`,
    `Searched ${remoteOk ? "Workable, Himalayas, Jobicy, Remotive, " : ""}FreeHire, Remote OK and the company-career-site snapshot (Workday, Greenhouse, Lever, Ashby, SmartRecruiters…): ${pool.length} postings.`,
    `Discovered ${boards.length} company job boards from those results and read them live: ${boardJobs.length} matching roles.`,
    ...(stepsPack ? [stepsPack] : []),
    `Kept ${hits.length}; hid ${dropped.length} relevant-looking jobs that failed a gate (location / work authorisation, licence or degree, level, pay, learned rules, closed posting). Ranked by title, skills, level, location, shift, pay and freshness.`] };
}
