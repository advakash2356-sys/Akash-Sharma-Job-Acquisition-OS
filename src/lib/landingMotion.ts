/**
 * Landing-page motion without GSAP (GSAP's "no charge" licence is not MIT/Apache/BSD/ISC/CC0). Own code, MIT-compatible:
 * Web Animations API for the intro, requestAnimationFrame for scroll-linked effects, CSS position:sticky for the pinned scene,
 * IntersectionObserver for reveals. Lenis (MIT) still provides the smooth scrolling. Akash Sync Agent.
 */
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const out = (t: number, p = 2) => 1 - Math.pow(1 - clamp(t), p);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function startLandingMotion(root: HTMLElement, steps: number): () => void {
  const q = <T extends HTMLElement = HTMLElement>(s: string) => Array.from(root.querySelectorAll<T>(s));
  const cleanups: (() => void)[] = []; let alive = true;
  root.classList.add('motion-on');

  // Frame-0 Hero H1: never hide H1 with opacity:0 or entrance delay; gentle 10px rise keeps LCP visible on frame 0.
  const e4 = 'cubic-bezier(0.165, 0.84, 0.44, 1)';
  q('.hero-line').forEach((el) => el.animate([{ transform: 'translateY(10px)' }, { transform: 'translateY(0)' }], { duration: 480, delay: 0, easing: e4, fill: 'none' }));
  q('.hero-fade').forEach((el, i) => el.animate([{ transform: 'translateY(10px)' }, { transform: 'translateY(0)' }], { duration: 420, delay: i * 40, easing: 'ease-out', fill: 'none' }));

  // Reveals: hidden state is added only now (so no-JS and reduced-motion users see everything), then shown when entering viewport.
  const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { (e.target as HTMLElement).classList.add('rv-in'); io.unobserve(e.target); } }, { rootMargin: '0px 0px -8% 0px' });
  const revealVisible = () => {
    const hashId = location.hash ? location.hash.slice(1) : '';
    const hashEl = hashId ? document.getElementById(hashId) : null;
    q('.rv-hidden:not(.rv-in)').forEach((el) => {
      const top = el.getBoundingClientRect().top;
      if (top <= innerHeight * 1.05 || (hashEl && (hashEl === el || hashEl.contains(el)))) {
        el.classList.add('rv-in');
        io.unobserve(el);
      }
    });
  };
  q('.reveal').forEach((el) => { if (el.getBoundingClientRect().top > innerHeight * 0.92) { el.classList.add('rv-hidden'); io.observe(el); } });
  const onHash = () => { revealVisible(); requestAnimationFrame(revealVisible); };
  addEventListener('hashchange', onHash);
  cleanups.push(() => { io.disconnect(); removeEventListener('hashchange', onHash); });

  // Scroll-linked effects (sticky path pin runs on desktop >= 768px only so mobile never clips heading/steps).
  const heroSec = q('.hero')[0], media = q('.hero-media')[0], copy = q('.hero-copy')[0], scene = q('.path-scene')[0], pin = q('.path-pin')[0];
  const bg = q('.path-bg')[0], line = q('.path-line')[0], stepEls = Array.from({ length: steps }, (_, i) => q('.path-step-' + i)[0]);
  const frame = () => {
    revealVisible();
    const desktop = innerWidth >= 768;
    if (desktop && heroSec) { const r = heroSec.getBoundingClientRect(); const p = clamp(-r.top / Math.max(1, r.height));
      if (media) media.style.transform = 'translate3d(0,' + (8 * p).toFixed(3) + '%,0) scale(' + (1 + 0.18 * p).toFixed(4) + ')';
      if (copy) { const c = clamp((p - 0.3) / 0.7); copy.style.opacity = String(1 - c); copy.style.transform = 'translate3d(0,' + (-80 * c).toFixed(1) + 'px,0)'; } }
    else if (!desktop) {
      if (media) media.style.transform = '';
      if (copy) { copy.style.opacity = ''; copy.style.transform = ''; }
    }
    if (desktop && pin && scene && bg && line) { const r = pin.getBoundingClientRect(); const span = Math.max(1, r.height - innerHeight); const p = clamp(-r.top / span); const t = p * steps;
      bg.style.transform = 'scale(' + lerp(1.15, 1, out(p)).toFixed(4) + ')'; line.style.transform = 'scaleY(' + p.toFixed(4) + ')';
      stepEls.forEach((el, i) => { if (!el) return; const a = out((t - i) / 0.6); let op = lerp(0.74, 1, a); if (i < steps - 1) op = lerp(op, 0.78, out((t - (i + 0.9)) / 0.4)); el.style.opacity = op.toFixed(3); el.style.transform = 'translate3d(' + lerp(30, 0, a).toFixed(2) + 'px,0,0)'; });
    } else if (!desktop) {
      if (bg) bg.style.transform = '';
      if (line) line.style.transform = 'scaleY(1)';
      stepEls.forEach((el) => { if (!el) return; el.style.opacity = '1'; el.style.transform = ''; });
    }
  };
  let queued = false; const onScroll = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; if (alive) frame(); }); };
  addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll); cleanups.push(() => { removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll); });
  frame();

  // Smooth scroll (Lenis, MIT), loaded lazily.
  import('lenis').then(({ default: Lenis }) => { if (!alive) return; const lenis = new Lenis({ lerp: 0.1 }); let raf = 0; const tick = (t: number) => { lenis.raf(t); raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick); cleanups.push(() => { cancelAnimationFrame(raf); lenis.destroy(); }); });

  return () => { alive = false; cleanups.forEach((f) => f()); root.classList.remove('motion-on'); [media, copy, bg, line, ...stepEls].forEach((el) => el && (el.style.cssText = '')); q('.rv-hidden').forEach((el) => el.classList.remove('rv-hidden', 'rv-in')); };
}
