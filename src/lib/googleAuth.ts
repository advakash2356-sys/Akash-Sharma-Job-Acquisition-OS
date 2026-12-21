import { getStatus } from './status';
// Optional "Sign in with Google" via Google Identity Services. The ID token is verified by this app's
// serverless function (/api/auth/google). The verified profile is kept in this browser only; there are
// no server-side sessions. This separates local data per account; it is not cloud storage or access control.
// The client ID is public. It comes from the server's GOOGLE_CLIENT_ID (via /api/status) so no rebuild is needed;
// VITE_GOOGLE_CLIENT_ID still works as a build-time fallback.
const BUILD_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || '';
let cfgP: Promise<string> | null = null;
export function loadClientId(): Promise<string> {
  if (!cfgP) cfgP = getStatus().then((d) => String(d?.googleClientId || BUILD_ID)).catch(() => BUILD_ID);
  return cfgP;
}
let CLIENT_ID = BUILD_ID;
export const isClientId = (s: string) => /^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/i.test(s);

/** Random id kept in this browser (not a tracker across sites), plus a light, non-identifying device hint. */
export function deviceId(): string {
  try {
    let id = localStorage.getItem('jaos_device_v1');
    if (!id) { id = (crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36) + Math.random().toString(36).slice(2)); localStorage.setItem('jaos_device_v1', id); }
    return id;
  } catch { return ''; }
}
export function lightFingerprint(): string {
  const parts = [navigator.platform, navigator.language, Intl.DateTimeFormat().resolvedOptions().timeZone, screen.width + 'x' + screen.height, screen.colorDepth, navigator.hardwareConcurrency || 0].join('|');
  let h = 2166136261; for (let i = 0; i < parts.length; i++) { h ^= parts.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export interface AuthUser { uid: string; name: string; email: string; photo: string }

const SESSION_KEY = 'jaos_session_v1';
const EVT = 'jaos-auth-change';

export function getSession(): AuthUser | null {
  try {
    const u = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    return u && typeof u.uid === 'string' && u.uid ? u : null;
  } catch { return null; }
}
export function watchAuth(cb: (u: AuthUser | null) => void): () => void {
  const f = () => cb(getSession());
  window.addEventListener(EVT, f);
  f();
  return () => window.removeEventListener(EVT, f);
}

let scriptP: Promise<any> | null = null;
function loadGsi(): Promise<any> {
  if (scriptP) return scriptP;
  scriptP = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve((window as any).google);
    s.onerror = () => { scriptP = null; reject(new Error('load')); };
    document.head.appendChild(s);
  });
  return scriptP;
}

const GOOGLE_G_SVG =
  '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" class="shrink-0">' +
  '<path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"/>' +
  '<path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z"/>' +
  '<path fill="#FBBC05" d="M3.97 10.72A5.41 5.41 0 0 1 3.69 9c0-.6.1-1.18.28-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.82.96 4.05l3.01-2.33z"/>' +
  '<path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z"/>' +
  '</svg>';

/**
 * Renders a CSP-clean, first-party "Continue with Google" button into `el` (no GSI inline styles
 * or renderButton iframe) and triggers Google's OAuth 2.0 popup on click, verified server-side
 * by /api/auth/google. Calls onError with a short message on failure.
 */
