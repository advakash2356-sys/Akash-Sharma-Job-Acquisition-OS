import { AUDIT_FOOTER, SCAM_SHARE_FOOTER, downloadCard, redactPii, shareLinks, SITE } from '../lib/shareCard';
import { APP_HOST } from '../config/app';
import { useApp } from '../lib/state';
import { useRef, useState } from 'react';
import { ShieldAlert, Share2, Download, Trash2 } from 'lucide-react';
import { Badge, Button, Card, Input, Label, PageHeader, Textarea } from '../components/ui';
import { extractSenderDomain, normPhone, scanMessage, shareText, waLink, type ScamResult } from '../lib/scamShield';
import { CREDIT } from '../lib/brand';
import { VerdictShareCard } from '../components/VerdictShareCard';
import { checkCin, checkGstin, lookups } from '../lib/employerCheck';
import { CAP_WITH_GST, RA_LINK, SOURCES as AGENT_SOURCES, checkAgent, type AgentResult } from '../lib/agentCheck';
import { OFFER_ACCEPT, readOfferFile } from '../lib/docText';
import { downloadText, mailtoLink } from '../lib/exportResult';
import { Steps } from '../components/Steps';
import { LocalNote } from '../components/LocalNote';
import { usePersisted, clearPersisted } from '../lib/persist';
import { Mail, Upload } from 'lucide-react';

const SAMPLE = 'SAMPLE (made up): Hello, this is HR Kavya from Naukri. You are shortlisted for Tata Motors, salary double. Pay ₹1,800 registration fee by UPI to schedule 2 interviews today only. Contact on WhatsApp. Email: hr.kavya@naukri-jobs.in';
const KEY = 'jaos_reported_numbers';
const load = (): { n: string; note: string; at: string }[] => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
const COLORS = { red: '#b42318', amber: '#b54708', green: '#067647' };

/** Draws a shareable PNG card. Contains the verdict and sign names only: never the message, numbers or emails. */
function cardPng(r: ScamResult): Promise<Blob | null> {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1080; const g = c.getContext('2d')!;
  g.fillStyle = '#f6f4ef'; g.fillRect(0, 0, 1080, 1080);
  g.fillStyle = COLORS[r.verdict]; g.fillRect(0, 0, 1080, 24);
  g.fillStyle = '#1c1917'; g.font = '600 64px system-ui, sans-serif'; g.fillText('Job offer check', 80, 150);
  g.fillStyle = COLORS[r.verdict]; g.font = '700 44px system-ui, sans-serif'; g.fillText(r.verdict === 'red' ? 'Risk Indicators Detected — Verify Independently' : r.verdict === 'amber' ? 'Warning signs — verify independently' : 'No warning signs found', 80, 250, 920);
  g.fillStyle = '#1c1917'; g.font = '40px system-ui, sans-serif'; r.signs.slice(0, 6).forEach((s, i) => g.fillText(redactPii(`•  ${s.title}`), 80, 360 + i * 70));
  g.font = '600 42px system-ui, sans-serif'; g.fillText('Real employers never ask you to pay for a job.', 80, 860);
  g.fillStyle = '#57534e'; g.font = '22px system-ui, sans-serif'; g.fillText(SCAM_SHARE_FOOTER, 80, 940, 920); g.fillText(AUDIT_FOOTER, 80, 995, 920);
  return new Promise((res) => c.toBlob(res, 'image/png'));
}

