// Resume-first matching for Government Jobs (t488u): map private-sector / academic resume words to government cadres and rank postings
// deterministically by eligibility, skill overlap and age-limit fit, with a plain reason for every match. Browser only. Akash Sync Agent.
export interface ResumeFacts { degrees: string[]; cadres: string[]; words: string[]; years?: number; state?: string; age?: number }
interface Posting { title: string; org: string; eligibility: string; state: string; maxAge?: number; minAge?: number; eduTags?: string[] }
/** [resume signal, degree label shown to the user, government cadres it maps to, words that find those cadres in a posting]. */
export const CADRE_MAP: { re: RegExp; label: string; edu: string; cadres: string[]; find: RegExp }[] = [
  { re: /\b(ll\.?\s?b|ll\.?\s?m|advocate|litigation|legal|compliance|contract(s)? (management|operations)|clm|counsel|law)\b/i, label: 'LL.B', edu: 'LAW', cadres: ['Law Officer', 'Legal Consultant', 'Assistant Public Prosecutor', 'Legal Assistant', 'Judicial / court staff'], find: /\b(law|legal|prosecutor|judicial|court|counsel|advocate|ll\.?b)\b/i },
  { re: /\b(software|developer|programmer|it\b|information technology|computer science|b\.?\s?tech|mca|bca|data (analyst|engineer)|cloud|devops)\b/i, label: 'IT / software', edu: 'ENGINEERING', cadres: ['NIC Scientist-B', 'NIELIT', 'PSU IT Officer', 'Bank IT Specialist Officer'], find: /\b(scientist|nic|nielit|it officer|programmer|software|computer|system analyst|data|information technology|technical assistant)\b/i },
  { re: /\b(chartered accountant|\bca\b|cma|icwa|accountant|finance|audit|taxation)\b/i, label: 'Finance / CA', edu: 'GRADUATE', cadres: ['Accounts Officer', 'Finance Manager (PSU)', 'Audit Officer'], find: /\b(account|finance|audit|treasury|tax)\w*\b/i },
  { re: /\b(mbbs|nurs\w+|pharm\w*|medical|doctor|physician)\b/i, label: 'Medical', edu: 'MEDICAL', cadres: ['Medical Officer', 'Staff Nurse', 'Pharmacist'], find: /\b(medical|nurse|nursing|pharmac\w+|doctor|health)\b/i },
  { re: /\b(b\.?\s?ed|teacher|lecturer|professor|faculty)\b/i, label: 'Teaching', edu: 'GRADUATE', cadres: ['TGT / PGT', 'Assistant Professor', 'Lecturer'], find: /\b(teacher|tgt|pgt|lecturer|professor|faculty)\b/i },
  { re: /\b(hr|human resources|recruit\w+|talent acquisition)\b/i, label: 'HR', edu: 'GRADUATE', cadres: ['HR Officer (PSU)', 'Personnel Officer'], find: /\b(hr|human resource|personnel|administrative officer)\b/i },
];
const STOP = new Set('and or the of in for with to a an at on as by from my me i we our years year experience work team senior junior lead manager executive officer assistant'.split(' '));
export function resumeFacts(text: string, extra: { years?: number; state?: string; age?: number } = {}): ResumeFacts {
  const t = String(text || '').slice(0, 20000); const hit = CADRE_MAP.filter((c) => c.re.test(t));
  const yrs = [...t.matchAll(/(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?)\b/gi)].map((m) => Number(m[1])).filter((n) => n > 0 && n <= 45);
  const words = [...new Set(t.toLowerCase().split(/[^a-z+#.]+/).filter((w) => w.length > 3 && !STOP.has(w)))].slice(0, 400);
  return { degrees: hit.map((c) => c.label), cadres: hit.flatMap((c) => c.cadres), words, years: extra.years ?? (yrs.length ? Math.round(Math.max(...yrs)) : undefined), state: extra.state, age: extra.age };
}
export interface ResumeMatch { score: number; eligible: boolean; reasons: string[]; why: string }
/** Deterministic: cadre/degree fit 50, skill overlap up to 30, age fit 15 (or 0 and "Age: check notice"), home state 5. */
export function matchResume(p: Posting, f: ResumeFacts): ResumeMatch {
  const hay = (p.title + ' ' + p.org + ' ' + p.eligibility); const reasons: string[] = []; let score = 0;
  const fits = CADRE_MAP.filter((c) => f.degrees.includes(c.label) && (c.find.test(hay) || (p.eduTags || []).includes(c.edu) && c.edu !== 'GRADUATE'));
  if (fits.length) { score += 50; reasons.push(fits.map((c) => c.label).join(' + ') + (f.years != null ? ' + ' + f.years + ' yrs exp' : '')); }
  const hw = new Set(hay.toLowerCase().split(/[^a-z+#.]+/).filter((w) => w.length > 3 && !STOP.has(w))); const ov = f.words.filter((w) => hw.has(w)).slice(0, 4);
  if (ov.length) { score += Math.min(30, ov.length * 10); reasons.push('skills: ' + ov.join(', ')); }
  let ageOk: boolean | undefined;
  if (f.age != null && (p.maxAge || p.minAge)) { ageOk = f.age <= (p.maxAge ?? 99) && f.age >= (p.minAge ?? 0); if (ageOk) score += 15; }
  if (f.state && p.state && (p.state === f.state || p.state === 'All India')) { score += 5; reasons.push(p.state); }
  const age = ageOk === true ? 'Age eligible' : ageOk === false ? 'Over/under age limit' : 'Age: check notice';
  const eligible = fits.length > 0 && ageOk !== false;
  return { score: ageOk === false ? Math.min(score, 10) : score, eligible, reasons, why: (reasons.length ? 'Matches: ' + reasons.join(' · ') : 'No resume match') + ' · ' + age };
}
export function ageOn(dob: string, today = new Date().toISOString().slice(0, 10)): number | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob || '')) return undefined; const [y, m, d] = dob.split('-').map(Number), [ty, tm, td] = today.split('-').map(Number);
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
}
