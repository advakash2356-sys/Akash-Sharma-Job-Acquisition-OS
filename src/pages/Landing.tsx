import EarlyAccessNote from '../components/EarlyAccessNote';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, ChevronDown, FileSearch, FileText, Gauge, Landmark, Lock, Mail, Menu, Route, ScanSearch, ShieldAlert, Sun, Moon, TrendingUp, Download, X } from 'lucide-react';

import { COPYRIGHT, CREDIT, PROOF, SITE_URL } from '../lib/brand';
import { track } from '../lib/analytics';
import { startLandingMotion } from '../lib/landingMotion';

/** Share link for a friend: native share sheet where available, otherwise copy. ?ref=share lets the owner see shares in referrers. */
function ShareButton({ className }: { className: string }) {
  const [copied, setCopied] = useState(false);
  const url = `${SITE_URL}/?ref=share`;
  const showToast = () => { setCopied(true); window.setTimeout(() => setCopied(false), 3000); };
  const copyFallback = () => {
    const ta = document.createElement('textarea');
    ta.value = url;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch { /* ignore */ }
    document.body.removeChild(ta);
    showToast();
  };
  const share = async () => {
    track('share');
    const data = { title: 'Job Acquisition OS — 100% Free for Job Seekers', text: 'Audit sketchy offer letters & service bonds, verify suspicious HR messages, find direct-company roles, and tailor your resume free.', url };
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try { await navigator.share(data); return; } catch (err: any) { if (err?.name === 'AbortError') return; }
    }
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(url); showToast(); return; }
    } catch { /* fall through to textarea copy */ }
    copyFallback();
  };
  return (
    <>
      <button type="button" onClick={share} data-testid="share-friend-btn" className={className}>{copied ? 'Link copied' : 'Share with a friend'}</button>
      {copied && (
        <div role="status" aria-live="polite" data-testid="share-toast" className="fixed bottom-5 right-5 z-[60] rounded-full border border-border bg-card-solid px-4 py-2.5 text-sm font-medium text-foreground shadow-2xl">
          Link copied
        </div>
      )}
    </>
  );
}

const STEPS = [
  ['01', 'Bring your resume', 'Upload a PDF, DOCX or TXT, or fill a short Hindi/English form if you have none. Saved in your browser.'],
  ['02', 'Find real jobs', 'Real postings from direct ATS feeds and public boards with the original link, filtered by where you can work, plus government notices with an official link and a future last date. Verify before you apply.'],
  ['03', 'Score the role', 'A fit score with strengths, gaps and missing keywords (AI with your free Gemini key, otherwise a labelled keyword match).'],
  ['04', 'Tailor and reach out', 'Resume, cover letter and outreach drafts from your resume only, with a fact check. You read and send them yourself.'],
  ['05', 'Face the screen', 'A simulated recruiter read, prep for each round (recruiter, hiring manager, technical, final, salary) and a mock interview with feedback.'],
  ['06', 'Land the offer', 'Track each stage to the offer, with next actions, reminders for your calendar, pay you log on each job, and your weekly pace.'],
];

const INSTANT_TOOLS = [
  { href: '/scam-shield', label: 'Check a Scam HR Message', sub: 'Verify UPI fees, look-alike HR emails & WhatsApp traps — zero login', icon: ShieldAlert, testid: 'strip-scam-shield' },
  { href: '/offer-shield', label: 'Audit an Offer Letter & Bond', sub: 'Flag service bonds, clawbacks & estimate real monthly in-hand pay', icon: FileSearch, testid: 'strip-offer-shield' },
  { href: '/gov-jobs', label: 'Browse Live Gov Jobs', sub: 'All 36 Indian States & UTs, official notice badges & eligibility match', icon: Landmark, testid: 'strip-gov-jobs' },
];

