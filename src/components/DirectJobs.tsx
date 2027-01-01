import React, { useEffect, useMemo, useState } from 'react';
import { Badge, Button, Card, Dialog, Input, Label, Select } from './ui';
import { useApp } from '../lib/state';
import { uid, today } from '../lib/utils';
import { resumeFacts } from '../lib/gov/resumeMatch';
import { httpsUrl, publicHttpsUrl } from '../lib/urlGuard';
import { makeSnapshot } from '../lib/snapshot';
import { applyFilters, badges, DEFAULT_FILTERS, filtersFromHash, filtersToHash, hiringVelocity, isAgency, keywordCoverage, preflight, expandQuery, type DJob, type Filters } from '../lib/directJobs';
import { downloadText } from '../lib/exportResult';

/** Direct-employer jobs from committed gzip shards (public/data/jobs-*.json.gz). Filtering runs in the browser. Akash Sync Agent. */
type Shard = { generatedAt?: string; jobs: DJob[] };
async function fetchShard(url: string): Promise<Shard> {
  try {
    const r = await fetch(url); if (!r.ok || !r.body) return { jobs: [] };
    const enc = r.headers.get('content-encoding') || '';
    const buf = /gzip/.test(enc) ? await r.text() : await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).text();
    const s = JSON.parse(buf) as Shard;
    return { ...s, jobs: (s.jobs || []).filter((j) => httpsUrl(j.url)) }; // only https job links are ever rendered (no data:, javascript:, http:)
  } catch { return { jobs: [] }; }
}
/** The daily cron publishes fresh shards to Vercel Blob; /api/gov/shards lists them. We load the Blob copy and the committed copy and keep the newer, so the committed shards are always the fallback. */
const BLOB = /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\/jobs\//;
let manifest: Promise<Record<string, { url: string }>> | null = null;
const getManifest = () => (manifest ||= fetch('/api/gov/shards').then((r) => (r.ok ? r.json() : {})).then((j: any) => j.shards || {}).catch(() => ({})));
export async function loadShard(name: string): Promise<Shard> {
  const m = (await getManifest())[name.replace('.json.gz', '')]; const u = m && BLOB.test(m.url) ? m.url : '';
  const [local, fresh] = await Promise.all([fetchShard('/data/' + name), u ? fetchShard(u) : Promise.resolve<Shard>({ jobs: [] })]);
  return fresh.jobs.length && (fresh.generatedAt || '') >= (local.generatedAt || '') ? fresh : local;
}
const QUEUE = 'jaos_ats_queue_v1';
const H44 = 'min-h-11';

