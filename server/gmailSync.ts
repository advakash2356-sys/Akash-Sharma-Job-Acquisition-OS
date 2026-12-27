// Auto-operating Gmail Read-Only OAuth2 Sync + Job Email & Nightly Digest Parser.
// Tokens are encrypted with AES-256-GCM into HttpOnly cookies — NEVER leaked to client JS or localStorage.
// DPDP Act 2023 & Rules 2025 compliant: requires active consent, revokes immediately on withdrawal.
// Akash Sync Agent.

import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { encryptField, decryptField } from '../api/_lib/cryptoVault.js';
import { detectSensitiveData, type StageKind, type SourceAccountKind } from '../src/lib/ceoDashboard.js';

export const GMAIL_READONLY_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';
const TOKEN_COOKIE = 'jaos_gmail_tok';
const STATE_COOKIE = 'jaos_gmail_state';

export interface RawEmailMessage {
  id: string;
  subject: string;
  from: string;
  date: string; // ISO or RFC 2822
  snippet: string;
  body?: string;
}

export interface ParsedJobEmailItem {
  company: string;
  role: string;
  stage: StageKind;
  confirmationEvidence: string;
  appliedOn: string;
  sourceAccount: SourceAccountKind;
  source: string;
  notes: string;
  emailId: string;
}

function toIsoDate(raw: string): string {
  const ms = Date.parse(raw);
  if (!Number.isNaN(ms)) return new Date(ms).toISOString().slice(0, 10);
  const m = raw.match(/\d{4}-\d{2}-\d{2}/);
  return m ? m[0] : new Date().toISOString().slice(0, 10);
}

function cleanSenderCompany(from: string): string {
  const nameMatch = from.match(/^"?([^"<@]+)"?\s*</);
  if (nameMatch) {
    const cleaned = nameMatch[1]
      .replace(/\b(careers|recruiting|talent|jobs|hr|team|no-?reply|notifications|workday|greenhouse|lever|ashby|icims|smartrecruiters)\b/gi, '')
      .replace(/[|\-–—:]+/g, ' ')
      .trim();
    if (cleaned.length >= 2) return cleaned;
  }
  const domMatch = from.match(/@([a-z0-9-]+)\./i);
  if (domMatch) {
    const d = domMatch[1].toLowerCase();
    if (!['gmail', 'yahoo', 'outlook', 'greenhouse', 'lever', 'myworkday', 'ashbyhq', 'icims', 'smartrecruiters', 'linkedin', 'naukri'].includes(d)) {
      return d.charAt(0).toUpperCase() + d.slice(1);
    }
  }
  return '';
}

