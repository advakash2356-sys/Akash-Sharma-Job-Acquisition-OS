// Official-domain trust check (playbook §7). No imports so the server can load it. Akash Sync Agent.
export const host = (u: string) => { try { return new URL(u).hostname.toLowerCase(); } catch { return ''; } };
export const onDomain = (h: string, d: string) => h === d || h.endsWith('.' + d);
export const IN_WHITELIST = ['ibps.in', 'sbi.co.in', 'rbi.org.in', 'nabard.org', 'pfrda.org.in', 'licindia.in', 'ntpc.co.in', 'ongcindia.com', 'bhel.com', 'iocl.com', 'coalindia.in', 'sailcareers.com', 'becil.com', 'edcilindia.co.in', 'careerindianairforce.cdac.in', 'samarth.edu.in', 'digialm.com'];
export function inDomain(url: string) {
  const h = host(url); if (!h || !/^https?:/.test(url)) return { trusted: false, tier: 'UNTRUSTED' as const };
  if (/\.(gov\.in|nic\.in|ac\.in|edu\.in|res\.in)$/.test(h)) return { trusted: true, tier: 'GOV_TLD' as const };
  if (IN_WHITELIST.some((d) => onDomain(h, d))) return { trusted: true, tier: 'WHITELIST_PSU' as const };
  return { trusted: false, tier: 'UNTRUSTED' as const };
}

/** True only for a link that points at a specific notice: a PDF/Office file, or a page deeper than a home, listing or news index.
 *  A home page ("/"), a section index ("/news", "/recruitment") or a dated news index ("/news/date-wise-news/2026-12-13") is NOT a notice. */
export function deepNotice(url: string): boolean {
  let u: URL; try { u = new URL(url); } catch { return false; }
  const p = u.pathname.replace(/\/+$/, ''); if (!p) return false;
  if (/\.(pdf|docx?|xlsx?|zip)$/i.test(p)) return true;
  const segs = p.split('/').filter(Boolean); const last = segs[segs.length - 1].replace(/\.(html?|php|aspx?|jsp)$/i, '').toLowerCase();
  if (/^(index|home|default|news|date-wise-news|notices?|notifications?|recruitments?|careers?|vacanc(y|ies)|jobs?|openings?|whats-?new|announcements?|latest-?news|archive|list|search|\d{4}-\d{2}-\d{2})$/.test(last)) return false;
  return segs.length >= 2 || /\d/.test(last) || last.length >= 18;
}
