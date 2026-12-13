/** Per-user Search Profile: what this person is looking for. Drives the generic job finder (server/finder.ts). Akash Sync Agent. */
export type WorkModeP = 'remote' | 'hybrid' | 'onsite';
export type Shift = 'any' | 'us' | 'uk' | 'night' | 'day';
export interface SearchProfile {
  titles: string[]; synonyms: string[]; skills: string[];
  seniority: '' | 'entry' | 'mid' | 'senior' | 'manager' | 'director';
  years: number; modes: WorkModeP[]; locations: string[]; countries: string[];
  shift: Shift; salaryFloor: number; currency: 'INR' | 'USD' | 'GBP' | 'EUR';
  needsVisa: boolean; needsRelocation: boolean; exclusions: string[]; preferStartups: boolean;
}
export const SEARCH_PROFILE_KEY = 'jaos_search_profile_v1';
export const EMPTY_SEARCH_PROFILE: SearchProfile = { titles: [], synonyms: [], skills: [], seniority: '', years: 0, modes: ['remote', 'hybrid', 'onsite'], locations: [], countries: ['IN'], shift: 'any', salaryFloor: 0, currency: 'INR', needsVisa: false, needsRelocation: false, exclusions: [], preferStartups: true };

/** Akash's own profile (legal/contract ops, ~9 yrs, remote India + US shift first, Delhi NCR, abroad only with visa+relocation, floor ₹20 LPA). */
export const AKASH_SEARCH_PROFILE: SearchProfile = {
  titles: ['Contract Manager', 'Legal Operations Manager', 'Contract Operations Manager', 'CLM Manager', 'Deal Desk Manager', 'Privacy Operations Manager'],
  synonyms: ['Contracts Manager', 'Assistant Manager Legal', 'Commercial Contracts Manager', 'Contract Specialist', 'Legal Ops', 'Contract Lifecycle Management', 'Deal Desk Analyst', 'Data Protection Manager', 'Privacy Program Manager', 'Legal Manager'],
  skills: ['CLM', 'Icertis', 'contract drafting', 'redlining', 'NDA', 'MSA', 'SOW', 'DPA', 'GDPR', 'DPDP', 'deal desk', 'legal operations', 'contract management', 'privacy', 'process improvement', 'team lead', 'stakeholder', 'US clients'],
  seniority: 'manager', years: 9, modes: ['remote', 'hybrid', 'onsite'], locations: ['Delhi', 'New Delhi', 'Gurugram', 'Gurgaon', 'Noida'], countries: ['IN'],
  shift: 'us', salaryFloor: 2000000, currency: 'INR', needsVisa: true, needsRelocation: true,
  exclusions: ['court practice', 'litigation associate', 'certificate of practice', 'COP', 'B.Tech', 'engineering degree', 'six days', '6 days a week', 'intern', 'internship'],
  preferStartups: true,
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
  };
}
