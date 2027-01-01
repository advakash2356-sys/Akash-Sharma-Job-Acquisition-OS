import React, { useRef, useState } from 'react';
import { Building2, CheckCircle2, Lock, ShieldCheck, Users } from 'lucide-react';
import { Badge, Button, Card, Input, Label, PageHeader } from '../components/ui';
import { OWNER_EMAIL } from '../lib/brand';
import { MONETIZATION } from '../config/monetization';

/**
 * B2B Founding Employer Pilot page (/employers) — Phase 3.2 Track B.
 * Pricing tiers & copy come from src/config/monetization.ts.
 * Submits through existing POST /api/feedback (origin-checked & rate-limited; keeps api/ <= 12 functions).
 */
export default function Employers() {
  const [f, setF] = useState({
    workEmail: '',
    roleTitle: '',
    ctcBand: '',
    careersUrl: '',
    website: '',
  });
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [err, setErr] = useState('');
  const t0 = useRef(Date.now());

  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.workEmail.trim());
  const validUrl = !f.careersUrl.trim() || /^https:\/\//i.test(f.careersUrl.trim());
  const ok = validEmail && f.roleTitle.trim().length >= 2 && f.ctcBand.trim().length >= 2 && validUrl;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ok || state === 'sending') return;
    setState('sending');
    setErr('');
    try {
      const msg = [
        '[B2B Employer Pilot Submission]',
        `Work Email: ${f.workEmail.trim()}`,
        `Role Title: ${f.roleTitle.trim()}`,
        `CTC Band: ${f.ctcBand.trim()}`,
        f.careersUrl.trim() ? `Careers / ATS URL: ${f.careersUrl.trim()}` : '',
      ].filter(Boolean).join('\n');
      const r = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: f.roleTitle.trim(),
          email: f.workEmail.trim(),
          page: 'For Employers (Pilot)',
          message: msg,
          website: f.website,
          elapsedMs: Date.now() - t0.current,
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `Could not submit (${r.status}).`);
      setState('sent');
      setF({ workEmail: '', roleTitle: '', ctcBand: '', careersUrl: '', website: '' });
    } catch (x: any) {
      setState('error');
      setErr(x?.message || 'Could not submit inquiry.');
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="For Hiring Teams · Founding Employer Pilot"
        title={MONETIZATION.employers.headline}
        subtitle="Built for genuine direct-hire teams — zero Easy Apply bot floods, zero consultancy markups, and explicit DPDP opt-in only."
      />

      {/* Pilot Pricing Tiers from monetization.ts */}
      <div className="mb-6 grid gap-4 md:grid-cols-2" data-testid="employer-pricing-tiers">
        {MONETIZATION.employers.tiers.map((tier) => (
          <Card key={tier.id} className="grid gap-3 border-primary/25">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-xl font-medium text-foreground">{tier.name}</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">{tier.summary}</p>
              </div>
              <Badge tone="primary">{tier.badge}</Badge>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="display text-3xl text-foreground">{tier.priceLabel}</span>
              <span className="text-xs text-muted-foreground">{tier.cadence}</span>
            </div>
            <ul className="grid gap-1.5 text-sm text-foreground/90">
              {tier.features.map((feat) => (
                <li key={feat} className="flex items-start gap-2">
                  <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-primary" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">Pilot offer — invoiced only after you confirm a role scope. No online card charge on this page.</p>
          </Card>
        ))}
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Card className="grid gap-2">
          <ShieldCheck className="text-primary" size={20} />
          <h2 className="text-lg font-medium">Explicit Opt-In Only</h2>
          <p className="text-sm text-muted-foreground">Candidates are never auto-enrolled. Candidate cards and introductions require explicit opt-in under DPDP Act 2023.</p>
        </Card>
        <Card className="grid gap-2">
          <Lock className="text-primary" size={20} />
          <h2 className="text-lg font-medium">Zero Raw PII Scraping</h2>
          <p className="text-sm text-muted-foreground">Review anonymized role, notice-period, CTC band, and practice-based voice score summaries first before requesting an intro.</p>
        </Card>
        <Card className="grid gap-2">
          <Users className="text-primary" size={20} />
          <h2 className="text-lg font-medium">Direct Company Hiring</h2>
          <p className="text-sm text-muted-foreground">Built for genuine engineering, legal, operations, and product teams — never fee-charging placement agencies or resume brokers.</p>
        </Card>
      </div>

      {/* 4-Field Submit a Role / Book Pilot Form */}
      <Card className="mb-6" data-testid="employer-inquiry-card">
        <div className="mb-4 flex items-center gap-2">
          <Building2 size={20} className="text-primary" />
          <h2 className="text-xl font-medium">Submit a Role / Book Pilot</h2>
        </div>
        <form onSubmit={submit} className="grid gap-4" aria-label="Employer pilot form">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="emp-email">Company work email</Label>
              <Input id="emp-email" required type="email" maxLength={120} value={f.workEmail} onChange={(e) => setF({ ...f, workEmail: e.target.value })} placeholder="hiring@company.com" />
            </div>
            <div>
              <Label htmlFor="emp-role">Role title</Label>
              <Input id="emp-role" required maxLength={120} value={f.roleTitle} onChange={(e) => setF({ ...f, roleTitle: e.target.value })} placeholder="e.g. Senior Backend Engineer / Legal Ops Lead" />
            </div>
            <div>
              <Label htmlFor="emp-ctc">CTC band</Label>
              <Input id="emp-ctc" required maxLength={80} value={f.ctcBand} onChange={(e) => setF({ ...f, ctcBand: e.target.value })} placeholder="e.g. ₹18–28 LPA" />
            </div>
            <div>
              <Label htmlFor="emp-url" hint="https:// link">Careers / ATS URL</Label>
              <Input id="emp-url" type="url" maxLength={300} value={f.careersUrl} onChange={(e) => setF({ ...f, careersUrl: e.target.value })} placeholder="https://boards.greenhouse.io/yourcompany" />
            </div>
          </div>
          <div className="hidden" aria-hidden="true">
            <label>Website<input tabIndex={-1} autoComplete="off" name="website" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} /></label>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={!ok || state === 'sending'} data-testid="employer-submit">
              {state === 'sending' ? 'Submitting…' : 'Submit Role / Book Pilot'}
            </Button>
            {state === 'sent' && <span role="status" className="inline-flex items-center gap-1.5 text-sm text-primary"><CheckCircle2 size={16} /> Pilot request received — we will reply to your work email.</span>}
            {state === 'error' && <span role="alert" className="text-sm text-danger">{err}</span>}
          </div>
          <p className="text-xs text-muted-foreground">
            Submitted details (work email, role title, CTC band, careers URL) are stored in the owner&apos;s private inquiry Sheet solely to coordinate your pilot. Request deletion anytime via <a className="text-primary underline" href="/contact">Contact</a> or <a className="text-primary underline" href="/privacy">Privacy</a>.
            {OWNER_EMAIL ? <> Or write directly to <a className="text-primary underline" href={`mailto:${OWNER_EMAIL}?subject=JAOS%20Verified%20Hiring%20Inquiry`}>{OWNER_EMAIL}</a>.</> : null}
          </p>
        </form>
      </Card>
    </>
  );
}
