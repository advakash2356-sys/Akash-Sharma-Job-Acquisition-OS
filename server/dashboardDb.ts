// Live Database Persistence Layer for JobOS CEO Brief + COO Operations Dashboard.
// 1. Primary: Postgres (DATABASE_URL via pg Pool) with automatic CREATE TABLE IF NOT EXISTS bootstrap.
// 2. Secondary: AES-256-GCM encrypted Vercel Blob (BLOB_READ_WRITE_TOKEN via @vercel/blob).
// 3. Local dev/test fallback: isolated in-memory store (zero sample/mock rows — strictly empty by default).
// Akash Sync Agent.

import { createHash, createHmac } from 'node:crypto';
import type { Pool as PgPool } from 'pg';
import { decryptField, encryptField } from '../api/_lib/cryptoVault.js';
import {
  DEFAULT_GOAL,
  EMPTY_CEO_STATE,
  normalizeDedupeKey,
  type CeoApplication,
  type CeoDashboardState,
  type Touch,
  type UserGoal,
} from '../src/lib/ceoDashboard.js';
import {
  DPDP_POLICY_VERSION,
  INITIAL_DPDP_CONSENT,
  type DpdpAuditEntry,
  type DpdpConsentState,
} from '../src/lib/dpdpConsent.js';

export type StorageBackend = 'postgres' | 'vercel-blob-encrypted' | 'memory';

export interface PersistedUserRecord {
  state: CeoDashboardState;
  consent: DpdpConsentState;
  mcpTokenHash?: string | null;
  gmailConnected?: boolean;
}

export function emptyPersistedRecord(): PersistedUserRecord {
  return {
    state: {
      applications: [],
      touches: [],
      goal: { ...DEFAULT_GOAL, dailyTargets: { ...DEFAULT_GOAL.dailyTargets } },
      lastSyncedAt: undefined,
      syncSource: undefined,
    },
    consent: {
      policyVersion: DPDP_POLICY_VERSION,
      purposes: {
        tracking: { given: false },
        gmailSync: { given: false },
        mcpSync: { given: false },
      },
      auditLog: [],
    },
    mcpTokenHash: null,
    gmailConnected: false,
  };
}

export function getStorageBackend(): StorageBackend {
  if ((process.env.DATABASE_URL || '').trim()) return 'postgres';
  if ((process.env.BLOB_READ_WRITE_TOKEN || '').trim()) return 'vercel-blob-encrypted';
  return 'memory';
}

export function hashUserKey(rawIdentity: string): string {
  const norm = String(rawIdentity || '').trim().toLowerCase();
  if (!norm) return '';
  return createHash('sha256').update(`jaos-user-v1:${norm}`).digest('hex').slice(0, 40);
}

function getVaultKey(): string {
  return process.env.DASHBOARD_VAULT_KEY || process.env.GMAIL_SYNC_SECRET || process.env.ADMIN_TOKEN || 'jaos-dashboard-dev-vault-key-32b';
}

function signAuditEntry(userKey: string, entry: DpdpAuditEntry): string {
  return createHmac('sha256', getVaultKey())
    .update(`${userKey}|${entry.id}|${entry.purpose}|${entry.action}|${entry.policyVersion}|${entry.at}`)
    .digest('hex');
}

// ── 1. Postgres Pool + Auto-Bootstrap ────────────────────────────────────────

let pgPool: PgPool | null = null;
let pgBootstrapped = false;

async function getPgPool(): Promise<PgPool> {
  if (!pgPool) {
    const { Pool } = await import('pg');
    pgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 5,
      idleTimeoutMillis: 15000,
      connectionTimeoutMillis: 10000,
      ssl: process.env.DATABASE_URL?.includes('localhost') ? undefined : { rejectUnauthorized: false },
    });
  }
  return pgPool;
}

