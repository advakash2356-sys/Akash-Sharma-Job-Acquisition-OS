import React, { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { registerPublicAiConsentHandler } from '../lib/api';
import { Button } from './ui';

export default function PublicAiConsentModal() {
  const [pending, setPending] = useState<{ action: string; resolve: (ok: boolean) => void } | null>(null);

  useEffect(() => {
    return registerPublicAiConsentHandler((action) => new Promise<boolean>((resolve) => setPending({ action, resolve })));
  }, []);

  if (!pending) return null;
  const answer = (ok: boolean) => { const p = pending; setPending(null); p.resolve(ok); };

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="public-ai-consent-title" data-testid="public-ai-consent-modal" className="fixed inset-0 z-[70] grid place-items-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card-solid p-6 shadow-2xl">
        <div className="mb-3 flex items-center gap-2 text-gold"><AlertTriangle size={20} /><h2 id="public-ai-consent-title" className="text-2xl text-foreground">Send text to a third-party public AI?</h2></div>
        <p className="text-sm text-muted-foreground">
          No Gemini API key is configured. Continuing will send your text for <code className="rounded bg-muted px-1 py-0.5 text-xs">{pending.action}</code> to a <b>third-party public keyless endpoint (text.pollinations.ai)</b>.
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          Do not send sensitive personal details, phone numbers, or confidential offer letters to a public endpoint. For private requests under your own key, cancel and add a free Gemini API key in Settings.
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={() => answer(false)} data-testid="public-ai-cancel">Cancel (Keep Private)</Button>
          <Button onClick={() => answer(true)} data-testid="public-ai-confirm">I Understand — Send to Public AI</Button>
        </div>
      </div>
    </div>
  );
}
