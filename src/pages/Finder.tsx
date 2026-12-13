import { useRef, useState } from 'react';
import { Download, ExternalLink, Loader2, Search, Upload } from 'lucide-react';
import { Badge, Button, Card, Input, Label, PageHeader, Select } from '../components/ui';
import { useApp } from '../lib/state';
import { useLocalState } from '../lib/useLocalState';
import { scoped } from '../lib/storage';
import { authedFetch } from '../lib/api';
import { today } from '../lib/utils';
import { SEARCH_PROFILE_KEY, cleanSearchProfile, defaultSearchProfile, type SearchProfile } from '../lib/searchProfile';
import type { Job } from '../types';

interface Hit { id: string; title: string; company: string; location: string; url: string; postedAt: string; source: string; description: string; score: number; reasons: string[]; flags: string[]; lesserKnown?: boolean }
interface Out { jobs: Hit[]; terms: string[]; boards: string[]; steps: string[]; warnings: string[] }

const csv = (a: string[]) => a.join(', ');
const uncsv = (s: string) => s.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);

/** Per-user Search Profile + the generic finder it drives (server/finder.ts). Saved in this browser per account; export/import as JSON. */
export default function Finder() {
  const { user, setJobs, jobs, go } = useApp();
  const [sp, setSp] = useLocalState<SearchProfile>(scoped(SEARCH_PROFILE_KEY, user?.uid || 'guest'), defaultSearchProfile(user?.email));
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [out, setOut] = useState<Out | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const set = (p: Partial<SearchProfile>) => setSp({ ...sp, ...p });
  const list = (k: 'titles' | 'synonyms' | 'skills' | 'locations' | 'countries' | 'exclusions', label: string, hint: string) => (
    <div><Label htmlFor={`sp-${k}`} hint={hint}>{label}</Label><Input id={`sp-${k}`} data-testid={`sp-${k}`} defaultValue={csv(sp[k])} onBlur={(e) => set({ [k]: uncsv(e.target.value) } as any)} /></div>);
  const find = async () => {
    setBusy(true); setErr('');
    try {
      const r = await authedFetch('/api/jobs/find', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ profile: sp }) }, { timeoutMs: 60000 }, 'The job finder');
      const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`); setOut(d.result);
    } catch (e: any) { setErr(e.message || 'The finder failed. Try again.'); } finally { setBusy(false); }
  };
  const open = (h: Hit) => {
    const have = jobs.find((j) => j.url === h.url);
    if (have) return go('job', have.id);
    const id = `fd-${Date.now().toString(36)}`;
    const job: Job = { id, title: h.title, company: h.company, url: h.url, description: h.description || `${h.title} at ${h.company}. ${h.location}`, status: 'Saved', createdAt: today(), notes: `Finder score ${h.score}/100: ${h.reasons.join('; ')}${h.flags.length ? `. Flags: ${h.flags.join('; ')}` : ''}`, interviews: [], source: 'Other',
      found: { provider: 'freehire', id: h.id, source: h.source, postedAt: h.postedAt, location: h.location, fit: { score: h.score, kind: 'keyword', summary: h.reasons.join('. ') } } as any } as Job;
    setJobs((js) => [job, ...js]); go('job', id);
  };
  const exportJson = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(sp, null, 2)], { type: 'application/json' })); a.download = `search-profile-${today()}.json`; a.click(); };
  const importJson = async (f?: File) => { if (!f) return; try { setSp(cleanSearchProfile(JSON.parse(await f.text()))); setErr(''); location.reload(); } catch { setErr('That file is not a search profile.'); } };

  return (
    <>
      <PageHeader eyebrow="Your search character" title="Job finder" subtitle="Tell it who you are and what you want. It expands your titles, searches public job boards and company career sites, discovers new company boards, checks you are eligible, and ranks every job with the reasons it matches." />
      <Card className="mb-5 grid gap-4 sm:grid-cols-2" data-testid="search-profile">
        {list('titles', 'Target titles', 'Comma separated')}
        {list('synonyms', 'Synonyms / other names', 'Other titles for the same work')}
        {list('skills', 'Skills', 'Tools, laws, domains')}
        <div className="grid grid-cols-2 gap-3">
          <div><Label htmlFor="sp-sen">Seniority</Label><Select id="sp-sen" value={sp.seniority} onChange={(e) => set({ seniority: e.target.value as any })}>{['', 'entry', 'mid', 'senior', 'manager', 'director'].map((s) => <option key={s} value={s}>{s || 'any'}</option>)}</Select></div>
          <div><Label htmlFor="sp-yrs">Years of experience</Label><Input id="sp-yrs" type="number" min={0} value={sp.years} onChange={(e) => set({ years: Number(e.target.value) || 0 })} /></div>
        </div>
        <div><Label>Work mode</Label><div className="flex flex-wrap gap-3 text-sm">{(['remote', 'hybrid', 'onsite'] as const).map((m) => <label key={m} className="flex items-center gap-1"><input type="checkbox" checked={sp.modes.includes(m)} onChange={(e) => set({ modes: e.target.checked ? [...sp.modes, m] : sp.modes.filter((x) => x !== m) })} /> {m}</label>)}</div></div>
        {list('locations', 'Preferred cities', 'For on-site / hybrid')}
        {list('countries', 'Countries you can work in', '2-letter codes, e.g. IN')}
        <div className="grid grid-cols-3 gap-3">
          <div><Label htmlFor="sp-shift">Shift</Label><Select id="sp-shift" value={sp.shift} onChange={(e) => set({ shift: e.target.value as any })}>{[['any', 'Any'], ['us', 'US / night'], ['uk', 'UK'], ['day', 'Day']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></div>
          <div><Label htmlFor="sp-floor">Salary floor (yearly)</Label><Input id="sp-floor" type="number" min={0} value={sp.salaryFloor} onChange={(e) => set({ salaryFloor: Number(e.target.value) || 0 })} /></div>
          <div><Label htmlFor="sp-cur">Currency</Label><Select id="sp-cur" value={sp.currency} onChange={(e) => set({ currency: e.target.value as any })}>{['INR', 'USD', 'GBP', 'EUR'].map((c) => <option key={c}>{c}</option>)}</Select></div>
        </div>
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-1"><input type="checkbox" checked={sp.needsVisa} onChange={(e) => set({ needsVisa: e.target.checked })} /> Abroad only with visa sponsorship</label>
          <label className="flex items-center gap-1"><input type="checkbox" checked={sp.needsRelocation} onChange={(e) => set({ needsRelocation: e.target.checked })} /> Needs relocation support</label>
          <label className="flex items-center gap-1"><input type="checkbox" checked={sp.preferStartups} onChange={(e) => set({ preferStartups: e.target.checked })} /> Include lesser-known startups</label>
        </div>
        {list('exclusions', 'Never show jobs that mention', 'e.g. court practice, COP, B.Tech')}
        <div className="flex flex-wrap items-end gap-2 sm:col-span-2">
          <Button onClick={find} disabled={busy || !sp.titles.length} data-testid="find-jobs">{busy ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />} {busy ? 'Searching…' : 'Find jobs for this profile'}</Button>
          <Button variant="outline" onClick={exportJson}><Download size={15} /> Export profile</Button>
          <Button variant="outline" onClick={() => file.current?.click()}><Upload size={15} /> Import profile</Button>
          <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => importJson(e.target.files?.[0])} />
        </div>
      </Card>
      {err && <p className="mb-4 text-sm text-danger" role="alert">{err}</p>}
      {out && <>
        <Card className="mb-4 text-sm" data-testid="finder-steps"><div className="label mb-2 text-muted-foreground">How these were found</div><ol className="list-decimal space-y-1 pl-5">{out.steps.map((s) => <li key={s}>{s}</li>)}</ol>{out.warnings.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Some sources were slow: {out.warnings.join(' · ')}</p>}</Card>
        <div className="grid gap-3" data-testid="finder-results">
          {out.jobs.map((h) => (
            <Card key={h.id} className="flex flex-wrap items-start gap-3 p-4 [overflow-wrap:anywhere]">
              <div className="min-w-0 flex-1"><div className="font-medium">{h.title}</div><div className="text-sm text-muted-foreground">{h.company} · {h.location || 'location not stated'} · {h.source}{h.postedAt ? ` · ${h.postedAt}` : ''}</div>
                <ul className="mt-1 text-xs text-muted-foreground" data-testid="finder-reasons">{h.reasons.map((r) => <li key={r}>✓ {r}</li>)}{h.flags.map((f) => <li key={f} className="text-danger">! {f}</li>)}</ul></div>
              <span className="font-mono text-lg text-gold" data-testid="finder-score">{h.score}/100</span>
              {h.lesserKnown && <Badge tone="primary">Lesser-known</Badge>}
              <Button size="sm" onClick={() => open(h)} data-testid="finder-open">Save & open job</Button>
              <a className="inline-flex items-center gap-1 text-sm text-primary underline" href={h.url} target="_blank" rel="noopener noreferrer">Posting <ExternalLink size={13} /></a>
            </Card>))}
          {out.jobs.length === 0 && <p className="text-muted-foreground">No eligible matches right now. Add synonyms, widen countries or work modes, then try again.</p>}
        </div>
      </>}
    </>
  );
}
