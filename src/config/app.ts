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

export const GOODWILL_COPY =
  '100% free for job seekers. Buy me a coffee only after you get selected, finish your first day, and feel genuinely happy at your new company.';
