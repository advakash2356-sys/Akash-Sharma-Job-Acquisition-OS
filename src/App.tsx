import React, { Suspense, lazy, useEffect, useState } from 'react';
import { KEY as CONSENT_KEY } from './lib/consent';
import { purgeSnapshots } from './lib/snapshot';
import { Building2, ChevronDown, Globe2, KanbanSquare, GraduationCap, LayoutDashboard, Briefcase, CalendarDays, FileText, Wand2, Settings as Cog, ShieldCheck, ShieldAlert, FileSearch, Menu, Sun, Moon, X, MessageSquare, Info, Fingerprint, Landmark, Lock } from 'lucide-react';
import { emptyProfile, type Job, type Profile } from './types';
import { Ctx, type PageId } from './lib/state';
import { funnel, getIdToken, getSession, isClientId, loadClientId, pingVisit, watchAuth, type AuthUser } from './lib/googleAuth';
import { candidateOf } from './lib/jobSearch';
const SignInGate = lazy(() => import('./components/SignInGate'));
const SignInUnavailable = lazy(() => import('./components/SignInGate').then((m) => ({ default: m.SignInUnavailable })));
const ReauthPrompt = lazy(() => import('./components/ReauthPrompt'));
import { JOBS_KEY, PROFILE_KEY, scoped } from './lib/storage';
import { setKeyNamespace } from './lib/userApiKey';
import { useLocalState } from './lib/useLocalState';
import { needsMigration, normaliseJob } from './lib/docShape';
import { cn } from './lib/utils';
const Overview = lazy(() => import('./pages/Overview'));
const Jobs = lazy(() => import('./pages/Jobs'));
const Interviews = lazy(() => import('./pages/Interviews'));
const ResumePage = lazy(() => import('./pages/Resume'));
const Tailor = lazy(() => import('./pages/Tailor'));
const Outreach = lazy(() => import('./pages/Outreach'));
const Insights = lazy(() => import('./pages/Insights'));
const Landing = lazy(() => import('./pages/Landing'));
const Salary = lazy(() => import('./pages/Salary'));
const SettingsPage = lazy(() => import('./pages/Settings'));
const Privacy = lazy(() => import('./pages/Privacy'));
const Setup = lazy(() => import('./pages/Setup'));
const Employers = lazy(() => import('./pages/Employers'));
const RefundPolicy = lazy(() => import('./pages/RefundPolicy'));
const Contact = lazy(() => import('./pages/Contact'));
import ErrorBoundary from './components/ErrorBoundary';
const DeleteDataButton = lazy(() => import('./components/DeleteDataButton'));
const NotFound = lazy(() => import('./pages/NotFound'));
import { CREDIT, COPYRIGHT, PAGE_META, PUBLIC_PAGES, SITE_URL } from './lib/brand';
import { track } from './lib/analytics';
import { getUserApiKey, KEY_EVENT } from './lib/userApiKey';
const ProfileMatch = lazy(() => import('./pages/ProfileMatch'));
const About = lazy(() => import('./pages/About'));
const Terms = lazy(() => import('./pages/Terms'));
const PrepPage = lazy(() => import('./pages/Prep'));
const Tracker = lazy(() => import('./pages/Tracker'));
const Security = lazy(() => import('./pages/Security'));
const Accessibility = lazy(() => import('./pages/Accessibility'));
const Feedback = lazy(() => import('./pages/Feedback'));
const JobPage = lazy(() => import('./pages/JobPage'));
const loadScamShield = () => import('./pages/ScamShield');
const loadOfferShield = () => import('./pages/OfferShield');
const loadGovJobs = () => import('./pages/GovJobs');
if (typeof location !== 'undefined') {
  const p = location.pathname.replace(/\/+$/, '');
  if (p === '/scam-shield') void loadScamShield();
  else if (p === '/offer-shield') void loadOfferShield();
  else if (p === '/gov-jobs') void loadGovJobs();
}
const ScamShield = lazy(loadScamShield);
const OfferShield = lazy(loadOfferShield);
const RemoteKit = lazy(() => import('./pages/RemoteKit'));
const H1bSprint = lazy(() => import('./pages/H1bSprint'));
const GovJobs = lazy(loadGovJobs);
const Finder = lazy(() => import('./pages/Finder'));
const VoicePractice = lazy(() => import('./pages/VoicePractice'));
const FlowStepper = lazy(() => import('./components/FlowStepper'));

