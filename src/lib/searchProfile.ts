/** Per-user Search Profile: what this person is looking for. Drives the generic job finder (server/finder.ts). Akash Sync Agent. */
export type WorkModeP = 'remote' | 'hybrid' | 'onsite';
export type Shift = 'any' | 'us' | 'uk' | 'night' | 'day';
export interface SearchProfile {
  titles: string[]; synonyms: string[]; skills: string[];
  seniority: '' | 'entry' | 'mid' | 'senior' | 'manager' | 'director';
  years: number; modes: WorkModeP[]; locations: string[]; countries: string[];
  shift: Shift; salaryFloor: number; currency: 'INR' | 'USD' | 'GBP' | 'EUR';
  needsVisa: boolean; needsRelocation: boolean; exclusions: string[]; preferStartups: boolean;
  /** Licences / degrees / documents this person does NOT have. A job that REQUIRES one is hidden. */
  lacks: string[];
  /** Learned rules: add new ones from the panel, no code change needed. */
  rules: LearnedRule[];
  /** Optional source packs (reel brief): wfa, highpay, ukboards, aitrain. Empty = normal search only. */
  packs: SourcePack[];
  /** Location wording rule: allow "EU only" remote roles (default false). */
  allowEU: boolean;
  /** Hide postings older than this many days (default 60; 0 = no age limit). */
  maxAgeDays: number;
  /** Relocate to any other city in India for on-site / hybrid roles (undefined = follow needsRelocation). */
  relocateIndia?: boolean;
  /** Abroad roles that explicitly offer visa sponsorship / relocation support (undefined = follow needsVisa). Pakistan is always excluded. */
  relocateAbroad?: boolean;
  /** Open to 6-7 day / Sunday schedules when the posted pay reaches sundayMinLpa (default false: 4-5 day weeks only). */
  sundayHighPay: boolean;
  /** Pay (LPA) from which Sunday / 6-7 day schedules are acceptable. */
  sundayMinLpa: number;
}
export type SourcePack = 'wfa' | 'highpay' | 'ukboards' | 'aitrain' | 'atsboards';
export const SOURCE_PACKS: { id: SourcePack; label: string; hint: string }[] = [
  { id: 'wfa', label: 'Work-from-anywhere companies', hint: 'Supabase, Oyster, Buffer, Zapier, Canonical, Chess.com, Deel' },
  { id: 'highpay', label: 'Remote high-pay companies', hint: 'Wikimedia, Algolia, Elastic, Mural, Kalepa' },
  { id: 'ukboards', label: 'UK startup boards (sponsor check)', hint: 'YC public legal list; Wellfound, Welcome to the Jungle, WorkInStartups by hand' },
  { id: 'aitrain', label: 'AI training platforms (red-flag filter)', hint: 'Appen, Scale AI, Invisible, Mercor boards; hides fee / DM-only listings' },
  { id: 'atsboards', label: 'SmartRecruiters & Workable company boards', hint: 'Turner & Townsend, Freshworks, PhonePe, NielsenIQ, PriceLabs, Innovaccer and more; cached for the day' },
];
/** drop: hide a job that mentions `phrase`. needs: if `phrase` appears, the description must also mention one of `context`
 *  (comma separated) or the job is hidden (ambiguous terms like CLM). penalty: lower the score and flag it. */
export interface LearnedRule { kind: 'drop' | 'needs' | 'penalty'; phrase: string; context?: string; note?: string }
export const SEARCH_PROFILE_KEY = 'jaos_search_profile_v1';
export const EMPTY_SEARCH_PROFILE: SearchProfile = { titles: [], synonyms: [], skills: [], seniority: '', years: 0, modes: ['remote', 'hybrid', 'onsite'], locations: [], countries: ['IN'], shift: 'any', salaryFloor: 0, currency: 'INR', needsVisa: false, needsRelocation: false, exclusions: [], preferStartups: true, lacks: [], rules: [], packs: [], allowEU: false, maxAgeDays: 60, relocateIndia: false, relocateAbroad: false, sundayHighPay: false, sundayMinLpa: 45 };

