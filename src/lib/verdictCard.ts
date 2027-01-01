/**
 * Phase 4.1 — 1-Tap Anonymized WhatsApp & LinkedIn Verdict Share Cards.
 * Strict conservative anonymization: NEVER renders free text from user input, personal names,
 * phone numbers, email addresses, or company names. Shows only numeric scores/counts/INR estimates
 * + QR code pointing to https://akash-sharma-job-acquisition-os.vercel.app/?src=card_scam|card_offer.
 * 100% client-side HTML canvas; CSP-safe; zero external libraries or CDNs.
 */

import { APP_BASE_URL } from '../config/app';
import { encodeQrMatrix } from './qrCode';

/** Defense-in-depth sanitizer stripping emails, phones, UPI IDs, and personal/company names. */
export function stripPersonalIdentifiers(input: string): string {
  return String(input || '')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted]')
    .replace(/\b[a-z0-9._-]{2,}@(okaxis|okhdfcbank|okicici|oksbi|ybl|ibl|axl|paytm|upi)\b/gi, '[redacted]')
    .replace(/(?:\+?\d[\d\s().-]{7,}\d)/g, '[redacted]')
    .replace(/(?:^|\s)(?:mr|mrs|ms|dr|adv)\.?\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?/gi, ' [redacted]')
    .replace(/\b(?:[A-Z][A-Za-z0-9&.-]+\s+){1,4}(?:Pvt\.?\s*Ltd\.?|Private\s+Limited|Limited|Ltd\.?|LLP|Inc\.?|Corp\.?|Technologies|Solutions|Systems)\b/g, '[redacted]')
    .trim();
}

export interface ScamCardInput {
  kind: 'scam';
  verdict: 'high' | 'medium' | 'low';
  riskScore: number; // 0-100
  redFlagCount: number;
  cautionCount: number;
}

export interface OfferCardInput {
  kind: 'offer';
  statedAnnualCtcInr: number;
  monthlyInHandInr: number;
  monthlyGrossGapInr: number;
  takeHomePct: number;
  highRiskClauseCount: number;
}

export type VerdictCardInput = ScamCardInput | OfferCardInput;

export function verdictCardUrl(kind: 'scam' | 'offer'): string {
  return `${APP_BASE_URL}/?src=card_${kind}`;
}

function fmtInr(n: number): string {
  return '₹' + Math.max(0, Math.round(n)).toLocaleString('en-IN');
}

/** Builds strictly anonymized share text for WhatsApp / Web Share (zero PII or company names). */
export function buildVerdictShareText(input: VerdictCardInput): string {
  const url = verdictCardUrl(input.kind);
  if (input.kind === 'scam') {
    const label = input.verdict === 'high' ? 'High Risk' : input.verdict === 'medium' ? 'Check Carefully' : 'Low Risk';
    return `Scam Shield Verdict: ${label} (Risk Score: ${Math.round(input.riskScore)}/100 · ${input.redFlagCount} red flags flagged). Checked free on Job Acquisition OS: ${url}`;
  }
  const monthlyStated = Math.round(input.statedAnnualCtcInr / 12);
  return `Offer Reality Check (FY 2026-27): Stated CTC ${fmtInr(input.statedAnnualCtcInr)}/yr (${fmtInr(monthlyStated)}/mo) vs Estimated In-Hand ${fmtInr(input.monthlyInHandInr)}/mo (Gap: ${fmtInr(input.monthlyGrossGapInr)}/mo · ${input.highRiskClauseCount} clauses flagged). Checked free on Job Acquisition OS: ${url}`;
}

export function buildWhatsAppShareUrl(input: VerdictCardInput): string {
  return `https://wa.me/?text=${encodeURIComponent(buildVerdictShareText(input))}`;
}

export function buildLinkedInShareUrl(kind: 'scam' | 'offer'): string {
  return `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(verdictCardUrl(kind))}`;
}

