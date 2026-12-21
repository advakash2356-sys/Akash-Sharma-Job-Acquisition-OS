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
    document.body.style.paddingBottom = show ? '84px' : '';
    return () => { document.body.style.paddingBottom = ''; };
  }, [show]);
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
      className="fixed inset-x-2 bottom-2 z-50 mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card-solid/95 px-4 py-2.5 text-xs shadow-2xl backdrop-blur sm:flex-nowrap sm:gap-3 sm:text-sm"
    >
      <p className="min-w-0 flex-1 text-foreground">
        We run public tools with zero server PII and block analytics until you opt in.{' '}
        <a href="/privacy" className="text-primary underline">Privacy details</a>
      </p>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          data-testid="consent-no"
          onClick={() => { setShow(false); setStatsOptOut(true); }}
          className="min-h-10 rounded-full border border-border px-3.5 text-xs font-medium hover:bg-muted cursor-pointer sm:text-sm"
        >
          Essential Only
        </button>
        <button
          type="button"
          data-testid="consent-yes"
          onClick={() => { setShow(false); setStatsOptOut(false); }}
          className="min-h-10 rounded-full bg-primary px-3.5 text-xs font-medium text-primary-foreground hover:opacity-90 cursor-pointer sm:text-sm"
        >
          Accept Analytics
        </button>
      </div>
    </div>
  );
}
