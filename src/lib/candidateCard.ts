/**
 * Client-Side Verified Candidate Card (Phase 3.2 Track B).
 * 100% browser-only: never sends data to any server.
 * Share links encode data strictly inside the URL fragment (#candidate-card=...) so HTTP servers never receive it.
 * All attributes are honestly labelled as self-reported & practice-based (not third-party verified).
 */

export type NoticePeriodOption = 'Immediate' | 'Serving' | '30 days' | '60 days' | '90 days';
export type BuyoutOption = 'Yes' | 'Negotiable' | 'No';

export interface CandidateCardData {
  v: 1;
  roleSummary: string;
  experienceYears: string;
  location: string;
  noticePeriod: NoticePeriodOption;
  buyoutWillingness: BuyoutOption;
  expectedCtcLpa: string;
  skills: string;
  voiceLevel?: number;
  voiceScorePct?: number;
  voiceAnswersCount?: number;
  voiceTimestamp?: string;
  generatedAt: string;
}

export const CARD_FRAGMENT_PREFIX = '#candidate-card=';

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(b64url: string): string {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  const bin = atob(b64 + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/** Encodes a candidate card into a read-only URL fragment link (never transmitted to servers). */
export function encodeCandidateCardLink(data: CandidateCardData, baseUrl: string): string {
  const cleanBase = baseUrl.split('#')[0];
  const compact: CandidateCardData = {
    ...data,
    roleSummary: data.roleSummary.trim().slice(0, 140),
    experienceYears: data.experienceYears.trim().slice(0, 40),
    location: data.location.trim().slice(0, 80),
    expectedCtcLpa: data.expectedCtcLpa.trim().slice(0, 40),
    skills: data.skills.trim().slice(0, 200),
  };
  return `${cleanBase}${CARD_FRAGMENT_PREFIX}${toBase64Url(JSON.stringify(compact))}`;
}

/** Decodes a candidate card from a URL hash fragment; returns null if absent or malformed. */
export function decodeCandidateCardHash(hash: string): CandidateCardData | null {
  if (!hash || !hash.startsWith(CARD_FRAGMENT_PREFIX)) return null;
  try {
    const raw = fromBase64Url(hash.slice(CARD_FRAGMENT_PREFIX.length));
    if (raw.length > 4000) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.v !== 1 || typeof parsed.roleSummary !== 'string') return null;
    return parsed as CandidateCardData;
  } catch {
    return null;
  }
}

/** Builds an anonymized, recruiter-ready plain-text summary (no phone, email, or personal name). */
export function formatCandidateCardText(d: CandidateCardData): string {
  const voiceLine = d.voiceScorePct != null
    ? `Voice Practice Badge (self-reported & practice-based): ${d.voiceScorePct}/100 (Level ${d.voiceLevel ?? 1}/10, ${d.voiceAnswersCount ?? 0} timed answers, logged ${d.voiceTimestamp || d.generatedAt})`
    : 'Voice Practice Badge: Not yet recorded (complete 1 timed answer in Voice Practice)';
  return [
    'VERIFIED CANDIDATE CARD (Anonymized · Self-Reported & Practice-Based)',
    '--------------------------------------------------------------------',
    `Role & Summary: ${d.roleSummary}`,
    d.experienceYears ? `Experience: ${d.experienceYears}` : '',
    d.location ? `Location / Preference: ${d.location}` : '',
    `Confirmed Notice Period: ${d.noticePeriod} (Buyout willingness: ${d.buyoutWillingness})`,
    `Expected CTC Band: ${d.expectedCtcLpa || 'Open / Discuss'}`,
    d.skills ? `Core Skills: ${d.skills}` : '',
    voiceLine,
    `Generated: ${d.generatedAt} · Browser-only via Job Acquisition OS (not third-party verified)`,
  ].filter(Boolean).join('\n');
}

/** Renders a clean 960x540 PNG data URL entirely on an offscreen HTML canvas (strict CSP safe). */
export function renderCandidateCardPng(d: CandidateCardData): string | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Background
  ctx.fillStyle = '#14110f';
  ctx.fillRect(0, 0, 960, 540);
  // Subtle accent border
  ctx.strokeStyle = '#c88a4b';
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, 920, 500);

  // Header
  ctx.fillStyle = '#c88a4b';
  ctx.font = '600 14px sans-serif';
  ctx.fillText('ANONYMIZED CANDIDATE CARD · SELF-REPORTED & PRACTICE-BASED', 48, 66);

  ctx.fillStyle = '#f5efe6';
  ctx.font = '700 30px sans-serif';
  ctx.fillText(d.roleSummary.slice(0, 56), 48, 114);

  ctx.fillStyle = '#b9afa4';
  ctx.font = '400 18px sans-serif';
  const sub = [d.experienceYears, d.location].filter(Boolean).join('  ·  ');
  ctx.fillText(sub || 'Candidate Summary', 48, 150);

  // 3 Key Metric Boxes
  const boxes = [
    { label: 'NOTICE PERIOD', val: d.noticePeriod, sub: `Buyout: ${d.buyoutWillingness}` },
    { label: 'EXPECTED CTC', val: d.expectedCtcLpa || 'Open', sub: 'Annual (LPA)' },
    {
      label: '3-MIN VOICE BADGE',
      val: d.voiceScorePct != null ? `${d.voiceScorePct}/100` : 'Pending',
      sub: d.voiceScorePct != null ? `Practice L${d.voiceLevel ?? 1} · ${(d.voiceTimestamp || d.generatedAt).slice(0, 10)}` : 'Practice-based',
    },
  ];
  boxes.forEach((b, i) => {
    const x = 48 + i * 296;
    ctx.fillStyle = '#1f1a17';
    ctx.fillRect(x, 186, 276, 124);
    ctx.strokeStyle = '#382f29';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, 186, 276, 124);

    ctx.fillStyle = '#a89f94';
    ctx.font = '600 12px sans-serif';
    ctx.fillText(b.label, x + 18, 216);

    ctx.fillStyle = '#f5efe6';
    ctx.font = '700 26px sans-serif';
    ctx.fillText(b.val.slice(0, 18), x + 18, 258);

    ctx.fillStyle = '#c88a4b';
    ctx.font = '400 14px sans-serif';
    ctx.fillText(b.sub.slice(0, 28), x + 18, 290);
  });

  // Skills
  ctx.fillStyle = '#a89f94';
  ctx.font = '600 13px sans-serif';
  ctx.fillText('CORE SKILLS', 48, 354);
  ctx.fillStyle = '#f5efe6';
  ctx.font = '400 17px sans-serif';
  ctx.fillText((d.skills || 'Not specified').slice(0, 92), 48, 384);

  // Honest footer disclaimer
  ctx.strokeStyle = '#382f29';
  ctx.beginPath();
  ctx.moveTo(48, 444);
  ctx.lineTo(912, 444);
  ctx.stroke();

  ctx.fillStyle = '#a89f94';
  ctx.font = '400 13px sans-serif';
  ctx.fillText('Generated 100% in browser on Job Acquisition OS · Self-reported & practice-based (not third-party verified).', 48, 476);
  ctx.fillText(`Timestamp: ${d.generatedAt}`, 48, 498);

  return canvas.toDataURL('image/png');
}
