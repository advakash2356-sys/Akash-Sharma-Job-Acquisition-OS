import { getStatus } from './status';
// Optional "Sign in with Google" via direct Google OAuth 2.0 (no GSI client script, zero inline <style>
// injection, 100% strict CSP clean). The access token is verified server-side by /api/auth/google and
// server/requireUser.ts (checking aud/azp === GOOGLE_CLIENT_ID and email_verified === true).
// The verified profile is kept in this browser only; there are no server-side sessions.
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
const OAUTH_STATE_KEY = 'jaos_oauth_state_v1';
const OAUTH_PENDING_KEY = 'jaos_oauth_pending_v1';
const OAUTH_MSG_TYPE = 'jaos-oauth-callback';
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

const GOOGLE_G_SVG =
  '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" class="shrink-0">' +
  '<path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"/>' +
  '<path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z"/>' +
  '<path fill="#FBBC05" d="M3.97 10.72A5.41 5.41 0 0 1 3.69 9c0-.6.1-1.18.28-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.82.96 4.05l3.01-2.33z"/>' +
  '<path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z"/>' +
  '</svg>';

function randomState(): string {
  const buf = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(buf);
  else for (let i = 0; i < buf.length; i++) buf[i] = Math.floor(Math.random() * 256);
  return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
}

export interface OAuthTokenResult {
  access_token: string;
  expires_in: number;
  scope: string;
}

export interface OAuthRequestOptions {
  clientId: string;
  scope?: string;
  prompt?: string;
  loginHint?: string;
  redirectMeta?: {
    kind: 'signin' | 'reauth' | 'token';
    returnTo?: string;
    extra?: { consent: boolean; mobile: string; consentAt?: string; consentVersion?: string };
  };
}

/**
 * Opens Google's direct OAuth 2.0 authorization endpoint in a centered popup (with automatic
 * full-page redirect fallback if popups are blocked). Never loads Google's GSI script.
 */
export function requestGoogleOAuthToken(opts: OAuthRequestOptions): Promise<OAuthTokenResult> {
  const state = randomState();
  try { sessionStorage.setItem(OAUTH_STATE_KEY, state); } catch { /* ignore */ }

  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', opts.clientId);
  authUrl.searchParams.set('redirect_uri', window.location.origin + '/');
  authUrl.searchParams.set('response_type', 'token');
  authUrl.searchParams.set('scope', opts.scope || 'openid email profile');
  authUrl.searchParams.set('include_granted_scopes', 'true');
  if (opts.prompt) authUrl.searchParams.set('prompt', opts.prompt);
  if (opts.loginHint) authUrl.searchParams.set('login_hint', opts.loginHint);
  authUrl.searchParams.set('state', state);

  const w = 500;
  const h = 620;
  const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - w) / 2));
  const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - h) / 2));
  const popup = window.open(
    authUrl.toString(),
    'jaos_google_oauth',
    `width=${w},height=${h},left=${left},top=${top},popup=yes,resizable=yes,scrollbars=yes`,
  );

  // Automatic full-page redirect fallback when popups are blocked (e.g. mobile in-app browsers)
  if (!popup || popup.closed) {
    try {
      sessionStorage.setItem(
        OAUTH_PENDING_KEY,
        JSON.stringify({
          state,
          kind: opts.redirectMeta?.kind || 'signin',
          returnTo: opts.redirectMeta?.returnTo || (window.location.pathname + window.location.search),
          extra: opts.redirectMeta?.extra,
        }),
      );
    } catch { /* ignore */ }
    window.location.assign(authUrl.toString());
    return new Promise<OAuthTokenResult>(() => { /* page is navigating */ });
  }

  return new Promise<OAuthTokenResult>((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      window.removeEventListener('message', onMsg);
      clearInterval(poll);
      clearTimeout(timer);
    };
    const done = (fn: () => void) => {
      if (settled) return;
      settled = true;
      cleanup();
      fn();
    };
    const onMsg = (ev: MessageEvent) => {
      if (ev.origin !== window.location.origin) return;
      const data = ev.data;
      if (!data || data.type !== OAUTH_MSG_TYPE) return;
      if (data.state !== state) return;
      try { sessionStorage.removeItem(OAUTH_STATE_KEY); } catch { /* ignore */ }
      if (data.error || !data.access_token) {
        const msg = data.error === 'access_denied'
          ? 'Google sign-in was cancelled.'
          : (data.error_description || 'Google sign-in could not be completed.');
        return done(() => reject(new Error(msg)));
      }
      done(() => resolve({
        access_token: String(data.access_token),
        expires_in: Number(data.expires_in) || 3500,
        scope: String(data.scope || ''),
      }));
    };
    window.addEventListener('message', onMsg);

    const poll = window.setInterval(() => {
      if (popup.closed) {
        done(() => reject(new Error('POPUP_CLOSED')));
      }
    }, 400);

    const timer = window.setTimeout(() => {
      try { popup.close(); } catch { /* ignore */ }
      done(() => reject(new Error('Google sign-in timed out. Please try again.')));
    }, 5 * 60_000);
  });
}