const Crash = (): React.ReactElement => { throw new Error('Test crash (dev only)'); };
const PAGE_IDS = ['finder', 'setup', 'overview', 'jobs', 'interviews', 'resume', 'tailor', 'outreach', 'salary', 'insights', 'privacy', 'settings', 'about', 'terms', 'feedback', 'job', 'security', 'accessibility', 'prep', 'tracker', 'profilematch', 'scam-shield', 'offer-shield', 'remote-kit', 'h1b-sprint', 'gov-jobs', 'voice-practice', 'employers', 'refund-policy', 'contact'];
const isPublic = (p: string) => (PUBLIC_PAGES as readonly string[]).includes(p);

/** Keep <title>, description, canonical and og:url in step with the visible page. */
function setMeta(key: string, path: string) {
  const [t, d] = PAGE_META[key] || PAGE_META.app;
  document.title = t;
  const set = (sel: string, attr: string, v: string) => document.querySelector(sel)?.setAttribute(attr, v);
  set('meta[name="description"]', 'content', d); set('meta[property="og:title"]', 'content', t); set('meta[property="og:description"]', 'content', d); set('meta[name="twitter:card"]', 'content', 'summary_large_image'); set('meta[name="twitter:title"]', 'content', t); set('meta[name="twitter:description"]', 'content', d);
  set('link[rel="canonical"]', 'href', SITE_URL + path); set('meta[property="og:url"]', 'content', SITE_URL + path);
}

