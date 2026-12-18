// Decode HTML entities in titles and URLs before storing or rendering (fixes "&amp;amp;" links, t488u). No imports so the server and scripts can load it. Akash Sync Agent.
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', hellip: '…' };
/** Decodes named and numeric entities repeatedly, so double-encoded "&amp;amp;" also becomes "&". */
export function decodeEntities(s: string): string {
  let out = String(s ?? '');
  for (let i = 0; i < 3 && /&(#\d+|#x[0-9a-f]+|[a-z]+);/i.test(out); i++) {
    out = out.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m; }
      return NAMED[e.toLowerCase()] ?? m;
    });
  }
  return out;
}
/** Titles: decoded, single-spaced. URLs: decoded and trimmed. */
export const cleanTitle = (s: string) => decodeEntities(s).replace(/\s+/g, ' ').trim();
export const cleanUrl = (s: string) => decodeEntities(s).trim().replace(/\s/g, '%20');
/** Not a job advert: results, admit cards, answer keys, revised/rescheduled exam dates, syllabus, cut-offs (t488u noise filter). */
export const NOT_A_JOB = /\b(result|admit[- ]?card|e-?admit|hall[- ]?ticket|call[- ]?letter|answer[- ]?keys?|revised (exam|examination|schedule|date)|(exam|examination) (date|schedule|calendar|city)|re-?scheduled?|postpone|time ?table|score ?card|marks|syllabus|cut[- ]?off|counsel+ing|admission|merit list|stray round|management quota|selection list|select list|shortlist|waiting list|interview (schedule|list)|document verification|tender|auction|quotation|e-?procurement)s?\b/i;
/** Reads as an open call for applications. */
export const IS_JOB = /\b(recruit\w*|vacanc\w*|advertisement|advt\.?|employment notice|engagement|walk[- ]?in|applications? (are )?invited|inviting applications|posts? of|empanel\w*|appointment of|hiring|career opportunit\w*|deputation|young professional|consultant|apprentice\w*|jrf|project (associate|assistant|scientist))\b/i;
export const isJobNotice = (title: string) => IS_JOB.test(title) && !NOT_A_JOB.test(title);
