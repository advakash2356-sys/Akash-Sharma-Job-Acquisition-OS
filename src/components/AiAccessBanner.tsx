import React from 'react';
import { Sparkles, KeyRound, Clock } from 'lucide-react';
import { Badge, Button, Card } from './ui';
import { MONETIZATION } from '../config/monetization';

/**
 * Reusable Phase 2.2 + Track A banner for AI-powered workspaces (Voice Practice, Resume Tailor).
 * Shows optional Managed AI Starter Allowance (behind feature flag, default off —
 * never uses a personal or server Gemini key) plus ₹199 / ₹399 Sprint Pack CTAs and a subtle Settings link.
 */
export function AiAccessBanner({
  context,
  onFeedback,
  onOpenSettings,
}: {
  context: 'voice' | 'tailor';
  onFeedback?: () => void;
  onOpenSettings?: () => void;
}) {
  const sp = MONETIZATION.sprintPack;
  const trial = MONETIZATION.managedAiTrial;
  if (!sp.enabled && !trial.enabled) return null;

  const hasLiveCheckout = Boolean(sp.starter.url || sp.pro.url);

  return (
    <Card className="mb-5 grid gap-3 border-primary/30 bg-primary/5" data-testid={`sprint-pack-cta-${context}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles size={17} className="shrink-0 text-primary" />
          <h2 className="text-base font-medium text-foreground">{sp.heading}</h2>
        </div>
        <Badge tone="muted">{hasLiveCheckout ? 'One-time pack' : 'Coming with Sprint Pack'}</Badge>
      </div>

      <p className="text-xs leading-relaxed text-muted-foreground">
        {context === 'voice'
          ? 'Deterministic timing, transcript, and practice scoring are 100% free and keyless. For zero-setup AI grading and tailored resume packs:'
          : 'Deterministic keyword fit scoring is 100% free and keyless. For zero-setup AI resume tailoring and graded mock interviews:'}
      </p>

      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-foreground">
        {sp.features.map((f) => (
          <li key={f}>• {f}</li>
        ))}
      </ul>

      {trial.enabled && (
        <div className="flex items-center gap-2 rounded-xl border border-border bg-card-solid px-3 py-2 text-xs text-foreground" data-testid="managed-ai-trial-banner">
          <Clock size={14} className="shrink-0 text-primary" />
          <span>
            {trial.providerConfigured
              ? `Free Starter Allowance active: ${trial.monthlyAllowance} AI runs/month for signed-in accounts.`
              : trial.comingSoonLabel}
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {sp.starter.url ? (
          <a href={sp.starter.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center whitespace-nowrap rounded-lg bg-primary px-3.5 text-xs font-medium text-primary-foreground hover:opacity-90">
            {sp.starter.label}
          </a>
        ) : (
          <Button size="sm" onClick={onFeedback}>
            {sp.starter.label}
          </Button>
        )}
        {sp.pro.url ? (
          <a href={sp.pro.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center whitespace-nowrap rounded-lg border border-border px-3.5 text-xs font-medium text-foreground hover:bg-muted">
            {sp.pro.label}
          </a>
        ) : (
          <Button size="sm" variant="outline" onClick={onFeedback}>
            {sp.pro.label}
          </Button>
        )}
        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex min-h-10 items-center gap-1.5 px-2 text-xs text-muted-foreground underline hover:text-foreground cursor-pointer"
          >
            <KeyRound size={13} /> Bring your own free Gemini key (Settings → Advanced)
          </button>
        )}
      </div>

      {!hasLiveCheckout && (
        <p className="text-xs text-muted-foreground">
          {sp.starter.comingSoonNote}
        </p>
      )}
    </Card>
  );
}