/** Legacy '#/app/<page>' deep links (kept for backwards compatibility) + clean SPA path routes ('/scam-shield', '/app/overview'). */
const hashPage = (): PageId | null => { const m = location.hash.match(/^#\/app\/([a-z0-9-]+)/); if (!m) return null; return (PAGE_IDS.includes(m[1]) ? m[1] : 'notfound') as PageId; };
const pathPage = (): PageId | null => {
  const p = location.pathname.replace(/\/+$/, '') || '/';
  if (p === '/') return null;
  const appM = p.match(/^\/app\/([a-z0-9-]+)/);
  if (appM) {
    const id = appM[1] === 'dashboard' ? 'overview' : appM[1];
    return (PAGE_IDS.includes(id) ? id : 'notfound') as PageId;
  }
  const seg = p.slice(1);
  if (isPublic(seg)) return seg as PageId;
  return null;
};
const routePage = (): PageId | null => pathPage() || hashPage();
const isRouteInApp = (): boolean => location.pathname.startsWith('/app') || isPublic(location.pathname.replace(/^\/|\/$/g, '')) || location.hash.startsWith('#/app');

type TrackId = 'india-corp' | 'india-gov' | 'global-remote';
const TRACKS: { id: TrackId; label: string }[] = [
  { id: 'india-corp', label: 'India Corporate & Tech' },
  { id: 'india-gov', label: 'India Govt & PSU' },
  { id: 'global-remote', label: 'Global Remote' },
];

interface NavItem { id: PageId; label: string; icon: React.ElementType; public?: boolean }
const PILLARS: { group: string; items: { id: PageId; label: string; icon: React.ComponentType<{ size?: number; className?: string }>; public?: boolean; sub?: boolean }[] }[] = [
  {
    group: '1 · DIRECT JOBS',
    items: [
      { id: 'finder', label: 'Direct Jobs', icon: Briefcase },
      { id: 'gov-jobs', label: 'Gov Jobs (36 States)', icon: Landmark, public: true, sub: true },
    ],
  },
  {
    group: '2 · SCAM SHIELD',
    items: [
      { id: 'scam-shield', label: 'Scam Shield', icon: ShieldAlert, public: true },
    ],
  },
  {
    group: '3 · OFFER SHIELD',
    items: [
      { id: 'offer-shield', label: 'Offer Shield', icon: FileSearch, public: true },
    ],
  },
  {
    group: '4 · VERIFIED PROFILE',
    items: [
      { id: 'resume', label: 'My Resume', icon: FileText },
      { id: 'profilematch', label: 'Profile Match', icon: Fingerprint },
      { id: 'voice-practice', label: 'Voice Verification', icon: GraduationCap, public: true },
    ],
  },
];

const MORE_KITS: { id: PageId; label: string; icon: React.ComponentType<{ size?: number; className?: string }>; public?: boolean }[] = [
  { id: 'gov-jobs', label: 'Government Jobs (36 States/UTs)', icon: Landmark, public: true },
  { id: 'voice-practice', label: 'Voice Interview Practice', icon: GraduationCap, public: true },
  { id: 'remote-kit', label: 'Remote-Ready India Kit', icon: Globe2, public: true },
  { id: 'h1b-sprint', label: 'H-1B 60-Day Sprint', icon: CalendarDays, public: true },
  { id: 'overview', label: 'CEO Dashboard', icon: LayoutDashboard, public: true },
  { id: 'tracker', label: 'Application Tracker', icon: KanbanSquare },
  { id: 'tailor', label: 'Application Packs', icon: Wand2 },
  { id: 'prep', label: 'Interview Prep', icon: CalendarDays },
  { id: 'employers', label: 'For Employers', icon: Building2, public: true },
];

function PageSkeleton() {
  return (
    <div className="grid gap-4 py-4 animate-pulse" aria-label="Loading page" role="status">
      <div className="h-4 w-32 rounded bg-muted" />
      <div className="h-9 w-2/3 rounded-lg bg-muted" />
      <div className="h-4 w-1/2 rounded bg-muted" />
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="h-36 rounded-2xl border border-border bg-muted/60" />
        <div className="h-36 rounded-2xl border border-border bg-muted/60" />
      </div>
    </div>
  );
}

export default function App() {
  const [auth, setAuth] = useState<{ ready: boolean; user: AuthUser | null }>({ ready: true, user: getSession() });
  useEffect(() => watchAuth((u) => setAuth({ ready: true, user: u })), []);
  const uid = auth.user?.uid || 'guest';
  setKeyNamespace(uid);
  if (!auth.ready) return <div className="min-h-screen bg-background" />;
  return <Workspace key={uid} uid={uid} user={auth.user} />;
}

function Workspace({ uid, user }: { uid: string; user: AuthUser | null }) {
  const [profile, setProfile] = useLocalState<Profile>(scoped(PROFILE_KEY, uid), emptyProfile);
  const [jobs, setJobs] = useLocalState<Job[]>(scoped(JOBS_KEY, uid), []);
  useEffect(() => { const run = () => setJobs((js) => purgeSnapshots(js)); run(); window.addEventListener(CONSENT_KEY, run); document.addEventListener('visibilitychange', run); const t = setInterval(run, 3600_000); return () => { window.removeEventListener(CONSENT_KEY, run); document.removeEventListener('visibilitychange', run); clearInterval(t); }; }, []);
  useEffect(() => { if (Array.isArray(jobs) && jobs.some(needsMigration)) setJobs((js) => js.map(normaliseJob)); }, [jobs]);
  const [page, setPage] = useState<PageId>(() => routePage() || ((profile.resumeText || '').trim().length < 50 ? 'setup' : 'overview'));
  const [selectedJobId, setSelectedJobId] = useLocalState<string>(scoped('jaos_current_job', uid), (location.hash.match(/^#\/app\/job\/(.+)$/) || [])[1] ? decodeURIComponent(location.hash.match(/^#\/app\/job\/(.+)$/)![1]) : '');
  const [menu, setMenu] = useState(false);
  const [moreKitsOpen, setMoreKitsOpen] = useState(false);
  const mobileMenuBtnRef = React.useRef<HTMLButtonElement>(null);
  const closeDrawer = (returnFocus = false) => {
    setMenu(false);
    if (returnFocus) requestAnimationFrame(() => mobileMenuBtnRef.current?.focus());
  };
  useEffect(() => {
    if (!menu) { document.body.classList.remove('body-scroll-lock'); return; }
    document.body.classList.add('body-scroll-lock');
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeDrawer(true); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.classList.remove('body-scroll-lock'); window.removeEventListener('keydown', onKey); };
  }, [menu]);
  const [careerTrack, setCareerTrack] = useLocalState<TrackId>('jaos_career_track', 'india-corp');
  const [showH1b, setShowH1b] = useState<boolean>(() => { try { return localStorage.getItem('jaos_show_h1b') === '1'; } catch { return false; } });
  useEffect(() => {
    const sync = () => { try { setShowH1b(localStorage.getItem('jaos_show_h1b') === '1'); } catch { /* ignore */ } };
    window.addEventListener('jaos-pref-change', sync);
    return () => window.removeEventListener('jaos-pref-change', sync);
  }, []);
  useEffect(() => { const jm = location.hash.match(/^#\/app\/job\/(.+)$/); if (jm) setSelectedJobId(decodeURIComponent(jm[1])); }, []);
  const [inApp, setInApp] = useState<boolean>(() => isRouteInApp());
  const [gate, setGate] = useState<boolean | null>(null);
  useEffect(() => { loadClientId().then((id) => setGate(isClientId(id))); }, []);
  useEffect(() => { pingVisit(user); }, [user]);
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => { if (!user) return; getIdToken().then((t) => t && fetch('/api/admin/whoami', { headers: { Authorization: `Bearer ${t}` } }).then((r) => setIsAdmin(r.ok))).catch(() => {}); }, [user?.uid]);
  useEffect(() => {
    const f = () => {
      setInApp(isRouteInApp());
      const jm = location.hash.match(/^#\/app\/job\/(.+)$/) || location.pathname.match(/^\/app\/job\/(.+)$/);
      if (jm) setSelectedJobId(decodeURIComponent(jm[1]));
      const rp = routePage();
      if (rp) { setPage(rp); window.scrollTo(0, 0); }
    };
    window.addEventListener('hashchange', f); window.addEventListener('popstate', f);
    return () => { window.removeEventListener('hashchange', f); window.removeEventListener('popstate', f); };
  }, []);

  const withTransition = (fn: () => void) => {
    const doc = document as Document & { startViewTransition?: (cb: () => void) => void };
    if (typeof doc.startViewTransition === 'function' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      try { doc.startViewTransition(fn); return; } catch { /* fallback */ }
    }
    fn();
  };
  const enter = () => {
    track('start_setup');
    const target: PageId = (profile.resumeText || '').trim().length < 50 ? 'setup' : 'overview';
    withTransition(() => {
      setPage(target);
      setInApp(true);
      try { history.pushState(null, '', `/app/${target}`); } catch { location.hash = `#/app/${target}`; }
      window.scrollTo(0, 0);
    });
  };
  const leave = () => {
    withTransition(() => {
      try { history.pushState(null, '', '/'); } catch { location.hash = ''; }
      setInApp(false);
      window.scrollTo(0, 0);
    });
  };
  const [dark, setDark] = useState(() => {
    const s = localStorage.getItem('jaos_theme');
    return s ? s === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('jaos_theme', dark ? 'dark' : 'light');
  }, [dark]);

  const toggleTheme = () => setDark((d) => !d);
  const go = (p: PageId, jobId?: string) => {
    withTransition(() => {
      if (jobId) setSelectedJobId(jobId);
      setPage(p);
      setInApp(true);
      try {
        const q = p === 'notfound' ? 'overview' : p;
        const cleanPath = isPublic(q)
          ? `/${q}`
          : `/app/${q}${q === 'job' && (jobId || selectedJobId) ? `/${encodeURIComponent(jobId || selectedJobId)}` : ''}`;
        (p === 'job' ? history.pushState.bind(history) : history.replaceState.bind(history))(null, '', cleanPath);
      } catch { /* ignore */ }
      setMenu(false);
      window.scrollTo(0, 0);
    });
  };
  useEffect(() => { if (!inApp) setMeta('landing', '/'); else if (isPublic(page)) setMeta(page, `/${page}`); else setMeta('app', `/app/${page}`); }, [inApp, page]);
  const hasResume = profile.resumeText.trim().length >= 50;
  useEffect(() => { if (hasResume) track('resume_added'); }, [hasResume]);
  useEffect(() => { if (hasResume && (profile.targetRoles || profile.setupDone)) { const c = candidateOf(profile); funnel('profile_done', `role=${(profile.targetRoles || profile.headline || '').split(/[,;\n]/)[0].trim().slice(0, 60)};country=${c.residence};modes=${c.modes.join('+')}`); } }, [hasResume, profile.targetRoles, profile.setupDone]);
  useEffect(() => { if (jobs.some((j) => j.coverLetter || j.tailoredResume || j.outreach)) funnel('docs_generated'); }, [jobs]);
  useEffect(() => { const k = () => { if (getUserApiKey()) track('key_added'); }; k(); window.addEventListener(KEY_EVENT, k); return () => window.removeEventListener(KEY_EVENT, k); }, []);
  useEffect(() => { if (jobs.some((j) => j.found)) track('first_job_found'); }, [jobs]);

  const Page = { finder: Finder, setup: Setup, overview: Overview, jobs: Jobs, interviews: Interviews, resume: ResumePage, tailor: Tailor, outreach: Outreach, salary: Salary, insights: Insights, prep: PrepPage, tracker: Tracker, profilematch: ProfileMatch, 'scam-shield': ScamShield, 'offer-shield': OfferShield, 'remote-kit': RemoteKit, 'h1b-sprint': H1bSprint, 'gov-jobs': GovJobs, 'voice-practice': VoicePractice, employers: Employers, 'refund-policy': RefundPolicy, contact: Contact, privacy: Privacy, settings: SettingsPage, about: About, terms: Terms, security: Security, accessibility: Accessibility, feedback: Feedback, job: JobPage, notfound: () => <NotFound home={() => go('overview')} /> }[page];

  const onTrackChange = (t: TrackId) => {
    setCareerTrack(t);
    if (t === 'india-gov') go('gov-jobs');
    else if (t === 'global-remote') go('remote-kit');
    else if (user) go('finder');
  };

  const sidebar = (
    <nav aria-label="Main" className="sidebar-scroll flex h-full flex-col gap-5 overflow-y-auto p-4">
      <div className="px-2 pt-1">
        <button onClick={leave} className="display text-3xl leading-none cursor-pointer" aria-label="Job Acquisition OS, back to home">Job Acquisition OS</button>
        <div className="label mt-1 text-muted-foreground">{profile.name || (user ? 'Your workspace' : '100% Free for Job Seekers')}</div>
      </div>

      {/* Track Switcher */}
      <div className="px-1" data-testid="track-switcher">
        <label htmlFor="sidebar-track" className="label mb-1 block px-1 text-muted-foreground">Career Track</label>
        <select
          id="sidebar-track"
          value={careerTrack}
          onChange={(e) => onTrackChange(e.target.value as TrackId)}
          className="w-full rounded-xl border border-border bg-card-solid px-2.5 py-2 text-xs font-medium text-foreground focus:border-primary"
        >
          {TRACKS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
      </div>

      {/* 4 Clean Pillars */}
      {PILLARS.map((g) => (
        <div key={g.group}>
          <div className="label mb-1 px-2 text-muted-foreground">{g.group}</div>
          {g.items.map((it) => {
            const locked = !user && !it.public;
            return (
              <button
                key={it.id}
                onClick={() => go(it.id)}
                title={locked ? 'Free account required to save & sync' : undefined}
                aria-current={page === it.id ? 'page' : undefined}
                data-testid={`nav-${it.id}`}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors cursor-pointer',
                  page === it.id ? 'bg-accent font-medium text-primary' : 'text-foreground/85 hover:bg-muted'
                )}
              >
                <span className="flex min-w-0 items-center gap-2.5 truncate">
                  <it.icon size={16} className="shrink-0" />
                  <span className="truncate">{it.label}</span>
                </span>
                {locked && (
                  <span title="Free account required to save & sync" aria-label="Free account required to save and sync" data-testid={`lock-${it.id}`} className="shrink-0 text-muted-foreground">
                    <Lock size={13} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      ))}

      {showH1b && (
        <div>
          <div className="label mb-1 px-2 text-muted-foreground">OPTIONAL</div>
          <button
            onClick={() => go('h1b-sprint')}
            aria-current={page === 'h1b-sprint' ? 'page' : undefined}
            className={cn('flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors cursor-pointer',
              page === 'h1b-sprint' ? 'bg-accent font-medium text-primary' : 'text-foreground/85 hover:bg-muted')}
          >
            <CalendarDays size={16} /> H-1B 60-day sprint
          </button>
        </div>
      )}

      {/* Collapsible More Tools & Kits drawer */}
      <div className="border-t border-border pt-2">
        <button
          type="button"
          onClick={() => setMoreKitsOpen((o) => !o)}
          aria-expanded={moreKitsOpen}
          data-testid="sidebar-more-tools-btn"
          className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
        >
          <span>More tools &amp; kits</span>
          <ChevronDown size={14} className={moreKitsOpen ? 'rotate-180 transition-transform' : 'transition-transform'} />
        </button>
        {moreKitsOpen && (
          <div className="mt-1 grid gap-0.5 pl-1" data-testid="sidebar-more-tools-list">
            {MORE_KITS.map((it) => {
              const locked = !user && !it.public;
              return (
                <button
                  key={it.id}
                  onClick={() => go(it.id)}
                  aria-current={page === it.id ? 'page' : undefined}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer',
                    page === it.id ? 'bg-accent font-medium text-primary' : 'text-foreground/80 hover:bg-muted'
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2 truncate"><it.icon size={14} className="shrink-0" /><span className="truncate">{it.label}</span></span>
                  {locked && <Lock size={12} className="shrink-0 text-muted-foreground" />}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Secondary / Utility links */}
      <div className="border-t border-border pt-3">
        <button onClick={() => go('employers')} aria-current={page === 'employers' ? 'page' : undefined} className={cn('flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer', page === 'employers' ? 'bg-accent font-medium text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}><Building2 size={14} /> For Employers</button>
        <button onClick={() => go('settings')} aria-current={page === 'settings' ? 'page' : undefined} className={cn('flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer', page === 'settings' ? 'bg-accent font-medium text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}><Cog size={14} /> Settings</button>
        <button onClick={() => go('privacy')} aria-current={page === 'privacy' ? 'page' : undefined} className={cn('flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer', page === 'privacy' ? 'bg-accent font-medium text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}><ShieldCheck size={14} /> Privacy &amp; security</button>
        <button onClick={() => go('feedback')} aria-current={page === 'feedback' ? 'page' : undefined} className={cn('flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer', page === 'feedback' ? 'bg-accent font-medium text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}><MessageSquare size={14} /> Share feedback</button>
        <button onClick={() => go('about')} aria-current={page === 'about' ? 'page' : undefined} className={cn('flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer', page === 'about' ? 'bg-accent font-medium text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}><Info size={14} /> About</button>
      </div>

      <button onClick={() => go(user ? 'settings' : 'overview')} className="mt-auto flex items-center gap-3 rounded-2xl border border-border px-3 py-2 text-left text-sm cursor-pointer hover:bg-muted">
        <span className="grid h-7 w-7 place-items-center rounded-full bg-accent text-xs font-medium text-primary">{(user?.name || 'G')[0]}</span>
        <span className="min-w-0">
          <span className="block truncate">{user?.name || 'Guest (Public tools)'}</span>
          <span className="label block text-muted-foreground">{user ? 'Google account' : 'Sign in free to save'}</span>
        </span>
      </button>
      <button onClick={() => setDark(!dark)} className="flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm text-foreground/80 hover:bg-muted cursor-pointer">
        {dark ? <Sun size={17} /> : <Moon size={17} />} {dark ? 'Light theme' : 'Dark theme'}
      </button>
      {isAdmin && <a href="/admin" data-testid="admin-link" className="flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium text-primary hover:bg-muted"><ShieldCheck size={17} /> Admin</a>}
      <Suspense fallback={null}><DeleteDataButton variant="link" /></Suspense>
      <div className="px-2.5 text-xs text-muted-foreground"><button onClick={() => go('about')} className="cursor-pointer hover:text-primary">{CREDIT}</button> · <button onClick={() => go('terms')} className="cursor-pointer hover:text-primary">Terms</button><div className="mt-0.5">{COPYRIGHT}</div></div>
    </nav>
  );

  if (!inApp) return <ErrorBoundary><Suspense fallback={<div role="status" aria-live="polite" aria-label="Loading Job Acquisition OS" className="grid min-h-[100svh] place-items-center bg-[#0d0b0a] text-sm text-[#b3a798]">Loading Job Acquisition OS…</div>}><Landing dark={dark} toggleTheme={toggleTheme} enter={enter} /></Suspense></ErrorBoundary>;

  // Account-gated pages require Google sign-in + compliance gate; public tools & info pages stay open with 4-pillar sidebar + lock icons.
  if (!user && !isPublic(page)) {
    if (gate === null) return <div className="min-h-screen bg-background" />;
    return <Suspense fallback={null}>{gate ? <SignInGate openPrivacy={() => go('privacy')} openTerms={() => go('terms')} back={leave} /> : <SignInUnavailable back={leave} />}</Suspense>;
  }

  return (
    <Ctx.Provider value={{ profile, setProfile, jobs, setJobs, page, go, selectedJobId, hasResume, user }}>
      <a href="#main-content" className="skip-link">Skip to main content</a>
      <div className="app-bg" aria-hidden="true" />
      {user && <Suspense fallback={null}><ReauthPrompt /></Suspense>}
      <div className="min-h-screen lg:grid lg:grid-cols-[276px_1fr]">
        <aside className="sticky top-0 hidden h-screen p-4 lg:block"><div className="glass h-full overflow-hidden rounded-[28px]">{sidebar}</div></aside>

        <header className="glass sticky top-3 z-30 mx-3 mt-3 flex items-center justify-between rounded-full py-2 pl-5 pr-2 lg:hidden">
          <button onClick={leave} className="display text-2xl cursor-pointer">Job Acquisition OS</button>
          <span className="flex items-center">
            <Suspense fallback={null}><DeleteDataButton variant="icon" /></Suspense>
            <button ref={mobileMenuBtnRef} onClick={() => setMenu(true)} aria-label="Open menu" aria-expanded={menu} className="grid h-11 w-11 place-items-center rounded-lg hover:bg-muted cursor-pointer"><Menu size={20} /></button>
          </span>
        </header>
        {menu && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div className="absolute inset-0 bg-black/50" onClick={() => closeDrawer(true)} />
            <div role="dialog" aria-modal="true" aria-label="Menu" className="panel-in absolute inset-y-0 left-0 w-72 bg-card-solid shadow-[0_16px_44px_-12px_rgba(28,22,18,0.4)]">
              <button onClick={() => closeDrawer(true)} aria-label="Close menu" className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-lg hover:bg-muted cursor-pointer"><X size={18} /></button>
              {sidebar}
            </div>
          </div>
        )}

        <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-5xl px-4 pb-24 pt-8 sm:px-8 lg:py-10 focus:outline-none">
          <div className="mb-4 hidden items-center justify-end gap-2 lg:flex">
            <button type="button" onClick={() => go('employers')} data-testid="workspace-top-employers-btn" className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-card-solid px-4 text-xs font-medium text-foreground hover:bg-muted cursor-pointer">
              <Building2 size={14} className="text-primary" /> For Employers
            </button>
          </div>
          {!isPublic(page) && page !== 'notfound' && <Suspense fallback={null}><FlowStepper /></Suspense>}
          <div key={page} className="route-enter stagger min-h-[110svh]">
            <ErrorBoundary key={page}>
              <Suspense fallback={<PageSkeleton />}>
                {import.meta.env.DEV && location.hash === '#/app/notfound?crash' ? <Crash /> : <Page />}
              </Suspense>
            </ErrorBoundary>
          </div>
          <footer className="mt-12 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border pt-4 text-xs text-muted-foreground" data-testid="app-credit">
            <a href="/about" onClick={(e) => { e.preventDefault(); go('about'); }} className="inline-flex min-h-11 items-center font-medium text-foreground hover:text-primary">{CREDIT}</a>
            <span>{COPYRIGHT}</span>
            <a href="/employers" onClick={(e) => { e.preventDefault(); go('employers'); }} className="inline-flex min-h-11 min-w-11 items-center justify-center px-1 hover:text-primary">For Employers</a>
            <a href="/terms" onClick={(e) => { e.preventDefault(); go('terms'); }} className="inline-flex min-h-11 min-w-11 items-center justify-center px-1 hover:text-primary">Terms</a>
            <a href="/privacy" onClick={(e) => { e.preventDefault(); go('privacy'); }} className="inline-flex min-h-11 min-w-11 items-center justify-center px-1 hover:text-primary">Privacy</a>
            <a href="/feedback" onClick={(e) => { e.preventDefault(); go('feedback'); }} className="inline-flex min-h-11 min-w-11 items-center justify-center px-1 hover:text-primary">Feedback</a>
            <a href="/accessibility" onClick={(e) => { e.preventDefault(); go('accessibility'); }} className="inline-flex min-h-11 min-w-11 items-center justify-center px-1 hover:text-primary">Accessibility</a>
            <a href="/security" onClick={(e) => { e.preventDefault(); go('security'); }} className="inline-flex min-h-11 min-w-11 items-center justify-center px-1 hover:text-primary">Security</a>
            <a href="/refund-policy" onClick={(e) => { e.preventDefault(); go('refund-policy'); }} className="inline-flex min-h-11 min-w-11 items-center justify-center px-1 hover:text-primary">Refund Policy</a>
            <a href="/contact" onClick={(e) => { e.preventDefault(); go('contact'); }} className="inline-flex min-h-11 min-w-11 items-center justify-center px-1 hover:text-primary">Contact</a>
            
          </footer>
        </main>
      </div>
    </Ctx.Provider>
  );
}