export default function Landing({ dark, toggleTheme, enter }: { dark: boolean; toggleTheme: () => void; enter: () => void }) {
  const [wide] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 768px) and (prefers-reduced-motion: no-preference)').matches);
  const root = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const moreBtnRef = useRef<HTMLButtonElement>(null);
  const moreWrapRef = useRef<HTMLDivElement>(null);
  const closeMenu = (returnFocus = false) => {
    setMenuOpen(false);
    if (returnFocus) requestAnimationFrame(() => menuBtnRef.current?.focus());
  };
  useEffect(() => {
    if (!menuOpen) { document.body.classList.remove('body-scroll-lock'); return; }
    document.body.classList.add('body-scroll-lock');
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeMenu(true); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.classList.remove('body-scroll-lock'); window.removeEventListener('keydown', onKey); };
  }, [menuOpen]);
  useEffect(() => { track('landing_view'); }, []);
  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMoreOpen(false); requestAnimationFrame(() => moreBtnRef.current?.focus()); } };
    const onClick = (e: MouseEvent) => { if (moreWrapRef.current && !moreWrapRef.current.contains(e.target as Node)) setMoreOpen(false); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClick);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('mousedown', onClick); };
  }, [moreOpen]);

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener('scroll', onScroll, { passive: true });
    if (reduce || !root.current) return () => window.removeEventListener('scroll', onScroll);
    let stop = () => {}; let dead = false;
    const ric: (cb: () => void) => number = (window as any).requestIdleCallback ? (cb) => (window as any).requestIdleCallback(cb, { timeout: 1200 }) : (cb) => window.setTimeout(cb, 200);
    const h = ric(() => { if (!dead && root.current) stop = startLandingMotion(root.current, STEPS.length); });
    return () => { dead = true; (window as any).cancelIdleCallback?.(h); stop(); window.removeEventListener('scroll', onScroll); };
  }, []);

  const moreKits = [
    { href: '/gov-jobs', label: 'Government Jobs (36 States/UTs)' },
    { href: '/voice-practice', label: 'Voice Interview Practice' },
    { href: '/remote-kit', label: 'Remote-Ready India Kit (LUT/44ADA)' },
    { href: '/h1b-sprint', label: 'H-1B 60-Day Sprint' },
    { href: '/app', label: 'Application Tracker & CEO Dashboard' },
    { href: '/employers', label: 'For Employers' },
  ];

  const nav = (
    <header className="fixed inset-x-0 top-4 z-50 flex flex-col items-center px-4">
      <nav className={`nav-pill-glass relative z-50 flex w-full max-w-5xl items-center justify-between gap-2 rounded-full px-3 py-2 pl-5 transition-shadow ${scrolled ? 'shadow-[0_10px_40px_-10px_rgba(28,22,18,0.38)]' : 'shadow-[0_4px_20px_-8px_rgba(28,22,18,0.22)]'}`} aria-label="Primary">
        <span className="display text-xl whitespace-nowrap">Job Acquisition OS</span>
        <div className="hidden items-center gap-3 text-sm lg:flex" data-testid="primary-4-pillars">
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <a href="/app" onClick={(e) => { e.preventDefault(); enter(); }} className="inline-flex min-h-11 items-center whitespace-nowrap px-1.5 font-medium hover:text-primary">Direct Jobs</a>
            <a href="/gov-jobs" className="inline-flex min-h-9 items-center whitespace-nowrap rounded-full border border-border/80 px-2 text-xs text-muted-foreground hover:text-primary">Gov</a>
          </span>
          <a href="/scam-shield" className="inline-flex min-h-11 items-center whitespace-nowrap px-1.5 hover:text-primary">Scam Shield</a>
          <a href="/offer-shield" className="inline-flex min-h-11 items-center whitespace-nowrap px-1.5 hover:text-primary">Offer Shield</a>
          <a href="/voice-practice" className="inline-flex min-h-11 items-center whitespace-nowrap px-1.5 hover:text-primary">Verified Profile</a>
          <div ref={moreWrapRef} className="relative">
            <button
              ref={moreBtnRef}
              type="button"
              onClick={() => setMoreOpen((o) => !o)}
              aria-expanded={moreOpen}
              aria-haspopup="menu"
              data-testid="more-tools-btn"
              className="inline-flex min-h-11 items-center gap-1 whitespace-nowrap px-1.5 text-muted-foreground hover:text-primary cursor-pointer"
            >
              More tools &amp; kits <ChevronDown size={14} className={moreOpen ? 'rotate-180 transition-transform' : 'transition-transform'} />
            </button>
            {moreOpen && (
              <div role="menu" data-testid="more-tools-menu" className="absolute right-0 mt-2 w-64 rounded-2xl border border-border bg-card-solid p-2 shadow-[0_20px_50px_-12px_rgba(28,22,18,0.45)]">
                {moreKits.map((k) => (
                  <a key={k.href} role="menuitem" href={k.href} onClick={() => setMoreOpen(false)} className="flex min-h-10 items-center rounded-xl px-3 text-sm text-foreground hover:bg-muted">
                    {k.label}
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={toggleTheme} aria-label="Toggle theme" className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-muted cursor-pointer">{dark ? <Sun size={16} /> : <Moon size={16} />}</button>
          <a href="/employers" data-testid="top-right-employers-btn" className="hidden min-h-11 shrink-0 whitespace-nowrap rounded-full border border-border px-3.5 py-2 text-sm font-medium text-foreground hover:bg-muted lg:inline-flex lg:items-center">For Employers</a>
          <button type="button" onClick={enter} className="hidden min-h-11 shrink-0 whitespace-nowrap rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 cursor-pointer sm:inline-flex sm:items-center">Open workspace</button>
          <button ref={menuBtnRef} type="button" onClick={() => setMenuOpen((o) => !o)} aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={menuOpen} data-testid="landing-menu-btn" className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-muted cursor-pointer lg:hidden">{menuOpen ? <X size={18} /> : <Menu size={18} />}</button>
        </div>
      </nav>
      {menuOpen && (
        <>
          <div data-testid="landing-mobile-scrim" onClick={() => closeMenu(true)} aria-hidden="true" className="fixed inset-0 z-40 bg-[#0d0b0a]/85 backdrop-blur-md lg:hidden" />
          <div data-testid="landing-mobile-drawer" className="drawer-in relative z-50 mt-2 grid w-full max-w-3xl gap-1 rounded-3xl border border-border bg-card-solid p-3 shadow-[0_20px_50px_-12px_rgba(28,22,18,0.55)] lg:hidden" role="navigation" aria-label="Mobile navigation">
            <div className="px-3 pt-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Core Pillars</div>
            <a href="/app" onClick={(e) => { e.preventDefault(); closeMenu(false); enter(); }} className="flex min-h-11 items-center rounded-2xl px-4 text-sm font-medium text-foreground hover:bg-muted">Direct Jobs</a>
            <a href="/scam-shield" onClick={() => closeMenu(false)} className="flex min-h-11 items-center rounded-2xl px-4 text-sm font-medium text-foreground hover:bg-muted">Scam Shield</a>
            <a href="/offer-shield" onClick={() => closeMenu(false)} className="flex min-h-11 items-center rounded-2xl px-4 text-sm font-medium text-foreground hover:bg-muted">Offer Shield</a>
            <a href="/voice-practice" onClick={() => closeMenu(false)} className="flex min-h-11 items-center rounded-2xl px-4 text-sm font-medium text-foreground hover:bg-muted">Verified Profile</a>
            <div className="mt-1 border-t border-border px-3 pt-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">More tools &amp; kits</div>
            {moreKits.map((k) => (
              <a key={k.href} href={k.href} onClick={() => closeMenu(false)} className="flex min-h-11 items-center rounded-2xl px-4 text-sm text-foreground/90 hover:bg-muted">{k.label}</a>
            ))}
            <button type="button" onClick={() => { closeMenu(false); enter(); }} className="mt-1 flex min-h-12 items-center justify-center whitespace-nowrap rounded-full bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90 cursor-pointer">Open workspace</button>
          </div>
        </>
      )}
    </header>
  );

  return (
    <div ref={root} className="relative bg-background text-foreground">
      {nav}

      {/* HERO */}
      <section className="hero relative min-h-[92svh] overflow-hidden bg-[#0d0b0a] text-[#f4ede2] grain">
        <div className="hero-media absolute inset-0 will-change-transform">
          <img src="/hero-poster.webp" srcSet="/hero-poster-768.webp 768w, /hero-poster.webp 1280w" sizes="100vw" fetchPriority="high" decoding="async" width={1280} height={720} alt="Silhouette of a job seeker walking toward a sunrise over dark hills" className="absolute inset-0 h-full w-full object-cover" />
          {wide && <video className="absolute inset-0 hidden h-full w-full object-cover motion-safe:block" src="/hero-loop.mp4" poster="/hero-poster.webp" autoPlay muted loop playsInline preload="metadata" aria-hidden="true" />}
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-[#0d0b0a] via-[#0d0b0a]/80 to-[#0d0b0a]/65" />
        <div className="hero-copy relative z-30 flex min-h-[92svh] flex-col justify-end px-5 pb-32 pt-[110px] sm:px-10 sm:pb-16">
          <p className="hero-fade label mb-4 text-[#ffb089]" data-testid="hero-eyebrow">100% FREE FOR JOB SEEKERS · PRIVACY-FIRST</p>
          <h1 className="display max-w-[18ch] text-[clamp(2.5rem,min(8.5vw,7.5svh),7rem)] [text-shadow:0_2px_24px_rgba(28,22,18,0.65)] leading-[0.95]">
            <span className="block overflow-hidden"><span className="hero-line block">No Bots. No Scams.</span></span>{' '}
            <span className="block overflow-hidden"><span className="hero-line block italic text-[#ffb089]">Just Direct Hires.</span></span>
          </h1>
          <p className="hero-fade mt-5 max-w-2xl text-base text-white/85 sm:text-lg" data-testid="hero-subheadline">Audit sketchy offer letters &amp; service bonds, verify suspicious HR domains live, bypass Easy Apply black holes, and tailor your resume in 2 minutes.</p>
          <div className="hero-fade mt-7 flex flex-wrap items-center gap-3">
            <button onClick={enter} className="group inline-flex min-h-11 items-center gap-2 rounded-full bg-[#ff6a2b] px-6 py-3 font-medium text-[#1a0c05] transition-all duration-200 hover:-translate-y-0.5 hover:opacity-95 cursor-pointer">Start Free <ArrowUpRight size={18} className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" /></button>
            <a href="/scam-shield" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 py-3 text-sm font-medium text-white hover:bg-white/15">Try Scam Shield (No Login)</a>
            <a href="#path" className="px-3 py-3 text-sm text-white/85 underline-offset-4 hover:underline">See how it works</a>
          </div>
          {PROOF && <p className="hero-fade label mt-4 text-white/75" data-testid="social-proof">{PROOF.users.toLocaleString()} job seekers have started a search (as of {PROOF.asOf})</p>}
        </div>
      </section>

      {/* INSTANT TOOL-FIRST STRIP (ZERO LOGIN) */}
      <section aria-label="Instant free tools" className="border-b border-border bg-card-solid/70 px-5 py-6 sm:px-10" data-testid="tool-first-strip">
        <div className="mx-auto max-w-6xl">
          <p className="label mb-3 text-primary">Start instantly · Zero login · Runs in your browser</p>
          <div className="grid gap-3 md:grid-cols-3">
            {INSTANT_TOOLS.map((t) => (
              <a
                key={t.href}
                href={t.href}
                data-testid={t.testid}
                className="group flex items-start gap-3 rounded-2xl border border-border bg-card p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/60 hover:bg-accent/30 hover:shadow-[0_12px_30px_-14px_rgba(28,22,18,0.22)]"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-primary"><t.icon size={20} /></span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1 font-medium text-foreground group-hover:text-primary">{t.label} <ArrowUpRight size={15} className="shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" /></span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">{t.sub}</span>
                </span>
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* MARQUEE */}
      <section aria-hidden="true" className="relative z-10 overflow-hidden border-b border-border py-5">
        <div className="marquee-track flex w-max gap-10 whitespace-nowrap">
          {Array.from({ length: 2 }).flatMap((_, k) => ['Verify', 'Audit', 'Find', 'Score', 'Tailor', 'Interview', 'Offer'].map((w) => (
            <span key={w + k} className="display flex items-center gap-10 text-5xl sm:text-7xl">{w}<span className="text-primary">✦</span></span>
          )))}
        </div>
      </section>

      {/* PINNED PATH */}
      <div id="path" className="path-pin relative z-20 scroll-mt-24">
      <section className="path-scene relative min-h-[100svh] py-20 bg-[#0d0b0a] text-[#f4ede2] grain md:h-[100svh] md:overflow-hidden md:py-0">
        <img src="/ridges-path.webp" srcSet="/ridges-path-768.webp 768w, /ridges-path.webp 1280w" sizes="100vw" loading="lazy" decoding="async" width={1280} height={720} alt="Winding path across mountain ridges representing the six stages from job search to signed offer" className="path-bg absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0d0b0a]/95 via-[#0d0b0a]/80 to-[#0d0b0a]/55" />
        <div className="relative z-10 mx-auto flex h-full max-w-6xl items-center px-5 sm:px-10">
          <div className="grid w-full gap-8 md:grid-cols-[1fr_1.2fr]">
            <div className="self-center">
              <p className="label mb-4 text-[#ffb089]">The path to the offer</p>
              <h2 className="display text-[clamp(2.6rem,6vw,5.5rem)] leading-[0.95]">Every step,<br />one horizon.</h2>
            </div>
            <div className="relative">
              <span aria-hidden className="absolute bottom-2 left-[7px] top-2 w-px bg-white/25" />
              <span aria-hidden className="path-line absolute bottom-2 left-[7px] top-2 w-px origin-top bg-[#ff6a2b]" />
            <ol className="relative grid gap-5 pl-8">
              {STEPS.map(([n, t, d], i) => (
                <li key={n} className={`path-step-${i} relative`}>
                  <span className="absolute -left-8 top-2 h-3.5 w-3.5 rounded-full border-2 border-[#ff6a2b] bg-[#0d0b0a]" />
                  <div className="label text-[#ffb089]">{n}</div>
                  <div className="display text-3xl text-[#f4ede2] sm:text-4xl">{t}</div>
                  <p className="max-w-md text-sm text-white/85">{d}</p>
                </li>
              ))}
            </ol>
            </div>
          </div>
        </div>
      </section>
      </div>

      {/* BENTO */}
      <section id="tools" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-24 sm:px-10">
        <p className="label reveal mb-3 text-primary">The toolkit</p>
        <h2 className="display reveal mb-10 max-w-3xl text-[clamp(2.4rem,6vw,5rem)] leading-[0.95]">Everything between "applied" and "accepted".</h2>
        <div className="grid auto-rows-[220px] gap-4 md:grid-cols-6">
          <div className="reveal media-reveal group glass relative overflow-hidden rounded-3xl p-6 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_16px_38px_-14px_rgba(28,22,18,0.26)] md:col-span-3 md:row-span-2">
            <img src="/desk-offer.webp" loading="lazy" decoding="async" alt="A wooden desk with a printed job offer letter and pen ready for review" className="absolute inset-0 h-full w-full object-cover opacity-90 transition-transform duration-500 group-hover:scale-[1.03]" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
            <div className="relative flex h-full flex-col justify-end text-[#f4ede2]">
              <FileText className="mb-3 text-[#ff6a2b]" />
              <h3 className="display text-4xl">Tailored resume &amp; cover letter</h3>
              <p className="mt-1 max-w-sm text-sm text-white/85">Written per job from your resume text (read it before use). Export to PDF or DOCX with the date in the file name.</p>
            </div>
          </div>
          <Tile cls="md:col-span-3" icon={<Gauge />} title="Candid fit score" body="0 to 100 against your own resume, with strengths, gaps and missing keywords. (Example score shown; real scores need your Gemini key.)" big="87" />
          <Tile cls="md:col-span-2" icon={<ScanSearch />} title="Recruiter's 6-second read" body="A simulated shortlist read, plus a keyword match against the job description." />
          <Tile cls="md:col-span-1" icon={<TrendingUp />} title="Pay charts" body="Pay you log on jobs, against your minimum." />
          <Tile cls="md:col-span-2" icon={<Mail />} title="Outreach & templates" body="Open in Gmail or download .eml. You always press send." />
          <Tile cls="md:col-span-2" icon={<Route />} title="Interview prep" body="Per round: likely questions, STAR drafts from your resume, red flags, questions to ask, and a mock interview." />
          <Tile cls="md:col-span-2" icon={<Download />} title="Weekly report" body="Your week of applications, as a PDF." />
        </div>
      </section>

      {/* PRIVATE + CTA (no duplicated desk-offer.webp) */}
      <section id="private" className="relative scroll-mt-24 overflow-hidden bg-gradient-to-b from-[#17110d] via-[#0d0b0a] to-[#0d0b0a] px-5 py-28 text-[#f4ede2] sm:px-10 grain">
        <div className="relative mx-auto max-w-5xl text-center">
          <Lock className="reveal mx-auto mb-5 text-[#ff6a2b]" />
          <h2 className="display reveal text-[clamp(2.6rem,8vw,7rem)] leading-[0.92]">Your resume lives in <span className="italic text-[#ff6a2b]">your browser.</span></h2>
          <p className="reveal mx-auto mt-6 max-w-xl text-white/80">Public tools (Scam Shield, Offer Shield, Government Jobs) run client-side with zero server PII. Your resume, jobs and API key stay in this browser's local storage. When you use an AI feature, the text it needs goes through this app to Google Gemini for that request. Export a backup or delete your data any time.</p>
          <button onClick={enter} className="reveal group mt-10 inline-flex items-center gap-2 rounded-full bg-[#ff6a2b] px-8 py-4 text-lg font-medium text-[#1a0c05] transition-all duration-200 hover:-translate-y-0.5 hover:opacity-95 cursor-pointer">Open Free Workspace <ArrowUpRight className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" /></button>
        </div>
      </section>
            {/* PLAIN-TEXT QUICK ANSWERS (FOUND #4 — CRAWLABLE, VERIFIABLE FACTS) */}
      <section id="faq" aria-label="Quick facts and answers" className="mx-auto max-w-6xl px-5 pt-16 pb-6 sm:px-10" data-testid="landing-quick-answers">
        <p className="label mb-2 text-primary">Plain facts · No hype</p>
        <h2 className="display mb-6 text-3xl sm:text-4xl">What Job Acquisition OS is, who it is for, and what it costs</h2>
        <dl className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-border bg-card p-5">
            <dt className="text-sm font-semibold text-foreground">What is Job Acquisition OS?</dt>
            <dd className="mt-1.5 text-sm leading-relaxed text-muted-foreground">A free, browser-first job search workspace and career-protection suite by Akash Sync Agent: live recruiter domain checks (Scam Shield), Indian offer-letter &amp; service-bond audits with FY 2026–27 in-hand pay estimates (Offer Shield), live government job notices across all 36 Indian States and UTs, direct-ATS job feeds, and resume tailoring with your own free Google Gemini key.</dd>
          </div>
          <div className="rounded-2xl border border-border bg-card p-5">
            <dt className="text-sm font-semibold text-foreground">Who is it built for?</dt>
            <dd className="mt-1.5 text-sm leading-relaxed text-muted-foreground">Job seekers in India (corporate, tech, and government/PSU exams), global remote workers, and anyone checking a suspicious recruiter message or Indian offer letter before signing.</dd>
          </div>
          <div className="rounded-2xl border border-border bg-card p-5">
            <dt className="text-sm font-semibold text-foreground">What is the price?</dt>
            <dd className="mt-1.5 text-sm leading-relaxed text-muted-foreground">100% free for job seekers — Scam Shield, Offer Shield, Government Jobs, Voice Practice, and the core workspace require no subscription.</dd>
          </div>
          <div className="rounded-2xl border border-border bg-card p-5">
            <dt className="text-sm font-semibold text-foreground">Verifiable proof &amp; privacy</dt>
            <dd className="mt-1.5 text-sm leading-relaxed text-muted-foreground">Public tools run with zero login and zero server PII. Scam Shield performs live RDAP domain-age and DNS MX/DMARC lookups on the domain you check; Offer Shield computes FY 2026–27 New vs Old Regime take-home pay locally in your browser; your resume and Gemini key stay in local browser storage.</dd>
          </div>
        </dl>
      </section>
      <div className="px-5 pt-8 sm:px-10"><EarlyAccessNote /></div>
      <footer className="grid gap-4 px-5 py-8 text-sm text-muted-foreground sm:px-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="display text-xl text-foreground">Job Acquisition OS</span>
          <nav aria-label="Footer" className="flex flex-wrap items-center gap-4">
            <a href="/scam-shield" className="label inline-flex min-h-11 items-center hover:text-primary">Scam Shield</a>
            <a href="/offer-shield" className="label inline-flex min-h-11 items-center hover:text-primary">Offer Shield</a>
            <a href="/gov-jobs" className="label inline-flex min-h-11 items-center hover:text-primary">Government jobs</a>
            <a href="/voice-practice" className="label inline-flex min-h-11 items-center hover:text-primary" data-testid="nav-voice">Voice interview</a>
            <a href="/employers" className="label inline-flex min-h-11 items-center hover:text-primary">For Employers</a>
            <a href="/feedback" className="label inline-flex min-h-11 items-center hover:text-primary">Share feedback</a>
            <ShareButton className="label inline-flex min-h-11 items-center cursor-pointer hover:text-primary" />
            <a href="/about" className="label inline-flex min-h-11 items-center hover:text-primary">About</a>
            <a href="/terms" className="label inline-flex min-h-11 min-w-11 items-center justify-center px-1 hover:text-primary">Terms</a>
            <a href="/privacy" className="label inline-flex min-h-11 min-w-11 items-center justify-center px-1 hover:text-primary">Privacy</a>
            <a href="/security" className="label inline-flex min-h-11 min-w-11 items-center justify-center px-1 hover:text-primary">Security</a>
            <a href="/accessibility" className="label inline-flex min-h-11 min-w-11 items-center justify-center px-1 hover:text-primary">Accessibility</a>
            <a href="/refund-policy" className="label inline-flex min-h-11 min-w-11 items-center justify-center px-1 hover:text-primary">Refund Policy</a>
            <a href="/contact" className="label inline-flex min-h-11 min-w-11 items-center justify-center px-1 hover:text-primary">Contact</a>
          </nav>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span><a href="/about" className="inline-flex min-h-11 items-center hover:text-primary">{CREDIT}</a> · {COPYRIGHT}</span>
          
        </div>
      </footer>
    </div>
  );
}

function Tile({ cls, icon, title, body, big }: { cls: string; icon: React.ReactNode; title: string; body: string; big?: string }) {
  return (
    <div className={`reveal glass relative flex flex-col justify-between overflow-hidden rounded-3xl p-6 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_34px_-14px_rgba(28,22,18,0.22)] ${cls}`}>
      <div className="flex items-start justify-between text-primary">{icon}{big && <span className="display text-7xl leading-none text-gold">{big}</span>}</div>
      <div><h3 className="display text-3xl leading-tight">{title}</h3><p className="mt-1 text-sm text-muted-foreground">{body}</p></div>
    </div>
  );
}