async function verifyAndSaveSignIn(
  accessToken: string,
  expiresIn: number,
  extra: { consent: boolean; mobile: string; consentAt?: string; consentVersion?: string } = { consent: true, mobile: '' },
): Promise<AuthUser> {
  const r = await fetch('/api/auth/google', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      accessToken,
      ...extra,
      deviceId: deviceId(),
      fp: lightFingerprint(),
      source: firstSource(),
    }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Sign-in could not be verified.');
  const user: AuthUser = { uid: d.sub, name: d.name, email: d.email, photo: d.picture };
  localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  setIdToken(accessToken, expiresIn);
  try { localStorage.setItem('jaos_visit_v1', new Date().toDateString()); } catch { /* ignore */ }
  window.dispatchEvent(new Event(EVT));
  return user;
}

/**
 * Parses #access_token=...&state=... (or #error=...&state=...) returned by Google OAuth 2.0,
 * strips the hash from the URL bar immediately via history.replaceState, and either forwards
 * the result to window.opener (popup flow) or completes sign-in directly (redirect fallback).
 * Returns true if this window is an OAuth popup callback that is closing itself.
 */
export function consumeOAuthHashCallback(): boolean {
  if (typeof window === 'undefined') return false;
  const rawHash = window.location.hash || '';
  if (!rawHash || (!rawHash.includes('access_token=') && !rawHash.includes('error='))) return false;
  const params = new URLSearchParams(rawHash.replace(/^#/, ''));
  const accessToken = params.get('access_token') || '';
  const error = params.get('error') || '';
  const errorDescription = params.get('error_description') || '';
  const state = params.get('state') || '';
  const expiresIn = Number(params.get('expires_in')) || 3500;
  const scope = params.get('scope') || '';

  if (!state || (!accessToken && !error)) return false;

  // Immediately strip tokens from the URL bar before anything else runs.
  try {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  } catch { /* ignore */ }

  // Popup callback: postMessage strictly to same-origin opener and close popup.
  if (window.opener && window.opener !== window) {
    try {
      window.opener.postMessage(
        {
          type: OAUTH_MSG_TYPE,
          state,
          access_token: accessToken,
          expires_in: expiresIn,
          scope,
          error,
          error_description: errorDescription,
        },
        window.location.origin,
      );
    } catch { /* ignore */ }
    try { window.close(); } catch { /* ignore */ }
    return true;
  }

  // Full-page redirect fallback: verify CSRF state and complete sign-in.
  let expectedState = '';
  let pending: any = null;
  try {
    expectedState = sessionStorage.getItem(OAUTH_STATE_KEY) || '';
    sessionStorage.removeItem(OAUTH_STATE_KEY);
    pending = JSON.parse(sessionStorage.getItem(OAUTH_PENDING_KEY) || 'null');
    sessionStorage.removeItem(OAUTH_PENDING_KEY);
  } catch { /* ignore */ }

  if (!expectedState || state !== expectedState || error || !accessToken) return false;

  if (pending?.returnTo && typeof pending.returnTo === 'string' && pending.returnTo.startsWith('/')) {
    try { window.history.replaceState(null, '', pending.returnTo); } catch { /* ignore */ }
  }
  if (pending?.kind === 'token') {
    setIdToken(accessToken, expiresIn);
    window.dispatchEvent(new Event(EVT));
    return false;
  }
  void verifyAndSaveSignIn(accessToken, expiresIn, pending?.extra || { consent: true, mobile: '' }).catch(() => { /* user can retry */ });
  return false;
}

function createGoogleButton(onClick: (btn: HTMLButtonElement) => Promise<void>): HTMLButtonElement {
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
    try {
      await onClick(btn);
    } finally {
      busy = false;
      btn.disabled = false;
    }
  });
  return btn;
}

/**
 * Renders a CSP-clean, first-party "Continue with Google" button into `el` and triggers
 * direct Google OAuth 2.0 (popup with redirect fallback), verified server-side by /api/auth/google.
 */
export async function renderGoogleButton(
  el: HTMLElement,
  onError: (m: string) => void,
  extra: () => { consent: boolean; mobile: string; consentAt?: string; consentVersion?: string } = () => ({ consent: true, mobile: '' }),
  _o: { prompt?: boolean; width?: number } = {},
) {
  CLIENT_ID = await loadClientId();
  if (!isClientId(CLIENT_ID)) return onError('Google sign-in is not set up on this site yet.');

  const btn = createGoogleButton(async () => {
    onError('');
    try {
      const extraVal = extra();
      const resp = await requestGoogleOAuthToken({
        clientId: CLIENT_ID,
        scope: 'openid email profile',
        prompt: 'select_account',
        redirectMeta: { kind: 'signin', extra: extraVal },
      });
      await verifyAndSaveSignIn(resp.access_token, resp.expires_in, extraVal);
    } catch (e: any) {
      if (e?.message !== 'POPUP_CLOSED') {
        onError(e?.message || 'Could not complete Google sign-in. Try again.');
      }
    }
  });

  el.innerHTML = '';
  el.appendChild(btn);
}

