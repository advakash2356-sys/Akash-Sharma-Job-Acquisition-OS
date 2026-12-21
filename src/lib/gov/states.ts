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
 * Fixes the duplicate title/organisation parser bug in scraped government feeds:
 * - If org is identical to title (or already contained verbatim in title), returns empty org so it isn't printed twice.
 * - If title starts with `org - org`, collapses the duplicate prefix.
 */
export function cleanPostingTitleOrg(title: string, org: string): { title: string; org: string } {
  let t = (title || '').replace(/\s+/g, ' ').trim();
  let o = (org || '').replace(/\s+/g, ' ').trim();
  const parts = t.split(/\s*[-–—|:]\s*/);
  if (parts.length >= 2 && norm(parts[0])) {
    const p0 = norm(parts[0]);
    const p1 = norm(parts[1]);
    if (p0 === p1) {
      t = [parts[0], ...parts.slice(2)].join(' — ').trim();
    } else if (p1.startsWith(p0 + ' ')) {
      const stripped = parts[1].replace(new RegExp('^' + escRe(parts[0]) + '\\s+', 'i'), '').trim();
      t = [parts[0], stripped, ...parts.slice(2)].filter(Boolean).join(' — ').trim();
    }
  }
  const nt = norm(t);
  const no = norm(o);
  if (!no || nt === no || (no.length >= 4 && nt.startsWith(no) && nt.length - no.length < 4)) {
    o = '';
  }
  return { title: t, org: o };
}