/** Renders a crisp 1080x640 anonymized verdict share card onto an HTML canvas (strict CSP safe). */
export function drawVerdictCardOnCanvas(canvas: HTMLCanvasElement, input: VerdictCardInput): void {
  canvas.width = 1080;
  canvas.height = 640;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const targetUrl = verdictCardUrl(input.kind);
  const qr = encodeQrMatrix(targetUrl);

  // Dark editorial background (matches Momentum brand palette)
  ctx.fillStyle = '#14110f';
  ctx.fillRect(0, 0, 1080, 640);

  // Accent frame
  const accent = input.kind === 'scam'
    ? (input.verdict === 'high' ? '#d9534f' : input.verdict === 'medium' ? '#d49a3a' : '#4a9b6f')
    : '#c88a4b';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 1032, 592);

  // Top eyebrow
  ctx.fillStyle = accent;
  ctx.font = '700 16px sans-serif';
  ctx.fillText(
    input.kind === 'scam'
      ? 'SCAM SHIELD · ANONYMIZED RISK VERDICT'
      : 'OFFER SHIELD · FY 2026–27 IN-HAND REALITY CHECK',
    60,
    78
  );

  // Anonymized badge pill
  ctx.fillStyle = '#26201c';
  ctx.fillRect(760, 52, 260, 36);
  ctx.fillStyle = '#b9afa4';
  ctx.font = '600 13px sans-serif';
  ctx.fillText('100% ANONYMIZED · ZERO PII', 782, 75);

  if (input.kind === 'scam') {
    const verdictLabel =
      input.verdict === 'high' ? 'HIGH RISK DETECTED' : input.verdict === 'medium' ? 'CHECK CAREFULLY' : 'LOW RISK SIGNALS';
    ctx.fillStyle = '#f5efe6';
    ctx.font = '700 44px sans-serif';
    ctx.fillText(verdictLabel, 60, 152);

    // Metric cards
    const metrics = [
      { label: 'RISK SCORE', val: `${Math.max(0, Math.min(100, Math.round(input.riskScore)))} / 100`, sub: 'Rules-based signal index' },
      { label: 'RED FLAGS', val: String(Math.max(0, input.redFlagCount)), sub: 'High-severity warnings' },
      { label: 'CAUTIONS', val: String(Math.max(0, input.cautionCount)), sub: 'Items to double-check' },
    ];
    metrics.forEach((m, i) => {
      const x = 60 + i * 324;
      ctx.fillStyle = '#1f1a17';
      ctx.fillRect(x, 200, 300, 168);
      ctx.strokeStyle = '#3a312b';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, 200, 300, 168);

      ctx.fillStyle = '#a89f94';
      ctx.font = '600 14px sans-serif';
      ctx.fillText(m.label, x + 22, 238);

      ctx.fillStyle = i === 0 ? accent : '#f5efe6';
      ctx.font = '700 42px sans-serif';
      ctx.fillText(m.val, x + 22, 300);

      ctx.fillStyle = '#b9afa4';
      ctx.font = '400 15px sans-serif';
      ctx.fillText(m.sub, x + 22, 340);
    });
  } else {
    const monthlyStated = Math.round(input.statedAnnualCtcInr / 12);
    ctx.fillStyle = '#f5efe6';
    ctx.font = '700 40px sans-serif';
    ctx.fillText('Inflated CTC vs. Real Monthly In-Hand', 60, 148);

    const metrics = [
      { label: 'STATED MONTHLY CTC', val: fmtInr(monthlyStated), sub: `Annual: ${fmtInr(input.statedAnnualCtcInr)}` },
      { label: 'EST. IN-HAND / MONTH', val: fmtInr(input.monthlyInHandInr), sub: `~${Math.round(input.takeHomePct)}% of stated CTC` },
      { label: 'MONTHLY GAP', val: fmtInr(input.monthlyGrossGapInr), sub: `${input.highRiskClauseCount} high-risk clause${input.highRiskClauseCount === 1 ? '' : 's'} flagged` },
    ];
    metrics.forEach((m, i) => {
      const x = 60 + i * 324;
      ctx.fillStyle = '#1f1a17';
      ctx.fillRect(x, 200, 300, 168);
      ctx.strokeStyle = '#3a312b';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, 200, 300, 168);

      ctx.fillStyle = '#a89f94';
      ctx.font = '600 14px sans-serif';
      ctx.fillText(m.label, x + 22, 238);

      ctx.fillStyle = i === 2 ? '#d9534f' : i === 1 ? '#4a9b6f' : '#f5efe6';
      ctx.font = '700 34px sans-serif';
      ctx.fillText(m.val, x + 22, 298);

      ctx.fillStyle = '#b9afa4';
      ctx.font = '400 15px sans-serif';
      ctx.fillText(m.sub, x + 22, 340);
    });
  }

  // Divider
  ctx.strokeStyle = '#382f29';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(60, 412);
  ctx.lineTo(1020, 412);
  ctx.stroke();

  // Footer text (left) + QR code (right)
  ctx.fillStyle = '#f5efe6';
  ctx.font = '700 24px sans-serif';
  ctx.fillText('Checked free on Job Acquisition OS', 60, 476);

  ctx.fillStyle = '#b9afa4';
  ctx.font = '400 16px sans-serif';
  ctx.fillText('Personal names, phones, emails, and company names are stripped automatically.', 60, 514);
  ctx.fillText('Scan QR to audit your own offer letter or recruiter message free in your browser.', 60, 542);
  ctx.fillStyle = '#c88a4b';
  ctx.font = '600 14px sans-serif';
  ctx.fillText(targetUrl, 60, 580);

  // Draw QR code with white quiet zone (bottom-right: 164x164)
  const cell = 4;
  const quiet = 12;
  const qrPx = qr.size * cell;
  const boxSize = qrPx + quiet * 2;
  const qx = 1020 - boxSize;
  const qy = 434;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(qx, qy, boxSize, boxSize);
  ctx.fillStyle = '#111111';
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.modules[r][c]) {
        ctx.fillRect(qx + quiet + c * cell, qy + quiet + r * cell, cell, cell);
      }
    }
  }
}

export function renderVerdictCardPng(input: VerdictCardInput): string | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  drawVerdictCardOnCanvas(canvas, input);
  return canvas.toDataURL('image/png');
}