/** Akash's own profile (legal/contract ops, ~9 yrs, remote India + US shift first, Delhi NCR, abroad only with visa+relocation, floor ₹20 LPA). */
export const AKASH_SEARCH_PROFILE: SearchProfile = {
  titles: ['Contract Manager', 'Legal Operations Manager', 'Contract Operations Manager', 'CLM Manager', 'Deal Desk Manager', 'Privacy Operations Manager'],
  synonyms: ['Contracts Manager', 'Assistant Manager Legal', 'Commercial Contracts Manager', 'Contract Specialist', 'Legal Ops', 'Contract Lifecycle Management', 'Deal Desk Analyst', 'Data Protection Manager', 'Privacy Program Manager', 'Legal Manager'],
  skills: ['CLM', 'Icertis', 'contract drafting', 'redlining', 'NDA', 'MSA', 'SOW', 'DPA', 'GDPR', 'DPDP', 'deal desk', 'legal operations', 'contract management', 'privacy', 'process improvement', 'team lead', 'stakeholder', 'US clients'],
  seniority: 'manager', years: 9, modes: ['remote', 'hybrid', 'onsite'], locations: ['Delhi', 'New Delhi', 'Gurugram', 'Gurgaon', 'Noida'], countries: ['IN'],
  shift: 'us', salaryFloor: 2000000, currency: 'INR', needsVisa: true, needsRelocation: true,
  exclusions: ['court practice', 'intern', 'internship'],
  preferStartups: true,
  lacks: ['certificate of practice', 'practising certificate', 'COP', 'licensed attorney', 'admitted to the bar', 'bar admission', 'J.D.', 'JD', 'active bar', 'bar membership', 'B.Tech', 'engineering degree', 'chartered accountant', 'CPA', 'company secretary', 'valid passport'],
  packs: ['atsboards'], allowEU: false, maxAgeDays: 60, relocateIndia: true, relocateAbroad: true, sundayHighPay: true, sundayMinLpa: 45,
  rules: [
    { kind: 'needs', phrase: 'CLM', context: 'contract, agreement, redline, legal, negotiat, clause', note: 'CLM here is not contract lifecycle management' },
    { kind: 'drop', phrase: 'customer lifecycle', note: 'Customer lifecycle marketing, not contracts' },
    { kind: 'drop', phrase: 'lifecycle marketing', note: 'Marketing role, not contracts' },
    { kind: 'drop', phrase: 'six days', note: 'More than 5 working days a week' },
    { kind: 'drop', phrase: '6 days a week', note: 'More than 5 working days a week' },
    { kind: 'drop', phrase: 'court appearances', note: 'Court practice needs a Certificate of Practice' },
    { kind: 'penalty', phrase: 'quota', note: 'Sales quota role' },
    { kind: 'drop', phrase: 'contract development', note: 'Pharma contract development / manufacturing, not legal contracts' },
    { kind: 'drop', phrase: 'contract manufacturing', note: 'Pharma contract development / manufacturing, not legal contracts' },
    { kind: 'drop', phrase: 'site contracts', note: 'Clinical-trial site budgets, not legal contracts' },
    { kind: 'drop', phrase: 'source to contract', note: 'Procurement sourcing role' },
    { kind: 'drop', phrase: 'credentialing', note: 'Healthcare payer credentialing' },
    { kind: 'drop', phrase: 'subcontracts', note: 'Defence / construction subcontracts' },
    { kind: 'drop', phrase: 'AI trainer', note: 'AI-training gig, not a job' },
    { kind: 'drop', phrase: 'AI training', note: 'AI-training gig, not a job' },
    { kind: 'drop', phrase: 'translator', note: 'Translation gig' },
    { kind: 'penalty', phrase: 'part-time', note: 'Part-time / freelance' },
    { kind: 'drop', phrase: 'court representation', note: 'Court practice needs a Certificate of Practice' },
    { kind: 'drop', phrase: 'plaints', note: 'Court practice needs a Certificate of Practice' },
    { kind: 'penalty', phrase: 'on behalf of a partner company', note: 'Employer not named (intermediary listing)' },
  ],
};
export const isAkash = (email?: string | null) => /^(sharmatakash2|adv\.akash2356)@gmail\.com$/i.test(email || '');
export const defaultSearchProfile = (email?: string | null): SearchProfile => (isAkash(email) ? AKASH_SEARCH_PROFILE : EMPTY_SEARCH_PROFILE);

