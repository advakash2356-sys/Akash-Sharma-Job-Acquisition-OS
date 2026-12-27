import { useEffect, useState } from 'react';
import { ANALYTICS_ON, CONSENT_EVENT, gpcOn, setStatsOptOut, statsChoiceMade } from '../lib/analytics';

/**
 * Compact, non-blocking bottom Cookie & Privacy Banner (Section 1.1).
 * Blocks all non-essential analytics scripts until explicit opt-in (GDPR ePrivacy & DPDPA compliant).
 * Hidden automatically when GPC / Do Not Track is enabled (treated as Essential Only).
 */
export default function ConsentBanner() {
  const [show, setShow] = useState(() => ANALYTICS_ON && !gpcOn() && !statsChoiceMade());
  useEffect(() => {
    const f = () => setShow(false);
    window.addEventListener(CONSENT_EVENT, f);
    return () => window.removeEventListener(CONSENT_EVENT, f);
  }, []);
  if (!show) return null;
  return (
    <div
      role="region"
      aria-label="Cookie and privacy preference"
      data-testid="consent-banner"
      className="fixed inset-x-2 bottom-2 z-50 mx-auto flex max-w-2xl flex-col gap-2 rounded-2xl border border-border bg-card-solid/95 px-3 py-2 text-xs shadow-[0_10px_32px_-12px_rgba(28,22,18,0.34)] backdrop-blur sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-4 sm:py-2.5 sm:text-sm"
    >
      <p className="min-w-0 flex-1 leading-snug text-foreground">
        Zero server PII on public tools; analytics stay off until opt-in.{' '}
        <a href="/privacy" className="whitespace-nowrap text-primary underline">Privacy</a>
      </p>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:items-center">
        <button
          type="button"
          data-testid="consent-no"
          onClick={() => { setShow(false); setStatsOptOut(true); }}
          className="inline-flex min-h-10 items-center justify-center whitespace-nowrap rounded-full border border-border px-3 text-xs font-medium hover:bg-muted cursor-pointer sm:px-3.5 sm:text-sm"
        >
          Essential Only
        </button>
        <button
          type="button"
          data-testid="consent-yes"
          onClick={() => { setShow(false); setStatsOptOut(false); }}
          className="inline-flex min-h-10 items-center justify-center whitespace-nowrap rounded-full bg-primary px-3 text-xs font-medium text-primary-foreground hover:opacity-90 cursor-pointer sm:px-3.5 sm:text-sm"
        >
          Accept Analytics
        </button>
      </div>
    </div>
  );
}
