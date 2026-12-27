import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import SampleWorkspacePreview from './SampleWorkspacePreview';
import { getSession, renderGoogleButton } from '../lib/googleAuth';
import { POLICY_VERSION } from '../config/app';

export const CONSENT_VERSION = POLICY_VERSION;
const CONSENT_KEY = 'jaos_consent_v2';
/** Consent record kept in this browser: { at: ISO time, v: notice version, jobAlerts, b2bTalentPool }. Also sent to the server on sign-in. */
export function savedConsent(): { at: string; v: string; jobAlerts?: boolean; b2bTalentPool?: boolean } | null {
  try { const c = JSON.parse(localStorage.getItem(CONSENT_KEY) || 'null'); return c && c.v === CONSENT_VERSION && c.at ? c : null; } catch { return null; }
}

/** Sign-in step: unbundled DPDPA/GDPR mandatory checks (18+ & Terms/Privacy) + unchecked-by-default optional consents, then Continue with Google. */
export default function SignInGate({ openPrivacy, openTerms, back }: { openPrivacy: () => void; openTerms?: () => void; back: () => void }) {
  const prior = savedConsent();
  const [isAdult, setIsAdult] = useState(!!prior);
  const [acceptedTerms, setAcceptedTerms] = useState(!!prior);
  const [jobAlerts, setJobAlerts] = useState(!!prior?.jobAlerts);
  const [b2bTalentPool, setB2bTalentPool] = useState(!!prior?.b2bTalentPool);
  const [at, setAt] = useState(prior?.at || '');
  const [mobile, setMobile] = useState('');
  const [err, setErr] = useState('');
  const agreed = isAdult && acceptedTerms;
  const btn = useRef<HTMLDivElement>(null);
  const live = useRef({ consent: false, mobile: '', consentAt: '', consentVersion: CONSENT_VERSION });
  live.current = { consent: agreed, mobile: mobile.trim(), consentAt: at, consentVersion: CONSENT_VERSION };

  const persist = (adult: boolean, terms: boolean, alerts: boolean, b2b: boolean) => {
    const ok = adult && terms;
    const t = ok ? (at || new Date().toISOString()) : '';
    setAt(t);
    try {
      if (ok) localStorage.setItem(CONSENT_KEY, JSON.stringify({ at: t, v: CONSENT_VERSION, jobAlerts: alerts, b2bTalentPool: b2b }));
      else localStorage.removeItem(CONSENT_KEY);
    } catch { /* ignore */ }
  };

  useEffect(() => {
    if (!agreed || !btn.current || getSession()) return;
    btn.current.innerHTML = '';
    const w = Math.min(400, Math.max(200, Math.floor(btn.current.clientWidth || 300)));
    renderGoogleButton(btn.current, setErr, () => live.current, { prompt: !!prior, width: w });
  }, [agreed]);

  return (
    <main data-testid="signin-gate" className="grid min-h-screen place-items-center bg-background p-4">
      <div className="glass w-full max-w-lg rounded-[28px] p-6 sm:p-7">
        <div className="mb-2 flex items-center gap-2 text-primary"><ShieldCheck size={20} /><span className="text-sm font-medium">Job Acquisition OS · 100% Free for Job Seekers</span></div>
        <h1 className="display mb-2 text-3xl sm:text-4xl">Unlock your career workspace</h1>
        <ul className="mb-4 grid gap-1.5 rounded-xl border border-border bg-muted/40 p-3 text-xs text-foreground" data-testid="signin-value-preview">
          <li className="flex items-start gap-2"><CheckCircle2 size={14} className="mt-0.5 shrink-0 text-primary" /><span><b>Direct-ATS Jobs &amp; Resume Tailor:</b> bypass Easy Apply black holes and match JDs in 2 minutes.</span></li>
          <li className="flex items-start gap-2"><CheckCircle2 size={14} className="mt-0.5 shrink-0 text-primary" /><span><b>Saved Audits &amp; Tracker:</b> keep Scam Shield, Offer Shield, and interview pipeline notes organized.</span></li>
          <li className="flex items-start gap-2"><CheckCircle2 size={14} className="mt-0.5 shrink-0 text-primary" /><span><b>Privacy-First Control:</b> your resume and API key stay in your browser; withdraw consent anytime.</span></li>
        </ul>

        <SampleWorkspacePreview />

        <details className="mb-4 rounded-xl border border-border p-3 text-xs text-muted-foreground" data-testid="gate-consent">
          <summary className="cursor-pointer font-medium text-foreground">Itemized Data &amp; Privacy Summary (India DPDP Act, 2023 &amp; GDPR)</summary>
          <p className="mt-2">When you sign in with Google, Akash Sync Agent stores your name, email, optional mobile number (if entered), first/last visit timestamps, visit count, a random device ID with a light device hint, and your timestamped consent preferences. Your resume, jobs, and Gemini API key stay in this browser. You can withdraw consent, export your consent log, or request erasure anytime from Privacy &amp; Settings. Policy version: {CONSENT_VERSION}.</p>
        </details>

        <div className="mb-3 grid gap-2.5">
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3 text-sm">
            <input data-testid="gate-age" type="checkbox" required checked={isAdult} onChange={(e) => { setIsAdult(e.target.checked); persist(e.target.checked, acceptedTerms, jobAlerts, b2bTalentPool); }} className="mt-0.5 h-5 w-5 shrink-0 accent-[#ff6a2b]" />
            <span>I confirm I am <b>18 years of age or older</b>. <span className="text-xs text-muted-foreground">(Required)</span></span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3 text-sm">
            <input data-testid="gate-agree" type="checkbox" required checked={acceptedTerms} onChange={(e) => { setAcceptedTerms(e.target.checked); persist(isAdult, e.target.checked, jobAlerts, b2bTalentPool); }} className="mt-0.5 h-5 w-5 shrink-0 accent-[#ff6a2b]" />
            <span>I have read and agree to the <a href="/terms" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="underline text-primary" data-testid="gate-terms-link">Terms</a> and <a href="/privacy" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="underline text-primary" data-testid="gate-privacy-link">Privacy Notice</a>, and consent to the itemized processing above. <span className="text-xs text-muted-foreground">(Required)</span></span>
          </label>
        </div>

        <fieldset className="mb-4 grid gap-2 rounded-xl border border-dashed border-border p-3 text-xs text-muted-foreground">
          <legend className="px-1 font-medium text-foreground">Optional preferences (unchecked by default)</legend>
          <label className="flex cursor-pointer items-start gap-2.5">
            <input data-testid="opt-job-alerts" type="checkbox" checked={jobAlerts} onChange={(e) => { setJobAlerts(e.target.checked); persist(isAdult, acceptedTerms, e.target.checked, b2bTalentPool); }} className="mt-0.5 h-4 w-4 shrink-0 accent-[#ff6a2b]" />
            <span>Send me personalized job alerts and deadline reminders (optional).</span>
          </label>
          <label className="flex cursor-pointer items-start gap-2.5">
            <input data-testid="opt-b2b-pool" type="checkbox" checked={b2bTalentPool} onChange={(e) => { setB2bTalentPool(e.target.checked); persist(isAdult, acceptedTerms, jobAlerts, e.target.checked); }} className="mt-0.5 h-4 w-4 shrink-0 accent-[#ff6a2b]" />
            <span>Include my pseudonymized skills profile in the Verified Direct-Hire Talent Pool (zero direct PII shared; double opt-in before any employer intro — optional).</span>
          </label>
        </fieldset>

        <details className="mb-4 text-sm"><summary className="cursor-pointer text-muted-foreground">Add a mobile number (optional)</summary>
          <label className="mb-1 mt-2 block text-sm font-medium" htmlFor="gate-mobile">Mobile number <span className="font-normal text-muted-foreground">(optional, not verified)</span></label>
          <input id="gate-mobile" inputMode="tel" autoComplete="tel" maxLength={20} value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="+91 98xxxxxxxx" className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-base" />
          <p className="mt-1 text-xs text-muted-foreground">Leave it empty to skip; enter it before you continue with Google.</p>
        </details>

        {!agreed && (
          <button
            data-testid="gate-continue"
            type="button"
            disabled
            aria-disabled="true"
            className="w-full cursor-not-allowed rounded-full border border-border bg-muted px-6 py-3 font-medium text-foreground/75"
          >
            Tick both required boxes above to Continue
          </button>
        )}
        <div ref={btn} data-testid="gate-google" className={agreed ? 'flex min-h-[44px] w-full justify-center' : 'hidden'} />
        {agreed && <p className="mt-2 text-center text-xs text-muted-foreground">Tap “Continue with Google” to sign in.</p>}
        {err && <p role="alert" className="mt-3 text-sm text-danger">{err}</p>}
        <button onClick={back} className="mt-5 cursor-pointer text-sm text-muted-foreground underline">Back to home</button>
        <p className="mt-4 text-xs text-muted-foreground">Made by Akash Sync Agent</p>
      </div>
    </main>
  );
}

/** Shown instead of the app when the site has no Google client ID: there is no guest access. */
export function SignInUnavailable({ back }: { back: () => void }) {
  return (
    <main data-testid="signin-unavailable" className="grid min-h-screen place-items-center bg-background p-4">
      <div className="glass w-full max-w-lg rounded-[28px] p-7">
        <h1 className="display mb-2 text-4xl">Sign-in unavailable</h1>
        <p className="mb-4 text-sm text-muted-foreground">The app needs Google sign-in, and sign-in is not set up on this site right now. Please try again later. The public tools (Scam Shield, Offer Shield, Government Jobs, Voice Practice) and policy pages are still open.</p>
        <button onClick={back} className="cursor-pointer text-sm text-primary underline">Back to home</button>
        <p className="mt-4 text-xs text-muted-foreground">Made by Akash Sync Agent</p>
      </div>
    </main>
  );
}
