import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import ConsentBanner from './components/ConsentBanner';
import SiteBanner from './components/SiteBanner';
import './index.css';
import { CONSENT_EVENT, countVisit, statsOptedOut, visitSource } from './lib/analytics';
import { consumeOAuthHashCallback, rememberSource } from './lib/googleAuth';
import { isVercelClientHost } from './lib/runtime';

// Clean public URLs served directly by App.tsx via pathname (no hybrid /path#/app/path rewrite):
// /about, /terms, /feedback, /privacy, /security, /accessibility, /scam-shield, /offer-shield, /remote-kit, /h1b-sprint, /gov-jobs, /voice-practice, /employers
const isAdmin = /^\/admin\/?$/.test(location.pathname);
if (!isAdmin) {
  countVisit(); // no-op until the visitor consents
  rememberSource(visitSource()?.source || '', !statsOptedOut());
  // Vercel Web Analytics + Speed Insights load ONLY on Vercel hosts AND only after the visitor chooses "Accept Analytics" (never with GPC/DNT, and fail silently on non-Vercel runtimes such as AI Studio Build).
  let vercelOn = false;
  const startVercel = async () => {
    if (vercelOn || statsOptedOut() || !isVercelClientHost(location.hostname, import.meta.env.VITE_VERCEL)) return;
    vercelOn = true;
    try {
      const [{ inject }, { injectSpeedInsights }] = await Promise.all([import('@vercel/analytics'), import('@vercel/speed-insights')]);
      inject({ beforeSend: (e) => (statsOptedOut() ? null : e) });
      injectSpeedInsights({ beforeSend: (e) => (statsOptedOut() ? null : e) });
    } catch {
      // Non-Vercel runtimes (e.g., AI Studio Build) silently skip Vercel telemetry.
    }
  };
  startVercel();
  window.addEventListener(CONSENT_EVENT, () => { startVercel(); });
  window.addEventListener(CONSENT_EVENT, () => { if (!statsOptedOut()) { countVisit(); rememberSource('', true); } }, { once: true });
}

// Handle OAuth 2.0 hash callback immediately (strips #access_token from URL bar; closes popup if in popup).
const isOAuthPopup = consumeOAuthHashCallback();

// /admin is not linked anywhere and is a separate lazy chunk: the public site never downloads it.
const Root = isAdmin ? lazy(() => import('./admin/AdminApp')) : App;
if (!isOAuthPopup) createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {!isAdmin && <SiteBanner />}
    <Suspense fallback={null}><Root /></Suspense>
    {!isAdmin && <ConsentBanner />}
  </StrictMode>,
);
