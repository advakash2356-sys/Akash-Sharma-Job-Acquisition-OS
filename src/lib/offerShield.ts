import { normalizeConfusables } from './verdictGuard';
/** Offer Shield: finds clauses worth a second look in an offer letter. Rules only, in the browser. Information, not legal advice. Akash Sync Agent. */
export const STATUTORY_LAST_VERIFIED = '25 Dec 2026';
export type Risk = 'red' | 'amber' | 'info';
export const getHighRiskClauses = (clauses: Clause[]): Clause[] => clauses.filter((c) => c.risk === 'red' || c.risk === 'amber');
export interface Clause { kind: string; risk: Risk; sentence: string; why: string; detail?: string; statuteLabel?: string; statuteUrl?: string }
const DUR = /(\d{1,3}|one|two|three|four|six|twelve|eighteen|twenty[- ]four)\s*(?:\(\d+\)\s*)?(days?|weeks?|months?|years?)/i;
const AMT = /(?:₹|rs\.?|inr)\s?\d[\d,]*(?:\.\d+)?(?:\s*(?:lakhs?|lacs?|crores?|l|cr))?|\d[\d,]*\s*(?:lakhs?|lacs?)/i;
const W: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, six: 6, twelve: 12, eighteen: 18, 'twenty four': 24, 'twenty-four': 24 };
export function toDays(m: RegExpMatchArray | null): number | null {
  if (!m) return null; const n = W[m[1].toLowerCase()] ?? Number(m[1]); const u = m[2].toLowerCase();
  return u.startsWith('day') ? n : u.startsWith('week') ? n * 7 : u.startsWith('month') ? n * 30 : n * 365;
}
const RULES: { kind: string; re: RegExp; why: string; risk: (s: string) => Risk; statuteLabel?: string; statuteUrl?: string }[] = [
  { kind: 'Service bond', re: /\b(service (bond|agreement)|bond(?!\s+period)|minimum (service|tenure)|lock[- ]in)\b/i, why: 'You may have to pay money if you leave before a set time. Under Indian Contract Act, 1872 §74, only reasonable compensation for actual loss (such as documented training spend) is generally recoverable, not an arbitrary penalty (Last verified: 25 Dec 2026). Ask for the amount, how it reduces over time, and what it covers.', risk: (s) => (AMT.test(s) || /penalt/i.test(s) ? 'red' : 'amber') },
  { kind: 'Pay to join / deposit', re: /\b((refundable |security |caution )deposit|deposit (of|amount)|pay(ment)? (to|before) (join|joining)|joining (fee|charges?)|registration (fee|charges?)|kit (fee|charges?)|laptop (deposit|charges?))\b/i, why: 'Asking a new hire to pay a deposit or fee to join is a serious warning sign. Genuine employers do not charge candidates. Do not pay; ask for this in writing.', risk: () => 'red' },
  { kind: 'Non-compete', re: /\b(non[- ]?compete|shall not (join|work for|engage)|competitor|competing business)\b/i, why: 'Limits where you can work after leaving. In India, section 27 of the Indian Contract Act, 1872 (§27) generally makes restraints on trade after employment void (Last verified: 25 Dec 2026), but read it carefully and ask HR to narrow or remove it.', statuteLabel: 'View Section 27 on India Code ↗', statuteUrl: 'https://indiacode.gov.in/items/bed694e8-33e7-4d81-94f8-fb894b85f111', risk: () => 'amber' },
  { kind: 'Non-solicit', re: /\bnon[- ]?solicit/i, why: 'Stops you approaching the company\'s clients or staff for a period. Check how long and how wide.', risk: () => 'info' },
  { kind: 'Notice period', re: /\b(notice period|(\d+|one|two|three|six)\s*(days?|months?)['’]?\s*(written )?notice|notice of (\d+|one|two|three))/i, why: 'Long notice periods make it harder to join your next job. 30 to 60 days is common; 90 days is long.', risk: (s) => { const d = toDays(s.match(DUR)); return d != null && d >= 90 ? 'red' : d != null && d > 60 ? 'amber' : 'info'; } },
  { kind: 'Clawback / repayment', re: /\b(claw ?back|repay|refund (the|any)|recover(y|ed)? (of|from)|reimburse the company|joining bonus|relocation (assistance|bonus|allowance)|sign[- ]on bonus)\b/i, why: 'Money you may have to return if you leave early. Ask for the exact amount and time period in writing.', risk: (s) => (/repay|claw|recover|refund|reimburse/i.test(s) ? 'amber' : 'info') },
  { kind: 'Training cost recovery', re: /\btraining (cost|fee|expense|charges)/i, why: 'Some employers recover training costs if you leave. Ask what the real cost is and how it is calculated.', risk: () => 'amber' },
  { kind: 'Original documents held', re: /\b(original\s+(?:academic\s+|educational\s+)?(certificates?|documents?|mark ?sheets?|degrees?|testimonials)|retain\s+(?:your|the)\s+(?:original|certificates?|degrees?))\b/i, why: 'Retention of original certificates by an employer is widely considered unfair and may be challengeable. Offer only self-attested copies for verification, never hand over original degrees, mark sheets, or a passport as security, and ask for confirmation in writing.', risk: (s) => (/submit|retain|retention|deposit|keep|hold|surrender|custody|hand\s*over/i.test(s) ? 'red' : 'amber') },
  { kind: 'Liquidated damages', re: /\b(liquidated damages|penalty of|pay (a )?penalty|damages of)\b/i, why: 'A fixed sum payable if you break the terms. Under Indian Contract Act, 1872 §74, courts generally cap recovery at reasonable compensation for proven loss rather than a flat penalty (Last verified: 25 Dec 2026). Ask how the figure was set.', risk: () => 'red' },
  { kind: 'Probation', re: /\bprobation/i, why: 'During probation notice is often shorter and confirmation is not automatic. Check the length and notice.', risk: (s) => { const d = toDays(s.match(DUR)); return d != null && d > 180 ? 'amber' : 'info'; } },
  { kind: 'Garden leave / notice buy-out', re: /\b(garden leave|buy[- ]?out|salary in lieu)\b/i, why: 'Check whether you can pay to leave early and how the amount is worked out.', risk: () => 'info' },
  { kind: 'Broad IP / moonlighting', re: /\b(all (inventions|intellectual property)|whether or not during working hours|outside (of )?working hours|moonlight|dual employment|side (business|project))\b/i, why: 'May cover side projects done in your own time. Ask for personal projects to be carved out.', risk: () => 'amber' },
  { kind: 'Variable pay', re: /\b(variable|performance (bonus|linked)|at the sole discretion)\b/i, why: 'Variable pay is not guaranteed. Count only fixed pay when comparing.', risk: () => 'info' },
];
const sentences = (t: string) => t.replace(/\r/g, '').replace(/([.;!?:])?[ \t]*\n{2,}/g, (_m, p) => (p ? p + ' ' : '. ')).replace(/(?<!\.)\.\s*\.(?!\.)/g, '.').replace(/\s+/g, ' ').split(/(?<=[.;!?])\s+(?=[A-Z0-9(•-])/).map((s) => s.trim()).filter((s) => s.length > 15);
export function scanOffer(text: string): Clause[] {
  const out: Clause[] = [];
  for (const s of sentences(normalizeConfusables(text || ''))) for (const r of RULES) if (r.re.test(s)) {
    if (out.some((c) => c.kind === r.kind && c.sentence === s)) continue;
    const d = s.match(DUR), a = s.match(AMT);
    out.push({ kind: r.kind, risk: r.risk(s), sentence: s.slice(0, 400), why: r.why, detail: [a?.[0], d?.[0]].filter(Boolean).join(' · ') || undefined, ...(r.statuteUrl ? { statuteLabel: r.statuteLabel, statuteUrl: r.statuteUrl } : {}) });
  }
  const order = { red: 0, amber: 1, info: 2 } as const;
  return out.sort((x, y) => order[x.risk] - order[y.risk]);
}
/** Pulls a clearly stated annual CTC in INR. Ranges, ceilings, conflicts, other currencies and bonus/buyout figures return null. */
const CTC_CTX = /(?:\bctc\b|\bc\.t\.c\.|\bcost to (?:the )?company\b|\bpackage\b|\b(?:annual|gross)\s+(?:annual\s+)?(?:gross\s+)?(?:salary|compensation|pay)\b|\bannual ctc\b)/i;
const PREV_CTC = /\b(?:previous|last|earlier|existing|prior)\s+(?:ctc|package|salary|compensation|pay)\b/i;
const CTC_NOISE = /\b(?:retention|joining|sign[- ]?on|performance)?\s*(?:bonus|bond|buy[- ]?outs?|buyouts?|penalty|deposit|damages|claw\s?backs?|liquidated)\b/i;
const NON_INR = /\b(?:usd|eur|gbp|aed|sgd|cad|aud|dollars?|euros?|pounds?)\b|[$€£]/i;
const INR_MARK = /₹|\b(?:inr|rs\.?|rupees?|rupaye|lakhs?|lacs?|lpa|crores?|crs?\b|लाख|करोड़)\b/i;
const RANGE_BEFORE = /(?:\d+(?:\.\d+)?)\s*(?:-|–|—|to)\s*$/i;
const UPTO_BEFORE = /\b(?:up\s*to|upto|as high as)\s*$/i;
const parseNum = (s: string) => Number(s.replace(/,/g, ''));
const abbrevDot = (t: string, j: number) => /(?:\b(?:rs|mr|mrs|ms|dr|no|inr|pvt|ltd|inc|co)|c\.t\.c|ctc)\.$/i.test(t.slice(Math.max(0, j - 8), j + 1));
const clauseSpan = (t: string, i: number) => {
  let a = 0, b = t.length;
  for (const sep of ['. ', '! ', '? ', '\n']) {
    const j = t.lastIndexOf(sep, i);
    if (j >= a && !(sep === '. ' && abbrevDot(t, j))) a = j + sep.length;
  }
  for (const sep of ['. ', '! ', '? ', '\n']) {
    const j = t.indexOf(sep, i);
    if (j >= 0 && j < b && !(sep === '. ' && abbrevDot(t, j))) b = j;
  }
  return { a, b, text: t.slice(a, b) };
};
type CtcHit = { value: number; monthly: boolean; annual: boolean; currency: 'inr' | 'other' | 'unknown' };
function unitOf(after: string): { mul: number; annual: boolean } {
  if (/^\s*(?:lpa\b|lakhs?\s+per\s+annum|lacs?\s+per\s+annum|लाख(?:\s*रुपये)?(?:\s*प्रति\s*वर्ष)?)/i.test(after)) return { mul: 100_000, annual: true };
  if (/^\s*(?:crores?|crs?\b|करोड़)/i.test(after)) return { mul: 10_000_000, annual: /^\s*(?:crores?|crs?\b|करोड़)(?:\s+per\s+annum)?/i.test(after) };
  if (/^\s*(?:lakhs?|lacs?|लाख)/i.test(after)) return { mul: 100_000, annual: false };
  return { mul: 1, annual: false };
}
function ctcHits(t: string): CtcHit[] {
  const out: CtcHit[] = [];
  const re = /\d+(?:,\d{2,3})+|\d+(?:\.\d+)?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    const raw = m[0], start = m.index, end = start + raw.length;
    const { a, b, text: cl } = clauseSpan(t, start);
    const before = t.slice(a, start);
    const after = t.slice(end, b);
    const afterClose = after.slice(0, 22);
    if (RANGE_BEFORE.test(before) || UPTO_BEFORE.test(before)) continue;
    if (CTC_NOISE.test(before) || (CTC_NOISE.test(cl) && !CTC_CTX.test(before))) continue;
    if (PREV_CTC.test(cl) && !/\boffer(?:s|ed|ing)?\s+(?:a |you )?(?:ctc|package)\b/i.test(before) && !/\b(?:new|revised|proposed)\s+ctc\b/i.test(before)) continue;
    if (/\b(?:fixed(?:\s+pay)?|basic(?:\s+pay)?|basic\s+salary|in-?hand)\b/i.test(before) && !CTC_CTX.test(before.slice(Math.max(0, before.length - 28)))) continue;
    const unit = unitOf(after);
    const hasCtx = CTC_CTX.test(before) || /^(?:\s*(?:per\s+annum|p\.a\.?)?\s*)(?:ctc|cost to (?:the )?company|package)\b/i.test(after);
    if (!hasCtx) continue;
    const n = parseNum(raw);
    if (!Number.isFinite(n) || n <= 0) continue;
    const value = Math.round(n * unit.mul);
    if (value < 1000) continue;
    const currency: CtcHit['currency'] = NON_INR.test(before) || NON_INR.test(afterClose) ? 'other' : INR_MARK.test(before) || INR_MARK.test(after) || unit.mul > 1 ? 'inr' : 'unknown';
    const afterTimes = /(?:[x×*]\s*12\s*=\s*(?:₹|rs\.?|inr)?\s*)$/i.test(before);
    const monthly = !afterTimes && (/\b(?:per\s+month|monthly|\/\s*month|p\.?\s*m\.?)\b/i.test(afterClose) || /\s*[x×*]\s*12\b/i.test(afterClose) || /\bmonthly\s+ctc\b.{0,28}$/i.test(before));
    const annual = !monthly && (unit.annual || afterTimes || /\b(?:per\s+annum|per\s+year|p\.?\s*a\.?|annual\s+ctc)\b/i.test(afterClose) || /\bannual\s+ctc\b.{0,28}$/i.test(before));
    out.push({ value, monthly: monthly && !annual, annual, currency });
  }
  return out;
}
export function findCtc(text: string): number | null {
  const t = (text || '').replace(/\s+/g, ' ');
  const hits = ctcHits(t);
  if (!hits.length) return null;
  if (hits.some((h) => h.currency === 'other')) return null;
  const converted = [...new Set(hits.map((h) => (h.monthly ? h.value * 12 : h.value)))];
  return converted.length === 1 ? converted[0] : null;
}
export function findVariablePct(text: string): number | null {
  const t = (text || '').replace(/\s+/g, ' ');
  const pats = [
    /variable(?: pay| component| bonus)?[^%\d.]{0,40}(\d{1,2}(?:\.\d+)?)\s*%/ig,
    /(\d{1,2}(?:\.\d+)?)\s*%\s*(?:of (?:the |your )?(?:ctc|salary) )?(?:as |is )?variable/ig,
  ];
  const vals: number[] = [];
  for (const re of pats) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(t))) {
      const numAt = m.index + m[0].lastIndexOf(m[1]);
      const beforeNum = t.slice(Math.max(0, numAt - 16), numAt);
      if (RANGE_BEFORE.test(beforeNum) || UPTO_BEFORE.test(beforeNum)) continue;
      const n = Number(m[1]);
      if (n > 0 && n <= 60) vals.push(n);
    }
  }
  const uniq = [...new Set(vals)];
  return uniq.length === 1 ? uniq[0] : null;
}
/** Values to pre-fill from a pasted letter. Omits a field when the figure is not clearly stated. */
export function prefillPayFields(text: string): { ctc?: string; variable?: string } {
  const c = findCtc(text), v = findVariablePct(text);
  return { ...(c ? { ctc: String(c) } : {}), ...(v != null ? { variable: String(v) } : {}) };
}
export type PaySide = { text: string; ctc: string; variable: string; ctcEdited?: boolean; variableEdited?: boolean };
/** Merge pre-fill into offer fields. 'type' never changes pay; 'new' (fresh paste/upload) fills or clears; 'append' never overwrites a field the user edited. */
export function mergePayPrefill(prev: PaySide, text: string, kind: 'type' | 'new' | 'append'): PaySide {
  if (kind === 'type') return { ...prev, text };
  const pay = prefillPayFields(text);
  if (kind === 'new') return { text, ctc: pay.ctc ?? '', variable: pay.variable ?? '0', ctcEdited: false, variableEdited: false };
  return {
    text,
    ctc: prev.ctcEdited ? prev.ctc : (pay.ctc ?? prev.ctc),
    variable: prev.variableEdited ? prev.variable : (pay.variable ?? prev.variable),
    ctcEdited: prev.ctcEdited,
    variableEdited: prev.variableEdited,
  };
}
/** Short notice when a whole-document re-paste replaces a hand-edited CTC or variable %. */
export function payRefreshNotice(prev: PaySide, kind: 'type' | 'new' | 'append'): string | undefined {
  if (kind === 'new' && (prev.ctcEdited || prev.variableEdited)) return 'CTC and variable were refreshed from the new letter.';
}
export const DISCLAIMER = 'Automated career-tech tool highlighting common contract patterns and public statutory references for educational awareness only. Not legal advice; no attorney-client relationship.';