export default function DirectJobs() {
  const { profile, setJobs } = useApp();
  const [all, setAll] = useState<DJob[] | null>(null); const [gen, setGen] = useState('');
  const [f, setF] = useState<Filters>(() => (location.hash.includes('?') ? filtersFromHash(location.hash) : DEFAULT_FILTERS));
  const [pre, setPre] = useState<DJob | null>(null); const [copied, setCopied] = useState(false); const [freshCopied, setFreshCopied] = useState(false); const [limit, setLimit] = useState(30);
  const [waitOpen, setWaitOpen] = useState(false); const [waitContact, setWaitContact] = useState(''); const [waitState, setWaitState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle'); const [waitErr, setWaitErr] = useState('');
  const freshTodayUrl = () => location.origin + '/' + filtersToHash({ ...f, fresh: '24h', direct: true, noAgency: true, noStale: true });
  const copyFreshLink = async () => { try { await navigator.clipboard.writeText(freshTodayUrl()); setFreshCopied(true); setTimeout(() => setFreshCopied(false), 2000); } catch { /* ignore */ } };
  const downloadDailyIcs = () => {
    const dt = new Date().toISOString().slice(0, 10).replace(/-/g, '') + 'T090000';
    const ics = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Job Acquisition OS//Daily Fresh Jobs//EN',
      'BEGIN:VEVENT', 'UID:jaos-fresh-daily@job-acquisition-os', `DTSTART:${dt}`, 'RRULE:FREQ=DAILY',
      'SUMMARY:Check Fresh <24h Direct-ATS Jobs (Job Acquisition OS)',
      `DESCRIPTION:Open your saved Fresh Today filter: ${freshTodayUrl()}`,
      `URL:${freshTodayUrl()}`, 'END:VEVENT', 'END:VCALENDAR',
    ].join('\r\n');
    downloadText('jaos-daily-fresh-jobs.ics', ics);
  };
  const submitWaitlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!waitContact.trim() || waitState === 'sending') return;
    setWaitState('sending'); setWaitErr('');
    try {
      const r = await fetch('/api/feedback', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Daily Alert Waitlist', email: waitContact.includes('@') ? waitContact.trim() : '', page: 'Direct Jobs Alert Waitlist', message: `[Daily Fresh Alert Waitlist] Contact: ${waitContact.trim()} | Role filter: ${f.q || 'All'} | Region: ${f.region}`, elapsedMs: 3000 }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Could not join waitlist.');
      setWaitState('sent'); setWaitContact('');
    } catch (er: any) { setWaitState('error'); setWaitErr(er?.message || 'Could not join waitlist.'); }
  };
  useEffect(() => { Promise.all(['jobs-india.json.gz', 'jobs-remote.json.gz', 'jobs-gov.json.gz'].map(loadShard)).then((s) => { setAll(s.flatMap((x) => x.jobs || [])); setGen(s.map((x) => x.generatedAt).filter(Boolean).sort()[0] || ''); }); }, []);
  useEffect(() => { const h = filtersToHash(f); if (location.hash !== h) history.replaceState(null, '', h); }, [f]);
  const { shown, ms } = useMemo(() => { const t = performance.now(); const s = all ? applyFilters(all, f) : []; return { shown: s, ms: performance.now() - t }; }, [all, f]);
  const vel = useMemo(() => { const m = new Map<string, ReturnType<typeof hiringVelocity>>(); for (const j of shown.slice(0, limit)) if (!m.has(j.company)) m.set(j.company, hiringVelocity(j.company, all || [])); return m; }, [shown, all, limit]);
  const set = (p: Partial<Filters>) => { setF({ ...f, ...p }); setLimit(30); };
  const share = async () => { const u = location.origin + '/' + filtersToHash(f); try { await navigator.clipboard.writeText(u); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { prompt('Copy this link', u); } };
  const save = (j: DJob) => {
    const snap = makeSnapshot(profile.resumeText || '');
    setJobs((js) => [{ id: uid(), title: j.title, company: j.company, url: j.url, description: j.text || j.title, source: 'Company site', status: 'Saved', createdAt: today(), notes: 'From ' + j.ats + ' board. ' + j.why, interviews: [],
      resumeSnapshot: snap } as any, ...js]);
  };
  const syn = expandQuery(f.q);
  return (
    <Card className="mb-6" data-testid="direct-jobs">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">Direct employer jobs</h2>
        <p className="text-xs text-muted-foreground">From employers' own job boards (Greenhouse, Lever, Ashby, Workday, SmartRecruiters, Workable) and official government notices. Snapshot {gen ? gen.slice(0, 16).replace('T', ' ') + ' UTC' : 'loading'}.</p>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div><Label htmlFor="dj-q">Role</Label><Input id="dj-q" className={H44} value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder="e.g. legal counsel" /></div>
        <div><Label htmlFor="dj-region">Where</Label><Select id="dj-region" className={H44} value={f.region} onChange={(e) => set({ region: e.target.value as Filters['region'] })}><option value="all">India + remote + government</option><option value="india">India</option><option value="remote">Remote (open to India)</option><option value="gov">Government</option></Select></div>
        <div><Label htmlFor="dj-fresh">Posted</Label><Select id="dj-fresh" className={H44} value={f.fresh} onChange={(e) => set({ fresh: e.target.value as Filters['fresh'] })}><option value="">Any time</option><option value="24h">Last 24 hours</option><option value="7d">Last 7 days</option></Select></div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {([['direct', 'Direct portals only'], ['noAgency', 'Direct employers only (hide agencies)'], ['noStale', 'Hide stale / ghost risk']] as const).map(([k, l]) => (
          <label key={k} className={'inline-flex items-center gap-2 rounded-full border border-border px-3 text-sm ' + H44}><input type="checkbox" data-testid={'dj-' + k} className="h-5 w-5" checked={f[k]} onChange={(e) => set({ [k]: e.target.checked } as any)} />{l}</label>))}
        <Button variant="outline" className={H44} onClick={share} data-testid="dj-share">{copied ? 'Link copied' : 'Copy link to these filters'}</Button>
      </div>
      <div className="mt-3 rounded-xl border border-primary/25 bg-primary/5 p-3 text-xs grid gap-2" data-testid="daily-fresh-alert-bar">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-medium text-foreground">Daily Fresh Direct-ATS Alert (Free &amp; Honest)</span>
          <span className="text-muted-foreground">No automated email/WhatsApp blasts are sent yet — use these free instant tools or join the waitlist</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={copyFreshLink} data-testid="dj-copy-fresh-link">{freshCopied ? 'Fresh Today link copied' : 'Copy "Fresh Today" link'}</Button>
          <Button size="sm" variant="outline" onClick={downloadDailyIcs} data-testid="dj-download-ics">Download daily reminder (.ics)</Button>
          <Button size="sm" variant="ghost" onClick={() => setWaitOpen((o) => !o)} data-testid="dj-waitlist-toggle">{waitOpen ? 'Hide waitlist' : 'Join the daily alert waitlist'}</Button>
        </div>
        {waitOpen && (
          <form onSubmit={submitWaitlist} className="mt-1 flex flex-wrap items-center gap-2" data-testid="dj-waitlist-form">
            <Input aria-label="Email or WhatsApp for waitlist" value={waitContact} onChange={(e) => setWaitContact(e.target.value)} placeholder="Your email (to notify when daily digests launch)" className="max-w-xs h-9 text-xs" required />
            <Button size="sm" type="submit" disabled={waitState === 'sending'}>{waitState === 'sending' ? 'Joining…' : 'Join waitlist'}</Button>
            {waitState === 'sent' && <span role="status" className="text-primary font-medium">Added to waitlist — we will notify you when daily digests launch.</span>}
            {waitState === 'error' && <span role="alert" className="text-danger">{waitErr}</span>}
          </form>
        )}
      </div>
      {syn.length > 1 && <p className="mt-2 text-xs text-muted-foreground" data-testid="dj-syn">Also searching: {syn.slice(1, 9).join(', ')}{syn.length > 9 ? '…' : ''}</p>}
      <p className="mt-2 text-xs text-muted-foreground" role="status"><span data-testid="dj-count">{all ? shown.length : '…'}</span> of {all?.filter((j) => !j.removedAt).length ?? '…'} open jobs · filtered in <span data-testid="dj-ms">{ms.toFixed(1)}</span> ms on this device</p>
      <ul className="mt-3 grid gap-3">
        {shown.slice(0, limit).map((j) => { const b = badges(j, all || []); const v = vel.get(j.company); return (
          <li key={j.id} className="rounded-xl border border-border p-3" data-testid="dj-item">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0"><p className="font-medium break-words">{j.title}</p><p className="text-sm text-muted-foreground break-words">{j.company} · {j.location || '—'}{j.department ? ' · ' + j.department : ''}</p></div>
              {v && j.region !== 'gov' && <span className="text-xs" title={v.why}>Hiring velocity <b>{v.score}</b>/100</span>}
            </div>
            <div className="mt-2 flex flex-wrap gap-1">{b.map((x) => <span key={x.id} title={x.why} data-badge={x.id}><Badge tone={x.id === 'stale' ? 'danger' : x.id === 'fresh' || x.id === 'surge' ? 'primary' : 'muted'}>{x.label}</Badge></span>)}{isAgency(j.company) && <Badge tone="gold">Agency</Badge>}</div>
            <p className="mt-1 text-xs text-muted-foreground">Why shown: {j.why}</p>
            <div className="mt-2 flex flex-wrap gap-2"><Button className={H44} onClick={() => setPre(j)} data-testid="dj-apply">Check & apply</Button><Button variant="outline" className={H44} onClick={() => save(j)}>Save to tracker</Button></div>
          </li>); })}
      </ul>
      {shown.length > limit && <Button variant="ghost" className={'mt-2 ' + H44} onClick={() => setLimit(limit + 30)}>Show more</Button>}
      {pre && <Preflight job={pre} onClose={() => setPre(null)} />}
      <AddCompany />
    </Card>
  );
}

