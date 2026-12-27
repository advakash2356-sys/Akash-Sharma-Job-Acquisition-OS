import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { Badge, Button, Card, Input, Label, Select } from './ui';
import { usePersisted } from '../lib/persist';
import { downloadText } from '../lib/exportResult';
import { toCsvCell } from '../lib/csvSafe';
import { ADV0, EMP, QUALS, SECTORS, TIERS, advCount, advFromProfile, govResults, type Adv } from '../lib/gov/filter';
import { LABEL_TEXT, matchLabel, profileOverlap } from '../lib/gov/rank';
import type { Cat, Profile } from '../lib/govJobs';
import { classify } from '../lib/onestop/category';
import { ageOn, matchResume, resumeFacts } from '../lib/gov/resumeMatch';
import { readOfferFile } from '../lib/docText';
import { PinnedPortals, UnverifiedList } from './GovPortals';
import { deepNotice } from '../lib/gov/domain';
import { cleanPostingTitleOrg, INDIAN_STATES_AND_UTS } from '../lib/gov/states';
const isVerifiedNotice = (p: any) => p.official && p.linkKind !== 'site' && deepNotice(p.noticeUrl) && p.linkHealth === 'live';
/** t345u: split age-capped cadre exams from all-age lateral / consultant / Young Professional roles. */
export const govTrack = (p: { title: string; org: string; employmentType?: string }) => (p.employmentType && /contractual|deputation|fellowship/.test(p.employmentType)) || classify({ title: p.title, company: p.org, gov: true }) === 'gov-lateral' ? 'lateral' : 'cadre';

