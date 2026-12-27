-- JAOS CEO Brief + COO Operations Dashboard, Gmail/MCP Sync & DPDP Consent Live Schema
-- Auto-bootstrapped via CREATE TABLE IF NOT EXISTS in server/dashboardDb.ts when DATABASE_URL is configured.

BEGIN;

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

COMMIT;
