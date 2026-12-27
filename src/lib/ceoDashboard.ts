// Job Tracking Method — CEO Brief + COO Operations core data model, Golden Rules, & analytics engine.
// Free forever, no login required to learn the method; no data sold, ever. Akash Sync Agent.

import type { Job } from '../types';

export type TrackKind = 'grounded' | 'stretch' | 'startup' | 'wildcard';
export const TRACK_KINDS: TrackKind[] = ['grounded', 'stretch', 'startup', 'wildcard'];

export type StageKind = 'queued' | 'applied' | 'screening' | 'interview' | 'offer' | 'rejected' | 'closed';
export const STAGE_KINDS: StageKind[] = ['queued', 'applied', 'screening', 'interview', 'offer', 'rejected', 'closed'];

export type SourceAccountKind = 'user' | 'agent' | 'other_tool' | 'official_email' | 'sync_email';
export const SOURCE_ACCOUNT_KINDS: SourceAccountKind[] = ['user', 'agent', 'other_tool', 'official_email', 'sync_email'];

export type OwnerKind = 'user' | 'agent' | 'recruiter';
export const OWNER_KINDS: OwnerKind[] = ['user', 'agent', 'recruiter'];

export type QuadrantId = 'pursue_now' | 'quick_wins' | 'stretch_bets' | 'watch';
export type UserActionKind = 'portal_login' | 'password' | 'captcha' | 'decision';

export interface CeoApplication {
  id: string;
  company: string;
  role: string;
  location: string;
  track: TrackKind;
  stage: StageKind;
  sourceAccount: SourceAccountKind;
  source: string;
  appliedOn?: string; // YYYY-MM-DD
  followUpOn?: string; // YYYY-MM-DD
  lastContactOn?: string; // YYYY-MM-DD
  followUpsSent?: number; // 0, 1, or 2 (Day 4 & Day 10 cadence, then stop)
  nextStep: string;
  nextOwner: OwnerKind;
  score?: number; // Fit score 0..100
  attainability?: number; // Attainability score 0..100
  salaryLpa?: number;
  resumeVersion?: string;
  link?: string;
  confirmationEvidence?: string; // Required for Golden Rule 1 (Queued != applied)
  notes: string;
  aggregateBatch?: { count: number; label: string }; // Excluded from rates; shown transparently
  userActionRequired?: UserActionKind;
  belowSalaryFloor?: boolean;
  updatedAt: string;
}

export interface Touch {
  id: string;
  kind: 'referral' | 'recruiter' | 'profile_upgrade';
  company?: string;
  contact?: string;
  date: string; // YYYY-MM-DD
  notes: string;
}

export interface UserGoal {
  targetSalaryLpa?: number;
  salaryFloorLpa?: number;
  responseRateTargetPct?: number;
  dailyTargets: Record<TrackKind, number>;
  weeklyScreensTarget?: number;
  weeklyInterviewsTarget?: number;
  workAuthConfirmed?: boolean;
}

export interface CeoDashboardState {
  applications: CeoApplication[];
  touches: Touch[];
  goal: UserGoal;
  lastSyncedAt?: string;
  syncSource?: string;
}

export interface DashboardFilters {
  track?: TrackKind | '';
  stage?: StageKind | '';
  sourceAccount?: SourceAccountKind | '';
  nextOwner?: OwnerKind | '';
  quadrant?: QuadrantId | '';
}

export const DEFAULT_GOAL: UserGoal = {
  targetSalaryLpa: undefined,
  salaryFloorLpa: undefined,
  responseRateTargetPct: 25,
  dailyTargets: { grounded: 5, stretch: 3, startup: 2, wildcard: 1 },
  weeklyScreensTarget: 4,
  weeklyInterviewsTarget: 1,
  workAuthConfirmed: false,
};

export const EMPTY_CEO_STATE: CeoDashboardState = {
  applications: [],
  touches: [],
  goal: { ...DEFAULT_GOAL, dailyTargets: { ...DEFAULT_GOAL.dailyTargets } },
};

export const CEO_STORAGE_KEY = 'jaos_ceo_dashboard_v1';

// ── Golden Rule 5: Sensitive PII & Secret Sanitizer ──────────────────────────

