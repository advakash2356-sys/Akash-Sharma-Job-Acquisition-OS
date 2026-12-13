/** Resume snapshots are kept only while the CV-storage consent is given and unexpired (DPDP: purpose and retention limit). Akash Sync Agent. */
import { load } from './consent';
import type { Job } from '../types';
/** A snapshot of the resume text carrying the consent's own expiry, or undefined when CV consent is not currently given. */
export function makeSnapshot(text: string, now = new Date().toISOString(), consent = load()): Job['resumeSnapshot'] {
  const t = (text || '').trim(); if (!t || !consent.cv.given || !consent.cv.until || consent.cv.until <= now) return undefined;
  return { at: now, text: t.slice(0, 60000), until: consent.cv.until };
}
/** Drop every snapshot when CV consent is withdrawn or expired, or when the snapshot's own expiry has passed. Returns the same array if nothing changed. */
export function purgeSnapshots(jobs: Job[], now = new Date().toISOString(), consent = load()): Job[] {
  const live = consent.cv.given && !!consent.cv.until && consent.cv.until > now; let changed = false;
  const out = jobs.map((j) => { const s = j.resumeSnapshot; if (!s) return j; if (live && s.until && s.until > now) return j; changed = true; const { resumeSnapshot, ...rest } = j; return rest as Job; });
  return changed ? out : jobs;
}
