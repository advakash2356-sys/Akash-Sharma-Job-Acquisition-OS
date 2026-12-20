import { useRef, useState } from 'react';
import { Download, ExternalLink, Loader2, Search, Upload } from 'lucide-react';
import { Badge, Button, Card, Input, Label, PageHeader, Select } from '../components/ui';
import { useApp } from '../lib/state';
import { useLocalState } from '../lib/useLocalState';
import { scoped } from '../lib/storage';
import { authedFetch } from '../lib/api';
import { today } from '../lib/utils';
import { APPLIED_KEY, SEARCH_PROFILE_KEY, cleanSearchProfile, defaultSearchProfile, isApplied, parseAppliedCsv, SOURCE_PACKS, type Applied, type LearnedRule, type SearchProfile } from '../lib/searchProfile';
import type { Job } from '../types';

interface Verify { locationLine: string; salary: string; type: string; sponsorship: string; checkedOn: string; missing: string[] }
interface Hit { id: string; title: string; company: string; location: string; url: string; postedAt: string; source: string; description: string; score: number; reasons: string[]; flags: string[]; badges?: string[]; lesserKnown?: boolean; verify?: Verify; needsCheck?: string[]; pack?: string }
interface Drop { title: string; company: string; url: string; source: string; reason: string }
interface Out { needsCheck?: Hit[]; packNotes?: string[]; dropped?: Drop[]; jobs: Hit[]; terms: string[]; boards: string[]; steps: string[]; warnings: string[] }

const csv = (a: string[]) => a.join(', ');
const uncsv = (s: string) => s.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);