export async function renderGoogleButton(
  el: HTMLElement,
  onError: (m: string) => void,
  extra: () => { consent: boolean; mobile: string; consentAt?: string; consentVersion?: string } = () => ({ consent: true, mobile: '' }),
  _o: { prompt?: boolean; width?: number } = {},
) {
  CLIENT_ID = await loadClientId();
  if (!isClientId(CLIENT_ID)) return onError('Google sign-in is not set up on this site yet.');

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.setAttribute('data-testid', 'google-signin-button');
  btn.className =
    'inline-flex min-h-11 w-full max-w-sm cursor-pointer items-center justify-center gap-3 rounded-full border border-border bg-card-solid px-5 py-2.5 text-sm font-medium text-foreground shadow-sm transition hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-wait disabled:opacity-70';
  btn.innerHTML = GOOGLE_G_SVG + '<span>Continue with Google</span>';

  let busy = false;
  btn.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    btn.disabled = true;
    onError('');
    try {
      const google = await loadGsi();
      if (!google?.accounts?.oauth2?.initTokenClient) {
        throw new Error('oauth2');
      }
      const tokenClient = google.accounts.oauth2.initTokenClient({
        client_id: CLIENT_ID,
        scope: 'openid email profile',
        callback: async (resp: { access_token?: string; error?: string; error_description?: string }) => {
          try {
            if (resp.error || !resp.access_token) {
              if (resp.error !== 'popup_closed_by_user') {
                onError(resp.error_description || 'Google sign-in was cancelled or blocked.');
              }
              return;
            }
            const r = await fetch('/api/auth/google', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                accessToken: resp.access_token,
                ...extra(),
                deviceId: deviceId(),
                fp: lightFingerprint(),
                source: firstSource(),
              }),
            });
            const d = await r.json().catch(() => ({}));
            if (!r.ok) return onError(d.error || 'Sign-in could not be verified.');
            localStorage.setItem(SESSION_KEY, JSON.stringify({ uid: d.sub, name: d.name, email: d.email, photo: d.picture }));
            setIdToken(resp.access_token);
            try { localStorage.setItem('jaos_visit_v1', new Date().toDateString()); } catch { /* ignore */ }
            window.dispatchEvent(new Event(EVT));
          } catch {
            onError('Network error while verifying sign-in.');
          } finally {
            busy = false;
            btn.disabled = false;
          }
        },
        error_callback: (err: { type?: string }) => {
          busy = false;
          btn.disabled = false;
          if (err?.type === 'popup_failed_to_open') {
            onError('Sign-in popup was blocked by your browser. Allow popups for this site and try again.');
          } else if (err?.type !== 'popup_closed') {
            onError('Could not complete Google sign-in. Try again.');
          }
        },
      });
      tokenClient.requestAccessToken({ prompt: 'select_account' });
    } catch {
      busy = false;
      btn.disabled = false;
      onError('Could not load Google sign-in. Check your connection or ad blocker.');
    }
  });

  el.innerHTML = '';
  el.appendChild(btn);
}

/** Ends the local session only. Your saved data stays on this device. */
export function signOutUser() {
  try { localStorage.removeItem(SESSION_KEY); sessionStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ }
  idToken = '';
  try { (window as any).google?.accounts.id.disableAutoSelect(); } catch { /* ignore */ }
  window.dispatchEvent(new Event(EVT));
}

/** Once a day per device: bumps "Last seen" and "Visits" in the private Users tab. Best effort, silent. */
export function pingVisit(u: AuthUser | null) {
  if (!u?.email) return;
  try {
    const today = new Date().toDateString();
    if (localStorage.getItem('jaos_visit_v1') === today) return;
    localStorage.setItem('jaos_visit_v1', today);
    fetch('/api/auth/visit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: u.email, deviceId: deviceId(), source: firstSource() }) }).catch(() => {});
  } catch { /* ignore */ }
}

let pendingSrc = '';
/** Channel of this browser's first visit (?ref= / utm_source), kept locally so sign-ups can be attributed. */
export function firstSource(): string { try { return localStorage.getItem('jaos_src_v1') || pendingSrc; } catch { return pendingSrc; } }
/** Written only after the visitor agrees to usage counting; until then it is held in memory for this page load. */
export function rememberSource(src: string, consented: boolean) { if (src) pendingSrc = src; try { if (consented && pendingSrc && !localStorage.getItem('jaos_src_v1')) localStorage.setItem('jaos_src_v1', pendingSrc); } catch { /* ignore */ } }

export type FunnelEvent = 'price_pulse' | 'profile_done' | 'job_viewed' | 'docs_generated' | 'apply_click' | `stage_${'applied' | 'screening' | 'interviewing' | 'offer' | 'accepted' | 'rejected' | 'withdrawn' | 'saved'}`;
/** Signed-in users only: one funnel step per day per device, to the private Events tab. Silent, best effort. */
export function funnel(event: FunnelEvent, detail = '') {
  const u = getSession(); if (!u?.email) return;
  try {
    const k = `jaos_fn_${event}`, today = new Date().toDateString();
    if (localStorage.getItem(k) === today) return; localStorage.setItem(k, today);
    fetch('/api/auth/event', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: u.email, deviceId: deviceId(), event, source: firstSource(), detail }), keepalive: true }).catch(() => {});
  } catch { /* ignore */ }
}