/** Variable pay % must be 0 to 100. Returns the clamped number and a message when the typed value was out of range (t488u). */
export function clampPct(v: string): { pct: number; error: string } {
  const n = Number(v); if (v.trim() === '' || !Number.isFinite(n)) return { pct: 0, error: v.trim() ? 'Enter a number from 0 to 100.' : '' };
  if (n > 100) return { pct: 100, error: 'Variable pay can be at most 100% of CTC. Using 100% until you fix it.' };
  if (n < 0) return { pct: 0, error: 'Variable pay cannot be negative. Using 0%.' };
  return { pct: n, error: '' };
}
export interface OfferFacts { ctc?: number; basicPct?: number; basicAmount?: number; employerPf?: number; gratuity?: number; variablePct?: number; joiningBonus?: number; retentionBonus?: number; warnings: string[] }
const money = (s: string) => { const m = s.replace(/,/g, '').match(/(\d+(?:\.\d+)?)\s*(lakhs?|lacs?|lpa|l\b|crores?|cr\b|k\b)?/i); if (!m) return undefined; const n = Number(m[1]), u = (m[2] || '').toLowerCase(); return Math.round(/^(lakh|lac|lpa|l)/.test(u) ? n * 1e5 : /^(crore|cr)/.test(u) ? n * 1e7 : /^k/.test(u) ? n * 1e3 : n); };
const OAMT = '(?:rs\\.?|inr|\u20b9)?\\s*([\\d,]+(?:\\.\\d+)?\\s*(?:lakhs?|lacs?|lpa|crores?|cr|k)?)';
const grab = (t: string, label: string) => { const m = t.match(new RegExp(label + '[^\\d\\n%]{0,40}' + OAMT, 'i')); return m ? money(m[1]) : undefined; }; // nosemgrep: detect-non-literal-regexp -- fixed labels only
/** Deterministic offer-letter parser (no AI, no network): CTC, Basic % or amount, employer PF, gratuity, variable %, joining / retention bonus, plus bonus clawback warnings. */
export function parseOfferText(text: string): OfferFacts {
  const t = text.replace(/\s+/g, ' '); const out: OfferFacts = { warnings: [] };
  const c = findCtc(text); if (c) out.ctc = c;
  const bp = t.match(/basic(?: salary| pay)?[^%\d]{0,30}(\d{1,2}(?:\.\d+)?)\s*%/i); if (bp) out.basicPct = Number(bp[1]); else { const b = grab(t, 'basic(?: salary| pay)?'); if (b) out.basicAmount = b; }
  const pf = grab(t, "employer(?:'s)?\\s*(?:contribution to\\s*)?(?:pf|provident fund)"); if (pf) out.employerPf = pf;
  const g = grab(t, 'gratuity'); if (g) out.gratuity = g;
  const v = findVariablePct(text); if (v != null) out.variablePct = v;
  const jb = grab(t, '(?:joining|sign[- ]?on) bonus'); if (jb) out.joiningBonus = jb;
  const rb = grab(t, 'retention bonus'); if (rb) out.retentionBonus = rb;
  const claw = /claw ?back|repa(y|id)|refund|recover/i.test(t);
  if ((out.joiningBonus || /joining bonus|sign[- ]?on bonus/i.test(t)) && claw) out.warnings.push('Joining bonus can be clawed back: check how many months you must stay and whether repayment is pro-rata.');
  if ((out.retentionBonus || /retention bonus/i.test(t))) out.warnings.push('Retention bonus is paid only if you stay; do not count it as fixed pay.');
  return out;
}

