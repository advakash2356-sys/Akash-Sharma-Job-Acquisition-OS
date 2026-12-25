import React, { useState } from 'react';
import { CheckCircle2, Eye, Sparkles, AlertTriangle } from 'lucide-react';

const SAMPLES = [
  {
    id: 'contracts',
    tab: 'Contracts & Legal Ops',
    role: 'Senior Manager — Commercial Contracts (SaaS)',
    score: 86,
    skills: 88,
    experience: 90,
    keywords: 79,
    recruiter6s: 'Strong 9-year commercial contracts & process-architecture lead. Clear team leadership (6 direct reports) and SLA turnaround metrics stand out immediately in the top third.',
    matched: ['MSA / SaaS Agreements', 'Redlining & Negotiation', 'Order-to-Cash', 'SLA Governance', 'Stakeholder Ops'],
    missing: ['SOC 2 Vendor DPA', 'CLM Migration (Ironclad/Icertis)', 'DPDP Act Audit Clauses'],
    topFix: 'Add 1 quantified bullet on DPA / data-privacy review volume and name the CLM tools used so ATS keyword score jumps from 79% to 92%+.',
  },
  {
    id: 'fullstack',
    tab: 'Product Engineer',
    role: 'Senior Full-Stack Engineer (TypeScript / Node)',
    score: 82,
    skills: 85,
    experience: 84,
    keywords: 76,
    recruiter6s: 'Ships end-to-end production apps with clear latency and cost numbers. Needs stronger visibility on distributed queues and observability in the summary.',
    matched: ['TypeScript', 'React', 'PostgreSQL', 'REST APIs', 'CI/CD'],
    missing: ['OpenTelemetry', 'Redis Queues', 'Multi-region Failover'],
    topFix: 'Move production scale numbers (p95 latency, uptime) above the fold and mirror exact JD phrasing for background job queues.',
  },
] as const;

export default function SampleWorkspacePreview() {
  const [open, setOpen] = useState(false);
  const [idx, setIdx] = useState(0);
  const s = SAMPLES[idx];

  return (
    <section className="mb-4 rounded-2xl border border-primary/30 bg-primary/5 p-3.5 text-xs" data-testid="prelogin-sample-preview">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-medium text-foreground">
          <Sparkles size={14} className="text-primary" />
          <span>Preview: Profile Match &amp; 6-Second Recruiter Read</span>
        </div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          data-testid="prelogin-preview-toggle"
          className="inline-flex min-h-9 items-center gap-1 rounded-full border border-primary/40 bg-card-solid px-3 py-1 text-xs font-medium text-primary hover:bg-muted cursor-pointer whitespace-nowrap"
        >
          <Eye size={13} /> {open ? 'Hide preview' : 'Try interactive sample (no login)'}
        </button>
      </div>
      {open && (
        <div className="mt-3 grid gap-2.5 rounded-xl border border-border bg-card-solid p-3 text-foreground" data-testid="prelogin-preview-body">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Sample roles">
              {SAMPLES.map((item, i) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={idx === i}
                  onClick={() => setIdx(i)}
                  className={`min-h-8 rounded-full border px-2.5 py-0.5 text-xs font-medium cursor-pointer whitespace-nowrap ${idx === i ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-muted/50 text-foreground hover:bg-muted'}`}
                >
                  {item.tab}
                </button>
              ))}
            </div>
            <span className="rounded-full bg-primary/15 px-2.5 py-0.5 font-semibold text-primary">Fit Score: {s.score}/100</span>
          </div>
          <div className="font-medium">{s.role}</div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-muted/50 p-1.5"><div className="text-muted-foreground">Skills</div><div className="font-semibold">{s.skills}%</div></div>
            <div className="rounded-lg bg-muted/50 p-1.5"><div className="text-muted-foreground">Experience</div><div className="font-semibold">{s.experience}%</div></div>
            <div className="rounded-lg bg-muted/50 p-1.5"><div className="text-muted-foreground">ATS Keywords</div><div className="font-semibold">{s.keywords}%</div></div>
          </div>
          <div className="rounded-lg border border-border bg-muted/30 p-2.5">
            <div className="mb-1 font-medium text-primary">6-Second Recruiter Read (Sample)</div>
            <p className="text-muted-foreground">{s.recruiter6s}</p>
          </div>
          <div className="grid gap-1.5 sm:grid-cols-2">
            <div><span className="inline-flex items-center gap-1 font-medium text-primary"><CheckCircle2 size={12} /> Matched</span><p className="mt-0.5 text-muted-foreground">{s.matched.join(' · ')}</p></div>
            <div><span className="inline-flex items-center gap-1 font-medium text-gold"><AlertTriangle size={12} /> Missing ATS terms</span><p className="mt-0.5 text-muted-foreground">{s.missing.join(' · ')}</p></div>
          </div>
          <p className="rounded-lg border border-primary/20 bg-primary/5 p-2 text-muted-foreground"><b className="text-foreground">Top fix:</b> {s.topFix}</p>
          <p className="text-[11px] text-muted-foreground">Read-only sample preview. Sign in free below to run Profile Match &amp; 6-second recruiter read on your own resume.</p>
        </div>
      )}
    </section>
  );
}