/** Renders a Google button that hands back the raw ID token (used by /admin, which re-sends it on every call). */
export async function renderTokenButton(el: HTMLElement, onToken: (t: string) => void, onError: (m: string) => void) {
  CLIENT_ID = await loadClientId();
  if (!isClientId(CLIENT_ID)) return onError('Not available.');
  try {
    const google = await loadGsi();
    google.accounts.id.initialize({ client_id: CLIENT_ID, callback: (r: { credential?: string }) => r.credential ? onToken(r.credential) : onError('No credential.') });
    google.accounts.id.renderButton(el, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with' });
  } catch { onError('Could not load Google sign-in.'); }
}

/* ---------- ID token for app API calls ----------
 * The Google ID token (about 1 hour) is kept in memory and sessionStorage (this tab only), sent as
 * Authorization: Bearer on AI and job-search calls, and refreshed silently with Google One Tap (auto_select). */
const TOKEN_KEY = 'jaos_idt_v1';
let idToken = (() => { try { return sessionStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } })();
const claims = (t: string): any => { try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch { return null; } };
export function setIdToken(t: string) { idToken = t; try { t ? sessionStorage.setItem(TOKEN_KEY, t) : sessionStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ } }
const fresh = (t: string) => { const c = claims(t); return !!c && c.exp * 1000 > Date.now() + 60_000; };
/** True when the token belongs to the signed-in account (same Google sub). */
export const tokenMatchesSession = (t: string) => { const c = claims(t), u = getSession(); return !!c && !!u && c.sub === u.uid; };

let refreshing: Promise<string> | null = null;
/** Silent refresh via One Tap. Resolves '' if Google cannot do it without the user (then the app shows a re-sign-in prompt). */
export function refreshIdToken(): Promise<string> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const id = await loadClientId(); if (!isClientId(id)) return '';
      const google = await loadGsi();
      return await new Promise<string>((resolve) => {
        const done = (t: string) => { clearTimeout(timer); resolve(t); };
        const timer = setTimeout(() => done(''), 10_000);
        google.accounts.id.initialize({ client_id: id, auto_select: true, use_fedcm_for_prompt: true, callback: (r: { credential?: string }) => done(r.credential && tokenMatchesSession(r.credential) ? r.credential : '') });
        google.accounts.id.prompt((n: any) => { try { if (n?.isNotDisplayed?.() || n?.isSkippedMoment?.() || n?.isDismissedMoment?.()) done(''); } catch { /* ignore */ } });
      });
    } catch { return ''; }
  })().then((t) => { if (t) setIdToken(t); refreshing = null; return t; });
  return refreshing;
}
/** A valid token for API calls, refreshing silently if it is missing or about to expire. */
export async function getIdToken(): Promise<string> { return fresh(idToken) ? idToken : refreshIdToken(); }

export const REAUTH_EVENT = 'jaos-reauth';
let waiting: { resolve: (t: string) => void; reject: (e: Error) => void }[] = [];
/** Asks the user to sign in again in a dialog over the current page (nothing is lost); resolves with the new token. */
export function requestReauth(): Promise<string> {
  return new Promise((resolve, reject) => { waiting.push({ resolve, reject }); if (waiting.length === 1) window.dispatchEvent(new Event(REAUTH_EVENT)); });
}
export function finishReauth(t: string | null) {
  const w = waiting; waiting = [];
  if (t) { setIdToken(t); w.forEach((x) => x.resolve(t)); } else w.forEach((x) => x.reject(new Error('Sign-in needed')));
}
/** Google button for the re-sign-in dialog. Only accepts the same Google account that is signed in. */
export async function renderReauthButton(el: HTMLElement, onToken: (t: string) => void, onError: (m: string) => void) {
  const id = await loadClientId(); if (!isClientId(id)) return onError('Google sign-in is not available right now.');
  try {
    const google = await loadGsi();
    google.accounts.id.initialize({ client_id: id, callback: (r: { credential?: string }) => (r.credential && tokenMatchesSession(r.credential) ? onToken(r.credential) : onError('Please use the same Google account you signed in with.')) });
    google.accounts.id.renderButton(el, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with' });
  } catch { onError('Could not load Google sign-in. Check your connection.'); }
}