const BOOTSTRAP_SQL = `
CREATE TABLE IF NOT EXISTS ceo_applications (
  id TEXT PRIMARY KEY,
  user_key TEXT NOT NULL,
  dedupe_key TEXT NOT NULL,
  company TEXT NOT NULL,
  role TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  track TEXT NOT NULL DEFAULT 'grounded',
  stage TEXT NOT NULL DEFAULT 'queued',
  source_account TEXT NOT NULL DEFAULT 'user',
  source TEXT NOT NULL DEFAULT '',
  applied_on TEXT,
  follow_up_on TEXT,
  last_contact_on TEXT,
  follow_ups_sent INTEGER NOT NULL DEFAULT 0,
  next_step TEXT NOT NULL DEFAULT '',
  next_owner TEXT NOT NULL DEFAULT 'agent',
  score INTEGER,
  attainability INTEGER,
  salary_lpa NUMERIC,
  resume_version TEXT,
  link TEXT,
  confirmation_evidence TEXT,
  notes TEXT NOT NULL DEFAULT '',
  user_action_required TEXT,
  below_salary_floor BOOLEAN NOT NULL DEFAULT FALSE,
  aggregate_batch_json JSONB,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_key, dedupe_key)
);
CREATE INDEX IF NOT EXISTS idx_ceo_apps_user ON ceo_applications (user_key, updated_at DESC);

CREATE TABLE IF NOT EXISTS ceo_touches (
  id TEXT PRIMARY KEY,
  user_key TEXT NOT NULL,
  kind TEXT NOT NULL,
  company TEXT,
  contact TEXT,
  date TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ceo_touches_user ON ceo_touches (user_key, date DESC);

CREATE TABLE IF NOT EXISTS ceo_user_goals (
  user_key TEXT PRIMARY KEY,
  target_salary_lpa NUMERIC,
  salary_floor_lpa NUMERIC,
  response_rate_target_pct INTEGER,
  daily_targets_json JSONB NOT NULL DEFAULT '{"grounded":5,"stretch":3,"startup":2,"wildcard":1}',
  weekly_screens_target INTEGER,
  weekly_interviews_target INTEGER,
  work_auth_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dpdp_consent_records (
  id TEXT PRIMARY KEY,
  user_key TEXT NOT NULL,
  purpose TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('given', 'withdrawn', 'erased')),
  policy_version TEXT NOT NULL,
  summary TEXT NOT NULL,
  hmac_sig TEXT NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_dpdp_consent_user ON dpdp_consent_records (user_key, at DESC);

CREATE TABLE IF NOT EXISTS ceo_sync_state (
  user_key TEXT PRIMARY KEY,
  last_synced_at TIMESTAMPTZ,
  sync_source TEXT,
  gmail_connected BOOLEAN NOT NULL DEFAULT FALSE,
  mcp_token_hash TEXT,
  tracking_consent BOOLEAN NOT NULL DEFAULT FALSE,
  gmail_consent BOOLEAN NOT NULL DEFAULT FALSE,
  mcp_consent BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

async function ensurePgBootstrap(pool: PgPool): Promise<void> {
  if (pgBootstrapped) return;
  await pool.query(BOOTSTRAP_SQL);
  pgBootstrapped = true;
}

async function pgLoad(userKey: string): Promise<PersistedUserRecord> {
  const pool = await getPgPool();
  await ensurePgBootstrap(pool);

  const [appsRes, touchesRes, goalRes, consentRes, syncRes] = await Promise.all([
    pool.query('SELECT * FROM ceo_applications WHERE user_key = $1 ORDER BY updated_at DESC', [userKey]),
    pool.query('SELECT * FROM ceo_touches WHERE user_key = $1 ORDER BY date DESC, created_at DESC', [userKey]),
    pool.query('SELECT * FROM ceo_user_goals WHERE user_key = $1', [userKey]),
    pool.query('SELECT * FROM dpdp_consent_records WHERE user_key = $1 ORDER BY at DESC LIMIT 100', [userKey]),
    pool.query('SELECT * FROM ceo_sync_state WHERE user_key = $1', [userKey]),
  ]);

  const applications: CeoApplication[] = appsRes.rows.map((r: any) => ({
    id: r.id,
    company: r.company,
    role: r.role,
    location: r.location || '',
    track: r.track,
    stage: r.stage,
    sourceAccount: r.source_account,
    source: r.source || '',
    appliedOn: r.applied_on || undefined,
    followUpOn: r.follow_up_on || undefined,
    lastContactOn: r.last_contact_on || undefined,
    followUpsSent: Number(r.follow_ups_sent || 0),
    nextStep: r.next_step || '',
    nextOwner: r.next_owner || 'agent',
    score: r.score != null ? Number(r.score) : undefined,
    attainability: r.attainability != null ? Number(r.attainability) : undefined,
    salaryLpa: r.salary_lpa != null ? Number(r.salary_lpa) : undefined,
    resumeVersion: r.resume_version || undefined,
    link: r.link || undefined,
    confirmationEvidence: r.confirmation_evidence || undefined,
    notes: r.notes || '',
    userActionRequired: r.user_action_required || undefined,
    belowSalaryFloor: Boolean(r.below_salary_floor),
    aggregateBatch: r.aggregate_batch_json || undefined,
    updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at),
  }));

  const touches: Touch[] = touchesRes.rows.map((r: any) => ({
    id: r.id,
    kind: r.kind,
    company: r.company || undefined,
    contact: r.contact || undefined,
    date: r.date,
    notes: r.notes || '',
  }));

  const gRow = goalRes.rows[0];
  const goal: UserGoal = gRow
    ? {
      targetSalaryLpa: gRow.target_salary_lpa != null ? Number(gRow.target_salary_lpa) : undefined,
      salaryFloorLpa: gRow.salary_floor_lpa != null ? Number(gRow.salary_floor_lpa) : undefined,
      responseRateTargetPct: gRow.response_rate_target_pct != null ? Number(gRow.response_rate_target_pct) : 25,
      dailyTargets: { ...DEFAULT_GOAL.dailyTargets, ...(gRow.daily_targets_json || {}) },
      weeklyScreensTarget: gRow.weekly_screens_target != null ? Number(gRow.weekly_screens_target) : 4,
      weeklyInterviewsTarget: gRow.weekly_interviews_target != null ? Number(gRow.weekly_interviews_target) : 1,
      workAuthConfirmed: Boolean(gRow.work_auth_confirmed),
    }
    : { ...DEFAULT_GOAL, dailyTargets: { ...DEFAULT_GOAL.dailyTargets } };

  const sRow = syncRes.rows[0];
  const auditLog: DpdpAuditEntry[] = consentRes.rows.map((r: any) => ({
    id: r.id,
    purpose: r.purpose,
    action: r.action,
    policyVersion: r.policy_version,
    summary: r.summary,
    at: r.at instanceof Date ? r.at.toISOString() : String(r.at),
  }));

  return {
    state: {
      applications,
      touches,
      goal,
      lastSyncedAt: sRow?.last_synced_at ? new Date(sRow.last_synced_at).toISOString() : undefined,
      syncSource: sRow?.sync_source || undefined,
    },
    consent: {
      policyVersion: DPDP_POLICY_VERSION,
      purposes: {
        tracking: { given: Boolean(sRow?.tracking_consent) },
        gmailSync: { given: Boolean(sRow?.gmail_consent) },
        mcpSync: { given: Boolean(sRow?.mcp_consent) },
      },
      auditLog,
    },
    mcpTokenHash: sRow?.mcp_token_hash || null,
    gmailConnected: Boolean(sRow?.gmail_connected),
  };
}

async function pgSave(userKey: string, rec: PersistedUserRecord): Promise<void> {
  const pool = await getPgPool();
  await ensurePgBootstrap(pool);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Sync applications atomically for this user
    await client.query('DELETE FROM ceo_applications WHERE user_key = $1', [userKey]);
    for (const a of rec.state.applications) {
      const dedupeKey = a.aggregateBatch ? `agg::${a.id}` : normalizeDedupeKey(a.company, a.role);
      await client.query(
        `INSERT INTO ceo_applications (
          id, user_key, dedupe_key, company, role, location, track, stage, source_account, source,
          applied_on, follow_up_on, last_contact_on, follow_ups_sent, next_step, next_owner,
          score, attainability, salary_lpa, resume_version, link, confirmation_evidence, notes,
          user_action_required, below_salary_floor, aggregate_batch_json, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27)
        ON CONFLICT (user_key, dedupe_key) DO UPDATE SET
          stage = EXCLUDED.stage, confirmation_evidence = EXCLUDED.confirmation_evidence,
          notes = EXCLUDED.notes, follow_ups_sent = EXCLUDED.follow_ups_sent,
          follow_up_on = EXCLUDED.follow_up_on, updated_at = EXCLUDED.updated_at`,
        [
          a.id, userKey, dedupeKey, a.company, a.role, a.location, a.track, a.stage, a.sourceAccount, a.source,
          a.appliedOn || null, a.followUpOn || null, a.lastContactOn || null, a.followUpsSent || 0, a.nextStep, a.nextOwner,
          a.score ?? null, a.attainability ?? null, a.salaryLpa ?? null, a.resumeVersion || null, a.link || null,
          a.confirmationEvidence || null, a.notes || '', a.userActionRequired || null, Boolean(a.belowSalaryFloor),
          a.aggregateBatch ? JSON.stringify(a.aggregateBatch) : null, a.updatedAt || new Date().toISOString(),
        ],
      );
    }

    // Sync touches
    await client.query('DELETE FROM ceo_touches WHERE user_key = $1', [userKey]);
    for (const t of rec.state.touches) {
      await client.query(
        `INSERT INTO ceo_touches (id, user_key, kind, company, contact, date, notes) VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (id) DO NOTHING`,
        [t.id, userKey, t.kind, t.company || null, t.contact || null, t.date, t.notes || ''],
      );
    }

    // Upsert user goal
    const g = rec.state.goal;
    await client.query(
      `INSERT INTO ceo_user_goals (user_key, target_salary_lpa, salary_floor_lpa, response_rate_target_pct, daily_targets_json, weekly_screens_target, weekly_interviews_target, work_auth_confirmed, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW())
       ON CONFLICT (user_key) DO UPDATE SET
         target_salary_lpa = EXCLUDED.target_salary_lpa,
         salary_floor_lpa = EXCLUDED.salary_floor_lpa,
         response_rate_target_pct = EXCLUDED.response_rate_target_pct,
         daily_targets_json = EXCLUDED.daily_targets_json,
         weekly_screens_target = EXCLUDED.weekly_screens_target,
         weekly_interviews_target = EXCLUDED.weekly_interviews_target,
         work_auth_confirmed = EXCLUDED.work_auth_confirmed,
         updated_at = NOW()`,
      [
        userKey, g.targetSalaryLpa ?? null, g.salaryFloorLpa ?? null, g.responseRateTargetPct ?? 25,
        JSON.stringify(g.dailyTargets || DEFAULT_GOAL.dailyTargets), g.weeklyScreensTarget ?? 4,
        g.weeklyInterviewsTarget ?? 1, Boolean(g.workAuthConfirmed),
      ],
    );

    // Append immutable DPDP consent audit records
    for (const e of rec.consent.auditLog) {
      await client.query(
        `INSERT INTO dpdp_consent_records (id, user_key, purpose, action, policy_version, summary, hmac_sig, at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (id) DO NOTHING`,
        [e.id, userKey, e.purpose, e.action, e.policyVersion, e.summary, signAuditEntry(userKey, e), e.at],
      );
    }

    // Upsert sync state
    await client.query(
      `INSERT INTO ceo_sync_state (user_key, last_synced_at, sync_source, gmail_connected, mcp_token_hash, tracking_consent, gmail_consent, mcp_consent, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW())
       ON CONFLICT (user_key) DO UPDATE SET
         last_synced_at = EXCLUDED.last_synced_at,
         sync_source = EXCLUDED.sync_source,
         gmail_connected = EXCLUDED.gmail_connected,
         mcp_token_hash = EXCLUDED.mcp_token_hash,
         tracking_consent = EXCLUDED.tracking_consent,
         gmail_consent = EXCLUDED.gmail_consent,
         mcp_consent = EXCLUDED.mcp_consent,
         updated_at = NOW()`,
      [
        userKey, rec.state.lastSyncedAt || null, rec.state.syncSource || null, Boolean(rec.gmailConnected),
        rec.mcpTokenHash || null, Boolean(rec.consent.purposes.tracking.given),
        Boolean(rec.consent.purposes.gmailSync.given), Boolean(rec.consent.purposes.mcpSync.given),
      ],
    );

    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

async function pgErase(userKey: string, erasureEntry: DpdpAuditEntry): Promise<void> {
  const pool = await getPgPool();
  await ensurePgBootstrap(pool);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM ceo_applications WHERE user_key = $1', [userKey]);
    await client.query('DELETE FROM ceo_touches WHERE user_key = $1', [userKey]);
    await client.query('DELETE FROM ceo_user_goals WHERE user_key = $1', [userKey]);
    await client.query('DELETE FROM ceo_sync_state WHERE user_key = $1', [userKey]);
    // Keep only the immutable erasure receipt in dpdp_consent_records per DPDP compliance
    await client.query(
      `INSERT INTO dpdp_consent_records (id, user_key, purpose, action, policy_version, summary, hmac_sig, at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (id) DO NOTHING`,
      [erasureEntry.id, userKey, erasureEntry.purpose, erasureEntry.action, erasureEntry.policyVersion, erasureEntry.summary, signAuditEntry(userKey, erasureEntry), erasureEntry.at],
    );
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

// ── 2. AES-256-GCM Encrypted Vercel Blob Fallback ────────────────────────────

const blobPath = (userKey: string) => `ceo-dashboard/${userKey}.enc`;

async function blobLoad(userKey: string): Promise<PersistedUserRecord> {
  try {
    const { list } = await import('@vercel/blob');
    const res = await list({ prefix: blobPath(userKey), limit: 1 });
    const match = res.blobs.find((b) => b.pathname === blobPath(userKey));
    if (!match) return emptyPersistedRecord();
    const r = await fetch(match.url, { cache: 'no-store' });
    if (!r.ok) return emptyPersistedRecord();
    const envelope = await r.text();
    const json = decryptField(envelope, getVaultKey(), `ceo-dash:${userKey}`);
    const parsed = JSON.parse(json) as PersistedUserRecord;
    return {
      state: { ...EMPTY_CEO_STATE, ...(parsed.state || {}), goal: { ...DEFAULT_GOAL, ...(parsed.state?.goal || {}), dailyTargets: { ...DEFAULT_GOAL.dailyTargets, ...(parsed.state?.goal?.dailyTargets || {}) } } },
      consent: { ...INITIAL_DPDP_CONSENT, ...(parsed.consent || {}) },
      mcpTokenHash: parsed.mcpTokenHash || null,
      gmailConnected: Boolean(parsed.gmailConnected),
    };
  } catch {
    return emptyPersistedRecord();
  }
}

async function blobSave(userKey: string, rec: PersistedUserRecord): Promise<void> {
  const { put } = await import('@vercel/blob');
  const envelope = encryptField(JSON.stringify(rec), getVaultKey(), `ceo-dash:${userKey}`);
  await put(blobPath(userKey), envelope, {
    access: 'public', // ciphertext only (AES-256-GCM authenticated envelope)
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'text/plain',
    cacheControlMaxAge: 0,
  });
}

async function blobErase(userKey: string): Promise<void> {
  try {
    const { list, del } = await import('@vercel/blob');
    const res = await list({ prefix: blobPath(userKey), limit: 5 });
    const urls = res.blobs.filter((b) => b.pathname === blobPath(userKey)).map((b) => b.url);
    if (urls.length > 0) await del(urls);
  } catch {
    // ignore if already absent
  }
}

// ── 3. In-Memory Store (Local Dev / Unit Tests) ──────────────────────────────

const memStore = new Map<string, PersistedUserRecord>();

// ── Public Unified Live DB API ───────────────────────────────────────────────

export async function loadUserDashboardRecord(userKey: string): Promise<{ record: PersistedUserRecord; backend: StorageBackend }> {
  const backend = getStorageBackend();
  if (!userKey) return { record: emptyPersistedRecord(), backend };
  if (backend === 'postgres') return { record: await pgLoad(userKey), backend };
  if (backend === 'vercel-blob-encrypted') return { record: await blobLoad(userKey), backend };
  return { record: memStore.get(userKey) ? structuredClone(memStore.get(userKey)!) : emptyPersistedRecord(), backend };
}

export async function saveUserDashboardRecord(userKey: string, record: PersistedUserRecord): Promise<StorageBackend> {
  const backend = getStorageBackend();
  if (!userKey) return backend;
  if (backend === 'postgres') {
    await pgSave(userKey, record);
    return backend;
  }
  if (backend === 'vercel-blob-encrypted') {
    await blobSave(userKey, record);
    return backend;
  }
  memStore.set(userKey, structuredClone(record));
  return backend;
}

export async function eraseUserDashboardRecord(userKey: string, erasureEntry: DpdpAuditEntry): Promise<StorageBackend> {
  const backend = getStorageBackend();
  if (!userKey) return backend;
  if (backend === 'postgres') {
    await pgErase(userKey, erasureEntry);
    return backend;
  }
  if (backend === 'vercel-blob-encrypted') {
    await blobErase(userKey);
    return backend;
  }
  memStore.delete(userKey);
  return backend;
}

export function clearMemoryDashboardStore(): void {
  memStore.clear();
}