const list = (v: unknown, n = 20, len = 80) => (Array.isArray(v) ? v : []).map((x) => String(x ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, len)).filter(Boolean).slice(0, n);
/** Validates anything (an import file or a request body) into a safe SearchProfile. */
export function cleanSearchProfile(raw: any): SearchProfile {
  const r = raw && typeof raw === 'object' ? raw : {};
  const pick = <T extends string>(v: unknown, ok: readonly T[], d: T): T => (ok.includes(v as T) ? (v as T) : d);
  const modes = list(r.modes, 3).filter((m): m is WorkModeP => ['remote', 'hybrid', 'onsite'].includes(m));
  return {
    titles: list(r.titles, 10), synonyms: list(r.synonyms, 20), skills: list(r.skills, 30, 40),
    seniority: pick(r.seniority, ['', 'entry', 'mid', 'senior', 'manager', 'director'] as const, ''),
    years: Math.max(0, Math.min(50, Number(r.years) || 0)), modes: modes.length ? modes : ['remote'],
    locations: list(r.locations, 10, 40), countries: list(r.countries, 6, 2).map((c) => c.toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c)),
    shift: pick(r.shift, ['any', 'us', 'uk', 'night', 'day'] as const, 'any'),
    salaryFloor: Math.max(0, Number(r.salaryFloor) || 0), currency: pick(r.currency, ['INR', 'USD', 'GBP', 'EUR'] as const, 'INR'),
    needsVisa: r.needsVisa === true, needsRelocation: r.needsRelocation === true, exclusions: list(r.exclusions, 25, 60), preferStartups: r.preferStartups !== false,
    lacks: list(r.lacks, 25, 60),
    packs: [...new Set(list(r.packs, 5, 12))].filter((x): x is SourcePack => ['wfa', 'highpay', 'ukboards', 'aitrain', 'atsboards'].includes(x)),
    allowEU: r.allowEU === true,
    relocateIndia: typeof r.relocateIndia === 'boolean' ? r.relocateIndia : r.needsRelocation === true,
    relocateAbroad: typeof r.relocateAbroad === 'boolean' ? r.relocateAbroad : r.needsVisa === true,
    sundayHighPay: r.sundayHighPay === true,
    sundayMinLpa: Number(r.sundayMinLpa) > 0 ? Math.min(500, Number(r.sundayMinLpa)) : 45,
    maxAgeDays: r.maxAgeDays === undefined || r.maxAgeDays === null || r.maxAgeDays === '' || !Number.isFinite(Number(r.maxAgeDays)) ? 60 : Math.max(0, Math.min(365, Math.round(Number(r.maxAgeDays)))),
    rules: (Array.isArray(r.rules) ? r.rules : []).slice(0, 40).map((x: any) => ({ kind: pick(x?.kind, ['drop', 'needs', 'penalty'] as const, 'drop'), phrase: String(x?.phrase ?? '').trim().slice(0, 60), context: String(x?.context ?? '').trim().slice(0, 200), note: String(x?.note ?? '').trim().slice(0, 120) })).filter((x: LearnedRule) => x.phrase),
  };
}

/** Already-applied list (imported CSV or saved jobs) -> keys for de-duplication. */
export const APPLIED_KEY = 'jaos_applied_v1';
export interface Applied { company: string; title: string; url?: string }
const n = (s: string) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const appliedKey = (a: Applied) => `${n(a.company).split(' ')[0]}|${n(String(a.title).replace(/^\s*(?:req\s*)?[\d.]+\s*[-–.:]?\s*/i, '')).replace(/\b(senior|sr|junior|jr|lead|i{1,3})\b/g, '').replace(/\s+/g, ' ').trim()}`;
/** CSV with a header row containing company and title (url optional), e.g. an application log. */
export function parseAppliedCsv(text: string): Applied[] {
  const rows = text.split(/\r?\n/).filter((l) => l.trim()).map((l) => { const out: string[] = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map((x) => x.trim()); });
  const h = (rows.shift() || []).map((x) => x.toLowerCase()); const ci = h.indexOf('company'), ti = h.indexOf('title'), ui = h.indexOf('url');
  if (ci < 0 || ti < 0) throw new Error('The CSV needs "company" and "title" columns.');
  return rows.map((r) => ({ company: r[ci] || '', title: r[ti] || '', url: ui >= 0 ? r[ui] : undefined })).filter((a) => a.company && a.title).slice(0, 2000);
}
export function isApplied(j: { company: string; title: string; url?: string }, applied: Applied[]): boolean {
  const k = appliedKey(j); return applied.some((a) => appliedKey(a) === k || (!!a.url && !!j.url && a.url.replace(/\/+$/, '') === j.url.replace(/\/+$/, '')));
}