/** Live government job POSTINGS (not just exams): last date, state, pay, vacancies, official notice. Akash Sync Agent. */
export interface GovPosting { id: string; title: string; org: string; state: string; location: string; lastDate: string; startDate?: string; pay: string; vacancies: string; eligibility: string; noticeUrl: string; official: boolean; applyUrl?: string; postedAt: string; source: string; lesserKnown: boolean; verifiedAt: string; level?: string; employmentType?: string; trust?: string; maxAge?: number; minAge?: number; eduTags?: string[] }
interface Feed { postings: GovPosting[]; unverified?: GovPosting[]; checkedAt: string; warnings: string[]; sources: string[] }
const GOV_CACHE_KEY = 'jaos_gov_feed_cache_v1';
const OFFICIAL_PORTALS_FALLBACK = [
  { name: 'Union Public Service Commission (UPSC)', desc: 'Civil Services, Combined Defence, Engineering & central recruitment notices', url: 'https://upsc.gov.in/' },
  { name: 'Staff Selection Commission (SSC)', desc: 'CGL, CHSL, MTS, Selection Posts & central government vacancies', url: 'https://ssc.gov.in/' },
  { name: 'National Career Service (NCS)', desc: 'Ministry of Labour & Employment national government job portal', url: 'https://www.ncs.gov.in/' },
  { name: 'India.gov.in — Labour & Employment', desc: 'Official Government of India directory of central & state job portals', url: 'https://www.india.gov.in/topics/labour-employment' },
];
const loadCachedGovFeed = (): Feed | null => {
  try {
    const raw = JSON.parse(localStorage.getItem(GOV_CACHE_KEY) || 'null');
    if (raw && Array.isArray(raw.postings) && raw.postings.length > 0) return raw;
  } catch { /* ignore */ }
  return null;
};
const daysLeft = (d: string) => Math.ceil((Date.parse(d) - Date.parse(new Date().toISOString().slice(0, 10))) / 864e5);
const fmt = (d: string) => (d ? new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');

export function GovPostings({ homeState, profile, keywords = [], resumeText = '' }: { homeState?: string; profile?: Profile | null; keywords?: string[]; resumeText?: string }) {
  // t488u: resume-first matching. Uses the saved My resume text in this browser; paste/upload fallback when none is saved.
  const [rm, setRm] = usePersisted('jaos_gov_resume_match', { on: true, pasted: '' }); const [rmBusy, setRmBusy] = useState('');
  const rText = (resumeText || '').trim().length >= 50 ? resumeText : rm.pasted; const rSaved = (resumeText || '').trim().length >= 50;
  const facts = useMemo(() => resumeFacts(rText, { years: profile?.expYears, state: profile?.state, age: ageOn(profile?.dob || '') }), [rText, profile?.expYears, profile?.state, profile?.dob]);
  const useRm = rm.on && rText.trim().length >= 50;
  const [feed, setFeed] = useState<Feed | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [ack, setAck] = usePersisted<string>('jaos_gov_postings_ack', '');
  const [f, setF] = usePersisted('jaos_gov_postings_filter', { q: '', state: '', lesser: false, official: false, soon: false, sort: 'rank', deputation: false, allLevels: false, adv: ADV0 as Partial<Adv>, advOpen: false, auto: false });
  const adv: Adv = { ...ADV0, ...(f.adv || {}) }; const setAdv = (patch: Partial<Adv>) => setF({ ...f, adv: { ...adv, ...patch } });
  const toggle = (k: 'quals' | 'sectors' | 'tiers' | 'emp', v: string) => setAdv({ [k]: adv[k].includes(v) ? adv[k].filter((x) => x !== v) : [...adv[k], v] });
  const applyMine = () => { const a = advFromProfile(profile, adv); const { state, ...rest } = a; setF({ ...f, state: state ?? f.state, adv: { ...adv, ...rest }, auto: true }); };
  // t385u: one-time details fill the search the first time they exist, so every later visit starts from the person's profile.
  useEffect(() => { if (!f.auto && profile && (profile.dob || profile.state)) applyMine(); }, [profile?.dob, profile?.state]); // eslint-disable-line react-hooks/exhaustive-deps
  const load = async () => {
    setBusy(true); setErr('');
    try {
      const r = await fetch('/api/gov/postings', { cache: 'no-store' });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      if (Array.isArray(j.postings) && j.postings.length > 0) {
        setFeed(j);
        try { localStorage.setItem(GOV_CACHE_KEY, JSON.stringify(j)); } catch { /* ignore */ }
      } else {
        const cached = loadCachedGovFeed();
        if (cached) {
          setFeed(cached);
        } else {
          setFeed({ postings: [], checkedAt: j.checkedAt || new Date().toISOString(), warnings: ['Live upstream feeds returned no active postings right now.'], sources: Array.isArray(j.sources) ? j.sources : [] });
        }
      }
    } catch (e: any) {
      const cached = loadCachedGovFeed();
      if (cached) {
        setFeed(cached);
        setErr(`Live feed is temporarily slow (${e.message}). Showing your browser's previously synced real postings — verify closing dates on the official .gov.in notice.`);
      } else {
        setFeed(null);
        setErr(`Live government feed is temporarily unavailable (${e.message}). Browse the official portals below or retry.`);
      }
    } finally { setBusy(false); }
  };
  useEffect(() => { load(); }, []);
  const stateCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of feed?.postings || []) {
      const s = (p.state || '').trim();
      if (s) counts.set(s, (counts.get(s) || 0) + 1);
    }
    return counts;
  }, [feed]);
  const states = useMemo(() => {
    const all = new Set<string>(INDIAN_STATES_AND_UTS);
    for (const s of stateCounts.keys()) all.add(s);
    return [...all].sort((a, b) => a.localeCompare(b));
  }, [stateCounts]);
  const [track, setTrack] = useState<'all' | 'cadre' | 'lateral'>('all');
  const res = govResults(feed?.postings || [], f, profile, keywords); const hidden = res.hidden;
  const eff = profile ? { ...profile, cat: adv.cat || profile.cat } : null;
  const list0 = res.list.filter((p) => track === 'all' || govTrack(p) === track);
  const list = useRm ? list0.map((p, i) => ({ p, i, m: matchResume(p, facts) })).sort((a, b) => b.m.score - a.m.score || a.i - b.i).map((x) => x.p) : list0;
  const chip = (on: boolean, label: string, onClick: () => void, id?: string) => <button type="button" key={label} aria-pressed={on} onClick={onClick} data-testid={id} className={`min-h-9 cursor-pointer rounded-full border px-3 py-1 text-sm ${on ? 'border-primary bg-accent text-primary' : 'border-border hover:bg-muted'}`}>{label}</button>;
  const csv = () => downloadText('gov-postings.csv', ['title,org,state,location,last_date,pay,vacancies,notice'].concat(list.map((p) => [p.title, p.org, p.state, p.location, p.lastDate, p.pay, p.vacancies, p.noticeUrl].map(toCsvCell).join(','))).join('\n'), 'text/csv');
  return (
    <Card className="mb-5 grid min-w-0 gap-3" data-testid="gov-postings">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-medium">Live government job postings</h2>
        <div className="flex gap-2"><Button variant="outline" onClick={load} disabled={busy} data-testid="gov-postings-refresh"><RefreshCw size={15} /> {busy ? 'Checking…' : 'Refresh'}</Button>{list.length > 0 && <Button variant="outline" onClick={csv}>Download CSV</Button>}</div></div>
      <p className="text-sm text-muted-foreground" data-testid="gov-swr-notice">Aggregated from public feeds — always verify final eligibility and closing dates on the official <code>.gov.in</code> notice. {feed?.checkedAt && <span className="ml-1 font-medium text-foreground" data-testid="gov-last-synced">Last synced: {new Date(feed.checkedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })} IST</span>}</p>
      <div className="grid gap-2 rounded-lg border border-primary/40 bg-accent/40 p-3 text-sm" data-testid="gov-resume-banner">
        <label className="flex min-h-11 items-center gap-2 font-medium"><input type="checkbox" checked={rm.on} onChange={(e) => setRm({ ...rm, on: e.target.checked })} data-testid="gov-resume-toggle" /> Match against my resume</label>
        {rSaved ? <p className="text-muted-foreground" data-testid="gov-resume-source">Using your saved resume (My resume, this browser only){facts.degrees.length ? <>: <b>{facts.degrees.join(', ')}</b> → {facts.cadres.slice(0, 5).join(', ')}</> : ''}{facts.years != null ? ` · ${facts.years} yrs experience` : ''}.</p>
          : <div className="grid gap-2"><p className="text-muted-foreground">No resume saved yet. Paste it or upload a file; it stays in this browser.</p>
            <textarea className="min-h-24 w-full rounded-lg border border-border bg-background p-2" aria-label="Paste your resume" value={rm.pasted} onChange={(e) => setRm({ ...rm, pasted: e.target.value })} placeholder="Paste your resume text" data-testid="gov-resume-paste" />
            <label className="inline-flex min-h-11 w-fit cursor-pointer items-center rounded-lg border border-border px-4">Upload resume (PDF, DOCX, TXT)<input type="file" hidden accept=".pdf,.docx,.txt" onChange={async (e) => { const fl = e.target.files?.[0]; if (!fl) return; setRmBusy('Reading…'); try { setRm({ ...rm, pasted: await readOfferFile(fl, setRmBusy) }); setRmBusy(''); } catch (er: any) { setRmBusy(er?.message || 'Could not read the file.'); } }} /></label>
            {rmBusy && <p role="status">{rmBusy}</p>}
            {rText.trim().length >= 50 && facts.degrees.length > 0 && <p className="text-muted-foreground"><b>{facts.degrees.join(', ')}</b> → {facts.cadres.slice(0, 5).join(', ')}</p>}</div>}
        {useRm && <p className="text-muted-foreground">Ranked by resume fit: cadre and degree fit first, then skill overlap, age limit and your state. Every card says why.</p>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-full border border-border bg-muted/50 px-3.5 py-2 text-xs text-muted-foreground" data-testid="gov-independent-pill" role="note">
        <span>Independent tool by Akash Sync Agent · Not affiliated with any government body · Verify on official portals</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="min-w-0 sm:col-span-2"><Label htmlFor="gpq">Search title, organisation or place</Label><Input id="gpq" value={f.q} placeholder="e.g. clerk, court, engineer, Kerala" onChange={(e) => setF({ ...f, q: e.target.value })} /></div>
        <div className="min-w-0"><Label htmlFor="gps">Job location (state)</Label><Select id="gps" aria-label="Job location (state)" value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })}><option value="">All states</option>{states.map((s) => { const c = stateCounts.get(s) || 0; return <option key={s} value={s}>{s} ({c})</option>; })}</Select></div>
        <div className="flex flex-col justify-end gap-1 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.lesser} onChange={(e) => setF({ ...f, lesser: e.target.checked })} data-testid="gp-lesser" /> Lesser-known only</label>
          <label className="flex items-center gap-2"><input type="checkbox" data-testid="gp-official" checked={f.official} onChange={(e) => setF({ ...f, official: e.target.checked })} /> Official link only</label>
          <label className="flex items-center gap-2"><input type="checkbox" data-testid="gp-soon" checked={f.soon} onChange={(e) => setF({ ...f, soon: e.target.checked })} /> Closing in 7 days</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.deputation} onChange={(e) => setF({ ...f, deputation: e.target.checked })} data-testid="gp-deputation" /> Show deputation-only posts</label></div>
        <div className="min-w-0"><Label htmlFor="gpo">Sort</Label><Select id="gpo" value={f.sort} onChange={(e) => setF({ ...f, sort: e.target.value })} data-testid="gp-sort"><option value="rank">Best match (closing soon, lesser-known, clear pay)</option><option value="date">Last date first</option></Select></div>
      </div>
      <div className="grid gap-3 rounded-lg border border-border p-3" data-testid="gov-adv">
        <div className="flex flex-wrap items-center justify-between gap-2"><button type="button" className="min-h-11 cursor-pointer text-left font-medium text-primary underline" aria-expanded={!!f.advOpen} onClick={() => setF({ ...f, advOpen: !f.advOpen })} data-testid="gov-adv-toggle">{f.advOpen ? 'Hide' : 'Show'} advanced search{advCount(adv) ? ` (${advCount(adv)} in use)` : ''}</button>
          <div className="flex flex-wrap gap-2">{profile && <Button variant="outline" onClick={applyMine} data-testid="gov-adv-mine">Use my details</Button>}<Button variant="ghost" onClick={() => { setF({ ...f, q: '', state: '', lesser: false, official: false, soon: false, deputation: false, allLevels: false, adv: ADV0 }); setTrack('all'); }} data-testid="gov-adv-clear">Clear filters</Button></div></div>
        {f.auto && profile && <p className="text-xs text-muted-foreground" data-testid="gov-adv-auto">Filled from "Your details" below (saved in this browser): {[adv.ageFit ? 'age limit with your category' : '', adv.qualFit ? 'your qualification' : ''].filter(Boolean).join(' and ') || 'your profile'}{profile.spec ? `; ${profile.spec} posts first` : ''}{profile.state || profile.city ? `; ${[profile.city, profile.state].filter(Boolean).join(', ')} ranked higher` : ''}. Posts whose notice does not state these are kept. Change any filter, or press Clear filters to search everything.</p>}
        {f.advOpen && <div className="grid gap-3 text-sm">
          <div><div className="mb-1 font-medium">Qualification the post asks for</div><div className="flex flex-wrap gap-2" data-testid="gov-adv-quals">{QUALS.map(([v, l]) => chip(adv.quals.includes(v), l, () => toggle('quals', v)))}</div>
            <label className="mt-1 flex items-center gap-2"><input type="checkbox" checked={adv.unstated} onChange={(e) => setAdv({ unstated: e.target.checked })} /> Also include posts whose notice text does not state a qualification</label></div>
          <div><div className="mb-1 font-medium">Sector</div><div className="flex flex-wrap gap-2" data-testid="gov-adv-sectors">{SECTORS.map(([v, l]) => chip(adv.sectors.includes(v), l, () => toggle('sectors', v)))}</div></div>
          <div><div className="mb-1 font-medium">Job level</div><div className="flex flex-wrap gap-2" data-testid="gov-adv-tiers">{TIERS.map(([v, l]) => chip(adv.tiers.includes(v), l, () => toggle('tiers', v)))}</div>
            <label className="mt-1 flex items-center gap-2"><input type="checkbox" checked={!!f.allLevels} onChange={(e) => setF({ ...f, allLevels: e.target.checked })} data-testid="gp-all-levels" /> Show all levels (includes peon, MTS, clerk and driver posts far below your qualification)</label></div>
          <div><div className="mb-1 font-medium">Job type</div><div className="flex flex-wrap gap-2">{EMP.map(([v, l]) => chip(adv.emp.includes(v), l, () => toggle('emp', v)))}</div></div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="min-w-0"><Label htmlFor="gad">Department or organisation</Label><Input id="gad" value={adv.dept} placeholder="e.g. Railways, High Court, ISRO" onChange={(e) => setAdv({ dept: e.target.value })} data-testid="gov-adv-dept" /></div>
            <div className="min-w-0"><Label htmlFor="gac">City or district</Label><Input id="gac" value={adv.city} placeholder="e.g. Lucknow" onChange={(e) => setAdv({ city: e.target.value })} data-testid="gov-adv-city" /></div>
            <div className="min-w-0"><Label htmlFor="gacat" hint="for age relaxation">Category</Label><Select id="gacat" value={adv.cat} onChange={(e) => setAdv({ cat: e.target.value as '' | Cat })} data-testid="gov-adv-cat"><option value="">From my details{profile ? ` (${profile.cat})` : ''}</option>{(['GEN', 'EWS', 'OBC', 'SC', 'ST'] as Cat[]).map((c) => <option key={c} value={c}>{c === 'GEN' ? 'General' : c === 'OBC' ? 'OBC (non-creamy layer)' : c}</option>)}</Select></div>
          </div>
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2"><input type="checkbox" checked={adv.ageFit} onChange={(e) => setAdv({ ageFit: e.target.checked })} data-testid="gov-adv-agefit" /> Only posts my age fits (with category relaxation)</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={adv.qualFit} onChange={(e) => setAdv({ qualFit: e.target.checked })} data-testid="gov-adv-qualfit" /> Only posts my qualification meets</label></div>
          <p className="text-xs text-muted-foreground">Filters use only what each notice states. A post whose notice does not state an age limit or qualification is kept, marked "Check notice".</p>
        </div>}
      </div>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Government track" data-testid="gov-track-tabs">
        {([['all', 'All government'], ['cadre', 'Cadre exams (age-capped)'], ['lateral', 'Lateral / Consultant / Young Professional (all ages)']] as const).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={track === k} onClick={() => setTrack(k)} className={`min-h-11 rounded-full px-4 text-sm cursor-pointer ${track === k ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'}`}>{label} · {(feed?.postings || []).filter((p) => k === 'all' || govTrack(p) === k).length}</button>))}
      </div>
      {hidden > 0 && <p className="text-xs text-muted-foreground" data-testid="gp-hidden">{hidden} posts far below your qualification (peon, MTS, clerk, driver, Group C/D clerical) are hidden. Tick "Show all levels" in advanced search to see them.</p>}
      <p className="text-xs text-muted-foreground" data-testid="gp-elig-help"><b>About the labels:</b> they use your <b>profession</b> (professional degree), <b>education</b>, <b>date of birth</b>, <b>category</b> (and PwBD), <b>state</b> and <b>years of experience</b> from "Your details" below, saved only in this browser. <b>Strong match</b> = a post in your profession that nothing in the notice rules you out of. <b>Eligible</b> = the notice states both an age limit and a qualification and you meet them (standard OBC +3, SC/ST +5, PwBD +10 years). <b>Check notice</b> = something is missing from the notice text or you may not meet it; the reason is shown. Best match ranks by profession, then level fit, eligibility, pay, your state and days left. It is a hint, not legal advice.</p>
      {err && <p className="text-sm text-danger" role="alert">{err}</p>}
      <PinnedPortals />
      {feed && <p className="text-xs text-muted-foreground" data-testid="gov-postings-meta">{list.length} of {feed.postings.length} open postings · checked {new Date(feed.checkedAt).toLocaleString('en-IN')} · sources: {feed.sources.join('; ')}{feed.warnings.length ? ` · some sources unavailable: ${feed.warnings.join('; ')}` : ''}</p>}
      {err && (
        <div role="alert" data-testid="gov-feed-error" className="rounded-lg border border-border bg-muted/50 p-4 text-sm">
          <p className="font-medium text-foreground">{err}</p>
          {!feed && (
            <div className="mt-3 grid gap-2" data-testid="gov-portals-fallback">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Official Government Portals (check live notices directly)</p>
              <ul className="grid gap-2 sm:grid-cols-2">
                {OFFICIAL_PORTALS_FALLBACK.map((portal) => (
                  <li key={portal.url} className="rounded-lg border border-border bg-card-solid p-3">
                    <a className="inline-flex min-h-11 items-center gap-1.5 font-medium text-primary underline" href={portal.url} target="_blank" rel="noopener noreferrer">
                      {portal.name} <ExternalLink size={14} />
                    </a>
                    <p className="mt-0.5 text-xs text-muted-foreground">{portal.desc}</p>
                  </li>
                ))}
              </ul>
              <div className="mt-2">
                <Button variant="outline" onClick={load} disabled={busy} data-testid="gov-retry-live">
                  <RefreshCw size={15} /> {busy ? 'Retrying…' : 'Retry live feed'}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
      {!feed && !err && <div className="h-40 animate-pulse rounded-lg bg-muted" aria-label="Loading postings" />}
      <ul className="grid gap-3">{list.slice(0, 120).map((p) => { const left = daysLeft(p.lastDate); return (
        <li key={p.id} className="min-w-0 rounded-lg border border-border p-3 [overflow-wrap:anywhere]" data-testid="gov-posting">
          <div className="flex flex-wrap items-start justify-between gap-2">{(() => { const clean = cleanPostingTitleOrg(p.title, p.org); return <div className="min-w-0"><div className="font-medium">{clean.title}</div>{(clean.org || p.location) && <div className="text-sm text-muted-foreground">{clean.org}{clean.org && p.location ? ' · ' : ''}{p.location || ''}</div>}</div>; })()}
            <div className="flex flex-wrap gap-1"><Badge tone={p.official ? 'primary' : 'gold'}>{p.official ? 'Official .gov.in / .nic.in' : 'Aggregator link'}</Badge>{p.lesserKnown && <Badge tone="primary">Lesser-known</Badge>}{p.level && <Badge tone="muted">{p.level}</Badge>}{p.employmentType && p.employmentType !== 'permanent' && <Badge tone="gold">{p.employmentType}</Badge>}<Badge tone={left <= 3 ? 'danger' : 'muted'}>{left <= 0 ? 'Closes today' : `${left} day${left === 1 ? '' : 's'} left`}</Badge></div></div>
          {useRm && (() => { const m = matchResume(p, facts); return <p className={`mt-1 text-sm ${m.eligible ? 'text-primary' : 'text-muted-foreground'}`} data-testid="gp-resume-why">{m.why}</p>; })()}
          {(() => { const o = profileOverlap(p, keywords); return o.hits.length ? <p className="mt-1 text-xs text-muted-foreground" data-testid="gp-match">Matches your profile: {o.hits.join(', ')}</p> : null; })()}
          {(() => { const e = matchLabel(p, eff); return <p className="mt-2 text-sm" data-testid="gp-elig"><Badge tone={e.label === 'strong' ? 'primary' : e.label === 'eligible' ? 'gold' : 'muted'}>{LABEL_TEXT[e.label]}</Badge> <span className="text-xs text-muted-foreground">{e.why.join(' ')}</span></p>; })()}
          <dl className="mt-2 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
            <div><dt className="inline text-muted-foreground">Last date: </dt><dd className="inline font-medium" data-testid="gp-last">{fmt(p.lastDate)}</dd></div>
            <div><dt className="inline text-muted-foreground">State: </dt><dd className="inline">{p.state || 'see notice'}</dd></div>
            <div><dt className="inline text-muted-foreground">Pay: </dt><dd className="inline">{p.pay || 'see notice'}</dd></div>
            <div><dt className="inline text-muted-foreground">Vacancies: </dt><dd className="inline">{p.vacancies || 'see notice'}</dd></div>
            {p.eligibility && <div className="sm:col-span-2"><dt className="inline text-muted-foreground">Eligibility: </dt><dd className="inline">{p.eligibility}</dd></div>}
          </dl>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm"><a className="inline-flex items-center gap-1 text-primary underline" href={p.noticeUrl} target="_blank" rel="noopener noreferrer">{((p as any).linkHealth === 'unknown' || (p as any).linkHealth === 'unchecked') && <span className="text-xs text-muted-foreground" data-testid="gp-unverified">Link unchecked (the site did not answer our check)</span>}{p.official ? ((p as any).linkKind === 'site' ? 'Official site (find the advert there)' : 'Read official notice') : 'Notice page (aggregator, find the official link there)'} <ExternalLink size={13} /></a>{p.official && (isVerifiedNotice(p) ? <span className="text-xs text-primary" data-testid="gp-verified">✓ Verified notice link on an official domain ({p.trust === 'WHITELIST_PSU' ? 'listed public-sector site' : '.gov.in / .nic.in / .ac.in'})</span> : <span className="text-xs text-muted-foreground" data-testid="gp-unchecked">Unchecked: official domain, but not confirmed to be the notice itself{(p as any).linkKind === 'site' ? ' (listing page)' : ''}</span>)}
            {p.applyUrl && <a className="text-primary underline" href={p.applyUrl} target="_blank" rel="noopener noreferrer">Apply link</a>}
            <span className="text-xs text-muted-foreground">via {p.source} · last verified {fmt(p.verifiedAt)}</span></div>
        </li>); })}</ul>
      {feed?.unverified && <UnverifiedList items={feed.unverified} />}
      {feed && !list.length && (
        <div className="grid gap-3 rounded-xl border border-border bg-muted/40 p-4 text-sm text-muted-foreground" data-testid="gp-empty">
          <p><b>No open government posts match your profile and filters right now.</b> We never make up posts, so this list stays empty until an official notice is open. Government bodies release notices in waves (often on Fridays and Saturdays with Employment News).</p>
          <div className="flex flex-wrap gap-2">
            {f.state && <Button size="sm" data-testid="gp-search-all-states" onClick={() => setF({ ...f, state: '' })}>Search all states</Button>}
            {(f.q || f.lesser || f.official || f.soon) && <Button size="sm" variant="outline" data-testid="gp-reset-filters" onClick={() => setF({ ...f, q: '', state: '', lesser: false, official: false, soon: false })}>Clear search filters</Button>}
          </div>
        </div>
      )}
      <details className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground" data-testid="gov-declaration">
        <summary className="cursor-pointer font-medium text-foreground">Data source &amp; verification note (independent directory)</summary>
        <ul className="ml-5 mt-2 list-disc grid gap-1">
          <li><b>Aggregated from public sources, not an official government website.</b> Not affiliated with or endorsed by the Government of India, any State Government, UPSC, SSC or any PSU. No personal data is collected for this feed.</li>
          <li><b>Always verify on the official notice before applying.</b> Dates, pay, age crucial dates and eligibility can change. Apply at least 48 hours before deadlines to avoid portal rush. Not legal advice.</li>
          <li>Feed copies are cached for about 30 minutes to protect server limits.</li>
        </ul>
        <label className="mt-2 flex items-start gap-2"><input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0" checked={!!ack} onChange={(e) => setAck(e.target.checked ? new Date().toISOString() : '')} data-testid="gov-ack" /> <span>I have read this (optional; saved only in this browser{ack ? `, ${new Date(ack).toLocaleString('en-IN')}` : ''}).</span></label>
      </details>
    </Card>
  );
}
