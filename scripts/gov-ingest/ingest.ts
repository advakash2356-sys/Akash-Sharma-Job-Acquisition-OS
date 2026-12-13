// 12-hourly government job ingest (t488u). Run by .github/workflows/gov-ingest.yml; writes data/gov-postings.json to the gov-data branch.
// Polite by design: robots.txt respected, one request per source page, an honest User-Agent, a pause between hosts, 5 s link checks.
// Job facts only (title, organisation, last date, official link). Nothing personal is read or kept. Akash Sync Agent.
import { mkdirSync, writeFileSync } from 'node:fs';
import { SOURCES, type IngestSource } from './sources.ts';
import { cleanTitle, cleanUrl, decodeEntities, isJobNotice, NOT_A_JOB } from '../../src/lib/gov/entities.ts';
import { inDomain } from '../../src/lib/gov/domain.ts';
import { checkHealth, type Health } from './health.ts';

export const UA = 'JAOS-gov-ingest/1.0 (+https://akash-sharma-job-acquisition-os.vercel.app/about; job facts only)';
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const iso = (y: number, m: number, d: number) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCDate() === d && t.getUTCMonth() === m - 1 ? t.toISOString().slice(0, 10) : ''; };
/** Every date in a text, as YYYY-MM-DD (dd.mm.yyyy, dd/mm/yyyy, dd-mm-yyyy, "5 Dec 2026", "December 5, 2026"). */
export function datesIn(s: string): string[] {
  const out: string[] = [];
  for (const m of s.matchAll(/(\d{1,2})[./-](\d{1,2})[./-](20\d{2})/g)) { const d = iso(+m[3], +m[2], +m[1]); if (d) out.push(d); }
  for (const m of s.matchAll(/(\d{1,2})(?:st|nd|rd|th)?[\s-]+([A-Za-z]{3,9})\.?,?[\s-]+(20\d{2})/g)) { const i = MON.indexOf(m[2].slice(0, 3).toLowerCase()); if (i >= 0) { const d = iso(+m[3], i + 1, +m[1]); if (d) out.push(d); } }
  for (const m of s.matchAll(/([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(20\d{2})/g)) { const i = MON.indexOf(m[1].slice(0, 3).toLowerCase()); if (i >= 0) { const d = iso(+m[3], i + 1, +m[2]); if (d) out.push(d); } }
  return out;
}
const text = (h: string) => decodeEntities(h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

export interface Item { id: string; title: string; org: string; state: string; lastDate: string; postedAt: string; noticeUrl: string; officialUrl?: string; official: boolean; source: string; sourceId: string; health?: Health }
/** Generic official listing parser: each link whose text (with its table row or list item) reads as an open recruitment notice. */
export function parseLinks(html: string, src: IngestSource, today: string): Item[] {
  const out: Item[] = []; const seen = new Set<string>();
  // Work row by row (table rows / list items) so a notice's dates stay with its link.
  const blocks = html.match(/<tr[\s\S]*?<\/tr>|<li[\s\S]*?<\/li>|<p[\s\S]*?<\/p>/gi) || [];
  for (const b of blocks) {
    const a = [...b.matchAll(/<a\b[^>]*href\s*=\s*["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi)]; if (!a.length) continue;
    const row = text(b); if (row.length < 12 || row.length > 1200) continue;
    if (!isJobNotice(row) || NOT_A_JOB.test(row.slice(0, 160))) continue;
    let href = ''; try { href = new URL(cleanUrl(a.find((x) => /\.pdf|recruit|advert|vacanc|notice|career|job/i.test(x[1]))?.[1] || a[0][1]), src.url).toString(); } catch { continue; }
    if (!/^https?:/.test(href) || seen.has(href)) continue;
    const ds = datesIn(row).sort(); const future = ds.filter((d) => d >= today);
    if (!future.length) continue; // no last date that is still ahead: treat as closed or undated (not shown)
    const title = cleanTitle(text(a.reduce((x, y) => (text(y[2]).length > text(x[2]).length ? y : x))[2]).length >= 12 ? text(a.reduce((x, y) => (text(y[2]).length > text(x[2]).length ? y : x))[2]) : row).slice(0, 220);
    seen.add(href);
    out.push({ id: src.id + ':' + href, title, org: src.org, state: src.state || '', lastDate: future[future.length - 1], postedAt: ds.filter((d) => d <= today).pop() || '', noticeUrl: href, official: inDomain(href).trusted, source: src.name, sourceId: src.id });
  }
  return out;
}
const tag = (it: string, t: string) => { const m = it.match(new RegExp('<' + t + '>([\\s\\S]*?)</' + t + '>')); return m ? m[1].replace(/^<!\[CDATA\[|\]\]>$/g, '').trim() : ''; }; // nosemgrep -- fixed tag names
/** Aggregator RSS (fallback only): official .gov.in / .nic.in / .ac.in link extracted from the item, else from its page. */
export function parseRss(xml: string, src: IngestSource, today: string): Item[] {
  return (xml.match(/<item>[\s\S]*?<\/item>/g) || []).flatMap((it) => {
    const title = cleanTitle(tag(it, 'title')), url = cleanUrl(tag(it, 'link')), d = text(tag(it, 'description'));
    if (!title || !url || !isJobNotice(title + ' ' + d.slice(0, 300)) || NOT_A_JOB.test(title)) return [];
    const future = datesIn(d).filter((x) => x >= today).sort(); if (!future.length) return [];
    const off = officialLinks(decodeEntities(tag(it, 'description')))[0];
    return [{ id: src.id + ':' + url, title, org: title.replace(/\s+(Recruitment|Vacancy|Bharti).*$/i, '').trim(), state: '', lastDate: future[future.length - 1], postedAt: '', noticeUrl: url, officialUrl: off, official: false, source: src.name, sourceId: src.id }];
  });
}
export function officialLinks(html: string): string[] {
  return [...new Set((decodeEntities(html).match(/https?:\/\/[a-z0-9.-]+\.(?:gov|nic|ac)\.in(?:\/[^"'<>\s)]*)?/gi) || []).map(cleanUrl))]
    .filter((u) => !/india\.gov\.in\/?$|digitalindia|mygov|cdn|fonts|\.css|\.js(\?|$)/i.test(u))
    .sort((a, b) => Number(/\.pdf|notif|advert|recruit|career|vacanc/i.test(b)) - Number(/\.pdf|notif|advert|recruit|career|vacanc/i.test(a)));
}

const robotsCache = new Map<string, string>();
/** robots.txt for User-agent: * (and ours). Unreadable robots.txt = allowed, per RFC 9309 for 4xx; 5xx/timeouts = skip the host. */
export async function allowed(url: string, get = fetchText): Promise<{ ok: boolean; why: string }> {
  const u = new URL(url); let body = robotsCache.get(u.origin);
  if (body === undefined) { const r = await get(u.origin + '/robots.txt').catch((e) => ({ status: 0, body: '', err: String(e?.message || e) })); body = r.status >= 500 || r.status === 0 ? '\u0000' : r.status >= 400 ? '' : r.body; robotsCache.set(u.origin, body); }
  if (body === '\u0000') return { ok: false, why: 'robots.txt unreachable (server error or timeout)' };
  let applies = false; const dis: string[] = [], allow: string[] = [];
  for (const line of body.split(/\r?\n/)) { const [k, ...v] = line.split(':'); const key = k.trim().toLowerCase(), val = v.join(':').trim();
    if (key === 'user-agent') applies = val === '*' || /jaos/i.test(val); else if (applies && key === 'disallow' && val) dis.push(val); else if (applies && key === 'allow' && val) allow.push(val); }
  const p = u.pathname + u.search; const hit = (r: string) => new RegExp('^' + r.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')).test(p); // nosemgrep -- robots rule escaped
  const d = dis.filter(hit).sort((a, b) => b.length - a.length)[0], al = allow.filter(hit).sort((a, b) => b.length - a.length)[0];
  return d && (!al || d.length > al.length) ? { ok: false, why: 'robots.txt disallows ' + d } : { ok: true, why: '' };
}
export async function fetchText(url: string, ms = 15000): Promise<{ status: number; body: string }> {
  const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,application/rss+xml;q=0.9,*/*;q=0.5' }, signal: AbortSignal.timeout(ms), redirect: 'follow' });
  return { status: r.status, body: r.ok ? (await r.text()).slice(0, 3_000_000) : '' };
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function run(today = new Date().toISOString().slice(0, 10)) {
  const report: { id: string; name: string; group: string; status: 'ingested' | 'skipped'; found: number; reason: string }[] = [];
  let items: Item[] = [];
  for (const s of SOURCES) {
    try {
      const rb = await allowed(s.url); if (!rb.ok) { report.push({ id: s.id, name: s.name, group: s.group, status: 'skipped', found: 0, reason: rb.why }); continue; }
      const r = await fetchText(s.url);
      if (r.status !== 200) { report.push({ id: s.id, name: s.name, group: s.group, status: 'skipped', found: 0, reason: 'HTTP ' + r.status + ' from the listing page' }); continue; }
      const got = s.kind === 'rss' ? parseRss(r.body, s, today) : parseLinks(r.body, s, today);
      items.push(...got); report.push({ id: s.id, name: s.name, group: s.group, status: 'ingested', found: got.length, reason: got.length ? '' : 'page read; no open recruitment notice with a future last date' });
    } catch (e: any) { report.push({ id: s.id, name: s.name, group: s.group, status: 'skipped', found: 0, reason: e?.name === 'TimeoutError' ? 'no answer within 15 s' : 'network error: ' + String(e?.cause?.code || e?.message || e) }); }
    await sleep(800);
  }
  // Aggregator items: resolve the official link from the item page when the feed text has none (bounded, polite).
  for (const it of items.filter((x) => !x.official && !x.officialUrl).slice(0, 40)) {
    try { if ((await allowed(it.noticeUrl)).ok) { const r = await fetchText(it.noticeUrl, 8000); it.officialUrl = officialLinks(r.body)[0]; } } catch { /* keep as aggregator-only */ } await sleep(300);
  }
  for (const it of items) if (!it.official && it.officialUrl && inDomain(it.officialUrl).trusted) { it.official = true; }
  // Link health on every link we will show (official link first).
  const quarantined: Item[] = []; const kept: Item[] = [];
  await Promise.all(Array.from({ length: 6 }, async (_, w) => { for (let i = w; i < items.length; i += 6) { const it = items[i]; it.health = await checkHealth(it.officialUrl || it.noticeUrl, UA); (it.health.state === 'dead' ? quarantined : kept).push(it); } }));
  const seen = new Set<string>(); const postings = kept.filter((p) => { const k = (p.title + '|' + p.lastDate).toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => a.lastDate.localeCompare(b.lastDate));
  const shown = postings.map((p) => p.officialUrl || p.noticeUrl); const verifiedOfficial = postings.filter((p) => p.official && p.health?.state === 'live').length;
  return { at: new Date().toISOString(), today, sources: report, postings, quarantined,
    stats: { total: postings.length, verifiedOfficial, verifiedOfficialPct: postings.length ? Math.round((verifiedOfficial / postings.length) * 1000) / 10 : 0, encodedAmp: shown.filter((u) => /&amp;|&#38;/i.test(u)).length, dead: quarantined.length } };
}
if (process.argv[1] && /ingest\.ts$/.test(process.argv[1])) {
  const out = await run(); mkdirSync('data', { recursive: true }); writeFileSync('data/gov-postings.json', JSON.stringify(out));
  console.log(JSON.stringify({ stats: out.stats, sources: out.sources.map((s) => s.id + ':' + s.status + ':' + s.found + (s.reason ? ' (' + s.reason + ')' : '')) }, null, 1));
}