function Preflight({ job, onClose }: { job: DJob; onClose: () => void }) {
  const { profile } = useApp(); const resume = profile.resumeText || '';
  const fx = resumeFacts(resume);
  const [notice, setNotice] = useState(0); const [bar, setBar] = useState(false);
  const rows = preflight(job.text, job.title, job.location, { years: fx.years, noticeDays: notice, degrees: (fx.degrees || []).join(' ') + ' ' + resume.slice(0, 4000), hasBar: bar });
  const cov = keywordCoverage(job.text + ' ' + job.title, resume);
  const blocks = rows.filter((r) => r.status === 'block').length;
  return (
    <Dialog open onClose={onClose} title={'Before you apply: ' + job.title}>
      <div className="grid gap-3" data-testid="preflight">
        {!resume.trim() && <p className="rounded-lg bg-muted px-3 py-2 text-sm">Add your resume in Setup for a real check. Until then, experience and keywords can't be compared.</p>}
        <div className="flex flex-wrap gap-3 text-sm"><label className={'inline-flex items-center gap-2 ' + H44}>Your notice period (days)<Input type="number" min={0} max={180} value={notice} onChange={(e) => setNotice(Math.max(0, Math.min(180, Number(e.target.value) || 0)))} className="w-20" /></label>
          <label className={'inline-flex items-center gap-2 ' + H44}><input type="checkbox" className="h-5 w-5" checked={bar} onChange={(e) => setBar(e.target.checked)} />I hold a bar enrolment or licence</label></div>
        <ul className="grid gap-1">{rows.map((r) => <li key={r.id} data-status={r.status} className="text-sm"><b className={r.status === 'block' ? 'text-danger' : ''}>{r.status === 'ok' ? '✓' : r.status === 'block' ? '✕' : '?'} {r.label}:</b> {r.why}</li>)}</ul>
        <div><p className="text-sm">Keyword coverage <b data-testid="pf-cov">{cov.pct}%</b> (target 70%)</p>
          <div className="mt-1 h-2 w-full rounded-full bg-muted" aria-hidden><div className={'h-2 rounded-full ' + (cov.pct >= 70 ? 'bg-primary' : 'bg-danger')} style={{ width: cov.pct + '%' }} /></div>
          {cov.missing.length > 0 && <p className="mt-1 text-xs text-muted-foreground" data-testid="pf-missing">Missing from your resume: {cov.missing.join(', ')}</p>}
          {!job.text && <p className="mt-1 text-xs text-muted-foreground">This board did not give us the full description, so coverage uses the title only. Open the posting to read it.</p>}</div>
        <div className="flex flex-wrap justify-end gap-2"><Button variant="ghost" className={H44} onClick={onClose}>Close</Button>
          <a className={'inline-flex items-center rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground ' + H44} href={httpsUrl(job.url) || undefined} target="_blank" rel="noopener noreferrer">{blocks ? 'Apply anyway (' + blocks + ' blocker' + (blocks > 1 ? 's' : '') + ')' : 'Open application'}</a></div>
      </div>
    </Dialog>
  );
}

function AddCompany() {
  const [url, setUrl] = useState(''); const [busy, setBusy] = useState(false); const [res, setRes] = useState<any>(null); const [err, setErr] = useState('');
  const [queue, setQueue] = useState<any[]>(() => { try { return JSON.parse(localStorage.getItem(QUEUE) || '[]'); } catch { return []; } });
  const load = async () => { setErr(''); setRes(null); if (!publicHttpsUrl(url.trim())) { setErr('Only https links to public company websites are accepted (no internal, IP-address or http links).'); return; } setBusy(true); try { const r = await fetch('/api/gov/ats', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url }) }); const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Failed'); setRes({ ...j, jobs: (j.jobs || []).filter((x: any) => httpsUrl(x.url)) }); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
  const enqueue = () => { if (!res?.company || res.company.careersUrl && !publicHttpsUrl(res.company.careersUrl)) return; const q = [...queue.filter((c) => !(c.ats === res.company.ats && c.slug === res.company.slug)), res.company]; setQueue(q); localStorage.setItem(QUEUE, JSON.stringify(q)); };
  return (
    <div className="mt-6 border-t border-border pt-4" data-testid="add-company">
      <h3 className="font-semibold">Add a company career page</h3>
      <p className="text-xs text-muted-foreground">Paste a careers link (Greenhouse, Lever, Ashby, Workday, SmartRecruiters, Workable, Darwinbox, Keka, Zoho Recruit or any careers page). Our server detects the job board and reads that board's public feed; it never fetches the page you pasted and stores nothing.</p>
      <div className="mt-2 flex flex-wrap gap-2"><Input aria-label="Careers page URL" className={'flex-1 min-w-[12rem] ' + H44} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://jobs.lever.co/company" /><Button className={H44} disabled={busy || url.trim().length < 8} onClick={load} data-testid="ac-load">{busy ? 'Loading…' : 'Load live jobs'}</Button></div>
      {err && <p className="mt-2 text-sm text-danger" role="alert">{err}</p>}
      {res && <div className="mt-2 text-sm" data-testid="ac-result"><p>Detected <b>{res.company.ats}</b> · {res.company.slug} · {res.live ? res.jobs.length + ' live jobs' + (res.total && res.total > res.jobs.length ? ' (of ' + res.total + ')' : '') : 'not loaded live'}</p>
        {res.errors?.map((e: string) => <p key={e} className="text-xs text-muted-foreground">{e}</p>)}
        <ul className="mt-1 max-h-64 overflow-auto">{res.jobs.slice(0, 50).map((j: any) => <li key={j.id} className="py-1"><a className="inline-flex min-h-11 items-center underline break-words" href={httpsUrl(j.url) || undefined} target="_blank" rel="noopener noreferrer">{j.title}</a> <span className="text-xs text-muted-foreground">{j.location} · {j.region ? 'fits: ' + j.why : 'excluded: ' + j.why}</span></li>)}</ul>
        <Button variant="outline" className={'mt-2 ' + H44} onClick={enqueue}>Queue for the shared ingest</Button></div>}
      {queue.length > 0 && <p className="mt-2 text-xs text-muted-foreground" data-testid="ac-queue">Queued in this browser: {queue.map((c) => c.ats + ':' + c.slug).join(', ')}. The shared list only changes when the owner adds them to data/discovered_slugs.json. <button type="button" className="min-h-11 underline" onClick={() => navigator.clipboard?.writeText(JSON.stringify(queue, null, 1))}>Copy as JSON</button></p>}
    </div>
  );
}
