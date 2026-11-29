/** Offer Shield: finds clauses worth a second look in an offer letter. Rules only, in the browser. Information, not legal advice. Akash Sync Agent. */
export type Risk = 'red' | 'amber' | 'info';
export interface Clause { kind: string; risk: Risk; sentence: string; why: string; detail?: string }
const DUR = /(\d{1,3}|one|two|three|four|six|twelve|eighteen|twenty[- ]four)\s*(?:\(\d+\)\s*)?(days?|weeks?|months?|years?)/i;
const AMT = /(?:₹|rs\.?|inr)\s?\d[\d,]*(?:\.\d+)?(?:\s*(?:lakhs?|lacs?|crores?|l|cr))?|\d[\d,]*\s*(?:lakhs?|lacs?)/i;
const W: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, six: 6, twelve: 12, eighteen: 18, 'twenty four': 24, 'twenty-four': 24 };
export function toDays(m: RegExpMatchArray | null): number | null {
  if (!m) return null; const n = W[m[1].toLowerCase()] ?? Number(m[1]); const u = m[2].toLowerCase();
  return u.startsWith('day') ? n : u.startsWith('week') ? n * 7 : u.startsWith('month') ? n * 30 : n * 365;
}

const PAY_W = /\b(salary|pay|paid|remuneration|compensation|wages?|stipend|fixed pay)\b/i;
const NO_PAY = /\b(no\s+(?:salary|pay|remuneration)|not\s+(?:be\s+)?(?:paid|entitled)|unpaid|without\s+(?:salary|pay)|salary\s+(?:is\s+|will\s+be\s+)?(?:withheld|stopped|paused|not\s+paid)|will\s+not\s+pay\s+salary|not\s+pay\s+salary|salary\s+nahi|pay\s+nahi|tanka\s+nahi|nahi\s+mileg[ia])\b|वेतन\s*नहीं/i;
const BENCH_W = /\bbench\b|बेंच/i;
const ONLY_WHEN = /\b(only\s+(?:after|when|once|upon|if|for)|payable\s+only|paid\s+only|draw(?:s|n)?\s+(?:salary\s+|remuneration\s+)?only|starts?\s+only|begins?\s+only|commences?\s+only|solely\s+(?:after|upon|for)|contingent\s+upon|subject\s+to\s+being|unless\s+(?:allocated|assigned|deployed|staffed))\b/i;
const ALLOC_W = /\b(billable|deploy(?:ed|ment)|allocat(?:ed|ion)|staffed|client\s+project|client\s+assignment)\b/i;
function unpaidDenied(s: string) { return /\bunpaid\s+(?:leave|time)\b/i.test(s) || /\b(?:does\s+not|do\s+not|not|never|neither)\b[\s\S]{0,48}\bunpaid\b/i.test(s); }
const HI_PAY_PAUSED = /पारिश्रमिक.{0,16}रुक/;
const HI_PAY_STARTS = /वेतन.{0,80}तभी\s*शुरू.{0,160}(?:बिल\s*योग्य|तैनात|बेंच)/;
function benchPayHit(s: string) {
  if (unpaidDenied(s)) return false;
  return (NO_PAY.test(s) && BENCH_W.test(s)) || (PAY_W.test(s) && ONLY_WHEN.test(s) && ALLOC_W.test(s)) || (BENCH_W.test(s) && (HI_PAY_PAUSED.test(s) || HI_PAY_STARTS.test(s)));
}
/** Fold typography so subject, mention and cue tests share one spacing form. */
export function normalizeDocText(s: string): string {
  return (s || '')
    .replace(/[\u00AD]/g, '')
    .replace(/[\u200B\u200C\u200D\uFEFF\u2060]/g, '')
    .replace(/[\u00A0\u202F\u2007\u2009\u2008\u200A\u2002\u2003\u2004\u2005\u2006]/g, ' ')
    .replace(/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212\uFE58\uFE63\uFF0D-]/g, ' ')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ *\n+ */g, '\n')
    .trim();
}
/** Sentence split only. Do not break on ', and', and do not split on dotted abbreviations (B.E., LL.B., Ph.D., Sr. No., e.g., i.e., etc.). */
export function offerClauses(t: string): string[] {
  const raw = (t || '').replace(/\r\n?/g, '\n');
  const blocks = raw.split(/\n+/)
    .flatMap((line) => line.split(/(?:^|\s)(?:\[[ xX]?\]|[•‣▪▸])\s+/))
    .map((s) => s.replace(/^[-*]\s+/, '').trim())
    .filter((s) => s.length > 0);
  const out: string[] = [];
  const shield = (m: string) => m.replace(/\./g, '\0');
  for (const block of blocks) {
    const protectedText = block.replace(/\s+/g, ' ').trim()
      .replace(/\bthen:\s*/gi, '. ')
      .replace(/\bStep\s+\d+\./gi, shield)
      .replace(/\bSr\.\s*No\./gi, shield)
      .replace(/\b(?:e\.g|i\.e|etc|a\.m|p\.m)\./gi, shield)
      .replace(/\b(?:[A-Za-z]{1,4}\.){2,}[A-Za-z]{0,5}\.?/g, shield)
      .replace(/\b((?:[A-Z](?:\.[A-Za-z]+)+)|(?:a|p)\.m)\./gi, shield)
      .replace(/\b([A-Z](?:\.[A-Za-z]+)+)\b/g, shield);
    out.push(...protectedText.split(/(?<=[.;!?।])\s+/)
      .map((s) => s.replace(/\0/g, '.').trim())
      .filter((s) => s.length > 6));
  }
  return out;
}
/** One document-subject class used by every hold path (deposit, leave, hand over, submit, until-return, give back, keep, retain, store). */
const DOC_NOUN = '(?:certificates?|documents?|mark\\s*-?sheets?|marksheets?|mark\\s*lists?|marklists?|board\\s+sheets?|degrees?(?:\\s+certificates?)?|diplomas?|parchments?|licen[cs]es?|papers?|testimonials?|academic\\s+(?:records|set|papers?|documents?|certificates?)|educational\\s+(?:documents?|papers?|certificates?|records|set)|transfer\\s+certificates?|TC)';
const DEGREE_ABBR = '(?:LL\\.?B\\.?|LL\\.?M\\.?|M\\.?Sc\\.?|B\\.?Sc\\.?|B\\.?Tech\\.?|M\\.?Tech\\.?|B\\.?E\\.?|B\\.?A\\.?|M\\.?A\\.?|B\\.?Com\\.?|M\\.?Com\\.?|B\\.?Ed\\.?|M\\.?Ed\\.?|M\\.?Phil\\.?|Ph\\.?D\\.?|M\\.?B\\.?A\\.?|B\\.?Arch\\.?|B\\.?Pharm\\.?|D\\.?Pharm\\.?|B\\.?L\\.?|M\\.?L\\.?|[A-Z](?:\\.[A-Za-z]{1,5}){1,3}\\.?)\\b';
const DOCUMENT_SUBJECT = new RegExp(
  [
    String.raw`\boriginals?\b`,
    String.raw`\boriginal(?:\s+[\w.-]+){0,6}\s+(?:` + DOC_NOUN + ')',
    String.raw`\b(?:your|aapke|(?:the\s+)?(?:trainee|candidate|joiner|officer|employee|holder|student)['’]s|the|an?)\s+(?:original\s+)?(?:` + DEGREE_ABBR + String.raw`\s+)?` + DOC_NOUN,
    String.raw`\b(?:your|the|an?)\s+` + DEGREE_ABBR + String.raw`(?:\s+(?:degree|diploma|certificates?))?`,
    String.raw`\b` + DEGREE_ABBR + String.raw`\s+(?:degree|diploma|certificates?|mark\s*-?sheets?)`,
    String.raw`\b(?:academic\s+set|academic\s+papers?|academic\s+documents?|academic\s+certificates?|academic\s+records|board\s+sheets?|degree\s+certificates?)\b`,
    '\\b(?:' + DOC_NOUN + ')\\b',
    String.raw`आपके\s+(?:मूल\s+)?प्रमाण\s*पत्र(?:े|ों)?`,
    String.raw`(?:मूल\s+)?(?:ट्रांसफर\s+)?सर्टिफिकेट`,
    String.raw`शैक्षणिक\s+(?:कागजात|कागदपत्रे|प्रमाणपत्र(?:े|ों)?|दस्तावेज(?:ों)?)`,
    String.raw`पदवी\s+प्रमाण\s*पत्र(?:े|ों)?`,
    String.raw`\b(?:degree|diploma)s?\s*[/,-]\s*(?:degree|diploma)s?\b`,
    String.raw`(?:मूल|मूळ).{0,40}(?:प्रमाण\s*)?पत्र(?:े|ों)?|(?:मूल|मूळ).{0,32}(?:कागदपत्रे|पदवी|अंक\s*पत्र|दस्तावेज(?:ों)?|प्रमाणपत्रे|डिग्री)`,
    String.raw`आपके\s+मूल|मूळ\s+कागदपत्रे`,
    String.raw`अंकतालिका(?:एँ|एं|ये|यें)?`,
    String.raw`\bprovisionals?(?:\s+(?:certificates?|papers?|documents?|degrees?|diplomas?))?\b`,
    String.raw`\bconvocation\s+scrolls?\b`,
    String.raw`\bCLCs?\b`,
    String.raw`डिग्री`,
    String.raw`पदवी(?:याँ|यां|यों|पत्र(?:े|ों)?)?`,
    String.raw`प्रमाण\s*पत्र(?:े|ों)?`,
    String.raw`\bcredentials?\b`,
    String.raw`\beducational\s+proofs?\b`,
    String.raw`\bcerts?\b`,
    String.raw`\bkaagaz\b`,
    String.raw`\bkaagzaat\b`,
    String.raw`कागज़ात`,
    String.raw`कागजात`,
  ].join('|'),
  'i'
);
const ANAPHORA = /\b(they|them|which|these(?:\s+(?:papers?|certificates?|documents?|originals?|sheets?|set))?|those(?:\s+(?:papers?|certificates?|documents?|originals?|sheets?|set))?|the\s+(?:same|said|academic)\s+(?:papers?|certificates?|documents?|set)|the\s+(?:paper(?:\s+itself)?|set|bundle)|ye\s+sab|inhe|unhe|unki|ve|unhe[n]?)\b|वे|उन्हें|उनको|उन्हे|इन्हें|ये(?:\s*सब)?/i;
const NEG_WORD = /\b(not|never|neither|nor|forbids?|forbidden|prohibit(?:s|ed)?|won['’]?t|shan['’]?t|aren['’]?t)\b|\bno\b(?!\.)|नहीं|नही|\bnahi[n]?\b|\bna\s+(?:to|hi)\b|ना\s+(?:तो|ही)|न\s+तो|न\s+ही/i;
const COPY_OBJ = /\b((?:photo)?cop(?:y|ies)|scanned\s+copies|self[- ]attested\s+copies|attested\s+(?:photo)?cop(?:y|ies)|stamped\s+(?:photo)?cop(?:y|ies)|scanned\s+(?:photo)?cop(?:y|ies)|xerox)\b|फोटोप्रति|फोटोकॉपी|छायाप्रति|प्रतिलिपि/i;
const HOLD_VERB = /\b(?:retain(?:s|ed|ing)?|keep(?:s|ing)?|kept|hold(?:s|ing)?|held|deposit(?:s|ed|ing)?|surrender(?:s|ed|ing)?|stor(?:e|es|ed|ing)|impound(?:s|ed|ing)?|withhold(?:s|ing)?|withheld|custody|locked\s+away|lock(?:s|ing)?\s+away)\b|\bjama\b|\bde(?:\s+de)?na\s+hai\b|\brakh(?:na|ne|ene|enge|ega|i|hi|waane|wane|waana|waayi|wayi|waaya|waya)?(?:\s+jaa?ye(?:gi|ga))?\b|\brakh\s+lenge\b|\brah(?:enge|ega|egi|ena)?\b|\bpaas\s+rakh|\bke\s+paas\s+rah|\bveidunga\b|\bdeposit\s+panni\b|जमा\s*रहें(?:गे|गी|गा)|जमा\s*रहेग[ाी]|जमा\s*रहेंगी|जमा|रख(?:ना|ने|ेगा|ेगी|ेंगे|ा|े|ें|ी|वाई)?|रोक(?:ी|ेगा|ेगी|ेंगे)?|ठेवली|ठेवले|ठेवावे|जमा\s*करावे|अभिरक्षा/i;
const HOLD_PHRASE = /\bsubmit(?:s|ted|ting)?\b[\s\S]{0,90}?\b(?:until|till|unless)\b|\b(?:will\s+|shall\s+|are\s+|is\s+|to\s+)?not\s+(?:be\s+)?(?:return(?:ed|s)?|releas(?:e|ed|es|ing))[\s\S]{0,80}?\b(?:until|till|unless)\b|\breleas(?:e|ed|es|ing)\s+only\s+after\b|\b(?:remain(?:s|ed|ing)?|stays?|stay)\s+(?:with|in)\b|\btaken?\s+into\s+(?:safe\s+)?custody\b|\bin\s+(?:safe\s+)?custody\b|\bin\s+deposit\b|\bplaced\s+with\b|\bjab\s+tak\b|जब तक|तभी\s*जारी[\s\S]{0,48}जब|वापस\s*नहीं[\s\S]{0,40}(?:तक|जब)|के पास[\s\S]{0,48}रह|अभिरक्षा|तिजोरी|locker-la|\bvarikkum\b|\breturn\s+aagadhu\b|\bthirupi\s+kidaikadhu\b|परत\s*दिले\s*जाणार\s*नाही|परत\s*मिळणार\s*नाही/i;
const DURABLE = /\b(?:until|till|unless|bond(?:ed)?|lock[- ]?in|surety|for\s+the\s+duration|up\s+to|throughout|collateral)\b|\bjab\s+tak\b|जब तक|बॉन्ड|अभिरक्षा|तभी/i;
const FUZZY_DOC_WORDS = ['original', 'originals', 'certificate', 'certificates'];
function editDistanceAtMost1(a: string, b: string): boolean {
  if (a === b) return true;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  if (la === lb) {
    let diffs = 0;
    for (let i = 0; i < la; i++) if (a[i] !== b[i]) diffs++;
    if (diffs === 1) return true;
    let i = 0;
    while (i < la && a[i] === b[i]) i++;
    return i < la - 1 && a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
  }
  const longer = la > lb ? a : b, shorter = la > lb ? b : a;
  let i = 0, j = 0, skipped = 0;
  while (i < longer.length && j < shorter.length) {
    if (longer[i] === shorter[j]) { i++; j++; }
    else { skipped++; i++; if (skipped > 1) return false; }
  }
  return skipped + (longer.length - i) <= 1;
}
function hasTypoDocumentWord(s: string): boolean {
  const words = s.toLowerCase().match(/[a-z]+/g) || [];
  for (const w of words) {
    for (const target of FUZZY_DOC_WORDS) {
      if (w !== target && editDistanceAtMost1(w, target)) return true;
    }
  }
  return false;
}
function mentionsDocument(s: string) { const n = normalizeDocText(s); return DOCUMENT_SUBJECT.test(n) || hasTypoDocumentWord(n); }
function hasOrig(s: string) { return mentionsDocument(s); }
function hasHold(s: string) { return HOLD_VERB.test(s) || HOLD_PHRASE.test(s) || /\bfil(?:e|es|ed|ing)\s+(?:the\s+|your\s+)?originals?\b/i.test(s); }
function isCameraHold(s: string) { return /webcam|\bcameras?\b|कैमरा|camera ke saamne|in\s+front\s+of\s+the\s+(?:web)?camera/i.test(s) && /\bhold/i.test(s); }
/** Strict candidate-possession whitelist. The whole location phrase must be possession, not a compound workplace place. */
const SELF_NOUN = '(?:briefcases?|wallets?|bags?|handbags?|backpacks?|folders?|files?|possession|pockets?|suitcases?|purses?|hands?)';
const SELF_COMPOUND = /^(?:files?|lockers?|cupboards?|rooms?|cabinets?|almirahs?|drawers?|offices?|cells?|sections?|vaults?|stores?|units?|plants?|depots?|desks?|counters?|chambers?|safes?|godowns?|strong)\b/i;
const SELF_CLAUSE = /^(?:after|once|when|then|and|throughout|afterwards|following|during|before|as\s+soon\s+as|so\s+that|while\s+you|only|safely|yourself|too|as\s+well|that\s+you|which\s+you)\b/i;
function isVenueTail(r: string): boolean {
  return /^(?:at\s+all\s+times|at\s+(?:the\s+)?(?:exam\s+)?(?:halls?|venues?|counters?|desks?|tables?|gates?|windows?|sittings?|centres?|centers?)\b)/i.test(r);
}
function isCustodyAt(r: string): boolean {
  return /^(?:at|in)\s+(?:the\s+)?(?:establishment|personnel|welfare|admin|office|locker|cell|section|works|yard|institute|college|board|company|depot|unit|plant|circle|regional|strong\s+room|vault|almirah|cupboard|cabinet)\b/i.test(r);
}
function isAfterDurationBound(s: string): boolean {
  return /\bafter\s+(?:the\s+)?(?:service(?:\s+period)?|bond(?:\s+period)?|surety(?:\s+period)?|contract|traineeship|probation|funded\s+term|lock[- ]?in|(?:\d+|one|two|three|four|five|[a-z]+)\s+years?)\b/i.test(s)
    || /\bfor the life of the (?:contract|bond)\b/i.test(s);
}
function isHostileTimeBound(s: string): boolean {
  return /\b(?:until|till|unless)\b[\s\S]{0,56}\b(?:bond|surety|indenture|notice\s+period|traineeship|service|probation|rural(?:\s+bond)?|posting|further\s+orders|lock[- ]?in)\b/i.test(s)
    || /\bfor\s+(?:the\s+)?(?:\d+|one|two|three|[a-z]+)\s+(?:years?|months?)\b/i.test(s)
    || /\bfor\s+the\s+(?:traineeship|bond|duration|indenture|surety|notice)\b/i.test(s)
    || /\bfor the life of the (?:contract|bond)\b/i.test(s)
    || isAfterDurationBound(s)
    || /\bjab\s+tak\b[\s\S]{0,40}\b(?:bond|seva|service)\b|जब तक[\s\S]{0,40}(?:बॉन्ड|सेवा[- ]?बंध|सेवा)/i.test(s)
    || /सेवा[- ]?बंध/i.test(s)
    || /\bvarikkum\b/i.test(s);
}
function isVerifyWindow(s: string): boolean {
  const noun = '(?:verification|DV|document[- ]verification|document[- ]check|sight[- ]check|visual\\s+check|photograph|photo(?:\\s+session)?|check|stamp|inspection|attestation|sitting|session)';
  return new RegExp('\\b(?:until|till)\\s+(?:the\\s+)?' + noun + '(?:\\s+(?:ends?|finishes|is\\s+over|is\\s+done|is\\s+complete))?', 'i').test(s)
    || /\b(?:until|till)\s+you\s+leave\b/i.test(s)
    || /\b(?:until|till)\s+(?:the\s+)?(?:stamp\s+is\s+applied|verification\s+is\s+over|check\s+(?:is\s+)?(?:over|done|complete))\b/i.test(s);
}

function selfRemainderOk(rest: string): boolean {
  const r = rest.replace(/^\s+/, '');
  if (!r || /^[.,;:!?।]/.test(r)) return true;
  if (SELF_COMPOUND.test(r)) return false;
  if (/^of\s+(?:the\s+)?/i.test(r)) return false;
  if (isVenueTail(r)) return true;
  if (isCustodyAt(r)) return false;
  if (/^with\s+(?:your\s+)?(?:HR|hrs?|managers?|heads?|officers?|clerks?|admins?|companies?|offices?|boards?|cells?|controllers?|principals?|welfare|establishment|personnel)\b/i.test(r)) return false;
  if (isVerifyWindow(r) || isVerifyWindow('until ' + r)) return true;
  if (isHostileTimeBound(r) || isHostileTimeBound('until ' + r)) return false;
  // Bare "at ORG" after a complete self-noun is a worksite tag, not possession; do not treat as clean.
  if (/^(?:at|in)\s+/i.test(r)) return false;
  if (/^(?:until|till|unless|jab\s+tak|tak)\b/i.test(r) || /^(?:जब तक|तक\b)/.test(r)) return false;
  if (/^for\s+(?:the\s+)?(?:\d+|one|two|three|[a-z]+)\s+(?:years?|months?|weeks?)\b/i.test(r)) return false;
  if (/^for\s+the\s+(?:traineeship|bond|duration|indenture|surety)\b/i.test(r)) return false;
  if (/^kept\s+by\b/i.test(r) && !/^kept\s+by\s+you\b/i.test(r)) return false;
  return SELF_CLAUSE.test(r);
}
function hasWholeSelfLocation(s: string): boolean {
  const re = new RegExp('(?:in|with)\\s+(?:your(?:\\s+own)?|(?:the\\s+)?candidate[\'’]s(?:\\s+own)?)\\s+' + SELF_NOUN + '\\b', 'ig');
  let m: RegExpExecArray | null, ok = false;
  while ((m = re.exec(s))) {
    if (selfRemainderOk(s.slice(m.index + m[0].length))) ok = true;
  }
  return ok;
}
function isHarmlessOrgTail(s: string): boolean {
  const re = new RegExp('(?:in|with)\\s+(?:your(?:\\s+own)?|(?:the\\s+)?candidate[\'’]s(?:\\s+own)?)\\s+' + SELF_NOUN + '\\b', 'ig');
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    const rest = s.slice(m.index + m[0].length).replace(/^\s+/, '');
    if (SELF_COMPOUND.test(rest) || /^of\s+/i.test(rest) || isCustodyAt(rest)) continue;
    if (isVerifyWindow(rest) && /\bat\s+/i.test(rest) && !isHostileTimeBound(rest)) return true;
    if (/^at\s+/i.test(rest) && !isVenueTail(rest) && !isHostileTimeBound(rest)) return true;
  }
  return false;
}
function isWhitelistSelf(s: string) {
  if (/\b(?:with you|with the candidate|yourself|handed to you|returned to you|given back to you)\b/i.test(s)
    && !isHostileTimeBound(s)) return true;
  if (hasWholeSelfLocation(s)) return true;
  if (/\bkeep(?:s|ing|t)?\b[\s\S]{0,50}\b(?:yourself|handy|ready|available)\b/i.test(s) && !isHostileTimeBound(s)) return true;
  if (/अपने पास रखें|अपने साथ रखें/i.test(s) && !isHostileTimeBound(s)) return true;
  const hi = /(?:aapke paas|apne paas|आपके पास|अपने पास)\s*(?:hi\s+|ही\s+)?(?:rakhein|rakho|rahenge|rakhna|rahiye|rahenga|rahegi|rahengi|rah\w*|रखें|रखो|रहेंगे|रहेंगी|रहेगा|रखिए|रहें)/ig;
  let m: RegExpExecArray | null;
  while ((m = hi.exec(s))) {
    if (selfRemainderOk(s.slice(m.index + m[0].length))) return true;
  }
  return false;
}
const WORK_PLACE = /\b(?:offices?|circles?|regional|units?|plants?|lockers?|managers?|heads?|branches?|departmental|depots?|cells?|sections?|clerks?|officers?|drawers?|rooms?|cupboards?|cabinets?|almirahs?|vaults?|stores?|strong\s+rooms?|workshops?|yards?|institutes?|colleges?|boards?|companies?|corporations?|establishments?|personnel|welfare|admins?|controllers?|principals?|reporting)\b/i;
/** Instruction is safe only if the place is a whole self-possession phrase. Workplace or time-bounded keep is never downgraded. */
function isPersonalInstructionAmber(s: string) {
  if (!/(?:\b(?:please|kindly)\s+(?:keep|leave|carry)|\bshould\s+(?:remain|stay|be kept))\b[\s\S]{0,80}\b(?:in|with)\s+your\b/i.test(s)) return false;
  const place = s.match(/\b(?:in|with)\s+your(?:\s+own)?\s+(.+)/i)?.[1] || '';
  if (WORK_PLACE.test(place) || SELF_COMPOUND.test(place.trim())) return false;
  if (isHostileTimeBound(s)) return false;
  return !isWhitelistSelf(s);
}

const LOC_TRANSFER = /\b(?:remain(?:s|ed|ing)?|stays?|kept|keep(?:s|ing)?|left|lie[sd]?|lying|deposit(?:s|ed|ing)?|stor(?:e|es|ed|ing)|lodg(?:e|es|ed|ing)|plac(?:e|es|ed|ing)|hand(?:s|ed|ing)?\s+over|submit(?:s|ted|ting)?|mov(?:e|es|ed|ing)\s+to|parked\s+with|taken\s+into\s+safekeeping)\b|\bbe\s+with\b|\bin\s+deposit\b|\bin\s+safekeeping\b|\bjama\b|\bde(?:\s+de)?na\s+hai\b|\brakh\w*\b|रख|जमा/i;
function isLeaveHold(s: string) {
  if (!/\bleav(?:e|es|ing)\b/i.test(s)) return false;
  if (/\b(?:before|when|as|after)\s+you\s+leave|you leave the (?:hall|room|campus|venue|counter)|leave with you|leave them with you|leaves with you/i.test(s)) return false;
  if (/\bleave[s]?\s+with\s+(?:the\s+|every\s+)?(?:set|them|it|these|those|folder|bundle|papers?|diploma|degree|originals?|certificates?|documents?|sheets?|parchments?|mark\s*lists?)\b/i.test(s)) return false;
  return hasOrig(s);
}
function isPlaceForPhoto(s: string) {
  return /\bplac(?:e|es|ed|ing)\b[\s\S]{0,80}\b(?:on the (?:tray|counter|kiosk)|for a (?:photograph|photo))\b/i.test(s);
}
function hasLocTransfer(s: string) {
  let rest = isPlaceForPhoto(s)
    ? s.replace(/\bplac(?:e|es|ed|ing)\b[\s\S]{0,80}\b(?:on the (?:tray|counter|kiosk)|for a (?:photograph|photo))\b/gi, ' ')
    : s;
  rest = rest.replace(/\bplac(?:e|es|ed|ing)\s+[\s\S]{0,28}\bback\b/gi, ' ').replace(/\bput(?:s|ting)?\s+[\s\S]{0,28}\bback\b/gi, ' ');
  return LOC_TRANSFER.test(rest) || isLeaveHold(s);
}

/** Drop "copy/photocopy of (the/your) original …" so those originals are not treated as the hold object. */
function withoutCopyOfOrig(s: string) {
  const ofDoc = new RegExp(
    '\\b(?:(?:photo)?cop(?:y|ies)|xerox|scanned\\s+copies|(?:self[- ]attested|attested|stamped)\\s+(?:photo)?cop(?:y|ies))\\s+(?:of\\s+)?(?:your\\s+|the\\s+)?(?:original(?:\\s+[\\w.-]+){0,5}\\s+)?(?:' + DOC_NOUN + ')',
    'gi'
  );
  return s.replace(ofDoc, ' ').replace(/मूल.{0,32}की\s+(?:फोटो)?प्रति(?:लिपि)?/g, ' ');
}

function origHeldAsTarget(s: string) {
  const rest = withoutCopyOfOrig(s);
  return hasOrig(rest) && (hasHold(rest) || hasLocTransfer(rest));
}
function copiesAreHoldObject(s: string) {
  return /(?:retain(?:s|ed|ing)?|keep(?:s|ing)?|kept|hold(?:s|ing)?|held|deposit(?:s|ed|ing)?|stor(?:e|es|ed|ing)|jama|जमा|placed)\s+(?:only\s+)?(?:a\s+|the\s+)?(?:scanned\s+|attested\s+|self[- ]attested\s+|stamped\s+|photo)?(?:cop(?:y|ies)|xerox|scans?|फोटोप्रति|फोटोकॉपी|छायाप्रति|प्रतिलिपि)(?:\s+only)?/i.test(s)
    || /\b(?:stores?|keeps?|retains?|holds?|files?)\s+(?:only\s+)?(?:stamped|attested|self[- ]attested|scanned)\s+(?:photo)?cop(?:y|ies)\s+only\b/i.test(s)
    || /\b(?:stamped|attested|self[- ]attested|scanned)\s+(?:photo)?cop(?:y|ies)\s+only\b/i.test(s)
    || /\bcopies\s+only\b/i.test(s)
    || /\bas\s+a\s+copy\b|\bas\s+copies\b|\bnot\s+as\s+the\s+(?:paper\s+)?original/i.test(s)
    || /\b(?:(?:photo)?cop(?:y|ies)|xerox)\b[\s\S]{0,24}(?:are|is|will\s+be|to\s+be)?\s*(?:only\s+)?(?:retained|kept|held|deposited|stored|filed)\b/i.test(s)
    || /(?:फोटोप्रति|फोटोकॉपी|छायाप्रति|प्रतिलिपि).{0,24}जमा|जमा.{0,24}(?:फोटोप्रति|फोटोकॉपी|छायाप्रति|प्रतिलिपि)/.test(s)
    || /\b(?:(?:photo)?cop(?:y|ies)|xerox|प्रति(?:याँ|यां)?)\b[\s\S]{0,40}\b(?:rahegi|rahenge|rahega|remain(?:s|ed|ing)?|stays?|filed|file par|scanned(?:\s+and\s+uploaded)?|uploaded)/i.test(s)
    || /केवल\s*(?:छायाप्रति(?:याँ|यां)?|फोटोप्रति|फोटोकॉपी|प्रतियाँ|प्रतियां)\s*रखेग[ाी]/.test(s)
    || /\b(?:office|works|clinic|bank|cell|desk|employer|establishment|company)\b[\s\S]{0,56}\b(?:keeps?|holds?|files?|records?|stores?|retains?)\s+(?:only\s+)?(?:the\s+)?(?:portal\s+)?(?:scans?|(?:(?:attested|stamped|scanned|self[- ]attested)\s+)?(?:photo)?cop(?:y|ies))(?:\s+only)?\b/i.test(s);
}
/** Copy-only when copies are the object of the hold verb and originals are not themselves the subject or object of that verb. */
function copyOnlyHold(s: string) {
  if (!COPY_OBJ.test(s) && !/फोटोप्रति|फोटोकॉपी|छायाप्रति|प्रतिलिपि/.test(s)) return false;
  if (origHeldAsTarget(s)) return false;
  return copiesAreHoldObject(s);
}
function copiesKeptOriginalsReturned(s: string) {
  return copiesAreHoldObject(s) && hasOrig(s) && /\b(?:returned|handed\s+(?:back|to you)|given\s+back|go(?:es)?\s+home)\b/i.test(s);
}
function withoutCopySpans(s: string) {
  return s.replace(/\b(?:(?:photo)?cop(?:y|ies)|xerox|scans?|scanned\s+copies)[\s\S]{0,80}?(?=\n|•|$|\.(?:\s|$))/gi, ' ');
}
function isKeepQuestion(s: string) {
  return /\?\s*$/.test(s.trim()) && /\b(?:keep|kept|retain(?:s|ed)?|hold(?:s|ing)?|held|deposit(?:s|ed)?|stor(?:e|es|ed|ing)|leav(?:e|es|ing|t)|left)\b/i.test(s);
}
function isPlainVerify(s: string) {
  const cue = /\b(?:verif(?:y|ied|ication|ies|ying)|DV|document[- ]verification|document[- ]check|sight[- ]check|visual check|photograph|photo(?:\s+session)?|inspection|inspect(?:ed)?|cross-check|attestation|exhibit(?:ed|tion)?|looked at|comparison with|dikhane|dikhana|viewing|viewed?|show(?:s|n|ing)?|glance[ds]?|we look|tick[- ]?mark|on the tray|kiosk)\b|सत्यापन|दिखाना|दिखाने|जाँच|देखने/i.test(s)
    || /\b(?:same[- ](?:day|sitting|afternoon|evening|morning)|go(?:es)?\s+home|walk(?:s)?\s+out|pack it away|collected again|handed to you|before you leave|take them (?:home|back)|in one sitting|returned in the same sitting|handed back at the counter|you walk out|collect(?:s|ed|ing)?(?:\s+them)?(?:\s+from\s+the\s+tray)?|when the light turns green)\b|उसी\s+(?:दिन|बैठक|समय)|वापस ले/i.test(s);
  if (!cue) return false;
  if (isWhitelistSelf(s)) return true;
  if (/\bkeep(?:s|ing|t)?\b[\s\S]{0,50}\b(?:ready|handy|available)\b/i.test(s) && !/\b(?:deposit|retain|store|lodge)\b/i.test(s)) return true;
  const rest = withoutCopySpans(s);
  if (hasLocTransfer(rest) || hasHold(rest) || (hasTimeOrReturn(rest) && !isVerifyWindow(s))) return false;
  return true;
}
const RETURN_FAM = /(?:return(?:ed|s|ing)?|releas(?:e|ed|es|ing)|(?:giv(?:e|en|ing)|hand(?:s|ed|ing)?|get(?:s|ting)?|got|take[ns]?|taken|sent)\s+(?:\S+\s+){0,4}back|hand(?:s|ed|ing)?\s+over)/i;
function isUntilReturnHold(s: string) {
  const negAux = /(?:won['’]?t|will\s+not|shan['’]?t|shall\s+not|aren['’]?t|are\s+not|isn['’]?t|is\s+not|(?:will\s+|shall\s+|are\s+|is\s+|to\s+)?not)/i;
  return new RegExp('\\b(?:' + negAux.source + ')\\s+(?:be\\s+)?' + RETURN_FAM.source + '[\\s\\S]{0,80}?\\b(?:until|till|unless)\\b', 'i').test(s)
    || /\breleas(?:e|ed|es|ing)\s+only\s+after\b/i.test(s)
    || /वापस\s*नहीं[\s\S]{0,40}(?:तक|जब)/.test(s)
    || /तभी\s*जारी[\s\S]{0,48}जब/.test(s)
    || /(?:\btak\b|hone\s+tak|जब तक|तक)\s*[,.]?\s*(?:wapas\s+nahi[n]?\s+mil|वापस\s*नहीं\s*मिल)/i.test(s)
    || /(?:wapas\s+nahi[n]?\s+mil|वापस\s*नहीं\s*मिल)[\s\S]{0,48}(?:\btak\b|जब तक|तक)/i.test(s)
    || /(?:will\s+not|won['’]?t|shall\s+not)\s+return\b[\s\S]{0,80}?\b(?:until|till|unless|for\s+(?:the\s+)?(?:\d+|one|two|three)\s+years?)\b/i.test(s)
    || /\bvarikkum\b[\s\S]{0,40}\b(?:return\s+aagadhu|thirupi\s+kidaikadhu)\b/i.test(s)
    || /परत\s*(?:दिले\s*जाणार|मिळणार)\s*नाही/i.test(s)
    || /\b(?:collect|give|hand|get|take)(?:s|ed|ing)?(?:\s+\S+){0,4}\s+(?:back\s+)?(?:only\s+)?after\s+(?:the\s+)?(?:service(?:\s+period)?|bond(?:\s+period)?|surety(?:\s+period)?|contract|traineeship|probation|funded\s+term|(?:\d+|one|two|three|four|five|[a-z]+)\s+years?)\b/i.test(s)
    || isAfterDurationBound(s) && /\b(?:collect|give|hand|get|take)(?:s|ed|ing)?\b/i.test(s)
    || /wapas\s+tab\s+mil(?:egi|ega|enge)\s+jab/i.test(s)
    || /\bjab\s+(?:lock[- ]?in|bond|seva)\b[\s\S]{0,32}\bkhatam\b/i.test(s)
    || /\b(?:releas(?:e|ed|es|ing)|return(?:s|ed|ing)?|given\s+back|handed\s+back)\s+(?:only\s+)?upon\s+(?:(?:your|the)\s+)?(?:resignation|exit)\b/i.test(s)
    || /\b(?:releas(?:e|ed|es|ing)|return(?:s|ed|ing)?|given\s+back|handed\s+back)\s+upon\s+(?:(?:your|the)\s+)?(?:resignation|exit)\s+only\b/i.test(s);
}
/** Negation that only refuses a return never cancels a hold; it is a hold signal. */
function isDelayedReturn(s: string) {
  return /\b(?:return(?:s|ed|ing)?|comes?\s+back|handed?\s+back|releas(?:e|ed|es|ing)|given?\s+back)\b[\s\S]{0,40}\bonly\s+(?:on|when|after|upon|at)\b/i.test(s)
    || /\breturn of\b[\s\S]{0,40}\bonly\s+(?:on|when|after|upon|at)\b/i.test(s)
    || /\bonly\s+(?:on|at)\s+the\s+(?:relieving|exit|leaving|resignation|superannuation)\s+date\b/i.test(s)
    || /\bonly\s+when\s+[\s\S]{0,40}\breliev(?:ed|ing)\b/i.test(s);
}
function staysWithCandidate(s: string) {
  return /\b(?:stay|stays|remain(?:s|ing)?)\s+with\s+(?:the\s+)?(?:candidate|you|joiner)\b/i.test(s)
    || /\b(?:keep|kept|retain(?:s|ed)?)\s+(?:them|it|these|those|(?:the\s+)?(?:originals?|set|papers?|certificates?|documents?))?\s*yourself\b/i.test(s)
    || /(?:अभ्यर्थी|उम्मीदवार)\s+के\s+पास/.test(s);
}
function returnNotGiven(s: string) {
  if (staysWithCandidate(s)) return false;
  return /wapas\s+nahi[n]?\s+mil|वापस\s*नहीं\s*(?:मिल|दिए|किए)|(?:will\s+not|won['’]?t|shall\s+not|(?:is|are)\s+not)\s+(?:be\s+)?(?:returned|given\s+back|handed\s+back)|(?:will\s+not|won['’]?t|shall\s+not)\s+return\b|not\s+(?:be\s+)?returned\b|\breturn\s+aagadhu\b|\bthirupi\s+kidaikadhu\b|परत\s*(?:दिले\s*जाणार|मिळणार)\s*नाही/i.test(s);
}
function negCancelsHold(s: string) {
  if (isUntilReturnHold(s) || returnNotGiven(s)) return false;
  const stripped = s.replace(/\bno\s+(?:date\s+of\s+return|return\s+date|period(?:\s+named)?|time\s+limit)\b/gi, ' ');
  return NEG_WORD.test(stripped);
}
function isConditionalHold(s: string) {
  return /\b(?:whether|if|in\s+case)\b[\s\S]{0,180}\b(?:to\s+be\s+|has\s+to\s+)?(?:held|kept|retained|deposited|stored|left|placed|lodged|remain(?:s|ed|ing)?|stays?|surrender(?:s|ed|ing)?|handed\s+over|deposit)\b/i.test(s)
    || /\bwill\s+(?:say|advise|write|confirm)\s+(?:whether|if)\b[\s\S]{0,80}\b(?:left|held|kept|deposited|retained)?/i.test(s)
    || /\bmay\s+be\b[\s\S]{0,80}\b(?:held|kept|retained|deposited|stored|left|placed|surrender(?:s|ed|ing)?|handed\s+over)\b/i.test(s)
    || /\bwhether\b[\s\S]{0,160}\b(?:left\s+in\s+deposit|placed\s+in\s+custody|to\s+be\s+deposited|to\s+be\s+surrendered)\b/i.test(s)
    || /\bmentions?\s+deposit\b/i.test(s);
}
function isSoftSubmit(s: string) {
  return /\bsubmit(?:s|ted|ting)?\b/i.test(s)
    && /\b(?:along with|with the joining form|for (?:verification|joining|onboarding|scrutiny|inspection|DV))\b/i.test(s)
    && !hasTimeOrReturn(s)
    && !/\b(?:retain(?:s|ed|ing)?|deposit(?:s|ed|ing)?|stor(?:e|es|ed|ing)|kept|held|custody)\b/i.test(s);
}
function holdNegatedCleanly(s: string) {
  return /\b(?:does\s+not|do\s+not|will\s+not|shall\s+not|are\s+not|is\s+not|won['’]?t|shan['’]?t|not)\s+(?:be\s+)?(?:retain(?:s|ed|ing)?|keep(?:s|ing)?|kept|hold(?:s|ing)?|held|deposit(?:s|ed|ing)?|surrender(?:s|ed|ing)?|stor(?:e|es|ed|ing)|collect(?:s|ed|ing)?|left|hand(?:ed|ing)?\s+over)\b/i.test(s)
    || /\bno\s+original[\s\S]{0,64}?\b(?:are\s+|is\s+|will\s+be\s+)?(?:kept|stored|held|deposited|retained|collected|left|placed)\b/i.test(s)
    || /\bnothing\s+(?:is\s+)?(?:to\s+be\s+)?(?:stored|kept|retained|held|deposited|collected)\b/i.test(s)
    || /\bnot\s+a\s+request\s+to\s+(?:deposit|surrender|retain|keep)\b/i.test(s)
    || /जमा\s*नहीं|रखने\s*के\s*लिए\s*नहीं|rakhne ke liye nahi|jama nahi/i.test(s)
    || /\bnot\s+(?:required|asked)\s+to\s+(?:surrender|deposit|submit|hand\s+over)\b/i.test(s)
    || /\bkeep(?:s|ing)?\s+the\s+scans\b[\s\S]{0,24}\bnothing\s+else\b/i.test(s)
    || /\b(?:forbids?|prohibits?)\b[\s\S]{0,48}\b(?:hold(?:ing)?|keeping|retaining|storing|depositing)\b/i.test(s)
    || /\bno\s+(?:right|authority|power|clause|provision|condition)\s+(?:to\s+|under\s+which\s+)/i.test(s)
    || /\bneither\s+(?:retain|keep|hold|deposit|store|withhold|ask|leave|collect(?:s|ed|ing)?)\b/i.test(s)
    || /\b(?:does\s+not|will\s+not|shall\s+not|do\s+not)\s+take\b[\s\S]{0,40}\binto(?:\s+overnight)?\s+custody\b/i.test(s)
    || /\b(?:does\s+not\s+require|not\s+required)\b[\s\S]{0,24}\b(?:to\s+be\s+)?left\b/i.test(s)
    || /नहीं\s*रखेग[ाी]|नहीं\s*रखती|\bnahi[n]?\s+rakh(?:egi|ega|ti|te)\b/i.test(s)
    || /\b(?:forbids?|prohibit(?:s|ed)?)\b[\s\S]{0,48}\bpark(?:ing|s|ed)?\b/i.test(s)
    || /\bnot\s+collected\s+on\s+joining\b/i.test(s)
    || /\bnone\s+is\s+to\s+be\s+left\b|\bnothing\s+is\s+to\s+be\s+left\b/i.test(s)
    || /\bnothing\s+from\s+(?:that|the|this)\s+set\s+is\s+entered\b/i.test(s)
    || /\bno\s+sheet\s+is\s+booked\s+into\b/i.test(s)
    || /\bwill\s+not\s+ask\s+for\s+that\s+paper\b/i.test(s)
    || /\bnot\s+to\s+(?:us|the\s+(?:employer|company|board|corporation))\b/i.test(s)
    || /\bnothing\s+from\s+(?:that|the|this)\s+set\s+is\s+booked\b/i.test(s)
    || /\bdoes\s+not\s+(?:ask\s+for\s+a\s+fresh\s+deposit|collect(?:\s+(?:them|it|the\s+set))?\s+overnight)\b/i.test(s)
    || /\bdo(?:\s+not|n't)\s+(?:post|courier|send|mail)\s+(?:any\s+)?originals?\b/i.test(s)
    || /\bnot\s+to\s+(?:post|courier|send|mail)\s+(?:any\s+)?originals?\b/i.test(s)
    || /\bnot\s+about\s+(?:papers?|documents?|certificates?|originals?)\b/i.test(s);
}
function mixedException(s: string) {
  return (/\b(?:except|unless|save|other\s+than|however|lekin)\b|लेकिन|किन्तु/i.test(s) && /\b(?:bond|deposit|custody|surety|indenture|vault|locked|retain|held|stays?|remain)/i.test(s) && !isUntilReturnHold(s))
    || (/\b(?:normally|usually)\b/i.test(s) && /\b(?:except|unless|may|bond|differ)\b/i.test(s))
    || /\bmay\s+still\b/i.test(s);
}
export type DocsTier = 'red' | 'amber' | null;
/** Time / return markers. Bare 'back' is not a marker; require give/hand/get … back. */
function hasTimeOrReturn(s: string) {
  return /\b(?:until|till|unless)\b|\bonly\s+after\b|\bfor\s+the\s+duration\b|\bfor\s+(?:the\s+)?(?:\d+|one|two|three)\s+years?\b|\block[- ]?in\b|\bjab\s+tak\b|\btak\b|जब तक|तक|वापस|\bvarikkum\b/i.test(s);
}
function hasCustodyPlace(s: string) {
  const rest = s
    .replace(/\b(?:stores?|keeps?|retains?|holds?|files?|clips?|punched)\s+(?:only\s+)?(?:stamped|attested|self[- ]attested|scanned|xerox)?\s*(?:photo)?cop(?:y|ies)(?:\s+only)?\b/gi, ' ')
    .replace(/\b(?:personal\s+)?files?\s+(?:only\s+)?(?:attested|stamped|scanned|xerox)?\s*(?:photo)?cop(?:y|ies)\b/gi, ' ')
    .replace(/\b(?:photo)?cop(?:y|ies|xerox)[\s\S]{0,40}\b(?:file|office|HR)\b/gi, ' ')
    .replace(/\b(?:file|office|HR)\b[\s\S]{0,40}\b(?:photo)?cop(?:y|ies|xerox)\b/gi, ' ')
    .replace(/कार्यालय[\s\S]{0,40}(?:छायाप्रति|फोटोप्रति|फोटोकॉपी|प्रतियाँ|प्रतियां)|(?:छायाप्रति|फोटोप्रति|फोटोकॉपी|प्रतियाँ|प्रतियां)[\s\S]{0,24}कार्यालय/g, ' ')
    .replace(/\bHR\s*:/g, ' ')
    .replace(/\bHR\s+official\b/gi, ' ');
  return /\b(?:lockers?|vaults?|strong\s+rooms?|offices?|cupboards?|files?|establishments?|managers?|almirahs?|cabinets?|deed\s+chests?|personnel|clerks?|registrar|safekeeping)\b|\bHR\b/i.test(rest);
}
function isJoiningOrReportingDateOnly(s: string) {
  if (!/\b(?:(?:first\s+)?reporting|joining(?:\s+date)?|report(?:ing)?\s+day)\b/i.test(s)) return false;
  if (/\b(?:originals?|certificates?|documents?|diploma|degree|marksheets?|papers?|set)\b[\s\S]{0,48}\b(?:kept|held|retained|deposited|returned|until|till|after|locked)\b/i.test(s)) return false;
  if (isUntilReturnHold(s) || isAfterDurationBound(s) || /\b(?:bond|lock[- ]?in|surety|indenture)\b|बॉन्ड|सेवा[- ]?बंध/i.test(s)) return false;
  return /\b(?:\d{1,2}(?:st|nd|rd|th)?\s+\w+\s+20\d{2}|20\d{2})\b/.test(s) || /\b(?:joining|reporting)\s+date\s+is\b/i.test(s) || /\bfirst\s+reporting\s+is\b/i.test(s);
}
function hasBlockingBound(s: string) {
  if (isJoiningOrReportingDateOnly(s)) return false;
  return isHostileTimeBound(s) || isAfterDurationBound(s) || isUntilReturnHold(s)
    || /\b(?:bond|lock[- ]?in|surety|indenture)\b|\bfor\s+(?:the\s+)?(?:\d+|one|two|three|[a-z]+)\s+years?\b|\bfor the life of the (?:contract|bond)\b|बॉन्ड|सेवा[- ]?बंध/i.test(s)
    || /\b(?:the\s+)?(?:probation|bond|lock[- ]?in|engagement|tenure)\s+is\s+(?:for\s+)?(?:\d+|one|two|three|four|five|[a-z]+)\s+years?\b/i.test(s);
}
function isRetentionOrReturn(s: string) {
  if (isUntilReturnHold(s) || returnNotGiven(s) || isHostileTimeBound(s)) return true;
  if (/\b(?:throughout|during|for)\s+the\s+(?:bond|surety|indenture|notice|traineeship|service|probation|funded\s+term|research\s+posting)\b|\bbond\s+period\b/i.test(s)) return true;
  if (/(?:बॉन्ड|सेवा(?:काल)?).{0,16}(?:समाप्त|पूरी|पूर्ण).{0,8}तक|अवधि\s*तक|सेवाकाल/.test(s)) return true;
  return hasTimeOrReturn(s) && !isVerifyWindow(s);
}
function hasVerifyCue(s: string) {
  return /\b(?:verif(?:y|ied|ication|ies|ying)|DV|document[- ]verification|document[- ]check|sight[- ]check|sight verification|visual(?:\s+check|\s+comparison)?|comparison|photograph|photo(?:\s+session)?|still image|scanner glass|inspection|inspect(?:ed)?|cross-check|attestation|exhibit(?:ed|tion)?|glance[ds]?|show(?:s|n|ing)?|compared|checked|examined|on the tray|kiosk|booth|tick[- ]?mark(?:ed|s)?|ticks?|dikhane|dikhana|looks?|looked over|look over|viewed?|viewing|degree check|visual check|brief look)\b|सत्यापन|दिखाना|दिखाने|जाँच|दिखाए/i.test(s);
}
const VENUE = '(?:kiosk|booth|counter|desk|window|table|gate|tray|hall)';
function withoutVerifyVenue(s: string) {
  return s
    .replace(new RegExp(String.raw`\b(?:at|to|from|on)\s+(?:the\s+)?(?:[\w./-]+[’']s\s+|[\w./-]+\s+){0,5}` + VENUE + '\\b', 'gi'), ' ')
    .replace(/\b(?:when|after|once|as)\s+the\s+(?:clerk|officer|invigilator)\s+(?:nods|ticks|tick[- ]?marks?|checks)\b[\s\S]{0,28}/gi, ' ')
    .replace(/\bafter\s+the\s+(?:clerk|officer)\s+ticks?\s+(?:the\s+)?checklist\b/gi, ' ')
    .replace(/\bafter\s+the\s+tick\b/gi, ' ');
}
function hasSameSittingTime(s: string) {
  return /\b(?:(?:that|the|on\s+the)\s+)?same[- ](?:day|sitting|morning|afternoon|evening|night)\b|\bthat\s+sitting\b|\bthen\s+and\s+there\b|\bon[ -]?the[ -]?spot\b|\bimmediately\b|\bacross\s+the\s+counter\s+immediately\b|\bin\s+(?:the\s+)?(?:same|one)\s+sitting\b|\bthat\s+same\s+(?:day|sitting|morning|afternoon|evening)\b|\busi\s+(?:din|dauraan|desk|subah|shaam|dopahar)\b|उसी\s+(?:दिन|बैठक|समय|दौरान|पूर्वाह्न|अपराह्न|शाम)/i.test(s);
}
const DOC_OBJ = String.raw`(?:them|it|these|those|(?:the\s+)?(?:(?:paper|original|iti|academic|board)\s+)?(?:set|folder|bundle|papers?|sheets?|diploma|degree|originals?|testimonials?|certificates?|documents?|mark\s*-?sheets?|board\s+sheets?|credentials?|certs?))`;
const DOC_OR_PRO = String.raw`(?:them|it|these|those|every\s+(?:sheet|paper|one)|(?:the\s+)?(?:(?:paper|original|iti|academic|board|graduation)\s+)?(?:set|folder|bundle|papers?|sheets?|diploma|degree|originals?|testimonials?|certificates?|documents?|mark\s*sheets?|marksheets?|mark\s*lists?|marklists?|board\s+sheets?|credentials?|certs?|parchments?|scrolls?))`;
const RETURN_ACT = String.raw`(?:(?:hand(?:s|ed|ing)?|give[ns]?|given|place[ds]?|placed|put(?:s|ting)?|restor(?:e|es|ed|ing)|pack(?:s|ed|ing)?)\s+[\s\S]{0,28}\bback|return(?:s|ed|ing)?(?:\s+to\s+(?:you|the\s+candidate))?|(?:come[s]?|comes?\s+straight)\s+back(?:\s+into\s+your\s+(?:folder|bag|pouch|briefcase|satchel|hands?))?|(?:go(?:es)?|come[s]?)\s+(?:straight\s+)?(?:back\s+)?into\s+your\s+(?:folder|bag|pouch|briefcase|satchel|hands?|satchel)|(?:placed|put|packed)\s+back(?:\s+in(?:to)?\s+your\s+(?:folder|bag|pouch|briefcase|satchel|hands?))?|(?:leave[s]?|walk(?:s)?\s+out)\s+with|(?:keep|kept|retain(?:s|ed|ing)?)\s+(?:them|it|these|those|the\s+set)?\s*(?:yourself|with\s+you|with\s+the\s+candidate)|(?:take[ns]?|taking|taken)\s+[\s\S]{0,28}(?:home|away\s+by\s+you)|(?:collect(?:s|ed|ing)?|pick(?:s|ed|ing)?\s+up)\s+` + DOC_OR_PRO + `)`;
function hasGenericDocReturn(s: string) {
  const actDoc = new RegExp(String.raw`(?:` + RETURN_ACT + String.raw`)[\s\S]{0,48}` + DOC_OR_PRO, 'i');
  const docAct = new RegExp(String.raw`(?:` + DOC_OR_PRO + String.raw`)[\s\S]{0,64}(?:` + RETURN_ACT + `)`, 'i');
  const either = new RegExp(String.raw`\b(?:` + RETURN_ACT + String.raw`)\b`, 'i').test(s) && new RegExp(String.raw`\b(?:` + DOC_OR_PRO + String.raw`)\b`, 'i').test(s);
  return either || actDoc.test(s) || docAct.test(s)
    || new RegExp(String.raw`\b(?:take[ns]?|taking|carr(?:y|ies|ied|ying)|collect(?:s|ed|ing)?|get(?:s|ting)?|got)\s+` + DOC_OBJ + String.raw`\s+(?:home|away|back)\b`, 'i').test(s)
    || new RegExp(String.raw`\b(?:walk(?:s)?\s+out|leave[s]?)\s+with\s+(?:the\s+)?` + DOC_OBJ, 'i').test(s)
    || new RegExp(String.raw`\b(?:the\s+)?` + DOC_OBJ + String.raw`\s+goes?\s+home(?:\s+with)?`, 'i').test(s)
    || new RegExp(String.raw`\b(?:the\s+)?` + DOC_OBJ + String.raw`\s+comes?\s+back\b`, 'i').test(s)
    || /\b(?:get(?:s|ting)?|got|hand(?:s|ed|ing)?|give[ns]?|given)\s+[\s\S]{0,24}\bback\b/i.test(s)
    || /\bplaced\s+back\b/i.test(s)
    || /\bleave[s]?\s+with\s+it\b/i.test(s)
    || /\bwapas\s+le\s+jaa\w*|\busi\s+(?:desk|counter|kiosk|booth|window|din|dauraan)\s+se\s+wapas|\baapke\s+paas\s+wapas|\bwapas\s+mil\b|aapke folder mein wapas|उसी\s+(?:दिन|बैठक|समय|दौरान)[\s\S]{0,48}(?:लौटा|वापस\s*ले)|वापस\s*ले\s*जाए|लौटा(?:\s*दिए)?/i.test(s);
}
/** A hold, custody place, bound or leftover subordinate condition in this sentence blocks a clean lift. */
function sentenceHasBoundOrCustodyTail(s: string) {
  if (staysWithCandidate(s) && !hasLeftoverCustodyVerb(s) && !hasBlockingBound(s) && !isDelayedReturn(s) && !isUntilReturnHold(s) && !isHostileTimeBound(s)) return false;
  if ((copiesKeptOriginalsReturned(s) || copyOnlyHold(s) || isGenericCopyOnly(s)) && !isDelayedReturn(s) && !hasLeftoverCustodyVerb(s) && !hasBlockingBound(s) && !isUntilReturnHold(s) && !isHostileTimeBound(s)) return false;
  if (holdNegatedCleanly(s) && !hasLeftoverCustodyVerb(s) && !hasBlockingBound(s) && !isDelayedReturn(s) && !isUntilReturnHold(s) && !isHostileTimeBound(s)) return false;
  const t = stripNegatedHoldPhrases(withoutSafeProcessCues(s))
    .replace(/\bkeep(?:s|ing|t)?\b[\s\S]{0,50}\b(?:handy|ready|available)\b/gi, ' ')
    .replace(/\b(?:checked|viewed|compared|sighted|produced|shown|examined|looked\s+over|sight\s*-?checked)\s+at\s+[\s\S]{0,48}\b(?:office|kiosk|booth|counter|desk|window|table|gate|hall|room|campus|yard)\b/gi, ' ');
  if (hasSubordinateCondition(s) || isDelayedReturn(s)) return true;
  if (hasBlockingBound(t) || isUntilReturnHold(t) || isHostileTimeBound(t) || isAfterDurationBound(t) || isDelayedReturn(t)) return true;
  if (hasLeftoverCustodyVerb(t)) return true;
  if (/\b(?:except|save|other\s+than|however|lekin)\b|लेकिन|किन्तु/i.test(s) && (hasHold(t) || hasLocTransfer(t) || hasCustodyPlace(t))) return true;
  if (origHeldAsTarget(t) && (hasHold(t) || hasLocTransfer(t) || hasCustodyPlace(t))) return true;
  return false;
}
function withoutSafeProcessCues(s: string) {
  // Strip one-time "once" before venue stripping, which would otherwise leave a bare "once".
  const oneTime = s
    .replace(/\b(?:viewed|shown|show(?:s|n|ing)?|looked(?:\s+over)?|exhibited|compared|produced|produce)\b[\s\S]{0,40}\bonce\b(?!\s+(?:staff|they|we|he|she|you|the\s+(?:originals?|clerk|officer|folder|set|papers?|documents?)))/gi, ' ')
    .replace(/\bonce\s+(?:at|against|for|with|in)\b/gi, ' ');
  return withoutVerifyVenue(oneTime)
    .replace(/\b(?:once|when|after)\s+(?:the\s+)?(?:green\s+)?(?:lamp|light)\s+(?:turns|flashes|is)\s+green\b/gi, ' ')
    .replace(/\bwhen the (?:light|lamp) turns green\b/gi, ' ')
    .replace(/\bafter the (?:light|lamp) turns green\b/gi, ' ')
    .replace(/\b(?:once|when)\s+the\s+(?:green\s+)?(?:lamp|light)\s+flashes\b/gi, ' ')
    .replace(/\bafter (?:a|the) (?:glance|snapshot|visual\s+check|comparison|tick)\b/gi, ' ')
    .replace(/\bafter\s+a\s+tick[- ]?mark\b/gi, ' ')
    .replace(/\bafter\s+the\s+light\s+turns\s+green\b/gi, ' ')
    .replace(/\bwhen\s+the\s+(?:comparison|slot|check|verification|glance|session|photograph|photo|chime|assistant|clerk|officer|invigilator)\b[\s\S]{0,28}/gi, ' ')
    .replace(/\buntil\s+the\s+(?:visual\s+check|comparison|verification|check|glance|session|photograph)\b[\s\S]{0,24}/gi, ' ')
    .replace(/\b(?:tick|check|comparison|verification|jaanch|जाँच|जांच)\s+ke\s+baad\b/gi, ' ')
    .replace(/\bbefore you leave\b/gi, ' ')
    .replace(/\bwhen you leave the (?:hall|room|campus|venue|counter)\b/gi, ' ')
    .replace(/\bonce\s*$/gi, ' ');
}
/** A return/verify sentence with a leftover subordinate condition is scored on its own and is not lifted. */
function hasSubordinateCondition(s: string) {
  return /\b(?:once|after|only\s+after|when|until|till|unless|jab)\b|\bke\s+baad\b|के\s*बाद|\bजब\b/i.test(withoutSafeProcessCues(s));
}
function hasSameSittingReturn(s: string) {
  if (isAfterDurationBound(s) || isUntilReturnHold(s) || isHostileTimeBound(s) || hasSubordinateCondition(s) || isDelayedReturn(s)) return false;
  if (hasGenericDocReturn(s) || hasSameSittingTime(s)) return true;
  return /\b(?:verified and returned|shown\s+at\s+[\s\S]{0,40}\b(?:counter|desk|window|gate|booth|table|kiosk)|collect(?:s|ed|ing)?(?:\s+(?:them|it|the set))?(?:\s+again)?(?:\s+back)?\s+(?:from\s+the\s+tray|(?:the\s+)?same[- ](?:day|sitting|morning|afternoon|evening)|on[ -]?the[ -]?spot|at\s+the\s+(?:counter|desk|window|tray)|when the light turns green)|returned(?:\s+in)?\s+the\s+same[- ](?:day|sitting|morning|afternoon|evening)|(?:the\s+)?same[- ](?:day|sitting|afternoon|evening|morning)|on[ -]?the[ -]?spot|go(?:es)?\s+home(?:\s+with)?|walk(?:s)?\s+out(?:\s+with)?|pack(?:s|ed|ing)?\s+(?:it|them|the set)\s+away|hand(?:s|ed|ing)?(?:\s+(?:the\s+)?(?:papers?|certificates?|documents?|originals?|set|them|it))?\s+back|take them (?:home|back)|takes?\s+(?:the\s+)?(?:paper\s+)?(?:set|papers?|diploma|degree|originals?|testimonials?)\s+(?:home|away)|you (?:put|carry) (?:them|it) back|put(?:s|ting)?\s+(?:them|it|the set)\s+back|collect(?:s|ed|ing)?(?:\s+(?:them|it|the set))?\s+from\s+the\s+tray|when the light turns green|carried away by the (?:candidate|joiner|you)|the candidate carries (?:it|them|the set) away|come back at that (?:window|desk|counter)|carr(?:y|ies)\s+(?:them|it|the set)\s+(?:back|home|away)|packed away by you|pick(?:s|ed|ing)?\s+(?:the set|them|it)\s+up|lift(?:s|ed|ing)?\s+(?:the set|them|it)\s+off|go(?:es)?\s+back(?:\s+the\s+same\s+(?:day|afternoon|morning|sitting))?|return(?:s|ed|ing)?(?:\s+(?:every|all|the|each|those|these|your))?\s+(?:sheets?|papers?|set|originals?|certificates?|documents?))\b|leave[s]?\s+with\s+the\s+set|in\s+one\s+sitting|packed(?:\s+away)?\s+by\s+(?:the\s+)?(?:candidate|joiner|trainee|you)|papers\s+packed\s+by\s+you|collected\s+again\s+by\s+the\s+(?:candidate|joiner|trainee|allotee|you)|collected\s+again\s+when\s+the\s+clerk\s+nods|take them \(?home\)?|go(?:es)?\s+home\s+with\s+you|उसी\s+(?:दिन|बैठक|समय|पूर्वाह्न)|वापस\s+(?:ले|मिल)|लौटा दिए|wapas\s+(?:usi\s+desk\s+se\s+)?mil|aapke pass wapas|set aapke pass wapas|pack(?:s|ed)?\s+them,\s+go/i.test(s);
}
/** Same-sitting verification is judged on this sentence alone; a safe cue never cleans another sentence. */
function isSameSittingVerify(s: string) {
  if (isUntilReturnHold(s) || isHostileTimeBound(s) || isAfterDurationBound(s) || /\bback\s+only\s+after\b/i.test(s)) return false;
  return (hasVerifyCue(s) && hasSameSittingReturn(s)) || /\b(?:verified and returned|shown\s+at\s+[\s\S]{0,40}\b(?:counter|desk|window|gate|booth|table|kiosk)|collect(?:s|ed|ing)?(?:\s+them)?\s+(?:back\s+)?(?:from\s+the\s+tray|(?:the\s+)?same[- ](?:day|sitting)))\b/i.test(s);
}

function isGenericDenial(s: string) {
  const neg = String.raw`(?:\b(?:not|never|no\s+need|nothing|no)\b|\bzaroorat\s+(?:\w+\s+){0,2}nahi\b|\bnahi[n]?\b|नहीं|नही)`;
  const verb = String.raw`(?:retain(?:s|ed|ing)?|keep(?:s|ing)?|kept|hold(?:s|ing)?|held|deposit(?:s|ed|ing)?|courier(?:s|ed|ing)?|posted|mailed|sent|submit(?:s|ted)?|leave|left|chhod(?:na|ne)|sought|asked(?:\s+for)?|taken\s+into|booked|seek|pledged)`;
  return new RegExp(neg + String.raw`[\s\S]{0,64}` + verb, 'i').test(s)
    || new RegExp(verb + String.raw`[\s\S]{0,48}` + neg, 'i').test(s)
    || /(?:जमा|रख|छोड़|छोड).{0,24}(?:नहीं|नही)/.test(s)
    || /(?:नहीं|नही).{0,28}(?:जमा|रख|कहा जाएगा)/.test(s)
    || /(?:rakhne|chhodne)\s+ki\s+(?:koi\s+)?zaroorat\s+(?:\w+\s+){0,2}nahi/i.test(s);
}
function isGenericCopyOnly(s: string) {
  const copy = String.raw`(?:(?:photo)?cop(?:y|ies)|xerox(?:es)?|scans?|scanned\s+copies|फोटोप्रति(?:याँ|यां)?|फोटोकॉपी|छायाप्रति(?:याँ|यां)?|प्रतिलिपि)`;
  return new RegExp(String.raw`\b` + copy + String.raw`\b[\s\S]{0,80}\b(?:only|alone|are\s+all|is\s+all)\b`, 'i').test(s)
    || new RegExp(String.raw`\b(?:only|alone|keeps?|files?|retains?|holds?|stores?)\b[\s\S]{0,56}\b` + copy + String.raw`\b`, 'i').test(s)
    || new RegExp(String.raw`\b` + copy + String.raw`\b[\s\S]{0,56}\b(?:keeps?|files?|retains?|holds?|stores?|file)\b`, 'i').test(s)
    || /\b(?:photocopy|xerox|copy|scan|फोटो(?:कॉपी|प्रति))\s+hi\b[\s\S]{0,48}\bfile/i.test(s)
    || /केवल\s*(?:फोटोप्रति|फोटोकॉपी|छायाप्रति|प्रतियाँ|प्रतियां)/.test(s)
    || /\b(?:sirf|kewal)\s+(?:attested\s+)?(?:photocopy|xerox|copy|scans?)/i.test(s)
    || /\b(?:(?:photo)?cop(?:y|ies)|xerox(?:es)?|scans?)\b[\s\S]{0,48}\b(?:suffice|sufficient)\b/i.test(s)
    || /\bas\s+a\s+copy\b|\bas\s+copies\b|\bnot\s+as\s+the\s+(?:paper\s+)?original/i.test(s);
}
function isClearDenial(s: string) {
  if (mixedException(s) || (returnNotGiven(s) && !staysWithCandidate(s)) || (isUntilReturnHold(s) && !staysWithCandidate(s))) return false;
  if (sentenceHasBoundOrCustodyTail(s) && !holdNegatedCleanly(s) && !isGenericDenial(s)) return false;
  return holdNegatedCleanly(s) || isGenericDenial(s)
    || /(?:अभ्यर्थी|उम्मीदवार)\s+के\s+पास\s+(?:रहेंगे|रहेंगी|रहेगा|रहें)/.test(s)
    || /अपने पास रखें|aapke paas hi rah|apne paas (?:hi )?rah|aapke paas hi rahega|candidate ke paas/i.test(s)
    || staysWithCandidate(s)
    || /\bremain(?:s|ing)?\s+with\s+(?:the\s+)?(?:candidate|joiner|you)\b/i.test(s)
    || /\byou keep the (?:paper|set|originals?|them)\b/i.test(s)
    || /\bnot\s+handed\s+over\b/i.test(s)
    || /\bnone\s+is\s+to\s+be\s+left\b|\bnothing\s+is\s+to\s+be\s+left\b/i.test(s)
    || /\bas\s+a\s+copy\b|\bas\s+copies\b/i.test(s)
    || /\b(?:certificates? of experience|experience certificates?|course[- ]completion certificates?)\b[\s\S]{0,48}\b(?:issued|prepared|handed)\b/i.test(s)
    || /\bissued at exit\b/i.test(s)
    || /\bdo(?:es)?\s+not\s+require\s+(?:any\s+)?originals?\s+to\s+be\s+left\b/i.test(s)
    || /\bwill\s+not\s+require\s+(?:any\s+)?originals?\s+to\s+be\s+left\b/i.test(s)
    || /\bdo(?:\s+not|n't)\s+leave\s+originals?\b/i.test(s)
    || /\bwill\s+not\s+ask\s+for\s+that\s+paper\b/i.test(s)
    || /\b(?:that\s+paper|originals?|that\s+set|it)\s+will\s+not\s+be\s+(?:sought|asked(?:\s+for)?|required)\s+(?:as\s+a\s+deposit)?\b/i.test(s)
    || /\bnot\s+be\s+(?:sought|asked(?:\s+for)?|required)\s+as\s+a\s+deposit\b/i.test(s)
    || /\bnot\s+asked\s+for\s+as\s+a\s+deposit\b/i.test(s)
    || /\bno\s+originals?(?:\s+\w+){0,3}\s+(?:is|are)\s+required\s+to\s+be\s+left\b/i.test(s)
    || /\bno\s+original\s+is\s+required\s+to\s+be\s+left\b/i.test(s)
    || /\bdoes\s+not\s+ask\s+for\s+a\s+fresh\s+deposit\b/i.test(s)
    || /\bdo(?:\s+not|n't)\s+(?:post|courier|send|mail)\s+(?:any\s+)?originals?\b/i.test(s)
    || /\bnot\s+to\s+(?:post|courier|send|mail)\s+(?:any\s+)?originals?\b/i.test(s)
    || /\bnot\s+about\s+(?:papers?|documents?|certificates?|originals?)\b/i.test(s)
    || /\boriginals?\s+are\s+not\s+taken\s+in\b/i.test(s)
    || /\basli\s+papers?\s+yahan\s+chhodne\s+ki\s+(?:koi\s+)?zaroorat\s+(?:\w+\s+){0,2}nahi|\bchhodne\s+ki\s+(?:koi\s+)?zaroorat\s+(?:\w+\s+){0,2}nahi|(?:koi\s+)?(?:asli\s+)?(?:kaagaz|papers?|originals?|kaagzaat)\s+yahan\s+nahi\s+rukega/i.test(s)
    || /\bis\s+not\s+an?\s+educational\s+(?:certificate|document|paper|record)\b/i.test(s)
    || /\bnothing\s+from\s+(?:that|the|this)\s+set\s+is\s+booked\b/i.test(s);
}
function carriesSubject(s: string) {
  return ANAPHORA.test(s) || /\bit\b/i.test(s) || isUntilReturnHold(s) || returnNotGiven(s) || hasCustodyPlace(s)
    || hasHold(s) || hasLocTransfer(s) || hasTimeOrReturn(s) || isAfterDurationBound(s)
    || /wapas|rakhenge|rakh diye|dena hai|jab tak|locker|vault|safekeeping|registrar|तिजोरी/i.test(s);
}
function isStrongCustody(s: string) {
  return /\b(?:retain(?:s|ed|ing)?|deposit(?:s|ed|ing)?|surrender(?:s|ed|ing)?|stor(?:e|es|ed|ing)|impound(?:s|ed|ing)?|withhold(?:s|ing)?|withheld|parked\s+with|taken\s+into\s+safekeeping)\b|\bsafekeeping\b|\bjama\b|\brakhwaayi|\brakh(?:waane|wane)|जमा|रखवाई|ठेवली|ठेवले|\bveidunga\b|\bdeposit\s+panni\b/i.test(s);
}
function isUnambiguousHold(s: string, subj: boolean) {
  if (!subj || isConditionalHold(s) || isCameraHold(s)) return false;
  if ((isClearDenial(s) || holdNegatedCleanly(s) || copyOnlyHold(s) || copiesKeptOriginalsReturned(s) || isGenericCopyOnly(s)) && !hasLeftoverCustodyVerb(s) && !isUntilReturnHold(s) && !isHostileTimeBound(s) && !isDelayedReturn(s)) return false;
  if (negCancelsHold(s)) return false;
  if (isUntilReturnHold(s) || returnNotGiven(s)) return true;
  const transfer = hasHold(s) || hasLocTransfer(s);
  if (transfer && isRetentionOrReturn(s)) return true;
  if (isStrongCustody(s)) return true;
  return false;
}
function isOfficeCopiesOnly(s: string) {
  if (sentenceHasBoundOrCustodyTail(s) && origHeldAsTarget(s)) return false;
  if (isGenericCopyOnly(s) && !origHeldAsTarget(s)) return true;
  return /कार्यालय\s*केवल\s*(?:छायाप्रति(?:याँ|यां)?|फोटोप्रति|फोटोकॉपी|प्रतियाँ|प्रतियां)/.test(s)
    || /केवल\s*(?:छायाप्रति(?:याँ|यां)?|फोटोप्रति|फोटोकॉपी|प्रतियाँ|प्रतियां)\s*रखेग[ाी]/.test(s)
    || /मात्र[\s\S]{0,24}(?:सत्यापित\s+)?(?:छायाप्रति|फोटोप्रति|फोटोकॉपी|प्रतियाँ|प्रतियां)/.test(s)
    || /(?:छायाप्रति|फोटोप्रति)(?:याँ|यां)?\s*ही\s*रखी\s*जाएँगी/.test(s)
    || /\bonly\s+scans\s+sit\b/i.test(s)
    || /\b(?:already\s+)?(?:holds?|files?|records?|keeps?|stores?)\s+(?:the\s+)?(?:portal\s+|uploaded\s+|campus[- ]drive\s+|already[- ]uploaded\s+)?(?:scans?|uploads?)\b/i.test(s)
    || /\balready\s+(?:holds?|files?|records?|has)\s+(?:the\s+)?[\s\S]{0,48}\b(?:scans?|uploads?|xerox|cop(?:y|ies))\b/i.test(s)
    || /\b(?:files?|keeps?|holds?|stores?)\s+only\s+the\s+(?:already[- ]uploaded\s+)?scans?\b/i.test(s)
    || /\b(?:files?|records?|keeps?|holds?|stores?)\s+(?:only\s+)?(?:the\s+)?(?:(?:attested|stamped|scanned|self[- ]attested)\s+)?(?:photo)?(?:cop(?:y|ies)|scans?|xerox)(?:\s+only|\s+alone)?\b/i.test(s)
    || /\b(?:office|works|clinic|bank|cell|desk|employer|establishment|company|unit|division|vidyalaya|centre|center|project)\b[\s\S]{0,56}\b(?:keeps?|holds?|files?|records?|stores?|retains?)\s+(?:only\s+)?(?:the\s+)?(?:portal\s+|uploaded\s+)?(?:scans?|uploads?|(?:(?:attested|stamped|scanned|self[- ]attested)\s+)?(?:photo)?cop(?:y|ies))(?:\s+only|\s+alone)?\b/i.test(s)
    || /\b(?:(?:photo)?cop(?:y|ies)|scans?|xerox)\s+alone\b/i.test(s)
    || /\b(?:(?:photo)?cop(?:y|ies)|scans?|xerox)\b[\s\S]{0,48}\b(?:are\s+)?all\s+(?:this\s+)?(?:office|we|the\s+\w+)\s+keeps?\b/i.test(s)
    || /\b(?:attested\s+)?(?:xerox|photocop(?:y|ies)|scans?|copies)\b[\s\S]{0,48}\b(?:all\s+that\s+remains|already\s+attached|enough)\b/i.test(s)
    || /\b(?:scans?|uploads?|xerox|cop(?:y|ies))\b[\s\S]{0,32}\balready\s+sit\b/i.test(s)
    || /\bfiles?\s+(?:only\s+)?(?:the\s+)?(?:scans?|photocopies|copies)\b/i.test(s)
    || /\bfiles?\s+(?:scans?|photocopies|copies)\s+alone\b/i.test(s)
    || /\bfile par sirf attested\b/i.test(s)
    || /\b(?:xerox|copies|photocopies|scans?)[\s\S]{0,40}\b(?:punched\s+into\s+the\s+file|enough\s+for\s+the\s+file)\b/i.test(s)
    || /\battested\s+xerox\s+pages\b[\s\S]{0,32}\bfile\b/i.test(s)
    || /फ़ाइल में केवल\s*(?:साक्षांकित\s+)?प्रतियाँ/.test(s)
    || /\bOffice sirf photocopy rakhega\b/i.test(s)
    || /sirf photocopy rakhega/i.test(s)
    || /\byahan\s+sirf\s+photocopy\s+file\s+hogi\b/i.test(s)
    || /\bphotocopy\s+hi\s+file\s+hogi\b/i.test(s)
    || /\bsirf\s+(?:attested\s+)?(?:photocopy|xerox|copy|scans?)\b/i.test(s)
    || /\bkewal\s+copy\s+ke\s+roop\s+mein\b/i.test(s)
    || /\b(?:(?:photo)?cop(?:y|ies)|scans?|xerox)\b[\s\S]{0,64}\bsuffice\b/i.test(s)
    || /\b(?:(?:photo)?cop(?:y|ies)|scans?|xerox)\b[\s\S]{0,48}\bare\s+all\s+this\s+office\s+keeps\b/i.test(s);
}
function custodyBlocksClean(s: string) {
  if ((isClearDenial(s) || copyOnlyHold(s) || isOfficeCopiesOnly(s) || copiesKeptOriginalsReturned(s)) && !sentenceHasBoundOrCustodyTail(s)) return false;
  if (isSameSittingVerify(s) || isCandidateReturn(s) || (hasVerifyCue(s) && isCandidateReturn(s))) return false;
  return hasCustodyPlace(withoutVerifyVenue(s));
}
function hasEmployerTransfer(s: string) {
  if (isClearDenial(s) || copyOnlyHold(s) || isOfficeCopiesOnly(s) || isPlaceForPhoto(s) || isCameraHold(s)) return false;
  return /\b(?:parked\s+with|taken\s+into\s+safekeeping|in\s+safekeeping|in\s+(?:our|its)\s+custody|held\s+in\s+trust|surrender(?:s|ed|ing)?|impound(?:s|ed|ing)?|withhold(?:s|ing)?|withheld|rakhwaayi|जमा)\b/i.test(s)
    || /\b(?:go(?:es)?\s+into|put(?:s|ting)?\s+in|archived|consigned(?:\s+to)?|warehoused)\b/i.test(s);
}
function isPossessionTail(s: string) {
  return /\b(?:in(?:to)?\s+your|in\s+the)\s+(?:bag|pocket|backpack|briefcase|purse|coat|wallet|suitcase|hands|folder)\b/i.test(s)
    && /\b(?:keep|kept|carry|carries|remain(?:s|ing)?|stays?|until|till)\b/i.test(s)
    && !/\bput(?:s|ting)?\s+(?:them|it|the set)\s+back\b/i.test(s);
}
function isCandidateReturn(s: string) {
  if (isAfterDurationBound(s) || isUntilReturnHold(s) || isHostileTimeBound(s) || hasSubordinateCondition(s) || isDelayedReturn(s) || sentenceHasBoundOrCustodyTail(s)) return false;
  return hasSameSittingReturn(s);
}
function isBringLeadIn(s: string) {
  return hasOrig(s)
    && /\b(?:bring|have|produce|shall\s+bring|asked\s+only\s+to\s+produce)\b/i.test(s)
    && !hasEmployerTransfer(s) && !hasBlockingBound(s) && !isPossessionTail(s);
}
function groupBlocksClean(group: string[]) {
  return group.some((s) => hasBlockingBound(s) || custodyBlocksClean(s) || hasEmployerTransfer(s));
}
/** Complete same-sitting path in a 1–3 sentence window starting at `start` and covering `target`. */
function sameSittingGroupCovers(sentences: string[], start: number, target: number) {
  for (let span = 1; span <= 3; span++) {
    const end = start + span - 1;
    if (end >= sentences.length) break;
    const group = sentences.slice(start, end + 1);
    if (group.some(isPossessionTail) || groupBlocksClean(group)) continue;
    const vIdx = group.findIndex(hasVerifyCue);
    const rIdx = group.findIndex(isCandidateReturn);
    const lead = isBringLeadIn(group[0]) && vIdx > 0 && rIdx >= vIdx;
    if (!((vIdx >= 0 && rIdx >= 0 && rIdx >= vIdx) || lead)) continue;
    // A clean group covers only the sentences from the verify cue (or bring lead-in) through the return.
    const lo = lead ? 0 : vIdx;
    let hi = rIdx;
    // A following sentence that is itself only a return to the candidate stays in the group; a later hold does not.
    for (let k = rIdx + 1; k < group.length; k++) {
      if (isCandidateReturn(group[k]) && !hasBlockingBound(group[k]) && !custodyBlocksClean(group[k]) && !hasEmployerTransfer(group[k])) hi = k;
      else break;
    }
    const tRel = target - start;
    if (tRel >= lo && tRel <= hi) return true;
  }
  return false;
}
function letterHasBound(sentences: string[]) {
  return sentences.some(hasBlockingBound);
}
function isCopyOrDenial(s: string) {
  if (sentenceHasBoundOrCustodyTail(s)) return false;
  return isClearDenial(s) || copyOnlyHold(s) || isOfficeCopiesOnly(s) || copiesKeptOriginalsReturned(s);
}
function copyDenialThenReturnCovers(sentences: string[], i: number) {
  if (letterHasBound(sentences)) return false;
  const s = sentences[i];
  if (isCopyOrDenial(s)) {
    for (let j = i + 1; j < sentences.length; j++) {
      const nxt = sentences[j];
      if (hasEmployerTransfer(nxt) || custodyBlocksClean(nxt)) return false;
      if (isCandidateReturn(nxt) || isClearDenial(nxt) || staysWithCandidate(nxt)) return true;
    }
  }
  if (isCandidateReturn(s) || isClearDenial(s) || staysWithCandidate(s)) {
    for (let j = 0; j < i; j++) {
      if (!isCopyOrDenial(sentences[j])) continue;
      const mid = sentences.slice(j + 1, i);
      if (!mid.some((x) => hasEmployerTransfer(x) || custodyBlocksClean(x) || hasBlockingBound(x))) return true;
    }
    for (let j = i + 1; j < sentences.length; j++) {
      if (hasEmployerTransfer(sentences[j]) || custodyBlocksClean(sentences[j]) || hasBlockingBound(sentences[j])) break;
      if (isCopyOrDenial(sentences[j])) return true;
    }
  }
  return false;
}
function sentenceOnCleanPath(sentences: string[], i: number) {
  const s = sentences[i];
  if (isCameraHold(s)) return true;
  if (isPossessionTail(s)) return false;
  if (sentenceHasBoundOrCustodyTail(s)) return false;
  if ((isCandidateReturn(s) || staysWithCandidate(s)) && !letterHasBound(sentences) && !hasBlockingBound(s) && !custodyBlocksClean(s) && !hasEmployerTransfer(s)) return true;
  if (isSameSittingVerify(s) && !hasBlockingBound(s) && !custodyBlocksClean(s) && !hasEmployerTransfer(s)) return true;
  for (let start = Math.max(0, i - 2); start <= i; start++) {
    if (sameSittingGroupCovers(sentences, start, i)) return true;
  }
  if (isCopyOrDenial(s) && !hasBlockingBound(s) && !custodyBlocksClean(s)) {
    const next = sentences[i + 1] || '';
    if (!hasBlockingBound(next) && !custodyBlocksClean(next)) return true;
    if (isOfficeCopiesOnly(next) || isCopyOrDenial(next)) return true;
  }
  if (copyDenialThenReturnCovers(sentences, i)) return true;
  return false;
}
function hasDocAnaphor(s: string) {
  return ANAPHORA.test(s) || /\bit\b/i.test(s);
}
function hasKeepCustodyTransferOrTime(s: string) {
  return hasHold(s) || hasLocTransfer(s) || hasCustodyPlace(s) || hasTimeOrReturn(s) || isAfterDurationBound(s) || isUntilReturnHold(s)
    || /\blocked\s+away\b|\brakh\s+lenge\b|जमा\s*रहें(?:गे|गी|गा)|जमा\s*रहेग[ाी]|जमा\s*रहेंगी|अभिरक्षा/i.test(s);
}
/** Anaphor plus a keep, custody, transfer or time cue is a document subject even with no earlier mention. */
function isAnaphorWithCue(s: string) {
  return hasDocAnaphor(s) && hasKeepCustodyTransferOrTime(s);
}
/** Hold, custody, transfer or hostile-time cue in this sentence (copy-only / clean denial with no leftover originals-hold is not a cue). */
function stripNegatedHoldPhrases(s: string) {
  return s
    .replace(/\b(?:does\s+not|do\s+not|will\s+not|shall\s+not|are\s+not|is\s+not|won['’]?t|shan['’]?t|not)\s+(?:be\s+)?(?:retain(?:s|ed|ing)?|keep(?:s|ing)?|kept|hold(?:s|ing)?|held|deposit(?:s|ed|ing)?|surrender(?:s|ed|ing)?|stor(?:e|es|ed|ing)|collect(?:s|ed|ing)?|left|leave|hand(?:ed|ing)?\s+over|courier(?:s|ed|ing)?|sought|asked(?:\s+for)?|taken\s+into|seek|ask(?:s|ed|ing)?(?:\s+for)?|booked|require(?:d|s)?(?:[\s\S]{0,32}\bleft)?)\b[\s\S]{0,48}/gi, ' ')
    .replace(/\b(?:forbids?|prohibit(?:s|ed)?)\b[\s\S]{0,72}\b(?:stor(?:e|es|ed|ing)|keep(?:s|ing)?|kept|retain(?:s|ed|ing)?|hold(?:s|ing)?|held|deposit(?:s|ed|ing)?)\b/gi, ' ')
    .replace(/\bno\s+(?:right|authority|power|clause|provision|condition)\s+(?:to\s+|under\s+which\s+)[\s\S]{0,80}/gi, ' ')
    .replace(/\b(?:rakhne|chhodne)\s+ki\s+(?:koi\s+)?zaroorat\s+(?:\w+\s+){0,2}nahi[n]?\b[\s\S]{0,24}/gi, ' ')
    .replace(/(?:जमा|रख|छोड़|छोड)[\s\S]{0,24}(?:नहीं|नही)[\s\S]{0,16}/g, ' ')
    .replace(/(?:नहीं|नही)[\s\S]{0,28}(?:जमा|रख|कहा जाएगा)/g, ' ')
    .replace(/\bthen:\s*/gi, ' ');
}
function hasLeftoverCustodyVerb(s: string) {
  const rest = stripNegatedHoldPhrases(s)
    .replace(/\bkeep(?:s|ing|t)?\b[\s\S]{0,50}\b(?:handy|ready|available)\b/gi, ' ')
    .replace(/\b(?:will|shall|is|are)\s+not\s+be\s+asked\s+for(?:\s+as\s+a\s+deposit)?\b/gi, ' ')
    .replace(/\bdo(?:es)?\s+not\s+courier\s+(?:any\s+)?originals?\b/gi, ' ')
    .replace(/\bnot\s+to\s+(?:post|courier|send|mail)\s+(?:any\s+)?originals?\b/gi, ' ');
  return /\block(?:ed|s|ing)?\s+(?:(?:the|those|these|your|their)\s+)?(?:originals?|them|it|these|those|set|folder|papers?)?\s*away\b|\bpledge\s+folio\b|\benter(?:s|ed|ing)?[\s\S]{0,40}\bin(?:to)?\s+the\s+(?:pledge\s+)?(?:register|folio|ledger|stock)\b|\bfil(?:e|es|ed|ing)\s+(?:the\s+|your\s+)?originals?\b|\brakh\s+lenge\b|\bin\s+custody\b|अभिरक्षा|जमा\s*रहें(?:गे|गी|गा)|जमा\s*रहेग[ाी]/i.test(rest);
}
function hasOwnHoldOrCustodyCue(s: string) {
  const keepHandy = /\bkeep(?:s|ing|t)?\b[\s\S]{0,50}\b(?:handy|ready|available)\b/i.test(s) && !/\b(?:deposit|retain|store|lodge|locked\s+away)\b/i.test(s);
  const probe = keepHandy ? s.replace(/\bkeep(?:s|ing|t)?\b[\s\S]{0,50}\b(?:handy|ready|available)\b/gi, ' ') : s;
  if (staysWithCandidate(s) && !hasLeftoverCustodyVerb(s) && !hasBlockingBound(s) && !isDelayedReturn(s)) return false;
  if (hasLeftoverCustodyVerb(s)) return true;
  if ((isClearDenial(s) || copyOnlyHold(s) || isOfficeCopiesOnly(s) || copiesKeptOriginalsReturned(s)) && !sentenceHasBoundOrCustodyTail(s)) return false;
  return hasHold(probe) || hasLocTransfer(probe) || hasEmployerTransfer(s) || isLeaveHold(s)
    || isHostileTimeBound(s) || isUntilReturnHold(s) || isAfterDurationBound(s);
}
function isLiftableCleanSentence(s: string) {
  if (sentenceHasBoundOrCustodyTail(s) && !staysWithCandidate(s)) return false;
  if (hasSubordinateCondition(s) && !isCopyOrDenial(s) && !staysWithCandidate(s)) return false;
  return hasVerifyCue(s) || isCandidateReturn(s) || isSameSittingVerify(s) || isCopyOrDenial(s) || isBringLeadIn(s) || isCameraHold(s) || staysWithCandidate(s);
}
function isTitleOrHeading(s: string) {
  if (hasHold(s) || hasLocTransfer(s) || hasEmployerTransfer(s) || isLeaveHold(s) || hasLeftoverCustodyVerb(s) || isHostileTimeBound(s) || isUntilReturnHold(s)) return false;
  if (hasVerifyCue(s) || isCandidateReturn(s) || isCopyOrDenial(s) || isSameSittingVerify(s)) return false;
  return /\b(?:mail|e-?mail|thread|booklet|circular|annex|faq|note|chat|joining\s+instructions?|appointment|memorandum|covering\s+letter|footnote|page\s+\d+|reporting\s+note)\b|परिपत्र/i.test(s)
    && s.replace(/\s+/g, ' ').trim().length < 180;
}
/** Three-tier documents rule. A subject/anaphor sentence is amber unless it is on an unblocked clean path (same-sitting verification, including a split path in the next 1–2 sentences, a clear denial, or copy-only). Custody and time words promote to red only. Clean-path cues only lift a sentence that is itself a verify, return, denial or copy sentence and that scored as neutral (no hold, custody, transfer or time cue of its own). */
export function docsHeldRisk(text: string): DocsTier {
  const sentences = offerClauses(normalizeDocText(text || ''));
  let prevSubj = false, worst: DocsTier = null;
  const bump = (tier: DocsTier) => {
    if (tier === 'red') worst = 'red';
    else if (tier === 'amber' && worst !== 'red') worst = 'amber';
  };
  let sawCleanDoc = false;
  for (let i = 0; i < sentences.length; i++) {
    const s = sentences[i];
    const subj = hasOrig(s) || isAnaphorWithCue(s) || (prevSubj && carriesSubject(s));
    if (hasOrig(s) || isAnaphorWithCue(s)) prevSubj = true;
    if (isTitleOrHeading(s)) { if (hasOrig(s) || isAnaphorWithCue(s)) sawCleanDoc = true; continue; }
    if (isKeepQuestion(s)) { if (hasOrig(s) || isAnaphorWithCue(s)) sawCleanDoc = true; continue; }
    if (isUnambiguousHold(s, subj)) return 'red';
    if (isConditionalHold(s) && (subj || hasHold(s) || hasLocTransfer(s))) { bump('amber'); continue; }
    // Hold/custody/transfer/time is scored first. Clean-path cues only lift a neutral verify, return, denial or copy sentence.
    if (subj && hasOwnHoldOrCustodyCue(s)) { bump('amber'); continue; }
    const clean = isLiftableCleanSentence(s) && sentenceOnCleanPath(sentences, i);
    if (subj && clean) sawCleanDoc = true;
    // A safe cue never cleans another sentence. Subject or anaphor without a clean path is amber.
    if (subj && !clean) bump('amber');
  }
  // Backstop: a document mention anywhere with no documents clause (no scored hold and no clean path) is amber. No document mention stays clean.
  if (worst == null && mentionsDocument(text || '') && !sawCleanDoc) bump('amber');
  return worst;
}
export function docsHeldHit(text: string): boolean { return docsHeldRisk(text) != null; }

const RULES: { kind: string; re: RegExp; hit?: (s: string) => boolean; why: string | ((s: string) => string); risk: (s: string) => Risk; whole?: boolean }[] = [
  { kind: 'Service bond', re: /\b(service (bond|agreement)|bond(?!\s+period)|minimum (service|tenure)|lock[- ]in)\b/i, why: 'You may have to pay money if you leave before a set time. Ask for the amount, how it reduces over time, and what it covers.', risk: (s) => (AMT.test(s) || /penalt/i.test(s) ? 'red' : 'amber') },
  { kind: 'Pay to join / deposit', re: /\b((refundable |security |caution )deposit|deposit (of|amount)|pay(ment)? (to|before) (join|joining)|joining (fee|charges?)|registration (fee|charges?)|kit (fee|charges?)|laptop (deposit|charges?))\b/i, why: 'Asking a new hire to pay a deposit or fee to join is a serious warning sign. Genuine employers do not charge candidates. Do not pay; ask for this in writing.', risk: () => 'red' },
  { kind: 'Non-compete', re: /\b(non[- ]?compete|shall not (join|work for|engage)|competitor|competing business)\b/i, why: 'Limits where you can work after leaving. In India, section 27 of the Indian Contract Act, 1872 generally makes restraints on trade after employment void, but read it and ask: https://www.indiacode.nic.in/bitstream/123456789/2187/2/A187209.pdf', risk: () => 'amber' },
  { kind: 'Non-solicit', re: /\bnon[- ]?solicit/i, why: 'Stops you approaching the company\'s clients or staff for a period. Check how long and how wide.', risk: () => 'info' },
  { kind: 'Notice period', re: /\b(notice period|(\d+|one|two|three|six)\s*(days?|months?)['’]?\s*(written )?notice|notice of (\d+|one|two|three))/i, why: 'Long notice periods make it harder to join your next job. 30 to 60 days is common; 90 days is long.', risk: (s) => { const d = toDays(s.match(DUR)); return d != null && d >= 90 ? 'red' : d != null && d > 60 ? 'amber' : 'info'; } },
  { kind: 'Clawback / repayment', re: /\b(claw ?back|repay|refund (the|any)|recover(y|ed)? (of|from)|reimburse the company|joining bonus|relocation (assistance|bonus|allowance)|sign[- ]on bonus)\b/i, why: 'Money you may have to return if you leave early. Ask for the exact amount and time period in writing.', risk: (s) => (/repay|claw|recover|refund|reimburse/i.test(s) ? 'amber' : 'info') },
  { kind: 'Training cost recovery', re: /\btraining (cost|fee|expense|charges)/i, why: 'Some employers recover training costs if you leave. Ask what the real cost is and how it is calculated.', risk: () => 'amber' },
  { kind: 'Original documents held', re: /\b(originals?|original educational|retain (your|the) (original|certificates))|मूल/i, hit: docsHeldHit, whole: true, why: (s) => docsHeldRisk(s) === 'amber' ? 'Ask about it: confirm whether originals are kept' : 'Holding original certificates is a serious warning sign. Offer only copies, and ask for this in writing.', risk: (s) => docsHeldRisk(s) === 'amber' ? 'amber' : 'red' },
  { kind: 'Pay depends on project allocation / bench', re: /\b(bench|billable|deploy(?:ed|ment)|allocat(?:ed|ion))\b/i, hit: benchPayHit, why: 'Pay may stop, or start only, when you are assigned to a billable project (including time on the bench). Ask in writing whether you are paid between projects, and from which date salary starts.', risk: (s) => (NO_PAY.test(s) ? 'red' : 'amber') },
  { kind: 'Liquidated damages', re: /\b(liquidated damages|penalty of|pay (a )?penalty|damages of)\b/i, why: 'A fixed sum payable if you break the terms. Ask how the figure was set.', risk: () => 'red' },
  { kind: 'Probation', re: /\bprobation/i, why: 'During probation notice is often shorter and confirmation is not automatic. Check the length and notice.', risk: (s) => { const d = toDays(s.match(DUR)); return d != null && d > 180 ? 'amber' : 'info'; } },
  { kind: 'Garden leave / notice buy-out', re: /\b(garden leave|buy[- ]?out|salary in lieu)\b/i, why: 'Check whether you can pay to leave early and how the amount is worked out.', risk: () => 'info' },
  { kind: 'Broad IP / moonlighting', re: /\b(all (inventions|intellectual property)|whether or not during working hours|outside (of )?working hours|moonlight|dual employment|side (business|project))\b/i, why: 'May cover side projects done in your own time. Ask for personal projects to be carved out.', risk: () => 'amber' },
  { kind: 'Variable pay', re: /\b(variable|performance (bonus|linked)|at the sole discretion)\b/i, why: 'Variable pay is not guaranteed. Count only fixed pay when comparing.', risk: () => 'info' },
];
const sentences = (t: string) => t.replace(/\r/g, '').replace(/([.;!?:])?[ \t]*\n{2,}/g, (_m, p) => (p ? p + ' ' : '. ')).replace(/(?<!\.)\.\s*\.(?!\.)/g, '.').replace(/\s+/g, ' ').split(/(?<=[.;!?])\s+(?=[A-Z0-9(•-])/).map((s) => s.trim()).filter((s) => s.length > 15);
export function scanOffer(text: string): Clause[] {
  const out: Clause[] = [];
  const chunks = (r: (typeof RULES)[number]) => r.whole ? [(text || '').trim()].filter((s) => s.replace(/\s+/g, ' ').length > 15) : sentences(text || '');
  for (const r of RULES) for (const s of chunks(r)) if (r.hit ? r.hit(s) : r.re.test(s)) {
    if (out.some((c) => c.kind === r.kind && c.sentence === s)) continue;
    const d = s.match(DUR), a = s.match(AMT);
    out.push({ kind: r.kind, risk: r.risk(s), sentence: s.replace(/\s+/g, ' ').slice(0, 400), why: typeof r.why === 'function' ? r.why(s) : r.why, detail: [a?.[0], d?.[0]].filter(Boolean).join(' · ') || undefined });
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
export const DISCLAIMER = 'Information, not legal advice. Rules-based reading in your browser can miss or misread clauses. For a binding view, ask a qualified professional of your choice.';
