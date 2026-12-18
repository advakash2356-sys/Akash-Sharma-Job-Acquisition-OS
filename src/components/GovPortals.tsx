import { ExternalLink, AlertTriangle } from 'lucide-react';
import { Badge } from './ui';

/** Always-on deep links to official listing pages, so users reach the source even when our reader can't (403, robots, JS-only). Akash Sync Agent. */
export const PINNED_PORTALS: { name: string; url: string; note: string }[] = [
  { name: 'UPSC Recruitment', url: 'https://upsc.gov.in/recruitment/recruitment-advertisement', note: 'Recruitment advertisements (UPSC)' },
  { name: 'UPSC ORA', url: 'https://upsconline.gov.in/ora/VacancyNoticePub.php', note: 'Online Recruitment Application: open vacancy notices' },
  { name: 'Legal Affairs vacancies', url: 'https://legalaffairs.gov.in/vacancies', note: 'Department of Legal Affairs, Ministry of Law and Justice' },
  { name: 'SSC', url: 'https://ssc.gov.in/', note: 'Staff Selection Commission notice board' },
  { name: 'IBPS', url: 'https://www.ibps.in/', note: 'Bank recruitment (IBPS)' },
  { name: 'RRB', url: 'https://www.rrbcdg.gov.in/', note: 'Railway Recruitment Boards (RRB Chandigarh lists all-RRB notices)' },
  { name: 'Employment News', url: 'https://employmentnews.gov.in/newemp/AllJobs.aspx?k=All', note: 'Weekly central government jobs' },
];

const ORG_DOMAIN: [RegExp, string][] = [[/upsc|union public/i, 'upsc.gov.in'], [/\bssc\b|staff selection/i, 'ssc.gov.in'], [/ibps/i, 'ibps.in'], [/\brrb\b|railway/i, 'indianrailways.gov.in'], [/legal affairs|law (and|&) justice|law ministry/i, 'legalaffairs.gov.in'],
  [/high court|district court|court/i, 'ecourts.gov.in'], [/\bsbi\b|state bank/i, 'sbi.co.in'], [/\brbi\b|reserve bank/i, 'rbi.org.in'], [/isro/i, 'isro.gov.in'], [/drdo/i, 'drdo.gov.in'], [/aiims/i, 'aiims.edu'], [/ntpc/i, 'ntpc.co.in'], [/ongc/i, 'ongcindia.com']];
/** A Google "site:" query for the organisation's official domain (falls back to all .gov.in sites). Only public notice words go in the URL. */
export function officialSearchUrl(org: string, title: string): string {
  const d = ORG_DOMAIN.find(([re]) => re.test(org + ' ' + title))?.[1] || 'gov.in';
  return 'https://www.google.com/search?q=' + encodeURIComponent('site:' + d + ' ' + title.replace(/\s+/g, ' ').slice(0, 90));
}

export function PinnedPortals() {
  return (
    <section aria-label="Live on official portal" data-testid="gp-pinned">
      <p className="text-sm font-medium">Live on official portal</p>
      <p className="text-xs text-muted-foreground">Always open the official listing too. Some of these sites block automated reading, so their newest notices may not appear below.</p>
      <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{PINNED_PORTALS.map((p) => (
        <li key={p.name}><a href={p.url} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-start gap-2 rounded-lg border border-border p-3 text-sm hover:bg-muted [overflow-wrap:anywhere]" data-testid="gp-pin">
          <ExternalLink size={15} className="mt-0.5 shrink-0" /><span><b>{p.name}</b><br /><span className="text-xs text-muted-foreground">{p.note}</span></span></a></li>))}</ul>
    </section>
  );
}

export function UnverifiedList({ items }: { items: { id: string; title: string; org: string; lastDate: string; noticeUrl: string; source: string }[] }) {
  if (!items.length) return null;
  return (
    <details className="rounded-lg border border-border p-3" data-testid="gp-unverified-list">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium"><AlertTriangle size={16} className="text-danger" /> Unverified – check official site ({items.length})</summary>
      <p className="mt-1 text-xs text-muted-foreground">These come from an aggregator and we could not find the official notice link. Confirm on the official site before you rely on them or pay any fee.</p>
      <ul className="mt-2 grid gap-2">{items.map((p) => (
        <li key={p.id} className="min-w-0 rounded-lg border border-border p-2 text-sm [overflow-wrap:anywhere]" data-testid="gp-unverified-item">
          <div className="flex flex-wrap items-center gap-2"><Badge tone="danger">Unverified</Badge><span className="font-medium">{p.title}</span></div>
          <div className="text-xs text-muted-foreground">{p.org} · last date {p.lastDate} · via {p.source}</div>
          <div className="mt-1 flex flex-wrap gap-3"><a className="inline-flex min-h-11 items-center text-primary underline" href={officialSearchUrl(p.org, p.title)} target="_blank" rel="noopener noreferrer" data-testid="gp-search-official">Search official site</a>
            <a className="inline-flex min-h-11 items-center text-xs text-muted-foreground underline" href={p.noticeUrl} target="_blank" rel="noopener noreferrer nofollow">Aggregator page</a></div>
        </li>))}</ul>
    </details>
  );
}
