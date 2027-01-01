import { AUDIT_FOOTER, downloadCard, shareLinks, SITE } from '../lib/shareCard';
import { MONETIZATION } from '../config/monetization';
import { VerdictShareCard } from '../components/VerdictShareCard';
import { useApp } from '../lib/state';
import { useState } from 'react';
import { Check, Copy, FileSearch, Minus, Plus, Upload } from 'lucide-react';
import { Badge, Button, Card, Input, Label, PageHeader, Textarea } from '../components/ui';
import { DISCLAIMER, buildHrClarificationEmail, clampPct, getHighRiskClauses, parseOfferText, mergePayPrefill, payRefreshNotice, scanOffer, type Clause } from '../lib/offerShield';
import { ctcToInHand, inr, STATUTORY_LAST_VERIFIED, TAX_YEAR } from '../lib/indiaTax';
import { geminiOfferFacts, missingFields } from '../lib/offerGemini';
import { getUserApiKey } from '../lib/userApiKey';
import { LOCKED_PDF_RECOVERY, OFFER_ACCEPT, readOfferFile } from '../lib/docText';
import { checkOneStop } from '../lib/oneStop';
import { LocalNote } from '../components/LocalNote';
import { Steps } from '../components/Steps';
import { usePersisted, clearPersisted } from '../lib/persist';
import { downloadText, mailtoLink } from '../lib/exportResult';

const SAMPLE_A = `Sample offer (for demo). Dear Riya, we are pleased to offer you the role of Sales Executive at Sample Foods Pvt Ltd with an annual CTC of Rs 9,00,000. Variable pay of 10% is performance linked and at the sole discretion of the company. You will be on probation for 6 months. You agree to a service bond of 24 months; if you leave before that you shall pay Rs 2,00,000 as liquidated damages. You must submit your original certificates to HR, which will be retained during the bond period. The notice period after confirmation is 90 days. You shall not join any competitor for 12 months after leaving. Any joining bonus must be repaid in full if you resign within 12 months.`;
const SAMPLE_B = `Sample offer (for demo). We are happy to offer you Account Manager at Sample Retail Ltd. Your CTC is 8.5 LPA, all fixed. Probation is 3 months. Notice period is 30 days. You may not solicit our clients for 6 months after leaving.`;
const COL = { red: '#b42318', amber: '#b54708', green: '#067647', info: '#57534e' };
const tone = (r: Clause['risk']) => (r === 'red' ? 'danger' : r === 'amber' ? 'gold' : 'muted') as 'danger' | 'gold' | 'muted';

/** Renders plain text with any https:// legal/official citation URLs converted into safe clickable links. */
function LinkifiedText({ text }: { text: string }) {
  const parts = text.split(/(https:\/\/[^\s),;]+)/g);
  return (
    <>
      {parts.map((part, idx) =>
        /^https:\/\//.test(part) ? (
          <a key={idx} href={part.replace(/\.$/, '')} target="_blank" rel="noopener noreferrer" className="text-primary underline break-all">
            {part.replace(/\.$/, '')}
          </a>
        ) : (
          <span key={idx}>{part}</span>
        )
      )}
    </>
  );
}


function CopyHrEmailButton({ clauses, variablePct = 0, testId }: { clauses: Clause[]; variablePct?: number; testId: string }) {
  const [copied, setCopied] = useState(false);
  const high = getHighRiskClauses(clauses);
  if (!high.length && variablePct < 15) return null;
  const copy = async () => {
    const text = buildHrClarificationEmail(clauses, variablePct);
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); ok = true; }
    } catch { /* fallback below */ }
    if (!ok) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.className = 'sr-only';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); ok = true; } catch { /* ignore */ }
      document.body.removeChild(ta);
    }
    if (ok) { setCopied(true); window.setTimeout(() => setCopied(false), 2500); }
  };
  return (
    <Button size="sm" variant="outline" data-testid={testId} onClick={copy}>
      {copied ? <><Check size={14} /> Copied HR email</> : <><Copy size={14} /> Copy HR clarification email</>}
    </Button>
  );
}

