/**
 * Global Application Config, Domain Portability & Policy Version.
 * Switch domains cleanly via VITE_APP_BASE_URL (or NEXT_PUBLIC_APP_BASE_URL) without editing UI files.
 */
const rawBaseUrl =
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_APP_BASE_URL) ||
  (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_APP_BASE_URL) ||
  'https://akash-sharma-job-acquisition-os.vercel.app';

export const APP_BASE_URL = String(rawBaseUrl).replace(/\/+$/, '');
export const APP_HOST = APP_BASE_URL.replace(/^https?:\/\//, '');
export const POLICY_VERSION = '2026-12-v2';
export const MIGRATION_BANNER_ENABLED = false;

export const GOODWILL_COPY = '';

/** Centralized Support & Grievance Officer email — set via VITE_SUPPORT_EMAIL. Unset falls back to neutral /contact route in UI. */
export const SUPPORT_EMAIL: string = String(
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_SUPPORT_EMAIL) ||
  (typeof process !== 'undefined' && process.env?.VITE_SUPPORT_EMAIL) ||
  ''
).trim();

/** Feature flag for Gmail Read-Only Auto-Sync UI. Keep hidden until production Google OAuth client secret is configured. */
export const ENABLE_GMAIL_SYNC: boolean =
  String(
    (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_ENABLE_GMAIL_SYNC) ||
    (typeof process !== 'undefined' && process.env?.VITE_ENABLE_GMAIL_SYNC) ||
    ''
  ).trim().toLowerCase() === 'true';