/** Builds a polite, tailored HR clarification email for flagged offer clauses or high variable pay. */
export function buildHrClarificationEmail(clauses: Clause[], variablePct = 0): string {
  const high = getHighRiskClauses(clauses);
  const bullets: string[] = [];
  const seen = new Set<string>();
  const add = (k: string, line: string) => { if (!seen.has(k)) { seen.add(k); bullets.push('- ' + line); } };
  if (variablePct >= 15) {
    add('var', 'Fixed vs. variable pay (' + variablePct + '% variable): Could you share the monthly fixed vs. variable breakup, payout frequency, and objective payout criteria?');
  }
  for (const c of high) {
    const d = c.detail ? ' (' + c.detail + ')' : '';
    if (c.kind === 'Service bond' || c.kind === 'Liquidated damages') {
      add('bond', c.kind + d + ': Could you clarify what documented training cost this covers and whether the amount reduces pro-rata over the tenure?');
    } else if (c.kind === 'Notice period') {
      add('notice', 'Notice period' + d + ': Is the notice period negotiable to 30–60 days, and is notice buy-out / adjustment against accrued leave available?');
    } else if (c.kind === 'Original documents held') {
      add('docs', 'Document verification: I am happy to show originals for in-person verification and submit self-attested copies, rather than depositing original certificates with HR.');
    } else if (c.kind === 'Pay to join / deposit') {
      add('deposit', 'Joining fee / deposit: Could you confirm in writing why any candidate payment is mentioned, as I cannot pay a fee or deposit to join?');
    } else if (c.kind === 'Non-compete') {
      add('noncompete', 'Post-employment non-compete' + d + ': Could this be narrowed to confidentiality and non-solicitation, as broad post-employment non-competes are generally unenforceable under Section 27 of the Indian Contract Act?');
    } else if (c.kind === 'Clawback / repayment' || c.kind === 'Training cost recovery') {
      add('clawback', c.kind + d + ': Could you share the exact pro-rata schedule and conditions under which any repayment would apply?');
    } else if (c.kind === 'Broad IP / moonlighting') {
      add('ip', 'Intellectual property clause: Could we confirm that personal, unrelated projects created outside work hours on personal devices are carved out?');
    } else {
      add(c.kind, c.kind + d + ': Could you share written clarification on how this clause is applied in practice?');
    }
  }
  if (!bullets.length) {
    bullets.push('- Compensation breakup: Could you share the detailed monthly fixed vs. variable salary structure and PF contribution basis (₹1,800/mo cap vs. 12% of full basic)?');
  }
  return [
    'Subject: Clarification on a few offer letter terms',
    '',
    'Hi [HR / Hiring Manager Name],',
    '',
    'Thank you for sharing the offer letter — I am excited about the role and team. Before I sign and confirm my joining date, could you please clarify the following points in writing?',
    '',
    ...bullets,
    '',
    'Once these are clear, I will be glad to proceed promptly. Thank you for your time.',
    '',
    'Best regards,',
    '[Your Name]',
  ].join('\n');
}