function stripSensitive(text: string): string {
  if (!text) return '';
  if (detectSensitiveData(text).length === 0) return text;
  return text
    .replace(/\b[A-Z]{5}[0-9]{4}[A-Z]\b/g, '[REDACTED]')
    .replace(/\b[2-9]\d{3}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[REDACTED]')
    .replace(/(?:password|passwd|pwd)\s*[:=]\s*\S+/gi, '[REDACTED]')
    .replace(/\b[A-Z]{4}0[A-Z0-9]{6}\b/g, '[REDACTED]');
}

/**
 * Pure, deterministic parser for job-related emails:
 * - Application confirmations
 * - Recruiter screens & interview invitations
 * - Rejections & offers
 * - Grok / Eevee nightly job-application summary digests (multi-row)
 */
export function parseJobEmail(msg: RawEmailMessage): ParsedJobEmailItem[] {
  const subject = stripSensitive(msg.subject || '').trim();
  const body = stripSensitive(msg.body || msg.snippet || '').trim();
  const combined = `${subject}\n${body}`;
  const lower = combined.toLowerCase();
  const dateIso = toIsoDate(msg.date || '');

  // 1. Multi-row nightly summary / digest from Grok or Eevee
  if (/(nightly|daily)\s+(job[\s-]application|application)\s+(summary|digest|update)/i.test(subject) || /eevee.*update|grok.*summary/i.test(subject)) {
    const items: ParsedJobEmailItem[] = [];
    const lines = body.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    for (const line of lines) {
      // Match markdown table row: | Company | Role | ... |
      if (line.startsWith('|') && line.endsWith('|')) {
        const cells = line.slice(1, -1).split('|').map((c) => c.trim());
        if (cells.length >= 2 && !/^:?-+:?$/.test(cells[0]) && !/^(company|date|#)$/i.test(cells[0])) {
          const offset = /^\d{4}-\d{2}-\d{2}$/.test(cells[0]) || /^\d+$/.test(cells[0]) ? 1 : 0;
          const company = cells[offset] || '';
          const role = cells[offset + 1] || '';
          if (company && role) {
            items.push({
              company,
              role,
              stage: 'applied',
              confirmationEvidence: `Nightly digest email (${dateIso}): ${subject.slice(0, 80)}`,
              appliedOn: dateIso,
              sourceAccount: /eevee/i.test(combined) ? 'other_tool' : 'sync_email',
              source: 'Gmail nightly digest sync',
              notes: `Synced from nightly summary email on ${dateIso}`,
              emailId: msg.id,
            });
          }
        }
        continue;
      }
      // Match bullet row: "- Company — Role (Location)" or "• Company - Role"
      const bullet = line.match(/^[-*•]\s+([^—\-|:]+?)\s*[—\-|:]\s*([^(|\n]+)/);
      if (bullet) {
        const company = bullet[1].trim();
        const role = bullet[2].trim();
        if (company.length >= 2 && role.length >= 2) {
          items.push({
            company,
            role,
            stage: 'applied',
            confirmationEvidence: `Nightly digest email (${dateIso}): ${subject.slice(0, 80)}`,
            appliedOn: dateIso,
            sourceAccount: /eevee/i.test(combined) ? 'other_tool' : 'sync_email',
            source: 'Gmail nightly digest sync',
            notes: `Synced from nightly summary email on ${dateIso}`,
            emailId: msg.id,
          });
        }
      }
    }
    if (items.length > 0) return items;
  }

  // 2. Single job-event email classification
  let stage: StageKind | null = null;
  if (/\b(pleased to offer|formal offer|offer letter|extend an offer)\b/i.test(lower)) {
    stage = 'offer';
  } else if (/\b(unfortunately|not moving forward|not selected|other candidates|position has been filled|regret to inform|decided not to proceed)\b/i.test(lower)) {
    stage = 'rejected';
  } else if (/\b(interview invitation|schedule (?:an?|your) interview|hiring manager (?:interview|round)|technical round|panel interview|final round)\b/i.test(lower)) {
    stage = 'interview';
  } else if (/\b(recruiter (?:screen|call)|introductory call|shortlisted|quick chat about your application|next steps for your application)\b/i.test(lower)) {
    stage = 'screening';
  } else if (/\b(thank you for applying|thanks for applying|application received|we received your application|application confirmation|successfully submitted your application)\b/i.test(lower)) {
    stage = 'applied';
  }

  if (!stage) return [];

  // Extract company & role from subject/body
  let company = '';
  let role = '';

  // Pattern: "Thank you for applying to <Role> at <Company>" or "Application for <Role> at <Company>"
  const roleAtCo = subject.match(/(?:applying (?:to|for)|application (?:for|to)|interview (?:for|invitation:?)|update on(?: your)?|role:?|position:?)\s+(?:the\s+)?([^–—\-|@]+?)\s+(?:at|with|@)\s+([A-Za-z0-9 &.,'()-]{2,50})/i);
  if (roleAtCo) {
    role = roleAtCo[1].replace(/^(?:your\s+)?application\s+/i, '').trim();
    company = roleAtCo[2].replace(/[!.:]+$/, '').trim();
  }

  // Pattern: "<Company> — <Role>" or "<Company>: <Role>"
  if (!company || !role) {
    const coDashRole = subject.match(/^([A-Za-z0-9 &.]{2,40})\s*[—\-:|]\s*(.+)$/);
    if (coDashRole && !/^(thank|thanks|application|interview|update|re|fwd)/i.test(coDashRole[1])) {
      company = company || coDashRole[1].trim();
      role = role || coDashRole[2].replace(/\b(application received|confirmation|interview invitation|update)\b/gi, '').replace(/^[-:|\s]+|[-:|\s]+$/g, '').trim();
    }
  }

  // Fallback company from sender
  if (!company) company = cleanSenderCompany(msg.from || '');
  // Fallback role from body
  if (!role) {
    const bodyRole = body.match(/(?:for the|for our|position of|role of)\s+([A-Za-z0-9 /,&()-]{3,60}?)(?:\s+(?:position|role|at|with|\.|,|!))/i);
    if (bodyRole) role = bodyRole[1].trim();
  }

  if (!company) company = 'Unknown Company';
  if (!role) role = 'Role (see email)';

  return [{
    company,
    role,
    stage,
    confirmationEvidence: `Gmail (${dateIso}): ${subject.slice(0, 90)}`,
    appliedOn: dateIso,
    sourceAccount: 'sync_email',
    source: `Gmail sync (${dateIso})`,
    notes: stripSensitive(msg.snippet || '').slice(0, 220),
    emailId: msg.id,
  }];
}

// ── Cookie & Secret Helpers ──────────────────────────────────────────────────

function getVaultSecret(): string {
  return process.env.GMAIL_SYNC_SECRET || process.env.GOOGLE_CLIENT_SECRET || process.env.ADMIN_TOKEN || 'jaos-dev-ephemeral-secret-key-32b';
}

function parseCookies(header?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function buildCookie(name: string, value: string, maxAgeSec: number, isHttps: boolean): string {
  const attrs = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isHttps) attrs.push('Secure');
  return attrs.join('; ');
}

function signState(nonce: string): string {
  const sig = createHmac('sha256', getVaultSecret()).update(nonce).digest('base64url');
  return `${nonce}.${sig}`;
}

function verifyState(signed: string): boolean {
  const parts = signed.split('.');
  if (parts.length !== 2) return false;
  const expected = createHmac('sha256', getVaultSecret()).update(parts[0]).digest('base64url');
  const a = Buffer.from(parts[1]);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function getOAuthConfig(req: any) {
  const clientId = (process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
  const host = String(req.headers?.['x-forwarded-host'] || req.headers?.host || 'akash-sharma-job-acquisition-os.vercel.app');
  const proto = String(req.headers?.['x-forwarded-proto'] || (host.includes('localhost') ? 'http' : 'https'));
  const origin = `${proto}://${host}`;
  const redirectUri = (process.env.GOOGLE_REDIRECT_URI || `${origin}/api/gmail-sync/callback`).trim();
  return {
    clientId,
    clientSecret,
    redirectUri,
    origin,
    isHttps: proto === 'https',
    configured: Boolean(clientId && clientSecret),
  };
}

interface StoredGmailToken {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  email?: string;
}

// ── Route Handlers ───────────────────────────────────────────────────────────

export async function handleGmailAuthUrl(req: any, res: any) {
  const cfg = getOAuthConfig(req);
  if (!cfg.configured) {
    return res.status(200).json({
      configured: false,
      scope: GMAIL_READONLY_SCOPE,
      redirectUri: cfg.redirectUri,
      missingEnv: [
        !cfg.clientId ? 'GOOGLE_CLIENT_ID' : null,
        !cfg.clientSecret ? 'GOOGLE_CLIENT_SECRET' : null,
      ].filter(Boolean),
      setupGuide: `Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Vercel Project Settings -> Environment Variables, and add ${cfg.redirectUri} as an Authorized Redirect URI in Google Cloud Console.`,
    });
  }

  const nonce = randomBytes(18).toString('base64url');
  const state = signState(nonce);
  res.setHeader('Set-Cookie', buildCookie(STATE_COOKIE, state, 600, cfg.isHttps));

  const params = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    response_type: 'code',
    scope: GMAIL_READONLY_SCOPE,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  });

  return res.status(200).json({
    configured: true,
    authUrl: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    redirectUri: cfg.redirectUri,
    scope: GMAIL_READONLY_SCOPE,
  });
}

export async function handleGmailCallback(req: any, res: any) {
  const cfg = getOAuthConfig(req);
  const code = String(req.query?.code || '');
  const state = String(req.query?.state || '');
  const errParam = String(req.query?.error || '');
  const cookies = parseCookies(req.headers?.cookie);

  if (errParam) {
    return res.redirect(302, `/app?page=overview&gmail_sync=denied`);
  }
  if (!cfg.configured || !code || !state || !verifyState(state) || cookies[STATE_COOKIE] !== state) {
    return res.redirect(302, `/app?page=overview&gmail_sync=error`);
  }

  try {
    const tokRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        redirect_uri: cfg.redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    const tokJson: any = await tokRes.json();
    if (!tokRes.ok || !tokJson.access_token) {
      return res.redirect(302, `/app?page=overview&gmail_sync=token_error`);
    }

    const stored: StoredGmailToken = {
      accessToken: tokJson.access_token,
      refreshToken: tokJson.refresh_token,
      expiresAt: Date.now() + (Number(tokJson.expires_in || 3600) - 60) * 1000,
    };
    const encrypted = encryptField(JSON.stringify(stored), getVaultSecret(), 'gmail-sync-token');
    res.setHeader('Set-Cookie', [
      buildCookie(TOKEN_COOKIE, encrypted, 60 * 60 * 24 * 30, cfg.isHttps),
      buildCookie(STATE_COOKIE, '', 0, cfg.isHttps),
    ]);
    return res.redirect(302, `/app?page=overview&gmail_sync=connected`);
  } catch {
    return res.redirect(302, `/app?page=overview&gmail_sync=error`);
  }
}

export async function handleGmailStatus(req: any, res: any) {
  const cfg = getOAuthConfig(req);
  const cookies = parseCookies(req.headers?.cookie);
  let connected = false;
  if (cookies[TOKEN_COOKIE]) {
    try {
      const dec = decryptField(cookies[TOKEN_COOKIE], getVaultSecret(), 'gmail-sync-token');
      const parsed = JSON.parse(dec) as StoredGmailToken;
      connected = Boolean(parsed.accessToken || parsed.refreshToken);
    } catch {
      connected = false;
    }
  }
  return res.status(200).json({
    configured: cfg.configured,
    connected,
    scope: GMAIL_READONLY_SCOPE,
    redirectUri: cfg.redirectUri,
  });
}

async function getValidAccessToken(req: any, res: any, cfg: ReturnType<typeof getOAuthConfig>): Promise<StoredGmailToken | null> {
  const cookies = parseCookies(req.headers?.cookie);
  if (!cookies[TOKEN_COOKIE]) return null;
  let stored: StoredGmailToken;
  try {
    stored = JSON.parse(decryptField(cookies[TOKEN_COOKIE], getVaultSecret(), 'gmail-sync-token'));
  } catch {
    return null;
  }

  if (Date.now() < stored.expiresAt && stored.accessToken) return stored;
  if (!stored.refreshToken || !cfg.configured) return null;

  const refRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      refresh_token: stored.refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  const refJson: any = await refRes.json();
  if (!refRes.ok || !refJson.access_token) return null;

  const updated: StoredGmailToken = {
    accessToken: refJson.access_token,
    refreshToken: stored.refreshToken,
    expiresAt: Date.now() + (Number(refJson.expires_in || 3600) - 60) * 1000,
  };
  const encrypted = encryptField(JSON.stringify(updated), getVaultSecret(), 'gmail-sync-token');
  res.setHeader('Set-Cookie', buildCookie(TOKEN_COOKIE, encrypted, 60 * 60 * 24 * 30, cfg.isHttps));
  return updated;
}

export async function handleGmailRun(req: any, res: any) {
  const consentActive = req.headers?.['x-dpdp-gmail-consent'] === 'granted' || req.body?.consentGranted === true;
  if (!consentActive) {
    return res.status(403).json({
      error: 'DPDP Gmail Read-Only Sync consent is required before running sync.',
      code: 'CONSENT_REQUIRED',
    });
  }

  const cfg = getOAuthConfig(req);
  const tok = await getValidAccessToken(req, res, cfg);
  if (!tok) {
    return res.status(401).json({
      error: 'Gmail is not connected or token expired. Please reconnect Gmail Read-Only Sync.',
      code: 'NOT_CONNECTED',
      configured: cfg.configured,
    });
  }

  const query = 'newer_than:30d ("thank you for applying" OR "application received" OR "interview" OR "recruiter" OR "job application summary" OR "unfortunately" OR "offer letter")';
  const listUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=25&q=${encodeURIComponent(query)}`;
  const listRes = await fetch(listUrl, { headers: { Authorization: `Bearer ${tok.accessToken}` } });
  if (!listRes.ok) {
    return res.status(listRes.status === 401 ? 401 : 502).json({
      error: 'Failed to read Gmail messages. You may need to reconnect Gmail.',
      code: 'GMAIL_FETCH_FAILED',
    });
  }

  const listJson: any = await listRes.json();
  const ids: string[] = (listJson.messages || []).slice(0, 20).map((m: any) => String(m.id));
  const items: ParsedJobEmailItem[] = [];

  for (const id of ids) {
    const msgRes = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
      { headers: { Authorization: `Bearer ${tok.accessToken}` } },
    );
    if (!msgRes.ok) continue;
    const msgJson: any = await msgRes.json();
    const hdrs: { name: string; value: string }[] = msgJson.payload?.headers || [];
    const getH = (n: string) => hdrs.find((h) => h.name.toLowerCase() === n)?.value || '';
    const parsed = parseJobEmail({
      id,
      subject: getH('subject'),
      from: getH('from'),
      date: getH('date'),
      snippet: String(msgJson.snippet || ''),
    });
    items.push(...parsed);
  }

  return res.status(200).json({
    syncedAt: new Date().toISOString(),
    scannedMessages: ids.length,
    parsedCount: items.length,
    items,
  });
}

export async function handleGmailRevoke(req: any, res: any) {
  const cfg = getOAuthConfig(req);
  const cookies = parseCookies(req.headers?.cookie);
  let revokedAtGoogle = false;

  if (cookies[TOKEN_COOKIE]) {
    try {
      const stored = JSON.parse(decryptField(cookies[TOKEN_COOKIE], getVaultSecret(), 'gmail-sync-token')) as StoredGmailToken;
      const tokToRevoke = stored.refreshToken || stored.accessToken;
      if (tokToRevoke) {
        const rev = await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(tokToRevoke)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        });
        revokedAtGoogle = rev.ok;
      }
    } catch {
      // still clear cookie even if remote revoke fails
    }
  }

  res.setHeader('Set-Cookie', [
    buildCookie(TOKEN_COOKIE, '', 0, cfg.isHttps),
    buildCookie(STATE_COOKIE, '', 0, cfg.isHttps),
  ]);

  return res.status(200).json({
    revoked: true,
    revokedAtGoogle,
    consentStatus: 'withdrawn',
    at: new Date().toISOString(),
  });
}
