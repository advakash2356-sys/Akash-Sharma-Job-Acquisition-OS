import { useRef, useState } from 'react';
import { Building2, CheckCircle2, Lock, ShieldCheck, Users } from 'lucide-react';
import { Button, Card, Input, Label, PageHeader, Select, Textarea } from '../components/ui';
import { OWNER_EMAIL } from '../lib/brand';

const VOLUMES = ['1–3 roles', '4–10 roles', '11–25 roles', '25+ roles / ongoing'];

/**
 * B2B "For Hiring Teams" page (/employers) — Section 5.4.
 * Zero invented candidate counts; clearly explains double-opt-in handshake & pseudonymized pool.
 */
export default function Employers() {
  const [f, setF] = useState({ company: '', workEmail: '', roles: '', volume: VOLUMES[0], notes: '', website: '' });
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [err, setErr] = useState('');
  const t0 = useRef(Date.now());

  const ok = f.company.trim().length >= 2 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.workEmail.trim()) && f.roles.trim().length >= 3;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ok || state === 'sending') return;
    setState('sending'); setErr('');
    try {
      const msg = [
        '[B2B Employer Inquiry]',
        `Company: ${f.company.trim()}`,
        `Work Email: ${f.workEmail.trim()}`,
        `Roles Hiring: ${f.roles.trim()}`,
        `Hiring Volume: ${f.volume}`,
        f.notes.trim() ? `Notes: ${f.notes.trim()}` : '',
      ].filter(Boolean).join('\n');
      const r = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: f.company.trim(),
          email: f.workEmail.trim(),
          page: 'For Employers',
          message: msg,
          website: f.website,
          elapsedMs: Date.now() - t0.current,
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `Could not submit (${r.status}).`);
      setState('sent');
      setF({ company: '', workEmail: '', roles: '', volume: VOLUMES[0], notes: '', website: '' });
    } catch (x: any) {
      setState('error');
      setErr(x?.message || 'Could not submit inquiry.');
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="For Hiring Teams · Early-Access Founding Pilot Waitlist"
        title="Skip 1,000 Easy Apply bots — reach verified, opted-in candidates"
        subtitle="Direct-hire talent pool is opening in Phase 2 — join the Founding Pilot waitlist now; candidate profiles are not yet browsable. When Phase 2 launches, hiring teams will be able to request double-opt-in introductions only to candidates who explicitly opt in."
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Card className="grid gap-2">
          <ShieldCheck className="text-primary" size={20} />
          <h2 className="text-lg font-medium">Explicit Opt-In Only</h2>
          <p className="text-sm text-muted-foreground">Candidates are never auto-enrolled. Every talent-pool profile requires a separate, unchecked-by-default opt-in that can be withdrawn in one click.</p>
        </Card>
        <Card className="grid gap-2">
          <Lock className="text-primary" size={20} />
          <h2 className="text-lg font-medium">Zero Raw PII Exposure</h2>
          <p className="text-sm text-muted-foreground">Planned for Phase 2 (not live yet): hiring teams will review pseudonymized role, skill, city, and notice-period attributes first. Contact details will be shared only after a candidate explicitly accepts your intro request.</p>
        </Card>
        <Card className="grid gap-2">
          <Users className="text-primary" size={20} />
          <h2 className="text-lg font-medium">Direct Company Hiring</h2>
          <p className="text-sm text-muted-foreground">Built for genuine engineering, legal, operations, and product teams — never fee-charging placement agencies or resume-scraping brokers.</p>
        </Card>
      </div>

      <Card className="mb-6" data-testid="employer-inquiry-card">
        <div className="mb-4 flex items-center gap-2">
          <Building2 size={20} className="text-primary" />
          <h2 className="text-xl font-medium">Join the Founding Pilot Waitlist</h2>
        </div>
        <form onSubmit={submit} className="grid gap-4" aria-label="Employer inquiry form">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="emp-co">Company name</Label>
              <Input id="emp-co" required maxLength={100} value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} placeholder="e.g. Acme Technologies Pvt Ltd" />
            </div>
            <div>
              <Label htmlFor="emp-email">Work email</Label>
              <Input id="emp-email" required type="email" maxLength={120} value={f.workEmail} onChange={(e) => setF({ ...f, workEmail: e.target.value })} placeholder="hiring@company.com" />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="emp-roles">Roles hiring</Label>
              <Input id="emp-roles" required maxLength={160} value={f.roles} onChange={(e) => setF({ ...f, roles: e.target.value })} placeholder="e.g. Senior Backend Engineer, Legal Ops Manager" />
            </div>
            <div>
              <Label htmlFor="emp-vol">Hiring volume</Label>
              <Select id="emp-vol" value={f.volume} onChange={(e) => setF({ ...f, volume: e.target.value })}>
                {VOLUMES.map((v) => <option key={v} value={v}>{v}</option>)}
              </Select>
            </div>
          </div>
          <div className="hidden" aria-hidden="true">
            <label>Website<input tabIndex={-1} autoComplete="off" name="website" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} /></label>
          </div>
          <div>
            <Label htmlFor="emp-notes" hint="optional">Location, notice period preference, or compensation band</Label>
            <Textarea id="emp-notes" rows={3} maxLength={1200} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="e.g. Bengaluru / Remote India, 0–30 day joiners, ₹18–30 LPA" />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={!ok || state === 'sending'} data-testid="employer-submit">
              {state === 'sending' ? 'Sending…' : 'Request pilot access'}
            </Button>
            {state === 'sent' && <span role="status" className="inline-flex items-center gap-1.5 text-sm text-primary"><CheckCircle2 size={16} /> Inquiry received — we will reply to your work email.</span>}
            {state === 'error' && <span role="alert" className="text-sm text-danger">{err}</span>}
          </div>
          <p className="text-xs text-muted-foreground">
            {OWNER_EMAIL ? <>Prefer direct email? Write to <a className="text-primary underline" href={`mailto:${OWNER_EMAIL}?subject=JAOS%20Verified%20Hiring%20Inquiry`}>{OWNER_EMAIL}</a> from your company domain.</> : <>Need direct assistance? Reach us via our <a className="text-primary underline" href="/contact">Contact page</a> or <a className="text-primary underline" href="/feedback">Feedback form</a>.</>}
          </p>
        </form>
      </Card>
    </>
  );
}