const SENSITIVE_PATTERNS: { label: string; re: RegExp }[] = [
  { label: 'PAN number', re: /\b[A-Z]{5}[0-9]{4}[A-Z]\b/ },
  { label: 'Aadhaar number', re: /\b[2-9]\d{3}[\s-]?\d{4}[\s-]?\d{4}\b/ },
  { label: 'Password credential', re: /(?:password|passwd|pwd)\s*[:=]\s*\S+/i },
  { label: 'IFSC / bank detail', re: /\b[A-Z]{4}0[A-Z0-9]{6}\b/ },
  { label: 'Bank account number', re: /(?:account\s*(?:no|number|#)|a\/c)\s*[:=]?\s*\d{9,18}/i },
  { label: 'Payslip attachment/figure', re: /(?:payslip|salary\s*slip)\s*[:=]\s*\S+/i },
];

export function detectSensitiveData(text: string): string[] {
  if (!text) return [];
  const hits: string[] = [];
  for (const p of SENSITIVE_PATTERNS) {
    if (p.re.test(text)) hits.push(p.label);
  }
  return hits;
}

export function assertNoSensitiveData(fields: Record<string, unknown>): void {
  const found = new Set<string>();
  for (const val of Object.values(fields)) {
    if (typeof val === 'string') {
      for (const hit of detectSensitiveData(val)) found.add(hit);
    }
  }
  if (found.size > 0) {
    throw new Error(`Blocked by Golden Rule 5 (no sensitive PII/secrets in tracker): ${Array.from(found).join(', ')}`);
  }
}

// ── Golden Rule 2: Strict Deduplication ──────────────────────────────────────

export function normalizeText(s: string): string {
  return String(s || '')
    .toLowerCase()
    .replace(/\b(pvt|private|ltd|limited|inc|llc|corp|corporation|india|llp|technologies|tech)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function normalizeDedupeKey(company: string, role: string): string {
  return `${normalizeText(company)}::${normalizeText(role)}`;
}

export function normalizeUrlKey(url?: string): string {
  if (!url) return '';
  try {
    const u = new URL(url.trim());
    return `${u.hostname.replace(/^www\./, '').toLowerCase()}${u.pathname.replace(/\/+$/, '').toLowerCase()}`;
  } catch {
    return '';
  }
}

export function findDuplicate(apps: CeoApplication[], company: string, role: string, link?: string): CeoApplication | undefined {
  const key = normalizeDedupeKey(company, role);
  const urlKey = normalizeUrlKey(link);
  return apps.find((a) => {
    if (a.aggregateBatch) return false;
    if (normalizeDedupeKey(a.company, a.role) === key) return true;
    if (urlKey && normalizeUrlKey(a.link) === urlKey) return true;
    return false;
  });
}

// ── Golden Rule 1: Queued != Applied ─────────────────────────────────────────

export function isVerifiedApplied(app: CeoApplication): boolean {
  if (app.aggregateBatch) return false;
  if (app.stage === 'queued') return false;
  return Boolean(app.confirmationEvidence && app.confirmationEvidence.trim().length > 0);
}

export function isBelowSalaryFloor(app: CeoApplication, goal: UserGoal): boolean {
  if (typeof app.salaryLpa !== 'number' || typeof goal.salaryFloorLpa !== 'number') return false;
  return app.salaryLpa > 0 && goal.salaryFloorLpa > 0 && app.salaryLpa < goal.salaryFloorLpa;
}

// ── Date Helpers ─────────────────────────────────────────────────────────────

export function todayIso(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function addDaysIso(dateIso: string, days: number): string {
  const ms = Date.parse(dateIso + 'T00:00:00Z');
  if (Number.isNaN(ms)) return dateIso;
  return new Date(ms + days * 86400000).toISOString().slice(0, 10);
}

export function daysBetween(fromIso: string, toIso: string): number {
  const a = Date.parse(fromIso.slice(0, 10) + 'T00:00:00Z');
  const b = Date.parse(toIso.slice(0, 10) + 'T00:00:00Z');
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.floor((b - a) / 86400000);
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

// ── CRUD Actions ─────────────────────────────────────────────────────────────

export interface AddApplicationResult {
  state: CeoDashboardState;
  application: CeoApplication;
  duplicate: boolean;
  warnings: string[];
}

export function addApplication(
  state: CeoDashboardState,
  input: Omit<CeoApplication, 'id' | 'updatedAt' | 'belowSalaryFloor'> & { id?: string },
  nowIso = new Date().toISOString(),
): AddApplicationResult {
  assertNoSensitiveData(input as unknown as Record<string, unknown>);
  const warnings: string[] = [];
  const company = input.company.trim();
  const role = input.role.trim();
  if (!company || !role) throw new Error('Company and role are required.');

  const existing = !input.aggregateBatch ? findDuplicate(state.applications, company, role, input.link) : undefined;
  if (existing) {
    return {
      state,
      application: existing,
      duplicate: true,
      warnings: [`Duplicate skipped: ${company} — ${role} is already tracked.`],
    };
  }

  let stage: StageKind = input.stage || 'queued';
  const evidence = (input.confirmationEvidence || '').trim();
  if (!input.aggregateBatch && stage === 'applied' && !evidence) {
    stage = 'queued';
    warnings.push('Golden Rule 1: Queued != applied. Kept as "queued" until confirmation evidence (email/screen) is recorded.');
  }

  const appliedOn = stage !== 'queued' ? (input.appliedOn || nowIso.slice(0, 10)) : input.appliedOn;
  const followUpOn = input.followUpOn || (stage === 'applied' && appliedOn ? addDaysIso(appliedOn, 4) : undefined);

  const app: CeoApplication = {
    ...input,
    id: input.id || makeId('app'),
    company,
    role,
    location: (input.location || '').trim(),
    track: input.track || 'grounded',
    stage,
    sourceAccount: input.sourceAccount || 'user',
    source: (input.source || 'Direct').trim(),
    appliedOn,
    followUpOn,
    lastContactOn: input.lastContactOn || appliedOn,
    followUpsSent: input.followUpsSent ?? 0,
    nextStep: (input.nextStep || (stage === 'queued' ? 'Submit on official portal & save confirmation' : 'Check for reply on Day 4')).trim(),
    nextOwner: input.nextOwner || (input.userActionRequired ? 'user' : 'agent'),
    confirmationEvidence: evidence || undefined,
    notes: (input.notes || '').trim(),
    belowSalaryFloor: isBelowSalaryFloor(input as CeoApplication, state.goal),
    updatedAt: nowIso,
  };

  if (app.belowSalaryFloor) {
    warnings.push(`Golden Rule 4: Salary (${app.salaryLpa} LPA) is below your floor (${state.goal.salaryFloorLpa} LPA).`);
  }

  return {
    state: {
      ...state,
      applications: [app, ...state.applications],
    },
    application: app,
    duplicate: false,
    warnings,
  };
}

export function updateApplication(
  state: CeoDashboardState,
  id: string,
  patch: Partial<CeoApplication>,
  nowIso = new Date().toISOString(),
): CeoDashboardState {
  assertNoSensitiveData(patch as unknown as Record<string, unknown>);
  return {
    ...state,
    applications: state.applications.map((a) => {
      if (a.id !== id) return a;
      const merged: CeoApplication = { ...a, ...patch, updatedAt: nowIso };
      if (!merged.aggregateBatch && merged.stage === 'applied' && !(merged.confirmationEvidence || '').trim()) {
        merged.stage = 'queued';
      }
      merged.belowSalaryFloor = isBelowSalaryFloor(merged, state.goal);
      return merged;
    }),
  };
}

export function setApplicationStage(
  state: CeoDashboardState,
  id: string,
  stage: StageKind,
  confirmationEvidence?: string,
  nowIso = new Date().toISOString(),
): CeoDashboardState {
  const existing = state.applications.find((a) => a.id === id);
  if (!existing) return state;
  const ev = (confirmationEvidence ?? existing.confirmationEvidence ?? '').trim();
  const patch: Partial<CeoApplication> = {
    stage,
    confirmationEvidence: ev || undefined,
    lastContactOn: nowIso.slice(0, 10),
  };
  if (stage !== 'queued' && !existing.appliedOn) {
    patch.appliedOn = nowIso.slice(0, 10);
  }
  if (stage === 'applied' && !existing.followUpOn) {
    patch.followUpOn = addDaysIso(patch.appliedOn || nowIso.slice(0, 10), 4);
  }
  return updateApplication(state, id, patch, nowIso);
}

export function logFollowUpSent(
  state: CeoDashboardState,
  id: string,
  nowIso = new Date().toISOString(),
): CeoDashboardState {
  const existing = state.applications.find((a) => a.id === id);
  if (!existing) return state;
  const sent = (existing.followUpsSent || 0) + 1;
  const today = nowIso.slice(0, 10);
  // Day 4 and Day 10 cadence, then stop (after 2 follow-ups, no more auto-chases)
  const nextFollowUp = sent === 1 ? addDaysIso(today, 6) : undefined;
  const nextStep = sent >= 2
    ? 'Follow-up cadence complete (Day 4 & Day 10 sent) — stop chasing'
    : 'Wait for recruiter reply; final Day 10 chase if silent';
  return updateApplication(state, id, {
    followUpsSent: sent,
    lastContactOn: today,
    followUpOn: nextFollowUp,
    nextOwner: sent >= 2 ? 'recruiter' : 'recruiter',
    nextStep,
    notes: existing.notes
      ? `${existing.notes} | Follow-up #${sent} logged on ${today}`
      : `Follow-up #${sent} logged on ${today}`,
  }, nowIso);
}

export function deleteApplication(state: CeoDashboardState, id: string): CeoDashboardState {
  return {
    ...state,
    applications: state.applications.filter((a) => a.id !== id),
  };
}

export function logTouch(
  state: CeoDashboardState,
  input: Omit<Touch, 'id'> & { id?: string },
): CeoDashboardState {
  assertNoSensitiveData(input as unknown as Record<string, unknown>);
  const touch: Touch = {
    id: input.id || makeId('touch'),
    kind: input.kind,
    company: input.company?.trim(),
    contact: input.contact?.trim(),
    date: input.date || todayIso(),
    notes: (input.notes || '').trim(),
  };
  return {
    ...state,
    touches: [touch, ...state.touches],
  };
}

// ── One-Time seedFromTracker Importer (JSON, CSV, Markdown Table) ────────────

export interface SeedImportResult {
  state: CeoDashboardState;
  imported: number;
  duplicatesSkipped: number;
  blockedPii: number;
  warnings: string[];
}

function mapTrack(raw?: string): TrackKind {
  const s = (raw || '').toLowerCase();
  if (s.includes('stretch') || s.includes('mission') || s.includes('track 2')) return 'stretch';
  if (s.includes('startup') || s.includes('vc')) return 'startup';
  if (s.includes('wild') || s.includes('adjacent')) return 'wildcard';
  return 'grounded';
}

function mapStage(raw?: string, evidence?: string): StageKind {
  const s = (raw || '').toLowerCase();
  if (s.includes('offer')) return 'offer';
  if (s.includes('interview')) return 'interview';
  if (s.includes('screen') || s.includes('shortlist') || s.includes('call')) return 'screening';
  if (s.includes('reject')) return 'rejected';
  if (s.includes('close') || s.includes('withdraw') || s.includes('ghost')) return 'closed';
  if (s.includes('queue') || s.includes('block') || s.includes('saved') || s.includes('draft')) return 'queued';
  if (s.includes('applied') || s.includes('confirm') || s.includes('submit')) {
    return (evidence || '').trim() ? 'applied' : 'queued';
  }
  return (evidence || '').trim() ? 'applied' : 'queued';
}

function mapSourceAccount(raw?: string): SourceAccountKind {
  const s = (raw || '').toLowerCase();
  if (s.includes('sync') || s.includes('demo') || s.includes('sharmatakash2')) return 'sync_email';
  if (s.includes('official') || s.includes('adv.')) return 'official_email';
  if (s.includes('grok') || s.includes('agent')) return 'agent';
  if (s.includes('eevee') || s.includes('tool') || s.includes('other')) return 'other_tool';
  return 'user';
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
      else inQ = !inQ;
    } else if (ch === ',' && !inQ) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseRawRows(rawText: string): Record<string, string>[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  // 1. JSON array or { applications: [...] }
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const arr = Array.isArray(parsed) ? parsed : Array.isArray(parsed.applications) ? parsed.applications : [];
      return arr.filter((x: unknown) => x && typeof x === 'object').map((x: Record<string, unknown>) => {
        const row: Record<string, string> = {};
        for (const [k, v] of Object.entries(x)) row[k.toLowerCase()] = v == null ? '' : String(v);
        return row;
      });
    } catch {
      // fall through
    }
  }

  const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  // 2. Markdown table (e.g. grok-export-for-eevee.md)
  const mdLines = lines.filter((l) => l.startsWith('|') && l.endsWith('|'));
  if (mdLines.length >= 3) {
    const headerCells = mdLines[0].slice(1, -1).split('|').map((c) => c.trim().toLowerCase());
    const rows: Record<string, string>[] = [];
    for (let i = 1; i < mdLines.length; i++) {
      const rawCells = mdLines[i].slice(1, -1).split('|').map((c) => c.trim());
      if (rawCells.every((c) => /^:?-+:?$/.test(c))) continue;
      if (rawCells.length < 2) continue;
      const row: Record<string, string> = {};
      headerCells.forEach((h, idx) => { row[h] = rawCells[idx] || ''; });
      rows.push(row);
    }
    if (rows.length > 0) return rows;
  }

  // 3. CSV
  if (lines.length >= 2 && lines[0].includes(',')) {
    const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
    const rows: Record<string, string>[] = [];
    for (let i = 1; i < lines.length; i++) {
      const vals = parseCsvLine(lines[i]);
      const row: Record<string, string> = {};
      headers.forEach((h, idx) => { row[h] = vals[idx] || ''; });
      rows.push(row);
    }
    return rows;
  }

  return [];
}

function pickField(row: Record<string, string>, keys: string[]): string {
  for (const k of keys) {
    for (const rk of Object.keys(row)) {
      if (rk === k || rk.includes(k)) {
        const v = row[rk]?.trim();
        if (v && v !== '-' && v.toLowerCase() !== 'unknown' && v.toLowerCase() !== 'n/a') return v;
      }
    }
  }
  return '';
}

export function seedFromTracker(
  state: CeoDashboardState,
  rawText: string,
  nowIso = new Date().toISOString(),
): SeedImportResult {
  const rows = parseRawRows(rawText);
  let cur = state;
  let imported = 0;
  let duplicatesSkipped = 0;
  let blockedPii = 0;
  const warnings: string[] = [];

  for (const row of rows) {
    const company = pickField(row, ['company', 'employer', 'organization']);
    const role = pickField(row, ['role', 'title', 'position']);
    if (!company || !role) continue;

    const evidence = pickField(row, ['confirmation', 'evidence']);
    const statusRaw = pickField(row, ['stage', 'status']);
    const salaryRaw = pickField(row, ['salary', 'ctc', 'lpa']);
    const salaryNum = salaryRaw ? Number((salaryRaw.match(/\d+(?:\.\d+)?/) || [])[0]) : undefined;
    const scoreRaw = pickField(row, ['score', 'fit']);
    const scoreNum = scoreRaw ? Number((scoreRaw.match(/\d+/) || [])[0]) : undefined;
    const attRaw = pickField(row, ['attainability', 'chance']);
    const attNum = attRaw ? Number((attRaw.match(/\d+/) || [])[0]) : undefined;
    const dateRaw = pickField(row, ['appliedon', 'date', 'applied']);
    const dateIso = /\d{4}-\d{2}-\d{2}/.test(dateRaw) ? (dateRaw.match(/\d{4}-\d{2}-\d{2}/) || [])[0] : undefined;

    try {
      const res = addApplication(cur, {
        company,
        role,
        location: pickField(row, ['location', 'city']) || 'Remote / India',
        track: mapTrack(pickField(row, ['track', 'category'])),
        stage: mapStage(statusRaw, evidence),
        sourceAccount: mapSourceAccount(pickField(row, ['sourceaccount', 'email used', 'account'])),
        source: pickField(row, ['source', 'ats', 'portal']) || 'Tracker import',
        appliedOn: dateIso,
        nextStep: pickField(row, ['nextstep', 'next step']) || 'Review status & follow up if silent',
        nextOwner: 'agent',
        score: Number.isFinite(scoreNum) ? Math.min(100, Math.max(0, scoreNum!)) : undefined,
        attainability: Number.isFinite(attNum) ? Math.min(100, Math.max(0, attNum!)) : undefined,
        salaryLpa: Number.isFinite(salaryNum) ? salaryNum : undefined,
        resumeVersion: pickField(row, ['resume']),
        link: pickField(row, ['link', 'url']),
        confirmationEvidence: evidence || undefined,
        notes: pickField(row, ['notes', 'screening']) || 'Imported via seedFromTracker',
      }, nowIso);
      if (res.duplicate) {
        duplicatesSkipped++;
      } else {
        cur = res.state;
        imported++;
      }
    } catch (e: unknown) {
      blockedPii++;
      warnings.push(`Row "${company} — ${role}": ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  return {
    state: { ...cur, lastSyncedAt: nowIso, syncSource: 'Tracker import' },
    imported,
    duplicatesSkipped,
    blockedPii,
    warnings,
  };
}

/** Bridge existing JobOS localStorage jobs into CEO Dashboard without duplicating. */
export function syncFromJobOsJobs(state: CeoDashboardState, jobs: Job[]): CeoDashboardState {
  let cur = state;
  for (const j of jobs) {
    if (!j.company || !j.title) continue;
    const stageMap: Record<string, StageKind> = {
      Saved: 'queued',
      Applied: 'applied',
      Screening: 'screening',
      Interviewing: 'interview',
      Offer: 'offer',
      Accepted: 'offer',
      Rejected: 'rejected',
      Withdrawn: 'closed',
    };
    const rawStage = stageMap[j.status] || 'queued';
    const evidence = j.appliedAt ? `Logged in JobOS on ${j.appliedAt}` : undefined;
    try {
      const res = addApplication(cur, {
        company: j.company,
        role: j.title,
        location: j.found?.location || 'India / Remote',
        track: 'grounded',
        stage: rawStage === 'applied' && !evidence ? 'queued' : rawStage,
        sourceAccount: 'user',
        source: j.source || 'JobOS Workspace',
        appliedOn: j.appliedAt,
        followUpOn: j.nextAction?.due,
        followUpsSent: j.followUpsSent || 0,
        nextStep: j.nextAction?.text || 'Review application status',
        nextOwner: 'user',
        score: j.score?.score ?? j.found?.fit?.score,
        attainability: j.found?.rubric?.total ?? (j.score?.score ? Math.min(95, Math.round(j.score.score * 0.9)) : undefined),
        salaryLpa: j.offerAmount || j.salaryMax || j.salaryMin,
        link: j.url,
        confirmationEvidence: evidence,
        notes: j.notes || '',
      });
      if (!res.duplicate) cur = res.state;
    } catch {
      // skip rows with sensitive strings
    }
  }
  return cur;
}

// ── 2x2 Fit vs Attainability Quadrants ───────────────────────────────────────

export function getQuadrant(score?: number, attainability?: number): QuadrantId | null {
  if (typeof score !== 'number' || typeof attainability !== 'number') return null;
  const highFit = score >= 65;
  const highAtt = attainability >= 60;
  if (highFit && highAtt) return 'pursue_now';
  if (!highFit && highAtt) return 'quick_wins';
  if (highFit && !highAtt) return 'stretch_bets';
  return 'watch';
}

// ── Dashboard Analytics Engine (getDashboard) ────────────────────────────────

export interface PieSlice {
  key: string;
  label: string;
  count: number;
  pct: number;
  color: string;
}

export interface MatrixPoint {
  id: string;
  company: string;
  role: string;
  score: number;
  attainability: number;
  quadrant: QuadrantId;
  stage: StageKind;
  track: TrackKind;
}

export interface ActionItem {
  application: CeoApplication;
  group: 'owner_todo' | 'waiting_recruiter' | 'user_click';
  dueDate: string;
  overdue: boolean;
  reason: string;
  lastEvent: string;
}

export interface CoachRisk {
  id: string;
  severity: 'high' | 'medium' | 'low';
  headline: string;
  detail: string;
}

export interface FunnelStep {
  stage: 'queued' | 'applied' | 'screening' | 'interview' | 'offer';
  count: number;
  conversionPct: number | null;
}

export interface CategoryTargetRow {
  track: TrackKind;
  actual: number;
  dailyTarget: number;
  weeklyTarget: number;
  pctOfWeekly: number;
}

export interface WeeklyTrendPoint {
  weekLabel: string;
  weekStart: string;
  applications: number;
  responses: number;
}

export interface DashboardView {
  asOfDate: string;
  lastSyncedAt?: string;
  filteredCount: number;
  totalRowCount: number;
  aggregateBatches: { count: number; label: string }[];
  kpis: {
    trackedVerified: number;
    queuedCount: number;
    inInterview: number;
    responseRatePct: number;
    respondedCount: number;
    responseDenominator: number;
    responseTargetPct?: number;
    responseDeltaPct?: number;
    actionsDueCount: number;
    overdueCount: number;
  };
  verdictLine: string;
  statusLines: {
    whatIsRunning: string;
    howItIsRunning: string;
    whatIsNeeded: string;
  };
  pies: {
    stage: { headline: string; total: number; slices: PieSlice[] };
    track: { headline: string; total: number; slices: PieSlice[] };
    source: { headline: string; total: number; slices: PieSlice[] };
  };
  matrix: {
    headline: string;
    points: MatrixPoint[];
    quadrantCounts: Record<QuadrantId, number>;
  };
  funnel: FunnelStep[];
  categoryVsTarget: CategoryTargetRow[];
  weeklyTrend: WeeklyTrendPoint[];
  actions: {
    ownerTodo: ActionItem[];
    waitingRecruiter: ActionItem[];
    userClick: ActionItem[];
  };
  coachRisks: CoachRisk[];
  biggestRisk: CoachRisk | null;
  rows: CeoApplication[];
}

const STAGE_COLORS: Record<StageKind, string> = {
  queued: '#8C96A5',
  applied: '#0F1E36',
  screening: '#1D6F72',
  interview: '#2B8A6E',
  offer: '#B87333',
  rejected: '#9E4B4B',
  closed: '#B8BFC9',
};

const TRACK_COLORS: Record<TrackKind, string> = {
  grounded: '#0F1E36',
  stretch: '#1D6F72',
  startup: '#5A6B82',
  wildcard: '#B87333',
};

const SOURCE_COLORS: Record<SourceAccountKind, string> = {
  user: '#0F1E36',
  agent: '#1D6F72',
  other_tool: '#5A6B82',
  official_email: '#2B8A6E',
  sync_email: '#B87333',
};

export function applyFilters(apps: CeoApplication[], filters: DashboardFilters): CeoApplication[] {
  return apps.filter((a) => {
    if (a.aggregateBatch) return false;
    if (filters.track && a.track !== filters.track) return false;
    if (filters.stage && a.stage !== filters.stage) return false;
    if (filters.sourceAccount && a.sourceAccount !== filters.sourceAccount) return false;
    if (filters.nextOwner && a.nextOwner !== filters.nextOwner) return false;
    if (filters.quadrant) {
      const q = getQuadrant(a.score, a.attainability);
      if (q !== filters.quadrant) return false;
    }
    return true;
  });
}

export function getDashboard(
  state: CeoDashboardState,
  filters: DashboardFilters = {},
  nowIso = new Date().toISOString(),
): DashboardView {
  const today = nowIso.slice(0, 10);
  const aggregateBatches = state.applications
    .filter((a) => Boolean(a.aggregateBatch))
    .map((a) => a.aggregateBatch!);

  const allRowApps = state.applications.filter((a) => !a.aggregateBatch);
  const rows = applyFilters(state.applications, filters);

  const verifiedApplied = rows.filter(isVerifiedApplied);
  const queuedRows = rows.filter((a) => a.stage === 'queued' || !isVerifiedApplied(a));
  const inInterviewRows = rows.filter((a) => a.stage === 'screening' || a.stage === 'interview');
  const respondedRows = verifiedApplied.filter(
    (a) => a.stage === 'screening' || a.stage === 'interview' || a.stage === 'offer' || a.stage === 'rejected',
  );

  const responseDenom = verifiedApplied.length;
  const responseRatePct = responseDenom > 0 ? Math.round((respondedRows.length / responseDenom) * 100) : 0;
  const responseTargetPct = state.goal.responseRateTargetPct;
  const responseDeltaPct = typeof responseTargetPct === 'number' ? responseRatePct - responseTargetPct : undefined;

  // ── Action Needed (3 Plain Groups, Day 4 & Day 10 Cadence) ──────────────
  const ownerTodo: ActionItem[] = [];
  const waitingRecruiter: ActionItem[] = [];
  const userClick: ActionItem[] = [];

  for (const app of rows) {
    if (app.stage === 'rejected' || app.stage === 'closed' || app.stage === 'offer') continue;

    const lastRef = app.lastContactOn || app.appliedOn || app.updatedAt.slice(0, 10);
    const silentDays = Math.max(0, daysBetween(lastRef, today));
    const silentLabel = silentDays >= 14
      ? `${Math.floor(silentDays / 7)} weeks silent since ${app.confirmationEvidence ? 'confirmation' : 'last update'}`
      : silentDays > 0
        ? `${silentDays}d since last contact`
        : 'Updated today';

    // Group 3: Your click / decision
    if (app.userActionRequired || (app.stage === 'queued' && app.nextOwner === 'user')) {
      const reasonMap: Record<UserActionKind, string> = {
        portal_login: 'Portal login required by you',
        password: 'Account password creation needed',
        captcha: 'CAPTCHA / human check on portal',
        decision: 'Your decision needed before proceeding',
      };
      const due = app.followUpOn || today;
      userClick.push({
        application: app,
        group: 'user_click',
        dueDate: due,
        overdue: due < today,
        reason: app.userActionRequired ? reasonMap[app.userActionRequired] : 'Queued for your portal submission',
        lastEvent: app.confirmationEvidence || silentLabel,
      });
      continue;
    }

    const sent = app.followUpsSent || 0;
    // Compute Day 4 / Day 10 due date if not explicitly set
    const computedDue = app.followUpOn
      || (app.stage === 'applied' && app.appliedOn && sent === 0 ? addDaysIso(app.appliedOn, 4)
        : app.stage === 'applied' && app.appliedOn && sent === 1 ? addDaysIso(app.appliedOn, 10)
          : undefined);

    if (sent >= 2) {
      // Cadence finished after Day 4 and Day 10 — do not over-chase
      continue;
    }

    if (computedDue && computedDue <= today) {
      const cadenceReason = sent === 0
        ? (silentDays >= 14 ? silentLabel : 'Day 4 follow-up due')
        : 'Day 10 final follow-up due (then stop)';
      ownerTodo.push({
        application: app,
        group: 'owner_todo',
        dueDate: computedDue,
        overdue: computedDue < today,
        reason: cadenceReason,
        lastEvent: app.confirmationEvidence || silentLabel,
      });
    } else if (sent > 0 && computedDue && computedDue > today) {
      waitingRecruiter.push({
        application: app,
        group: 'waiting_recruiter',
        dueDate: computedDue,
        overdue: false,
        reason: `Follow-up #${sent} sent — next chase on ${computedDue}`,
        lastEvent: silentLabel,
      });
    } else if (app.nextOwner === 'recruiter' && computedDue) {
      waitingRecruiter.push({
        application: app,
        group: 'waiting_recruiter',
        dueDate: computedDue,
        overdue: false,
        reason: `Waiting on recruiter — chase on ${computedDue}`,
        lastEvent: app.confirmationEvidence || silentLabel,
      });
    }
  }

  ownerTodo.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  waitingRecruiter.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  userClick.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const actionsDueCount = ownerTodo.length + userClick.length;
  const overdueCount = ownerTodo.filter((x) => x.overdue).length + userClick.filter((x) => x.overdue).length;

  // ── 3 Small Pie Charts ──────────────────────────────────────────────────
  const buildPie = <T extends string>(
    keys: T[],
    getter: (a: CeoApplication) => T,
    colors: Record<T, string>,
    labels: Record<T, string>,
  ): PieSlice[] => {
    const counts = new Map<T, number>();
    for (const r of rows) {
      const k = getter(r);
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    const total = rows.length || 1;
    return keys
      .map((k) => ({
        key: k,
        label: labels[k],
        count: counts.get(k) || 0,
        pct: Math.round(((counts.get(k) || 0) / total) * 100),
        color: colors[k],
      }))
      .filter((s) => s.count > 0)
      .sort((a, b) => b.count - a.count);
  };

  const stageLabels: Record<StageKind, string> = {
    queued: 'Queued', applied: 'Applied', screening: 'Screening', interview: 'Interview', offer: 'Offer', rejected: 'Rejected', closed: 'Closed',
  };
  const trackLabels: Record<TrackKind, string> = {
    grounded: 'Grounded', stretch: 'Stretch', startup: 'Startup', wildcard: 'Wildcard',
  };
  const sourceLabels: Record<SourceAccountKind, string> = {
    user: 'User', agent: 'Agent', other_tool: 'Other tool', official_email: 'Official email', sync_email: 'Sync email',
  };

  const stageSlices = buildPie(STAGE_KINDS, (a) => a.stage, STAGE_COLORS, stageLabels);
  const trackSlices = buildPie(TRACK_KINDS, (a) => a.track, TRACK_COLORS, trackLabels);
  const sourceSlices = buildPie(SOURCE_ACCOUNT_KINDS, (a) => a.sourceAccount, SOURCE_COLORS, sourceLabels);

  const topStage = stageSlices[0];
  const topTrack = trackSlices[0];
  const topSource = sourceSlices[0];

  const stageHeadline = responseDenom > 0 && typeof responseTargetPct === 'number'
    ? `Response rate is ${responseRatePct}% — ${responseRatePct >= responseTargetPct ? 'at/above' : 'below'} the ${responseTargetPct}% target`
    : topStage
      ? `${topStage.pct}% of tracked roles are in ${topStage.label} (n=${topStage.count}/${rows.length})`
      : 'No applications tracked yet';

  const trackHeadline = topTrack
    ? `${topTrack.label} leads track mix at ${topTrack.pct}% (n=${topTrack.count}/${rows.length})`
    : 'No track distribution yet';

  const sourceHeadline = topSource
    ? `${topSource.label} drives ${topSource.pct}% of applications (n=${topSource.count}/${rows.length})`
    : 'No source account data yet';

  // ── Hero 2x2 Fit vs Attainability Matrix ────────────────────────────────
  const points: MatrixPoint[] = [];
  const quadrantCounts: Record<QuadrantId, number> = { pursue_now: 0, quick_wins: 0, stretch_bets: 0, watch: 0 };
  for (const r of rows) {
    const q = getQuadrant(r.score, r.attainability);
    if (!q) continue;
    quadrantCounts[q]++;
    points.push({
      id: r.id,
      company: r.company,
      role: r.role,
      score: r.score!,
      attainability: r.attainability!,
      quadrant: q,
      stage: r.stage,
      track: r.track,
    });
  }
  const matrixHeadline = points.length > 0
    ? `${quadrantCounts.pursue_now} of ${points.length} scored roles sit in "Pursue now" — focus follow-ups here`
    : 'Add Fit & Attainability scores to plot your 2x2 priority matrix';

  // ── Funnel ──────────────────────────────────────────────────────────────
  const countQueued = rows.length;
  const countApplied = verifiedApplied.length;
  const countScreening = verifiedApplied.filter((a) => ['screening', 'interview', 'offer'].includes(a.stage)).length;
  const countInterview = verifiedApplied.filter((a) => ['interview', 'offer'].includes(a.stage)).length;
  const countOffer = verifiedApplied.filter((a) => a.stage === 'offer').length;

  const pctOf = (num: number, den: number) => (den > 0 ? Math.round((num / den) * 100) : 0);
  const funnel: FunnelStep[] = [
    { stage: 'queued', count: countQueued, conversionPct: null },
    { stage: 'applied', count: countApplied, conversionPct: pctOf(countApplied, countQueued) },
    { stage: 'screening', count: countScreening, conversionPct: pctOf(countScreening, countApplied) },
    { stage: 'interview', count: countInterview, conversionPct: pctOf(countInterview, countScreening) },
    { stage: 'offer', count: countOffer, conversionPct: pctOf(countOffer, countInterview) },
  ];

  // ── Category vs Target Bars ─────────────────────────────────────────────
  const categoryVsTarget: CategoryTargetRow[] = TRACK_KINDS.map((track) => {
    const actual = rows.filter((a) => a.track === track).length;
    const dailyTarget = state.goal.dailyTargets?.[track] ?? DEFAULT_GOAL.dailyTargets[track];
    const weeklyTarget = dailyTarget * 5;
    return {
      track,
      actual,
      dailyTarget,
      weeklyTarget,
      pctOfWeekly: weeklyTarget > 0 ? Math.min(100, Math.round((actual / weeklyTarget) * 100)) : 0,
    };
  });

  // ── Weekly Trend (last 6 weeks) ─────────────────────────────────────────
  const weeklyTrend: WeeklyTrendPoint[] = [];
  for (let w = 5; w >= 0; w--) {
    const start = addDaysIso(today, -((w + 1) * 7 - 1));
    const end = addDaysIso(today, -(w * 7));
    const weekApps = verifiedApplied.filter((a) => a.appliedOn && a.appliedOn >= start && a.appliedOn <= end);
    const weekResps = weekApps.filter((a) => ['screening', 'interview', 'offer', 'rejected'].includes(a.stage));
    weeklyTrend.push({
      weekLabel: start.slice(5),
      weekStart: start,
      applications: weekApps.length,
      responses: weekResps.length,
    });
  }

  // ── Coach Audit (Standing Risks / Loopholes) ────────────────────────────
  const coachRisks: CoachRisk[] = [];

  if (!state.lastSyncedAt) {
    coachRisks.push({
      id: 'stale_never',
      severity: 'high',
      headline: 'Dashboard has not been synced yet — numbers may be stale',
      detail: 'Connect Gmail Read-Only Sync or import your tracker so confirmations stay current.',
    });
  } else {
    const hoursOld = (Date.parse(nowIso) - Date.parse(state.lastSyncedAt)) / 3600000;
    if (hoursOld > 48) {
      coachRisks.push({
        id: 'stale_48h',
        severity: 'high',
        headline: `Tracker data is ${Math.round(hoursOld / 24)} days stale — sync before chasing`,
        detail: 'Check for replies before every follow-up so you never double-email a recruiter.',
      });
    }
  }

  if (aggregateBatches.length > 0) {
    const aggTotal = aggregateBatches.reduce((s, b) => s + b.count, 0);
    coachRisks.push({
      id: 'unverified_aggregates',
      severity: 'high',
      headline: `${aggTotal} applications sit in unverified aggregate batches (excluded from rates)`,
      detail: 'Import row-level confirmation evidence so these roles can enter your verified funnel.',
    });
  }

  const weekAgo = addDaysIso(today, -7);
  const recentTouches = state.touches.filter((t) => t.date >= weekAgo);
  if (recentTouches.length === 0) {
    coachRisks.push({
      id: 'zero_referrals',
      severity: 'high',
      headline: 'Zero referral or recruiter touches logged in the last 7 days',
      detail: 'Operating rhythm target is ~5 personalised referral/recruiter touches per week.',
    });
  }

  if (!state.goal.salaryFloorLpa || !state.goal.workAuthConfirmed) {
    coachRisks.push({
      id: 'unconfirmed_goal',
      severity: 'medium',
      headline: 'Salary floor or work authorisation is unconfirmed in UserGoal',
      detail: 'Set your floor and confirm truthful work authorisation so every application stays compliant.',
    });
  }

  if (queuedRows.length > 0) {
    coachRisks.push({
      id: 'queued_unverified',
      severity: 'medium',
      headline: `${queuedRows.length} queued role(s) lack confirmation evidence (not counted as applied)`,
      detail: 'Golden Rule 1: Queued != applied. Record email or screen confirmation to verify.',
    });
  }

  const uniqueSources = new Set(allRowApps.map((a) => a.sourceAccount));
  if (uniqueSources.size >= 2 && !state.lastSyncedAt) {
    coachRisks.push({
      id: 'multi_tool_dup',
      severity: 'medium',
      headline: 'Multiple source accounts active without shared nightly dedupe sync',
      detail: 'Use the MCP list_dedupe_keys endpoint or Gmail nightly digest sync to prevent duplicate applications.',
    });
  }

  if (responseDenom >= 5 && typeof responseTargetPct === 'number' && responseRatePct < responseTargetPct) {
    coachRisks.push({
      id: 'low_response_rate',
      severity: 'medium',
      headline: `Response rate (${responseRatePct}%) is below your ${responseTargetPct}% target`,
      detail: 'If two weeks stay below target, refine headline, title band, or salary positioning rather than blindly doubling volume.',
    });
  }

  const biggestRisk = coachRisks[0] || null;

  // ── Verdict Line & 3 Plain Status Lines ─────────────────────────────────
  const goalStr = state.goal.targetSalaryLpa
    ? `Target ${state.goal.targetSalaryLpa} LPA`
    : 'Goal: CEO-grade job search';
  const progressStr = `${verifiedApplied.length} verified applied, ${inInterviewRows.length} in interview (${responseRatePct}% response)`;
  const riskStr = biggestRisk ? `Biggest risk: ${biggestRisk.headline}` : 'No critical loopholes detected today';
  const verdictLine = `${goalStr} · ${progressStr} · ${riskStr}.`;

  const whatIsRunning = `${verifiedApplied.length} verified applications across ${trackSlices.length || 0} tracks (${queuedRows.length} queued, ${recentTouches.length} referral/recruiter touches this week).`;
  const howItIsRunning = responseDenom > 0
    ? `${responseRatePct}% response rate (n=${respondedRows.length}/${responseDenom}) and ${inInterviewRows.length} active interview/screening loop(s)${typeof responseTargetPct === 'number' ? ` vs ${responseTargetPct}% target` : ''}.`
    : 'Waiting for first confirmed applications with evidence to measure response rate.';
  const whatIsNeeded = actionsDueCount > 0
    ? `${ownerTodo.length} follow-up(s) due for owner/agent and ${userClick.length} item(s) waiting for your click/decision.`
    : 'No overdue actions today — focus on high-fit "Pursue now" roles and weekly referral touches.';

  return {
    asOfDate: today,
    lastSyncedAt: state.lastSyncedAt,
    filteredCount: rows.length,
    totalRowCount: allRowApps.length,
    aggregateBatches,
    kpis: {
      trackedVerified: verifiedApplied.length,
      queuedCount: queuedRows.length,
      inInterview: inInterviewRows.length,
      responseRatePct,
      respondedCount: respondedRows.length,
      responseDenominator: responseDenom,
      responseTargetPct,
      responseDeltaPct,
      actionsDueCount,
      overdueCount,
    },
    verdictLine,
    statusLines: { whatIsRunning, howItIsRunning, whatIsNeeded },
    pies: {
      stage: { headline: stageHeadline, total: rows.length, slices: stageSlices },
      track: { headline: trackHeadline, total: rows.length, slices: trackSlices },
      source: { headline: sourceHeadline, total: rows.length, slices: sourceSlices },
    },
    matrix: {
      headline: matrixHeadline,
      points,
      quadrantCounts,
    },
    funnel,
    categoryVsTarget,
    weeklyTrend,
    actions: { ownerTodo, waitingRecruiter, userClick },
    coachRisks,
    biggestRisk,
    rows,
  };
}

// ── Export Helpers (JSON & CSV) ──────────────────────────────────────────────

export function exportDashboardJson(state: CeoDashboardState): string {
  return JSON.stringify({
    app: 'Job Acquisition OS — CEO Brief + COO Operations',
    exportedAt: new Date().toISOString(),
    ...state,
  }, null, 2);
}

function csvCell(v: unknown): string {
  const s = v == null ? '' : String(v);
  // Neutralize formula injection (=, +, -, @)
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function exportDashboardCsv(state: CeoDashboardState): string {
  const headers = [
    'Company', 'Role', 'Location', 'Track', 'Stage', 'Source Account', 'Source',
    'Applied On', 'Follow-Up On', 'Next Step', 'Next Owner', 'Fit Score',
    'Attainability', 'Salary LPA', 'Resume Version', 'Link', 'Confirmation Evidence', 'Notes',
  ];
  const lines = [headers.map(csvCell).join(',')];
  for (const a of state.applications) {
    if (a.aggregateBatch) continue;
    lines.push([
      a.company, a.role, a.location, a.track, a.stage, a.sourceAccount, a.source,
      a.appliedOn, a.followUpOn, a.nextStep, a.nextOwner, a.score,
      a.attainability, a.salaryLpa, a.resumeVersion, a.link, a.confirmationEvidence, a.notes,
    ].map(csvCell).join(','));
  }
  return lines.join('\n');
}

// ── Transparent Sample Preview Dataset (Pre-Consent Learning Mode) ───────────

export const SAMPLE_PREVIEW_STATE: CeoDashboardState = {
  lastSyncedAt: '2026-12-28T06:00:00.000Z',
  syncSource: 'Sample preview dataset (not your live data)',
  goal: {
    targetSalaryLpa: 28,
    salaryFloorLpa: 20,
    responseRateTargetPct: 25,
    dailyTargets: { grounded: 5, stretch: 3, startup: 2, wildcard: 1 },
    weeklyScreensTarget: 4,
    weeklyInterviewsTarget: 1,
    workAuthConfirmed: true,
  },
  touches: [
    { id: 'sample_t1', kind: 'referral', company: 'Sample Corp', contact: 'Alumni Lead', date: '2026-12-26', notes: 'Warm intro for Legal Ops role' },
  ],
  applications: [
    {
      id: 'sample_1', company: 'Acme Cloud India', role: 'Lead Commercial Contracts', location: 'Gurugram / Hybrid',
      track: 'grounded', stage: 'interview', sourceAccount: 'agent', source: 'Official careers · 18 Dec',
      appliedOn: '2026-12-18', lastContactOn: '2026-12-26', followUpOn: '2026-12-30', followUpsSent: 1,
      nextStep: 'Hiring Manager Round 2 prep', nextOwner: 'recruiter', score: 86, attainability: 78,
      salaryLpa: 26, resumeVersion: 'resume_acme_v1.pdf', link: 'https://example.com/jobs/1',
      confirmationEvidence: 'Confirmation email 18 Dec + Interview invite 26 Dec',
      notes: 'HM liked 7+ yrs SaaS MSA/MCSA turnaround metrics.', updatedAt: '2026-12-26T10:00:00Z',
    },
    {
      id: 'sample_2', company: 'Northstar FinTech', role: 'Head of Legal Operations', location: 'Bengaluru / Remote',
      track: 'stretch', stage: 'screening', sourceAccount: 'sync_email', source: 'Referral · 20 Dec',
      appliedOn: '2026-12-20', lastContactOn: '2026-12-25', followUpOn: '2026-12-29', followUpsSent: 0,
      nextStep: 'Complete recruiter screen call', nextOwner: 'recruiter', score: 82, attainability: 52,
      salaryLpa: 48, resumeVersion: 'resume_northstar_v2.pdf', link: 'https://example.com/jobs/2',
      confirmationEvidence: 'Recruiter email reply 25 Dec',
      notes: 'Stretch bet — strong GCC process architecture match.', updatedAt: '2026-12-25T14:00:00Z',
    },
    {
      id: 'sample_3', company: 'Kestrel AI Labs', role: 'Deal Desk & Privacy Ops Manager', location: 'Remote (US Shift)',
      track: 'wildcard', stage: 'applied', sourceAccount: 'agent', source: 'Greenhouse · 22 Dec',
      appliedOn: '2026-12-22', lastContactOn: '2026-12-22', followUpOn: '2026-12-26', followUpsSent: 0,
      nextStep: 'Send Day 4 personalised follow-up', nextOwner: 'agent', score: 74, attainability: 72,
      salaryLpa: 32, resumeVersion: 'resume_kestrel_v1.pdf', link: 'https://example.com/jobs/3',
      confirmationEvidence: 'Greenhouse confirmation email 22 Dec',
      notes: 'Wildcard fit: combines contract SLA governance + privacy ops.', updatedAt: '2026-12-22T09:00:00Z',
    },
    {
      id: 'sample_4', company: 'Vanguard SaaS Global', role: 'Senior CLM Specialist', location: 'Noida / Hybrid',
      track: 'grounded', stage: 'applied', sourceAccount: 'user', source: 'Official portal · 15 Dec',
      appliedOn: '2026-12-15', lastContactOn: '2026-12-19', followUpOn: '2026-12-25', followUpsSent: 1,
      nextStep: 'Day 10 final follow-up, then stop', nextOwner: 'agent', score: 79, attainability: 84,
      salaryLpa: 24, resumeVersion: 'resume_vanguard_v1.pdf', link: 'https://example.com/jobs/4',
      confirmationEvidence: 'Workday confirmation screen 15 Dec',
      notes: 'Day 4 follow-up sent 19 Dec; no reply yet.', updatedAt: '2026-12-19T11:00:00Z',
    },
    {
      id: 'sample_5', company: 'OrbitPay Startup', role: 'Commercial Counsel', location: 'Mumbai / Remote',
      track: 'startup', stage: 'rejected', sourceAccount: 'other_tool', source: 'Wellfound · 10 Dec',
      appliedOn: '2026-12-10', lastContactOn: '2026-12-17', followUpsSent: 1,
      nextStep: 'Closed — capture feedback', nextOwner: 'user', score: 58, attainability: 68,
      salaryLpa: 22, resumeVersion: 'resume_orbit_v1.pdf', link: 'https://example.com/jobs/5',
      confirmationEvidence: 'Confirmation 10 Dec; rejection email 17 Dec',
      notes: 'Wanted RBI NBFC regulatory litigation background.', updatedAt: '2026-12-17T16:00:00Z',
    },
    {
      id: 'sample_6', company: 'Meridian Global GCC', role: 'Procurement & Vendor TPRM Lead', location: 'Gurugram',
      track: 'grounded', stage: 'queued', sourceAccount: 'user', source: 'Workday · 27 Dec',
      nextStep: 'Complete portal OTP & CAPTCHA to submit', nextOwner: 'user', score: 72, attainability: 66,
      salaryLpa: 25, link: 'https://example.com/jobs/6',
      userActionRequired: 'captcha',
      notes: 'Queued only — not counted in applied or response rate until confirmed.', updatedAt: '2026-12-27T18:00:00Z',
    },
    {
      id: 'sample_7', company: 'Helios Enterprise', role: 'VP Legal Ops (APAC)', location: 'Singapore / Remote',
      track: 'stretch', stage: 'applied', sourceAccount: 'official_email', source: 'Direct outreach · 21 Dec',
      appliedOn: '2026-12-21', lastContactOn: '2026-12-21', followUpOn: '2026-12-25', followUpsSent: 0,
      nextStep: 'Follow up with APAC hiring lead', nextOwner: 'agent', score: 52, attainability: 42,
      salaryLpa: 60, confirmationEvidence: 'Email acknowledgement 21 Dec',
      notes: 'Watch quadrant — keep light touch.', updatedAt: '2026-12-21T12:00:00Z',
    },
  ],
};