function PeakAnxietyCard({ clauses, variablePct = 0, onFeedback }: { clauses: Clause[]; variablePct?: number; onFeedback?: () => void }) {
  const cfg = MONETIZATION.offerShield;
  const lawyer = MONETIZATION.partners.employmentLawyer;
  if (!cfg.enabled) return null;
  const highRisk = getHighRiskClauses(clauses);
  const hasVarGap = variablePct >= 15;
  if (!highRisk.length && !hasVarGap) return null;
  const hasLegalClause = highRisk.some((c) => /bond|non-compete|original documents|liquidated damages/i.test(c.kind));

  return (
    <div className="rounded-xl border border-primary/40 bg-primary/5 p-3.5 text-sm grid gap-2.5" data-testid="offer-peak-anxiety-card">
      {highRisk.length > 0 ? (
        <>
          <div className="font-medium text-foreground">High-risk clauses detected ({highRisk.length}) — negotiate before you sign</div>
          <p className="text-xs text-muted-foreground" data-testid="offer-flagged-list">Flagged ({highRisk.length}): {highRisk.map((c) => c.kind).join(', ')}.</p>
        </>
      ) : (
        <div className="font-medium text-foreground">Hidden variable-pay gap detected ({variablePct}% variable) — negotiate fixed pay before you sign</div>
      )}
      <p className="text-xs font-medium text-foreground" data-testid="offer-roi-cta">{cfg.roiHeadline}</p>
      <ul className="grid gap-0.5 text-xs text-muted-foreground">
        {cfg.proFeatures.map((feat) => <li key={feat}>• {feat}{!cfg.tripwire.url ? ' (coming with Pro)' : ''}</li>)}
      </ul>
      <div className="flex flex-wrap gap-2">
        {cfg.tripwire.enabled && (cfg.tripwire.url ? (
          <a href={cfg.tripwire.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center whitespace-nowrap rounded-lg bg-primary px-3.5 text-xs font-medium text-primary-foreground hover:opacity-90">{cfg.tripwire.label}</a>
        ) : (
          <Button size="sm" onClick={onFeedback}>{cfg.tripwire.label}</Button>
        ))}
        {cfg.careerCoachReferral.enabled && cfg.careerCoachReferral.url && (
          <a href={cfg.careerCoachReferral.url} target="_blank" rel="sponsored noopener noreferrer" className="inline-flex min-h-10 items-center whitespace-nowrap rounded-lg border border-border px-3.5 text-xs font-medium hover:bg-muted">{cfg.careerCoachReferral.label}</a>
        )}
      </div>
      {!cfg.tripwire.url && <p className="text-xs text-muted-foreground">{cfg.tripwire.comingSoonNote}</p>}
      {hasLegalClause && lawyer.url && (
        <div className="mt-1 rounded-lg border border-border bg-card-solid p-3 text-xs grid gap-1.5" data-testid="offer-lawyer-partner-card">
          <div className="font-medium text-foreground">{lawyer.heading}</div>
          <p className="text-muted-foreground">{lawyer.description}</p>
          <a href={lawyer.url} target="_blank" rel="noopener noreferrer" className="inline-flex w-fit items-center font-medium text-primary underline">{lawyer.ctaLabel} ↗</a>
        </div>
      )}
    </div>
  );
}

interface Side { text: string; ctc: string; variable: string; busy: string; ai?: Record<string, number>; aiBusy?: string; ctcEdited?: boolean; variableEdited?: boolean; notice?: string }
const empty: Side = { text: '', ctc: '', variable: '0', busy: '' };

export default function OfferShield() {
  const app = useApp();
  const [s, setS] = useState<[Side, Side]>([{ ...empty }, { ...empty }]);
  const [os, setOs] = usePersisted('jaos_offer_onestop', { letter: '', email: '', sender: '', company: '' }); const [osBusy, setOsBusy] = useState(''); const [osRun, setOsRun] = useState(false);
  const osLoad = async (k: 'letter' | 'email', f?: File) => { if (!f) return; setOsBusy('Reading…'); try { const t = await readOfferFile(f, setOsBusy); setOs((x) => ({ ...x, [k]: t })); setOsBusy(''); setOsRun(false); } catch (e: any) { setOsBusy(e?.message || 'Could not read the file.'); } };
  const one = osRun && os.letter.trim() && os.email.trim() ? checkOneStop(os.letter, os.email, os.sender, os.company) : null;
  const oneReport = () => one ? [`Offer check (letter + email): ${one.verdict.toUpperCase()}`, '', 'Offer letter:', ...one.letter.map((c) => `- [${c.risk}] ${c.kind}: ${c.why}`), '', 'Email:', ...one.email.signs.map((g) => `- [${g.level}] ${g.title}: ${g.detail}`), '', 'Between the two:', ...one.cross.map((c) => `- [${c.level}] ${c.title}: ${c.detail}`), '', 'Rules-based warning signs, not legal advice.'].join('\n') : '';
  const [basic, setBasic] = useState('50'); const [pt, setPt] = useState('2400'); const [pfCapped, setPfCapped] = useState(true); const [showCompare, setShowCompare] = useState(false);
  const set = (i: 0 | 1, p: Partial<Side>) => setS((x) => { const y = [...x] as [Side, Side]; y[i] = { ...y[i], ...p }; return y; });
  const load = async (i: 0 | 1, f?: File) => { if (!f) return; set(i, { busy: 'Reading…' }); try { const t = await readOfferFile(f, (b) => set(i, { busy: b })); set(i, { busy: '', ...mergePayPrefill(s[i], t, 'new'), notice: payRefreshNotice(s[i], 'new') || '' }); } catch (e: any) { set(i, { busy: e?.message || 'Could not read the file.' }); } };
  const res = s.map((x) => ({ clauses: x.text.trim() ? scanOffer(x.text) : [], pay: Number(x.ctc) > 0 ? ctcToInHand({ ctc: Number(x.ctc), variablePct: clampPct(x.variable).pct, basicPct: Number(basic) || 50, pfCapped, professionalTax: Number(pt) || 0 }) : null }));
  const both = showCompare && res[0].pay && res[1].pay;
  return (
    <>
      <PageHeader eyebrow="Free · runs in your browser" title="Offer Shield: read an offer letter before you sign" subtitle="Upload a PDF, Word file, scan or photo of an offer. It flags bonds, non-competes, long notice, clawbacks and held documents, and estimates your monthly in-hand pay. Compare two offers side by side. Nothing leaves this device." />
      <div role="note" data-testid="offer-disclaimer" className="mb-5 rounded-2xl border border-border bg-muted/50 px-4 py-3 text-sm text-foreground"><b>Educational awareness only:</b> {DISCLAIMER}</div>
      <LocalNote onClear={() => { clearPersisted('jaos_offer_onestop', 'jaos_steps_offer'); location.reload(); }} />
            <Steps id="offer" title="Check your offer in 4 steps" steps={[{ title: 'Upload or paste the offer letter', body: 'PDF, Word, scan or photo.' }, { title: 'Upload or paste the email it came with', body: "Add the sender's address and the company name too." }, { title: 'Press "Check both together"', body: 'Then read the red flags for each document and the overall verdict.' }, { title: 'Save or email the report', body: 'Download it, then attach it in your own email app.' }]} />
      <Card className="mb-5 grid min-w-0 gap-3" data-testid="offer-onestop"><h2 className="text-xl font-medium">One-stop check: offer letter + email</h2>
        <div className="grid gap-3 lg:grid-cols-2">
          {(['letter', 'email'] as const).map((k) => <div key={k} className="grid min-w-0 gap-2"><Label htmlFor={`os-${k}`}>{k === 'letter' ? 'Offer letter' : 'The email with the offer'}</Label>
            <label className="inline-flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-lg border border-border px-4 text-sm hover:bg-muted"><Upload size={15} /> Upload (PDF, DOCX, image)<input type="file" hidden accept={OFFER_ACCEPT} data-testid={`os-file-${k}`} onChange={(e) => osLoad(k, e.target.files?.[0])} /></label>
            <Textarea id={`os-${k}`} rows={5} value={os[k]} onChange={(e) => { setOs({ ...os, [k]: e.target.value }); setOsRun(false); }} placeholder="Or paste the text" /></div>)}
          <div className="min-w-0"><Label htmlFor="os-sender" hint="optional">Sender's email address</Label><Input id="os-sender" value={os.sender} onChange={(e) => { setOs({ ...os, sender: e.target.value }); setOsRun(false); }} /></div>
          <div className="min-w-0"><Label htmlFor="os-co" hint="optional">Company name</Label><Input id="os-co" value={os.company} onChange={(e) => { setOs({ ...os, company: e.target.value }); setOsRun(false); }} /></div>
        </div>
        {osBusy && <p className="text-sm text-muted-foreground" role="status">{osBusy}</p>}
        <div className="flex flex-wrap gap-2"><Button disabled={!os.letter.trim() || !os.email.trim()} onClick={() => setOsRun(true)} data-testid="os-run"><FileSearch size={16} /> Check both together</Button>
          <Button variant="ghost" onClick={() => { setOs({ letter: SAMPLE_A, email: 'SAMPLE (made up): Congratulations! Your offer for Sales Executive at CTC Rs 9,50,000 is attached. Pay Rs 3,500 document verification fee today to confirm joining.', sender: 'hr.samplefoods@gmail.com', company: 'Sample Foods Pvt Ltd' }); setOsRun(true); }}>Load sample offer</Button></div>
        {one && <div className="grid gap-3" data-testid="os-result">
          <div className="flex flex-wrap items-center gap-2"><span className="h-4 w-4 rounded-full" style={{ background: COL[one.verdict] }} /><b data-testid="os-verdict">Overall: {one.verdict === 'red' ? 'Serious warning signs' : one.verdict === 'amber' ? 'Ask questions before you sign' : 'No warning signs found by these rules'}</b></div>
          {([['Offer letter', one.letter.map((c) => ({ level: c.risk, title: c.kind, detail: c.why }))], ['Email', one.email.signs], ['Between the two documents', one.cross]] as [string, { level: string; title: string; detail: string }[]][]).map(([h, list]) => <div key={h} className="min-w-0"><h3 className="font-medium">{h}</h3>{list.length ? <ul className="mt-1 grid gap-1 text-sm">{list.map((x, i) => <li key={i} className="[overflow-wrap:anywhere]"><b style={{ color: (COL as any)[x.level] }}>{x.title}</b> · <LinkifiedText text={x.detail} /></li>)}</ul> : <p className="text-sm text-muted-foreground">Nothing flagged by these rules.</p>}</div>)}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" data-testid="os-share-card" onClick={() => downloadCard({ size: 'square', accent: COL[one.verdict], title: 'Offer Shield audit', headline: one.verdict === 'red' ? 'Serious warning signs' : one.verdict === 'amber' ? 'Ask questions before signing' : 'No warning signs found', lines: [...one.letter.slice(0, 3).map((c) => '•  ' + c.kind), ...one.cross.slice(0, 2).map((c) => '•  ' + c.title)], footer: [AUDIT_FOOTER, 'Made by Akash Sync Agent'] }, 'offer-shield-audit')}>Share Audit Card (PNG)</Button>
            <Button variant="outline" onClick={() => downloadText('offer-check.txt', oneReport())}>Download report</Button>
            <a className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 text-sm" href={mailtoLink('Offer check: ' + one.verdict, oneReport())}>Email it</a>
            <CopyHrEmailButton clauses={one.letter} testId="os-copy-hr-email" />
            <Button variant="outline" onClick={() => app?.go('overview')}>Save audit to free account</Button>
          </div>
          <PeakAnxietyCard clauses={one.letter} onFeedback={() => app?.go('feedback')} />
          <p className="text-xs text-muted-foreground">"Email it" opens your own email app; nothing is sent by us. Attach the downloaded report for the full text. {DISCLAIMER}</p>
        </div>}
      </Card>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-medium">{showCompare ? 'Compare two offers' : 'Check an offer letter'}</h2>
        <Button variant="outline" size="sm" data-testid="toggle-compare-btn" onClick={() => setShowCompare((v) => !v)}>
          {showCompare ? <><Minus size={14} /> Hide second offer</> : <><Plus size={14} /> Compare with a second offer</>}
        </Button>
      </div>
      <div className={`mb-5 grid gap-5 ${showCompare ? 'lg:grid-cols-2' : ''}`}>
        {(showCompare ? ([0, 1] as const) : ([0] as const)).map((i) => (
          <Card key={i} className="grid min-w-0 gap-3" data-testid={`offer-${i}`}>
            <fieldset className="grid min-w-0 gap-3 border-0 p-0 m-0">
            <legend className="text-xl font-medium mb-1">Offer {i === 0 ? 'A' : 'B'}</legend>
            <label className="inline-flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-lg border border-border px-4 text-sm hover:bg-muted"><Upload size={15} /> Upload offer (PDF, DOCX, scan, photo)<input type="file" hidden accept={OFFER_ACCEPT} onChange={(e) => load(i, e.target.files?.[0])} /></label>
            {s[i].busy && <p className="text-sm text-muted-foreground" role="status">{s[i].busy}</p>}
            <p className="text-xs text-muted-foreground">{LOCKED_PDF_RECOVERY}</p>
            <div><Label htmlFor={`ot${i}`}>Or paste the text</Label><Textarea id={`ot${i}`} rows={6} value={s[i].text} onChange={(e) => set(i, { ...mergePayPrefill(s[i], e.target.value, 'type'), notice: '' })} onPaste={(e) => { const el = e.currentTarget; const pasted = e.clipboardData.getData('text'); const start = el.selectionStart ?? el.value.length, end = el.selectionEnd ?? start; const t = el.value.slice(0, start) + pasted + el.value.slice(end); const kind = (!el.value.length || (start === 0 && end >= el.value.length)) ? 'new' as const : 'append' as const; e.preventDefault(); set(i, { ...mergePayPrefill(s[i], t, kind), notice: payRefreshNotice(s[i], kind) || '' }); }} /></div>
            {s[i].notice && <p className="text-sm text-muted-foreground" role="status">{s[i].notice}</p>}<div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><div className="min-w-0"><Label htmlFor={`oc${i}`}>CTC per year (₹)</Label><Input id={`oc${i}`} inputMode="numeric" value={s[i].ctc} onChange={(e) => set(i, { ctc: e.target.value.replace(/\D/g, ''), ctcEdited: true, notice: '' })} /></div>
              <div className="min-w-0"><Label htmlFor={`ov${i}`}>Variable pay %</Label><Input id={`ov${i}`} type="number" min={0} max={100} step="any" inputMode="decimal" aria-invalid={!!clampPct(s[i].variable).error} aria-describedby={`ov${i}-err`} value={s[i].variable} onChange={(e) => set(i, { variable: e.target.value.replace(/[^\d.]/g, ''), variableEdited: true, notice: '' })} />{clampPct(s[i].variable).error && <p id={`ov${i}-err`} role="alert" className="mt-1 text-sm text-danger" data-testid={`ov${i}-err`}>{clampPct(s[i].variable).error}</p>}</div></div>
            {s[i].text.trim() && (() => { const fx0 = parseOfferText(s[i].text); const ai = s[i].ai || {}; const fx = { ...fx0, ...Object.fromEntries(Object.entries(ai).filter(([k]) => (fx0 as any)[k] == null)) } as typeof fx0; const fromAi = (k: string) => (fx0 as any)[k] == null && ai[k] != null; const miss = missingFields(fx0); const rows = ([['CTC', fx.ctc], ['Basic', fx.basicPct != null ? `${fx.basicPct}%` : fx.basicAmount], ['Employer PF', fx.employerPf], ['Gratuity', fx.gratuity], ['Variable', fx.variablePct != null ? `${fx.variablePct}%` : undefined], ['Joining bonus', fx.joiningBonus], ['Retention bonus', fx.retentionBonus]] as [string, number | string | undefined][]).filter(([, v]) => v != null); return rows.length || fx.warnings.length ? <div className="rounded-lg border border-border p-3 text-sm" data-testid={`parsed-${i}`}><b>Read from the letter (check against it)</b><ul className="mt-1 grid gap-0.5">{rows.map(([k, v]) => <li key={k}>{k}: {typeof v === 'number' ? inr(v) : v}{fromAi(({ CTC: 'ctc', Basic: fx0.basicPct == null && ai.basicPct != null ? 'basicPct' : 'basicAmount', 'Employer PF': 'employerPf', Gratuity: 'gratuity', Variable: 'variablePct', 'Joining bonus': 'joiningBonus', 'Retention bonus': 'retentionBonus' } as Record<string, string>)[k]) && <span className="text-muted-foreground"> (read by Gemini, check it)</span>}</li>)}</ul>
{miss.length > 0 && getUserApiKey() && <div className="mt-2 grid gap-1"><Button variant="outline" className="w-fit" disabled={!!s[i].aiBusy && s[i].aiBusy === 'Reading…'} data-testid={`gemini-fill-${i}`} onClick={async () => { set(i, { aiBusy: 'Reading…' }); try { const g = await geminiOfferFacts(s[i].text, getUserApiKey()); set(i, { ai: g as Record<string, number>, aiBusy: Object.keys(g).length ? '' : 'Gemini found nothing more in this letter.', ...(!s[i].ctc && g.ctc ? { ctc: String(g.ctc) } : {}), ...(!s[i].variableEdited && fx0.variablePct == null && g.variablePct != null ? { variable: String(g.variablePct) } : {}) }); } catch (er: any) { set(i, { aiBusy: er?.message || 'Gemini failed.' }); } }}>Fill missing fields with Gemini (your key)</Button><p className="text-xs text-muted-foreground">Optional. Sends this letter's text from your browser straight to Google Gemini on your own key; it does not pass through our server. Google's terms for your key apply.</p>{s[i].aiBusy && <p role="status" className="text-xs">{s[i].aiBusy}</p>}</div>}{fx.warnings.map((w) => <p key={w} className="mt-1 text-amber-800 dark:text-amber-300" data-testid={`parsed-warn-${i}`}>⚠ {w}</p>)}</div> : null; })()}
            <Button variant="ghost" className="w-fit" onClick={() => set(i, { text: i === 0 ? SAMPLE_A : SAMPLE_B, ctc: i === 0 ? '900000' : '850000', variable: i === 0 ? '10' : '0' })}>Load sample offer</Button>
            {res[i].pay && <div className="rounded-lg bg-muted/60 p-3 text-sm" data-testid={`inhand-${i}`}><div className="label text-muted-foreground">Estimated monthly in-hand</div><div className="font-mono text-3xl tabular-nums">{inr(res[i].pay!.monthlyInHand)}</div>
              <p className="mt-1 text-xs text-muted-foreground tabular-nums">Estimate · tax {inr(res[i].pay!.tax)}/yr · PF {inr(res[i].pay!.employeePf)}/yr · {TAX_YEAR}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2"><button type="button" data-testid={i === 0 ? 'epf-cap-toggle' : `epf-cap-toggle-${i}`} aria-pressed={pfCapped} onClick={() => setPfCapped((v) => !v)} className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-background/80 px-3 py-1 text-xs font-medium text-foreground hover:bg-muted">{pfCapped ? 'PF capped at ₹1,800/mo (₹15,000 basic ceiling)' : 'PF at 12% of full basic'} · <span className="text-primary underline">{pfCapped ? 'Switch to 12% full basic' : 'Switch to ₹1,800/mo cap'}</span></button></div>
              <div className="mt-2 flex flex-wrap gap-2" data-testid={'offer-share-' + i}>
                  <a data-testid={i === 0 ? 'offer-whatsapp-primary' : 'offer-whatsapp-primary-' + i} href={shareLinks(SITE + '/offer-shield', `Offer Shield audit: ${getHighRiskClauses(res[i].clauses).length} high-risk clause(s) flagged, est. ${inr(res[i].pay!.monthlyInHand)}/mo in-hand (${TAX_YEAR}). Check your offer free:`).wa} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90 whitespace-nowrap">Share on WhatsApp</a>
                  {(['square', 'wide'] as const).map((sz) => <Button key={sz} variant="outline" className="min-h-11 whitespace-nowrap" onClick={() => { const p = res[i].pay!; downloadCard({ size: sz, accent: '#9a3412', title: 'Offer in-hand estimate', headline: inr(p.monthlyInHand) + ' a month (estimate)', lines: ['CTC ' + inr(Number(s[i].ctc)) + ' / yr', 'Income tax ' + inr(p.tax) + ' / yr', 'Employee PF ' + inr(p.employeePf) + ' / yr', 'Variable (not guaranteed) ' + inr(p.variable), TAX_YEAR], footer: ['Estimate only. Try it: ' + SITE.replace('https://', '') + '/offer-shield', 'Made by Akash Sync Agent'] }, 'offer-in-hand'); }}>{sz === 'square' ? 'Download PNG Card' : 'Wide PNG 1200×630'}</Button>)}
                <a className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm" href={shareLinks(SITE + '/offer-shield', '').linkedin} target="_blank" rel="noopener noreferrer">LinkedIn</a></div>
              <p className="mt-1 text-xs text-muted-foreground">The card image shows your numbers and is saved only to your device. The WhatsApp and LinkedIn links carry only this tool's address, never your figures.</p></div>}
            {res[i].clauses.length > 0 && (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => downloadCard({ size: 'square', accent: res[i].clauses.some((c) => c.risk === 'red') ? COL.red : COL.amber, title: 'Offer clause audit', headline: res[i].clauses.length + ' clauses flagged to review', lines: res[i].clauses.slice(0, 5).map((c) => '•  ' + c.kind), footer: [AUDIT_FOOTER, 'Made by Akash Sync Agent'] }, 'offer-clause-audit')}>Share Audit Card (PNG)</Button>
                <CopyHrEmailButton clauses={res[i].clauses} variablePct={clampPct(s[i].variable).pct} testId={`copy-hr-email-${i}`} />
                <Button size="sm" variant="outline" onClick={() => app?.go('overview')}>Save audit to free account</Button>
              </div>
            )}
            
            {res[i].pay && Number(s[i].ctc) > 0 && (
              <VerdictShareCard
                input={{
                  kind: 'offer',
                  statedAnnualCtcInr: Number(s[i].ctc),
                  monthlyInHandInr: res[i].pay.monthlyInHand,
                  monthlyGrossGapInr: Math.max(0, Math.round(Number(s[i].ctc) / 12) - res[i].pay.monthlyInHand),
                  takeHomePct: Number(s[i].ctc) > 0 ? Math.round(((res[i].pay.monthlyInHand * 12) / Number(s[i].ctc)) * 100) : 0,
                  highRiskClauseCount: getHighRiskClauses(res[i].clauses).length,
                }}
              />
            )}
            <PeakAnxietyCard clauses={res[i].clauses} variablePct={clampPct(s[i].variable).pct} onFeedback={() => app?.go('feedback')} />
            {res[i].clauses.length > 0 && <ul className="grid gap-2" data-testid={`clauses-${i}`}>{res[i].clauses.map((c, k) => <li key={k} className="min-w-0 rounded-lg border border-border p-3 text-sm [overflow-wrap:anywhere]"><div className="flex flex-wrap items-center gap-2"><Badge tone={tone(c.risk)}>{c.risk === 'red' ? 'Look closely' : c.risk === 'amber' ? 'Ask about it' : 'Note'}</Badge><b>{c.kind}</b>{c.detail && <span className="text-muted-foreground">· {c.detail}</span>}</div><p className="mt-1"><LinkifiedText text={c.why} />{c.statuteUrl && <> <a href={c.statuteUrl} target="_blank" rel="noopener noreferrer" className="text-primary underline">{c.statuteLabel || 'View statute ↗'}</a></>}</p><p className="mt-1 text-xs text-muted-foreground">"{c.sentence}"</p></li>)}</ul>}
            {s[i].text.trim() && !res[i].clauses.length && <p className="text-sm text-muted-foreground">No clauses matched these rules. That does not mean there are none; read it fully.</p>}
            </fieldset>
          </Card>))}
      </div>
      {both && <Card className="mb-5 grid gap-3" data-testid="offer-compare"><h2 className="text-xl font-medium"><FileSearch size={18} className="mr-2 inline" />Side by side</h2>
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-muted-foreground"><th className="py-1 font-normal"></th><th className="font-normal">Offer A</th><th className="font-normal">Offer B</th></tr></thead><tbody>
          {([['CTC', (i: number) => inr(Number(s[i].ctc))], ['Monthly in-hand (estimate)', (i: number) => inr(res[i].pay!.monthlyInHand)], ['Variable (not guaranteed)', (i: number) => inr(res[i].pay!.variable)], ['High-risk clauses (red/amber)', (i: number) => String(getHighRiskClauses(res[i].clauses).length)], ['Other clauses to ask about', (i: number) => String(res[i].clauses.filter((c) => c.risk === 'info').length + parseOfferText(s[i].text).warnings.length)]] as [string, (i: number) => string][]).map(([k, f]) => <tr key={k} className="border-t border-border/60"><td className="py-1">{k}</td><td className="tabular-nums">{f(0)}</td><td className="tabular-nums">{f(1)}</td></tr>)}
        </tbody></table></div></Card>}
      <Card className="grid gap-2 text-sm"><h2 className="text-xl font-medium">Estimate settings</h2>
        <div className="grid max-w-md grid-cols-1 gap-3 sm:grid-cols-2"><div className="min-w-0"><Label htmlFor="ob">Basic % of CTC</Label><Input id="ob" value={basic} onChange={(e) => setBasic(e.target.value.replace(/\D/g, ''))} /></div><div className="min-w-0"><Label htmlFor="op">Professional tax / yr</Label><Input id="op" value={pt} onChange={(e) => setPt(e.target.value.replace(/\D/g, ''))} /></div></div>
        <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={pfCapped} onChange={(e) => setPfCapped(e.target.checked)} data-testid="epf-cap-checkbox" /> Cap PF at ₹1,800/mo (₹15,000 basic ceiling) — untick for 12% of full basic</label>
        {res[0].pay && <ul className="list-disc pl-5 text-muted-foreground">{res[0].pay.assumptions.map((a) => <li key={a}>{a}</li>)}</ul>}
        <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">Tax slabs from the Income Tax Department: <a href="https://www.incometax.gov.in/iec/foportal/help/individual/return-applicable-1" target="_blank" rel="noopener noreferrer" className="text-primary underline break-all">incometax.gov.in ({TAX_YEAR})</a> · <span>Last verified: {STATUTORY_LAST_VERIFIED}</span>. Clause references: Indian Contract Act, 1872 §27 &amp; §74 (Last verified: {STATUTORY_LAST_VERIFIED}). Your payslip can differ (allowances, reimbursements, state tax, employer policy).</p>
      </Card>
    </>
  );
}