/** Per-user Search Profile + the generic finder it drives (server/finder.ts). Saved in this browser per account; export/import as JSON. */
export default function Finder() {
  const { user, setJobs, jobs, go } = useApp();
  const [stored, setSp] = useLocalState<SearchProfile>(scoped(SEARCH_PROFILE_KEY, user?.uid || 'guest'), defaultSearchProfile(user?.email));
  const sp: SearchProfile = { ...defaultSearchProfile(user?.email), ...stored }; // older saved profiles get the new fields
  const [applied, setApplied] = useLocalState<Applied[]>(scoped(APPLIED_KEY, user?.uid || 'guest'), []);
  const [rule, setRule] = useState<LearnedRule>({ kind: 'drop', phrase: '', context: '', note: '' });
  const csvFile = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [out, setOut] = useState<Out | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const set = (p: Partial<SearchProfile>) => setSp({ ...sp, ...p });
  const list = (k: 'titles' | 'synonyms' | 'skills' | 'locations' | 'countries' | 'exclusions' | 'lacks', label: string, hint: string) => (
    <div><Label htmlFor={`sp-${k}`} hint={hint}>{label}</Label><Input id={`sp-${k}`} data-testid={`sp-${k}`} defaultValue={csv(sp[k])} onBlur={(e) => set({ [k]: uncsv(e.target.value) } as any)} /></div>);
  const cacheKey = scoped('jaos_finder_cache_v1', user?.uid || 'guest');
  const [cachedNote, setCachedNote] = useState('');
  /** Daily local cache: the same profile searched again on the same day reuses the saved results (no re-fetch). */
  const find = async (force = false) => {
    const day = today(); const sig = JSON.stringify(sp);
    if (!force) { try { const c = JSON.parse(localStorage.getItem(cacheKey) || 'null'); if (c && c.day === day && c.sig === sig && c.result) { setOut(c.result); setErr(''); setCachedNote('Showing results saved earlier today for this profile.'); return; } } catch { /* ignore a bad cache */ } }
    setCachedNote('');
    setBusy(true); setErr('');
    try {
      const r = await authedFetch('/api/jobs/find', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ profile: sp }) }, { timeoutMs: 60000 }, 'The job finder');
      const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`); setOut(d.result); try { localStorage.setItem(cacheKey, JSON.stringify({ day, sig, result: d.result })); } catch { /* storage full: skip the cache */ }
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
  const importApplied = async (f?: File) => { if (!f) return; try { const a = parseAppliedCsv(await f.text()); setApplied(a); setErr(''); } catch (e: any) { setErr(e.message || 'Could not read that CSV.'); } };
  const addRule = () => { if (!rule.phrase.trim()) return; set({ rules: [...sp.rules, { ...rule, phrase: rule.phrase.trim() }] }); setRule({ kind: 'drop', phrase: '', context: '', note: '' }); };
  // Already applied / already in your pipeline: hidden here, listed under "why hidden".
  const known = [...applied, ...jobs.map((j) => ({ company: j.company, title: j.title, url: j.url }))];
  const shown = out ? out.jobs.filter((h) => !isApplied(h, known)) : [];
  const drops: Drop[] = out ? [...out.jobs.filter((h) => isApplied(h, known)).map((h) => ({ ...h, reason: 'Already applied / in your pipeline' })), ...(out.dropped || [])] : [];
  const byReason = drops.reduce<Record<string, number>>((m, d) => { const k = d.reason.replace(/\(.*\)|".*"/g, '').trim(); m[k] = (m[k] || 0) + 1; return m; }, {});
  const exportJson = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(sp, null, 2)], { type: 'application/json' })); a.download = `search-profile-${today()}.json`; a.click(); };
  const importJson = async (f?: File) => { if (!f) return; try { setSp(cleanSearchProfile(JSON.parse(await f.text()))); setErr(''); location.reload(); } catch { setErr('That file is not a search profile.'); } };

  const needs = out ? (out.needsCheck || []).filter((h) => !isApplied(h, known)) : [];
  const card = (h: Hit) => (
            <Card key={h.id} className="flex flex-wrap items-start gap-3 p-4 [overflow-wrap:anywhere]">
              <div className="min-w-0 flex-1"><div className="font-medium">{h.title}</div><div className="text-sm text-muted-foreground">{h.company} · {h.location || 'location not stated'} · {h.source}{h.postedAt ? ' · ' + h.postedAt : ''}{h.pack ? ' · ' + h.pack : ''}</div>
                {h.verify && <dl className="mt-2 grid gap-x-4 gap-y-0.5 text-xs sm:grid-cols-2" data-testid="finder-verify">
                  <div><dt className="inline text-muted-foreground">Location (exact): </dt><dd className="inline">{h.verify.locationLine}</dd></div>
                  <div><dt className="inline text-muted-foreground">Salary: </dt><dd className="inline">{h.verify.salary}</dd></div>
                  <div><dt className="inline text-muted-foreground">Type: </dt><dd className="inline">{h.verify.type}</dd></div>
                  <div><dt className="inline text-muted-foreground">Sponsorship / work auth: </dt><dd className="inline">{h.verify.sponsorship}</dd></div>
                  <div><dt className="inline text-muted-foreground">Checked on: </dt><dd className="inline">{h.verify.checkedOn}</dd></div>
                  {!!h.needsCheck?.length && <div className="text-danger">Needs check: {h.needsCheck.join(', ')}</div>}
                </dl>}
                <ul className="mt-1 text-xs text-muted-foreground" data-testid="finder-reasons">{h.reasons.map((r) => <li key={r}>✓ {r}</li>)}{h.flags.map((f) => <li key={f} className="text-danger">! {f}</li>)}</ul></div>
              <span className="font-mono text-lg text-gold" data-testid="finder-score">{h.score}/100</span>
              {(h.badges || []).map((b) => <Badge key={b} tone="gold">{b}</Badge>)}
              {h.lesserKnown && <Badge tone="primary">Lesser-known</Badge>}
              <Button size="sm" onClick={() => open(h)} data-testid="finder-open">Save & open job</Button>
              <a className="inline-flex items-center gap-1 text-sm text-primary underline" href={h.url} target="_blank" rel="noopener noreferrer">Posting <ExternalLink size={13} /></a>
            </Card>);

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
        <fieldset className="grid gap-2 rounded-lg border p-3 text-sm sm:col-span-2" data-testid="sp-relocation">
          <legend className="px-1 font-medium">Relocation &amp; workweek</legend>
          <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" data-testid="sp-reloc-india" checked={!!(sp.relocateIndia ?? sp.needsRelocation)} onChange={(e) => set({ relocateIndia: e.target.checked })} /><span>Relocate anywhere in India<span className="block text-xs text-muted-foreground">Shows on-site / hybrid roles in other Indian cities (Bengaluru, Mumbai, Hyderabad, Pune, Chennai, Kolkata, Ahmedabad…) with a "Relocation · India" badge.</span></span></label>
          <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" data-testid="sp-reloc-abroad" checked={!!(sp.relocateAbroad ?? sp.needsVisa)} onChange={(e) => set({ relocateAbroad: e.target.checked })} /><span>Relocate abroad (only with visa &amp; relocation support)<span className="block text-xs text-muted-foreground">Shows international roles that say they sponsor visas or support relocation, with a "Visa / Relocation" badge. Pakistan is always excluded. Abroad roles usually need a passport.</span></span></label>
          <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" data-testid="sp-sunday" checked={!!sp.sundayHighPay} onChange={(e) => set({ sundayHighPay: e.target.checked })} /><span>Open to Sundays / 6–7 day weeks if pay is ₹<input aria-label="Sunday rule minimum pay in LPA" type="number" min={1} max={500} className="mx-1 w-16 rounded border bg-transparent px-1" value={sp.sundayMinLpa ?? 45} onChange={(e) => set({ sundayMinLpa: Math.max(1, Math.min(500, Number(e.target.value) || 45)) })} /> LPA or more<span className="block text-xs text-muted-foreground">Off: 4–5 day weeks only, and 6–7 day / Sunday roles are hidden. On: they stay when the posted pay reaches this amount (flagged if pay is not listed).</span></span></label>
        </fieldset>
        {list('exclusions', 'Never show jobs that mention', 'e.g. court practice, internship')}
        {list('lacks', "Licences / degrees you don't have", 'Jobs that REQUIRE one are hidden, e.g. certificate of practice, CPA')}
        <div className="sm:col-span-2" data-testid="sp-packs"><Label hint="Optional. Each pack reads its company boards live, on top of the normal search. Location wording: Anywhere / Worldwide / Global count as open; US-only, North America-only and EU-only remote roles are hidden.">Source packs</Label>
          <div className="grid gap-2 sm:grid-cols-2">{SOURCE_PACKS.map((pk) => <label key={pk.id} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={(sp.packs || []).includes(pk.id)} onChange={(e) => set({ packs: e.target.checked ? [...(sp.packs || []), pk.id] : (sp.packs || []).filter((x) => x !== pk.id) })} /><span>{pk.label}<span className="block text-xs text-muted-foreground">{pk.hint}</span></span></label>)}</div>
          <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={!!sp.allowEU} onChange={(e) => set({ allowEU: e.target.checked })} /> Allow "EU only" remote roles</label>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm"><Label htmlFor="sp-maxage" hint="0 = no age limit">Hide postings older than</Label><Input id="sp-maxage" data-testid="sp-maxage" type="number" min={0} max={365} className="w-24" value={sp.maxAgeDays ?? 60} onChange={(e) => set({ maxAgeDays: Math.max(0, Math.min(365, Number(e.target.value) || 0)) })} /><span>days</span></div></div>
        <div className="sm:col-span-2" data-testid="sp-rules"><Label hint="Teach the finder: hide a phrase, require context for an ambiguous word, or lower a score. No code needed.">Learned rules ({sp.rules.length})</Label>
          <ul className="mb-2 space-y-1 text-xs">{sp.rules.map((r, i) => <li key={i} className="flex items-center gap-2"><Badge tone="primary">{r.kind}</Badge><span>"{r.phrase}"{r.kind === 'needs' && r.context ? ` needs: ${r.context}` : ''}{r.note ? ` — ${r.note}` : ''}</span><button type="button" className="text-danger underline" onClick={() => set({ rules: sp.rules.filter((_, j) => j !== i) })} aria-label={`Remove rule ${r.phrase}`}>remove</button></li>)}</ul>
          <div className="grid gap-2 sm:grid-cols-[8rem_1fr_1fr_1fr_auto]">
            <Select aria-label="Rule kind" value={rule.kind} onChange={(e) => setRule({ ...rule, kind: e.target.value as any })}><option value="drop">hide if</option><option value="needs">needs context</option><option value="penalty">lower score</option></Select>
            <Input aria-label="Phrase" placeholder="Phrase, e.g. CLM" value={rule.phrase} onChange={(e) => setRule({ ...rule, phrase: e.target.value })} data-testid="rule-phrase" />
            <Input aria-label="Context words" placeholder="Context words (for needs)" value={rule.context} onChange={(e) => setRule({ ...rule, context: e.target.value })} disabled={rule.kind !== 'needs'} />
            <Input aria-label="Why" placeholder="Why (shown as the reason)" value={rule.note} onChange={(e) => setRule({ ...rule, note: e.target.value })} />
            <Button size="sm" variant="outline" onClick={addRule} data-testid="rule-add">Add rule</Button>
          </div></div>
        <div className="flex flex-wrap items-center gap-2 text-sm sm:col-span-2"><span data-testid="applied-count">Already applied: {applied.length} imported + {jobs.length} in your pipeline (hidden from results)</span>
          <Button size="sm" variant="outline" onClick={() => csvFile.current?.click()}><Upload size={14} /> Import applied list (CSV with company, title)</Button>
          {applied.length > 0 && <Button size="sm" variant="ghost" onClick={() => setApplied([])}>Clear</Button>}
          <input ref={csvFile} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => importApplied(e.target.files?.[0])} /></div>
        <div className="flex flex-wrap items-end gap-2 sm:col-span-2">
          <Button onClick={() => find()} disabled={busy || !sp.titles.length} data-testid="find-jobs">{busy ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />} {busy ? 'Searching…' : 'Find jobs for this profile'}</Button>
          {out && <Button variant="ghost" onClick={() => find(true)} disabled={busy} data-testid="find-refresh">Refresh (search again)</Button>}
          {cachedNote && <span className="text-xs text-muted-foreground" data-testid="finder-cached">{cachedNote}</span>}
          <Button variant="outline" onClick={exportJson}><Download size={15} /> Export profile</Button>
          <Button variant="outline" onClick={() => file.current?.click()}><Upload size={15} /> Import profile</Button>
          <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => importJson(e.target.files?.[0])} />
        </div>
      </Card>
      {err && <p className="mb-4 text-sm text-danger" role="alert">{err}</p>}
      {out && <>
        <Card className="mb-4 text-sm" data-testid="finder-steps"><div className="label mb-2 text-muted-foreground">How these were found</div><ol className="list-decimal space-y-1 pl-5">{out.steps.map((s) => <li key={s}>{s}</li>)}</ol>{out.warnings.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Some sources were slow: {out.warnings.join(' · ')}</p>}</Card>
        {!!out.packNotes?.length && <Card className="mb-4 text-xs text-muted-foreground" data-testid="finder-packs"><div className="label mb-1">Source packs</div><ul className="space-y-0.5">{out.packNotes.map((n) => <li key={n}>{n}</li>)}</ul></Card>}
        <div className="grid gap-3" data-testid="finder-results">
          {shown.map(card)}
          {shown.length === 0 && <p className="text-muted-foreground">No eligible matches right now. Add synonyms, widen countries or work modes, then try again.</p>}
        </div>
        {needs.length > 0 && <div className="mt-5" data-testid="finder-needs-check"><h2 className="mb-2 text-base font-medium">Needs check ({needs.length})</h2><p className="mb-2 text-xs text-muted-foreground">These passed your filters, but the location line or UK sponsorship could not be confirmed from the posting. Open the posting and check before applying.</p><div className="grid gap-3">{needs.map(card)}</div></div>}
        {drops.length > 0 && <details className="mt-4 text-sm" data-testid="finder-dropped"><summary className="cursor-pointer text-muted-foreground">Why {drops.length} other jobs were hidden: {Object.entries(byReason).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} (${v})`).join(' · ')}</summary>
          <ul className="mt-2 space-y-1 text-xs">{drops.slice(0, 150).map((d, i) => <li key={i}><a className="underline" href={d.url} target="_blank" rel="noopener noreferrer">{d.title}</a> · {d.company} · <span className="text-danger">{d.reason}</span></li>)}</ul></details>}
      </>}
    </>
  );
}