export default function ScamShield() {
  const [f, setF] = usePersisted('jaos_scam_inputs', { msg: '', email: '', company: '', phone: '' }); const { msg, email, company, phone } = f;
  const setMsg = (v: string) => setF((x) => ({ ...x, msg: v })), setEmail = (v: string) => setF((x) => ({ ...x, email: v })), setCompany = (v: string) => setF((x) => ({ ...x, company: v })), setPhone = (v: string) => setF((x) => ({ ...x, phone: v }));
  const [fileMsg, setFileMsg] = useState('');
  const openFile = async (file?: File) => { if (!file) return; setFileMsg('Reading…'); try { const t = await readOfferFile(file, setFileMsg); setMsg(t); setR(null); setFileMsg(`Read ${file.name} on this device.`); } catch (x: any) { setFileMsg(x?.message || 'Could not read the file.'); } };
  const report = (x: ScamResult) => [`Job offer check: ${x.verdict.toUpperCase()} - ${x.headline}`, '', ...x.signs.map((g) => `- ${g.title}: ${g.detail}`), '', 'What to do:', ...x.advice.map((a) => `- ${a}`), '', 'Warning signs from simple rules, not a finding that anyone is a fraud.', `Checked free at ${APP_HOST}/scam-shield`].join('\n');
  const [cin, setCin] = useState(''); const [gst, setGst] = useState(''); const [site, setSite] = useState('');
  const app = useApp(); const verdictRef = useRef<HTMLDivElement>(null); const [analyzing, setAnalyzing] = useState(false); const [r, setR] = useState<ScamResult | null>(null);
  const FREE_WEBMAIL = new Set(['gmail.com', 'yahoo.com', 'yahoo.co.in', 'outlook.com', 'hotmail.com', 'live.com', 'icloud.com', 'rediffmail.com', 'proton.me', 'protonmail.com']);
  interface DomainCheckInfo { domain: string; registrationDate: string | null; ageDays: number | null; isNewlyRegistered: boolean; hasMxRecord: boolean; hasDmarc: boolean; riskLevel: 'high' | 'medium' | 'low' | 'unknown'; }
  const [domainInfo, setDomainInfo] = useState<DomainCheckInfo | null>(null);
  const [domainBusy, setDomainBusy] = useState(false);
  const [domainNote, setDomainNote] = useState('');
  const runScan = (payload: { message: string; email: string; company: string; phone: string }) => {
    setAnalyzing(true);
    const res = scanMessage(payload);
    setR(res);
    setDomainInfo(null);
    setDomainNote('');
    const dom = extractSenderDomain(payload.email, payload.message);
    if (dom) {
      if (FREE_WEBMAIL.has(dom)) {
        setDomainNote(`Sender uses free webmail (${dom}) rather than an official corporate domain.`);
      } else {
        setDomainBusy(true);
        fetch(`/api/check-domain?domain=${encodeURIComponent(dom)}`)
          .then((resp) => (resp.ok ? resp.json() : Promise.reject(new Error('lookup unavailable'))))
          .then((data: DomainCheckInfo) => setDomainInfo(data))
          .catch(() => setDomainNote(`Live domain-age lookup for ${dom} timed out or is temporarily unavailable. Verify the domain independently.`))
          .finally(() => setDomainBusy(false));
      }
    }
    setTimeout(() => { setAnalyzing(false); verdictRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 80);
  }; const [ad, setAd] = useState(''); const [ar, setAr] = useState<AgentResult | null>(null); const [ocr, setOcr] = useState(''); const [list, setList] = useState(load);
  const p = normPhone(phone); const mine = p ? list.filter((x) => x.n === p) : [];
  const save = (l: typeof list) => { setList(l); localStorage.setItem(KEY, JSON.stringify(l)); };
  const shareCard = async () => { if (!r) return; const b = await cardPng(r); if (!b) return; const f = new File([b], 'job-offer-check.png', { type: 'image/png' });
    if ((navigator as any).canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], text: shareText(r) }); return; } catch { /* cancelled */ } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  return (
    <>
      <PageHeader eyebrow="Free · runs in your browser" title="Scam Shield: check a recruiter's message" subtitle="Paste a job offer, call notes or email. It looks for warning signs such as fees, look-alike emails, pressure and chat-only contact, in English, Hindi and Hinglish. Your pasted text stays in your browser; extracted company domains are queried via public DNS/RDAP to check domain age and mail records." />
      <LocalNote onClear={() => { clearPersisted('jaos_scam_inputs', 'jaos_steps_scam', KEY); location.reload(); }} />
            <Steps id="scam" title="Check an offer in 4 steps" steps={[{ title: 'Paste the message, or upload the PDF / screenshot', body: 'Then press "Check for warning signs".' }, { title: 'Read the verdict, then save or email it', body: 'Download the report, then attach it in your own email app, or use "Email it".' }, { title: 'Going abroad? Check the agent fee (Agent Check below)', body: 'Then look the agent up on eMigrate.' }, { title: 'Check the company is real (Employer Reality Check below)', body: 'Then compare the CIN/GSTIN with the official registers.' }]} />
      <Card className="mb-5 grid gap-3" data-testid="scam-form">
        <div className="flex flex-wrap items-center gap-2"><label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border px-4 text-sm hover:bg-muted"><Upload size={15} /> Upload PDF or image (multi-page PDF OK)<input type="file" hidden accept={OFFER_ACCEPT} data-testid="scam-file" onChange={(e) => openFile(e.target.files?.[0])} /></label>{fileMsg && <span className="text-sm text-muted-foreground" role="status">{fileMsg}</span>}</div>
        <div><Label htmlFor="sm">Message</Label><Textarea id="sm" rows={6} value={msg} onChange={(e) => { setMsg(e.target.value); setR(null); }} placeholder="Paste the message or what the caller said" /></div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div><Label htmlFor="se" hint="optional">Their email</Label><Input id="se" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div><Label htmlFor="sc" hint="optional">Company they claim</Label><Input id="sc" value={company} onChange={(e) => setCompany(e.target.value)} /></div>
          <div><Label htmlFor="sp" hint="optional">Their phone</Label><Input id="sp" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
        </div>
        <div className="flex flex-wrap gap-2"><Button aria-describedby={msg.trim().length < 20 ? 'scam-hint' : undefined} disabled={msg.trim().length < 20} onClick={() => runScan({ message: msg, email, company, phone })}><ShieldAlert size={16} /> {analyzing ? 'Analyzing…' : 'Check for warning signs'}</Button>
          <Button variant="ghost" onClick={() => { setMsg(SAMPLE); setEmail(''); setCompany(''); setPhone('+91 98xxx xxxxx'); setR(null); }}>Try a sample (made up)</Button></div>
        {msg.trim().length < 20 && <p id="scam-hint" className="text-sm text-muted-foreground" data-testid="scam-hint">Paste at least 20 characters of the recruiter message to scan.</p>}
      </Card>
      {r && <div ref={verdictRef}><Card className="mb-5 grid gap-3" data-testid="scam-result">
        {(domainBusy || domainInfo || domainNote) && (
          <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs" data-testid="domain-age-badge" role="status">
            {domainBusy && <span>Checking live RDAP registration age &amp; DNS (MX/DMARC)…</span>}
            {!domainBusy && domainInfo && (
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={domainInfo.riskLevel === 'high' ? 'danger' : domainInfo.riskLevel === 'low' ? 'primary' : 'gold'}>
                  Domain Age Check ({domainInfo.domain})
                </Badge>
                <span>
                  {domainInfo.ageDays !== null
                    ? `Registered ${domainInfo.ageDays} days ago${domainInfo.registrationDate ? ` (${domainInfo.registrationDate})` : ''}`
                    : 'Registration date unavailable via RDAP'}
                  {' · '}
                  {domainInfo.hasMxRecord ? 'MX record present' : 'No MX record'}
                  {' · '}
                  {domainInfo.hasDmarc ? 'DMARC record present' : 'No DMARC record'}
                </span>
              </div>
            )}
            {!domainBusy && domainNote && <span className="text-muted-foreground">{domainNote}</span>}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3"><span className="h-4 w-4 rounded-full" style={{ background: COLORS[r.verdict] }} /><Badge tone={r.verdict === 'red' ? 'danger' : r.verdict === 'amber' ? 'gold' : 'primary'}><span data-testid="scam-verdict">{r.verdict === 'red' ? 'Red' : r.verdict === 'amber' ? 'Amber' : 'Green'}</span></Badge><p className="font-medium">{r.headline}</p></div>
        {r.signs.length > 0 && <ul className="grid gap-2">{r.signs.map((s, i) => <li key={i} className="rounded-lg border border-border p-3 text-sm"><b style={{ color: COLORS[s.level] }}>{s.title}</b> · {s.detail}{s.match && <span className="mt-1 block text-xs text-muted-foreground">Found: "{s.match}"</span>}</li>)}</ul>}
        <div className="text-sm"><b>What to do</b><ul className="mt-1 list-disc pl-5">{r.advice.map((a) => <li key={a}>{a}</li>)}</ul></div>
        <div className="flex flex-wrap gap-2"><a className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90 whitespace-nowrap" data-testid="scam-whatsapp-primary" href={waLink(shareText(r))} target="_blank" rel="noopener noreferrer"><Share2 size={15} /> Share on WhatsApp</a>
          <Button variant="outline" onClick={shareCard}><Download size={15} /> Share card (image)</Button>
          <Button variant="outline" data-testid="scam-card-wide" onClick={() => downloadCard({ size: 'wide', accent: COLORS[r.verdict], title: 'Job offer check', headline: r.verdict === 'red' ? 'Serious warning signs' : r.verdict === 'amber' ? 'Warning signs' : 'No warning signs found', lines: r.signs.slice(0, 4).map((x) => '•  ' + x.title), footer: [SCAM_SHARE_FOOTER, AUDIT_FOOTER] }, 'job-offer-check')}><Download size={15} /> Wide card 1200×630</Button>
          <a className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm" data-testid="scam-linkedin" href={shareLinks(SITE + '/scam-shield', '').linkedin} target="_blank" rel="noopener noreferrer"><Share2 size={15} /> Share on LinkedIn</a>
          <Button variant="outline" onClick={() => downloadText('job-offer-check.txt', report(r))} data-testid="scam-download"><Download size={15} /> Download report</Button>
          <a className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm" href={mailtoLink('Job offer check: ' + r.verdict, report(r))} data-testid="scam-mailto"><Mail size={15} /> Email it</a></div>
        <p className="text-xs text-muted-foreground">"Email it" opens your own email app with a short summary; nothing is sent by us. To send the full report, download it and attach the file yourself.</p>
        {(() => {
          const redCount = r.signs.filter((s) => s.level === 'red').length;
          const amberCount = r.signs.filter((s) => s.level === 'amber').length;
          const riskScore = Math.min(100, redCount * 30 + amberCount * 15 + (r.verdict === 'red' ? 15 : 0));
          return (
            <VerdictShareCard
              input={{
                kind: 'scam',
                verdict: r.verdict === 'red' ? 'high' : r.verdict === 'amber' ? 'medium' : 'low',
                riskScore,
                redFlagCount: redCount,
                cautionCount: amberCount,
              }}
            />
          );
        })()}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3.5 py-2.5 text-sm" data-testid="scam-save-cta">
          <span>Want to keep a history of checked HR messages &amp; recruiters?</span>
          <Button size="sm" variant="outline" onClick={() => app?.go('overview')}>Save this audit to your free account</Button>
        </div>
        <p className="text-xs text-muted-foreground">These are warning signs from simple rules, not a finding that anyone is a fraud. The share card automatically redacts phone numbers, emails, and personal names.</p>
      </Card></div>}
      <Card className="mb-5 grid min-w-0 gap-3" data-testid="agent-check">
        <h2 className="text-xl font-medium">Agent Check: overseas job agents</h2>
        <p className="text-sm text-muted-foreground">Going abroad through a recruiting agent? A registered agent may charge at most ₹30,000 plus 18% GST (₹{CAP_WITH_GST.toLocaleString('en-IN')}) for its services. Paste the ad or open a WhatsApp screenshot; it is read on this device.</p>
        <Textarea aria-label="Agent ad text" rows={4} value={ad} onChange={(e) => { setAd(e.target.value); setAr(null); }} placeholder="Paste the agent's message or ad" />
        <div className="flex flex-wrap gap-2"><Button disabled={ad.trim().length < 10} onClick={() => setAr(checkAgent(ad))}><ShieldAlert size={16} /> Check the fee</Button>
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border px-4 text-sm">Read a screenshot<input type="file" accept="image/*" className="sr-only" data-testid="agent-ocr" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; setOcr('Reading the screenshot…'); try { const t = await readOfferFile(f, setOcr); setAd(t); setAr(checkAgent(t)); setOcr(''); } catch (x: any) { setOcr(x?.message || 'Could not read the image.'); } }} /></label>
          <Button variant="ghost" onClick={() => { const s = 'SAMPLE (made up): Urgent visa for Dubai. Helper and driver jobs. Service charge Rs 85,000 cash, medical and air ticket Rs 25,000 extra. Submit passport today.'; setAd(s); setAr(checkAgent(s)); }}>Try a sample (made up)</Button></div>
        {ocr && <p className="text-sm text-muted-foreground">{ocr}</p>}
        {ar && <div className="grid gap-2" data-testid="agent-result">{ar.signs.length ? <ul className="grid gap-2">{ar.signs.map((s, i) => <li key={i} className="rounded-lg border border-border p-3 text-sm [overflow-wrap:anywhere]"><b style={{ color: COLORS[s.level] }}>{s.title}</b> · {s.detail}{s.match && <span className="mt-1 block text-xs text-muted-foreground">Found: "{s.match}"</span>}</li>)}</ul> : <p className="text-sm">No fee or warning signs found by these rules.</p>}
          <ul className="list-disc pl-5 text-sm">{ar.advice.map((a) => <li key={a}>{a}</li>)}</ul></div>}
        <a className="inline-flex min-h-11 w-fit items-center text-sm text-primary underline" href={RA_LINK} target="_blank" rel="noopener noreferrer">Check the agent on eMigrate (official list of active recruiting agents)</a>
        <ul className="grid gap-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">{AGENT_SOURCES.map((s) => <li key={s.href}><a className="underline" href={s.href} target="_blank" rel="noopener noreferrer">{s.label}</a></li>)}</ul>
        <p className="text-xs text-muted-foreground">Warning signs from simple rules, not a finding that any agent is a fraud. Information, not legal advice.</p>
      </Card>
      <Card className="mb-5 grid gap-3" data-testid="employer-check">
        <h2 className="text-xl font-medium">Employer Reality Check</h2>
        <p className="text-sm text-muted-foreground">Check the company is real on official registers. These links open the official sites; nothing is fetched or stored by this app.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <div><Label htmlFor="ec">CIN (from the offer or website)</Label><Input id="ec" value={cin} onChange={(e) => setCin(e.target.value)} placeholder="U72200KA2015PTC123456" /></div>
          <div><Label htmlFor="eg" hint="optional">GSTIN</Label><Input id="eg" value={gst} onChange={(e) => setGst(e.target.value)} /></div>
          <div><Label htmlFor="ew" hint="optional">Company website</Label><Input id="ew" value={site} onChange={(e) => setSite(e.target.value)} /></div>
        </div>
        {[checkCin(cin), checkGstin(gst)].filter(Boolean).map((c, i) => <p key={i} className="text-sm" data-testid="format-check"><Badge tone={c!.ok ? 'primary' : 'danger'}>{c!.ok ? 'Format OK' : 'Check this'}</Badge> {c!.note}</p>)}
        <ul className="grid gap-2 text-sm">{lookups(company, site).map((l) => (
          <li key={l.label}>
            {'disabled' in l && l.disabled ? (
              <span data-testid="complaints-search-disabled" aria-disabled="true" className="cursor-not-allowed font-medium text-muted-foreground">{l.label} (disabled)</span>
            ) : (
              <a className="text-primary underline" href={l.href} target="_blank" rel="noopener noreferrer">{l.label}</a>
            )}{' '}
            <span className="text-muted-foreground">· {l.tip}</span>
          </li>
        ))}</ul>
        <p className="text-xs text-muted-foreground">Fee-scam signs to look for: asked to pay for training, kits, laptops or "refundable" deposits; offer without interview; a company that is not on MCA or is "Struck off".</p>
      </Card>
      <Card className="grid gap-3" data-testid="my-numbers">
        <h2 className="text-xl font-medium">Numbers I've flagged</h2>
        <p className="text-sm text-muted-foreground">Keep your own list of numbers that asked you for money. Stored only in this browser. {p && (mine.length ? <b className="text-foreground">You flagged this number {mine.length} time{mine.length > 1 ? 's' : ''} before.</b> : 'This number is not in your list.')}</p>
        {p && <Button size="sm" variant="outline" className="w-fit" onClick={() => save([{ n: p, note: r?.signs[0]?.title || 'Flagged', at: new Date().toISOString().slice(0, 10) }, ...list])}>Add ••••{p.slice(-4)} to my list</Button>}
        {list.length > 0 && <ul className="grid gap-1 text-sm">{list.map((x, i) => <li key={i} className="flex items-center gap-3">••••••{x.n.slice(-4)} · {x.note} · {x.at}<button aria-label="Remove" className="cursor-pointer" onClick={() => save(list.filter((_, j) => j !== i))}><Trash2 size={14} /></button></li>)}</ul>}
        <p className="text-xs text-muted-foreground">To report fraud in India: cybercrime.gov.in or call 1930.</p>
      </Card>
    </>
  );
}
