-- JAOS Phase 2: DPDPA (2023) + GDPR + CERT-In Ready Postgres Schema
-- Run when DATABASE_URL (e.g. Neon Postgres) is connected.
-- Auth stays Direct Sign in with Google (no Firebase/Supabase Auth/Clerk).

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Core authenticated users (Google OAuth subject ID as primary identity)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  google_sub TEXT UNIQUE NOT NULL,
  email_hash TEXT UNIQUE NOT NULL,        -- salted SHA-256 for constant-time lookup
  email_enc TEXT NOT NULL,                -- AES-256-GCM envelope ciphertext
  display_name_enc TEXT,                  -- AES-256-GCM envelope ciphertext
  is_age_18_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Candidate profiles (sensitive PII encrypted at application layer via api/_lib/cryptoVault.ts)
CREATE TABLE IF NOT EXISTS candidate_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  pseudonym_id UUID UNIQUE NOT NULL DEFAULT gen_random_uuid(),
  primary_track TEXT NOT NULL CHECK (primary_track IN ('india_corporate', 'india_gov', 'global_remote')),
  experience_band TEXT NOT NULL,          -- e.g. '0-2', '3-5', '6-10', '10+'
  notice_period TEXT NOT NULL,            -- e.g. 'immediate', '15_days', '30_days', '60_days', '90_days'
  city TEXT NOT NULL,
  skills TEXT[] NOT NULL DEFAULT '{}',
  talent_pool_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
  job_alerts_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
  -- AES-256-GCM application-layer encrypted columns (zero plaintext PII in DB dumps):
  phone_enc TEXT,
  resume_text_enc TEXT,
  offer_letter_text_enc TEXT,
  expected_ctc_enc TEXT,
  is_canary BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Physically decoupled B2B Talent Pool table (ZERO direct PII: no name, email, phone, or resume_url)
CREATE TABLE IF NOT EXISTS talent_pool_public (
  pseudonym_id UUID PRIMARY KEY REFERENCES candidate_profiles(pseudonym_id) ON DELETE CASCADE,
  primary_track TEXT NOT NULL,
  skills TEXT[] NOT NULL DEFAULT '{}',
  experience_band TEXT NOT NULL,
  notice_period TEXT NOT NULL,
  city TEXT NOT NULL,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_talent_pool_track_city ON talent_pool_public (primary_track, city, notice_period);
CREATE INDEX IF NOT EXISTS idx_talent_pool_skills ON talent_pool_public USING GIN (skills);

-- 4. Append-only, tamper-evident DPDPA/GDPR Consent Ledger (HMAC-SHA256 signed per row)
CREATE TABLE IF NOT EXISTS consent_ledger (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  user_id_hash TEXT NOT NULL,             -- salted SHA-256 of user_id so append-only audit trail survives account deletion
  consent_type TEXT NOT NULL CHECK (consent_type IN ('age_18_plus', 'privacy_notice', 'job_alerts', 'b2b_talent_pool', 'analytics')),
  granted BOOLEAN NOT NULL,
  policy_version TEXT NOT NULL,
  ip_hash TEXT NOT NULL,                  -- salted SHA-256, never raw IP
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  hmac_sig TEXT NOT NULL                  -- HMAC-SHA256(user_id|consent_type|granted|policy_version|recorded_at)
);

CREATE INDEX IF NOT EXISTS idx_consent_ledger_user ON consent_ledger (user_id, recorded_at DESC);

-- 5. User workspace data (saved audits, tracked applications — encrypted JSONB payload)
CREATE TABLE IF NOT EXISTS user_workspace_data (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('scam_audit', 'offer_audit', 'tracker_item', 'resume_snapshot')),
  payload_enc TEXT NOT NULL,              -- AES-256-GCM envelope ciphertext
  expires_at TIMESTAMPTZ,                 -- e.g. 6-month retention cap for resume snapshots
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workspace_user_kind ON user_workspace_data (user_id, kind);

-- 6. Funnel & product analytics events (zero PII)
CREATE TABLE IF NOT EXISTS funnel_events (
  id BIGSERIAL PRIMARY KEY,
  event_name TEXT NOT NULL,
  source_channel TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. CERT-In 180-day tamper-resistant security & access logs (zero PII)
CREATE TABLE IF NOT EXISTS security_access_logs (
  id BIGSERIAL PRIMARY KEY,
  route TEXT NOT NULL,
  method TEXT NOT NULL,
  status_code INT NOT NULL,
  ip_hash TEXT NOT NULL,
  actor_hash TEXT,
  event_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sec_logs_created ON security_access_logs (created_at DESC);

-- 8. Seed 3 synthetic breach-detection canary/honeypot rows (Section 8.4)
-- Any query, export, or outbound email touching is_canary = TRUE triggers an immediate breach alert.
INSERT INTO users (id, google_sub, email_hash, email_enc, display_name_enc, is_age_18_verified)
VALUES
  ('00000000-0000-4000-8000-00000000c001', 'canary_sub_01', 'canary_hash_01', 'CANARY_SEALED_01', 'CANARY_NAME_01', TRUE),
  ('00000000-0000-4000-8000-00000000c002', 'canary_sub_02', 'canary_hash_02', 'CANARY_SEALED_02', 'CANARY_NAME_02', TRUE),
  ('00000000-0000-4000-8000-00000000c003', 'canary_sub_03', 'canary_hash_03', 'CANARY_SEALED_03', 'CANARY_NAME_03', TRUE)
ON CONFLICT (google_sub) DO NOTHING;

INSERT INTO candidate_profiles (user_id, primary_track, experience_band, notice_period, city, skills, talent_pool_opt_in, phone_enc, is_canary)
VALUES
  ('00000000-0000-4000-8000-00000000c001', 'india_corporate', '3-5', 'immediate', 'Bengaluru', ARRAY['TypeScript', 'Node.js'], FALSE, 'CANARY_PHONE_01', TRUE),
  ('00000000-0000-4000-8000-00000000c002', 'india_gov', '0-2', 'immediate', 'New Delhi', ARRAY['Law', 'Compliance'], FALSE, 'CANARY_PHONE_02', TRUE),
  ('00000000-0000-4000-8000-00000000c003', 'global_remote', '6-10', '30_days', 'Mumbai', ARRAY['Product', 'SQL'], FALSE, 'CANARY_PHONE_03', TRUE)
ON CONFLICT (user_id) DO NOTHING;

COMMIT;
