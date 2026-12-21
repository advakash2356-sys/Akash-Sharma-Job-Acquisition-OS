/** All 28 Indian States and 8 Union Territories (36 total). */
export const INDIAN_STATES_AND_UTS = [
  'Andaman and Nicobar Islands',
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Lakshadweep',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
] as const;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const escRe = (s: string) => s.replace(/[.*+?^$()|[\]\\]/g, '\\$&');

/**
 * Fixes duplicate title/organisation parser bugs in scraped government feeds
 * (including "Ali Yavar Jung Institute" and "ITAT Member" duplicate patterns):
 * - Collapses repeated segments like "ITAT Member - ITAT Member Recruitment" or "Org — Org Role".
 * - Collapses immediately repeated leading phrases in title (e.g. "ITAT Member ITAT Member").
 * - If org is identical to title or already contained verbatim inside title, returns empty org so it isn't printed twice.
 */
export function cleanPostingTitleOrg(title: string, org: string): { title: string; org: string } {
  let t = (title || '').replace(/\s+/g, ' ').trim();
  let o = (org || '').replace(/\s+/g, ' ').trim();

  // Deduplicate repeated delimiter-separated segments (e.g., "ITAT Member - ITAT Member Recruitment")
  const parts = t.split(/\s*[-–—|:]\s*/);
  if (parts.length >= 2 && norm(parts[0])) {
    const p0 = norm(parts[0]);
    const p1 = norm(parts[1]);
    if (p0 === p1) {
      t = [parts[0], ...parts.slice(2)].join(' — ').trim();
    } else if (p1.startsWith(p0 + ' ')) {
      const stripped = parts[1].replace(new RegExp('^' + escRe(parts[0]) + '\\s+', 'i'), '').trim();
      t = [parts[0], stripped, ...parts.slice(2)].filter(Boolean).join(' — ').trim();
    } else if (p0.startsWith(p1 + ' ')) {
      t = [parts[0], ...parts.slice(2)].join(' — ').trim();
    }
  }

  // Collapse immediately duplicated leading multi-word prefix (e.g., "ITAT Member ITAT Member ...")
  t = t.replace(/^([A-Za-z][A-Za-z0-9.&() ]{2,45}?)\s+\1\b/i, '$1').trim();

  // If org itself has a duplicate separator form like "ITAT Member - ITAT Member", clean it too
  const oParts = o.split(/\s*[-–—|:]\s*/);
  if (oParts.length >= 2 && norm(oParts[0]) && norm(oParts[0]) === norm(oParts[1])) {
    o = oParts[0].trim();
  }

  const nt = norm(t);
  const no = norm(o);
  if (
    !no ||
    nt === no ||
    (no.length >= 4 && nt.startsWith(no) && nt.length - no.length < 4) ||
    (no.length >= 8 && (nt.startsWith(no + ' ') || nt.endsWith(' ' + no))) ||
    (nt.length >= 4 && no.startsWith(nt) && no.length - nt.length < 4)
  ) {
    o = '';
  }
  return { title: t, org: o };
}