/** Ends the local session only. Your saved data stays on this device. */
export function signOutUser() {
  try { localStorage.removeItem(SESSION_KEY); sessionStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(TOKEN_EXP_KEY); } catch { /* ignore */ }
  idToken = '';
  tokenExp = 0;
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

/** Renders a CSP-clean Google button that hands back the verified OAuth access token (used by /admin). */
export async function renderTokenButton(el: HTMLElement, onToken: (t: string) => void, onError: (m: string) => void) {
  CLIENT_ID = await loadClientId();
  if (!isClientId(CLIENT_ID)) return onError('Not available.');

  const btn = createGoogleButton(async () => {
    onError('');
    try {
      const resp = await requestGoogleOAuthToken({
        clientId: CLIENT_ID,
        scope: 'openid email profile',
        prompt: 'select_account',
        redirectMeta: { kind: 'token' },
      });
      setIdToken(resp.access_token, resp.expires_in);
      onToken(resp.access_token);
    } catch (e: any) {
      if (e?.message !== 'POPUP_CLOSED') {
        onError(e?.message || 'Could not complete Google sign-in.');
      }
    }
  });

  el.innerHTML = '';
  el.appendChild(btn);
}

/* ---------- Auth token for app API calls ----------
 * The Google OAuth access token (about 1 hour) is kept in memory and sessionStorage (this tab only)
 * and sent as Authorization: Bearer on AI, job-search, and admin calls. Verified server-side by
 * server/requireUser.ts (accepts both verified ID tokens and verified access tokens). */
const TOKEN_KEY = 'jaos_idt_v1';
const TOKEN_EXP_KEY = 'jaos_idt_exp_v1';
let idToken = (() => { try { return sessionStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } })();
let tokenExp = (() => { try { return Number(sessionStorage.getItem(TOKEN_EXP_KEY)) || 0; } catch { return 0; } })();
const claims = (t: string): any => { try { return t.split('.').length === 3 ? JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) : null; } catch { return null; } };
export function setIdToken(t: string, expiresInSec = 3500) {
  idToken = t;
  const c = t ? claims(t) : null;
  tokenExp = t ? (c?.exp ? c.exp * 1000 : Date.now() + expiresInSec * 1000) : 0;
  try {
    if (t) {
      sessionStorage.setItem(TOKEN_KEY, t);
      sessionStorage.setItem(TOKEN_EXP_KEY, String(tokenExp));
    } else {
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(TOKEN_EXP_KEY);
    }
  } catch { /* ignore */ }
}
const fresh = (t: string) => {
  if (!t) return false;
  const c = claims(t);
  if (c?.exp) return c.exp * 1000 > Date.now() + 60_000;
  return tokenExp > Date.now() + 60_000;
};
/** True when a JWT token belongs to the signed-in account (same Google sub). */
export const tokenMatchesSession = (t: string) => { const c = claims(t), u = getSession(); return !!c && !!u && c.sub === u.uid; };

/** No GSI script is loaded for silent refresh; returns the cached token if still fresh, else '' so ReauthPrompt handles re-sign-in cleanly. */
export async function refreshIdToken(): Promise<string> {
  return fresh(idToken) ? idToken : '';
}
/** A valid token for API calls if present and not expired. */
export async function getIdToken(): Promise<string> { return fresh(idToken) ? idToken : ''; }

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
/** CSP-clean Google button for the re-sign-in dialog. Only accepts the same Google account that is signed in. */
export async function renderReauthButton(el: HTMLElement, onToken: (t: string) => void, onError: (m: string) => void) {
  const id = await loadClientId();
  if (!isClientId(id)) return onError('Google sign-in is not available right now.');

  const btn = createGoogleButton(async () => {
    onError('');
    try {
      const session = getSession();
      const resp = await requestGoogleOAuthToken({
        clientId: id,
        scope: 'openid email profile',
        prompt: 'select_account',
        loginHint: session?.email || undefined,
        redirectMeta: { kind: 'reauth' },
      });
      // Verify the returned token belongs to the signed-in Google account
      const r = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accessToken: resp.access_token,
          consent: true,
          mobile: '',
          deviceId: deviceId(),
          fp: lightFingerprint(),
          source: firstSource(),
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return onError(d.error || 'Sign-in could not be verified.');
      if (session && d.sub !== session.uid) {
        return onError('Please use the same Google account you signed in with.');
      }
      setIdToken(resp.access_token, resp.expires_in);
      onToken(resp.access_token);
    } catch (e: any) {
      if (e?.message !== 'POPUP_CLOSED') {
        onError(e?.message || 'Could not complete Google sign-in. Check your connection.');
      }
    }
  });

  el.innerHTML = '';
  el.appendChild(btn);
}
