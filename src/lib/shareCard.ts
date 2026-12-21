/** Client-side share cards (1080×1080 and 1200×630) and share links. Images are drawn and downloaded in the browser; links carry
 *  only the public tool URL and fixed text, never the user's message, numbers or name. Akash Sync Agent. */
import { APP_BASE_URL, APP_HOST } from '../config/app';

export type CardSize = 'square' | 'wide';
export const CARD_DIMS: Record<CardSize, [number, number]> = { square: [1080, 1080], wide: [1200, 630] };
export interface CardSpec { size: CardSize; accent: string; title: string; headline: string; lines: string[]; footer: string[] }

export const SITE = APP_BASE_URL;
export const AUDIT_FOOTER = `Audited free on Job Acquisition OS · ${APP_HOST}`;
export const SCAM_SHARE_FOOTER = 'Automated heuristic check — not legal advice or a factual determination · Audited free on Job Acquisition OS';

/** Strips emails, phone numbers, and common personal salutations so share cards are always auto-anonymized. */
export function redactPii(text: string): string {
  return (text || '')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]')
    .replace(/(?:\+?\d[\d\s().-]{7,}\d)/g, '[redacted-phone]')
    .replace(/\b(Dear|Hi|Hello|Mr\.?|Ms\.?|Mrs\.?)\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?\b/g, '$1 [redacted-name]')
    .trim();
}

function wrap(g: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = []; let cur = '';
  for (const w of text.split(/\s+/)) { const t = cur ? cur + ' ' + w : w; if (g.measureText(t).width > max && cur) { out.push(cur); cur = w; } else cur = t; }
  if (cur) out.push(cur); return out;
}

export function drawCard(s: CardSpec): Promise<Blob | null> {
  const [W, H] = CARD_DIMS[s.size]; const k = s.size === 'wide' ? 0.62 : 1; const pad = Math.round(80 * (s.size === 'wide' ? 0.8 : 1));
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
  g.fillStyle = '#f6f4ef'; g.fillRect(0, 0, W, H); g.fillStyle = s.accent; g.fillRect(0, 0, W, 24);
  let y = pad + 70 * k;
  g.fillStyle = '#1c1917'; g.font = '600 ' + Math.round(60 * k) + 'px system-ui, sans-serif'; g.fillText(redactPii(s.title), pad, y); y += 95 * k;
  g.fillStyle = s.accent; g.font = '700 ' + Math.round(54 * k) + 'px system-ui, sans-serif'; for (const l of wrap(g, redactPii(s.headline), W - 2 * pad)) { g.fillText(l, pad, y); y += 66 * k; } y += 30 * k;
  g.fillStyle = '#1c1917'; g.font = Math.round(40 * k) + 'px system-ui, sans-serif';
  const footTop = H - pad - (s.footer.length - 1) * 50 * k - 10;
  for (const l of s.lines) { if (y > footTop - 60 * k) break; g.fillText(redactPii(l), pad, y); y += 62 * k; }
  g.fillStyle = '#57534e'; g.font = Math.round(24 * k) + 'px system-ui, sans-serif';
  s.footer.forEach((f, i) => g.fillText(f, pad, footTop + i * 44 * k, W - 2 * pad));
  return new Promise((res) => c.toBlob(res, 'image/png'));
}

export async function downloadCard(s: CardSpec, name: string) {
  const b = await drawCard(s); if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name + '-' + CARD_DIMS[s.size].join('x') + '.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** wa.me and LinkedIn links: public tool URL + fixed wording only. */
export function shareLinks(toolUrl: string, text: string) {
  return { wa: 'https://wa.me/?text=' + encodeURIComponent((text ? text + ' ' : '') + toolUrl), linkedin: 'https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(toolUrl) };
}
