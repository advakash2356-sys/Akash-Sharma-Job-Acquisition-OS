/**
 * Client runtime detection helpers so Vercel-only features (Analytics, Speed Insights)
 * run only on Vercel deployments and stay completely silent on Google AI Studio Build
 * or local development servers. Akash Sync Agent.
 */
const VERCEL_HOST_RE = /(^|\.)vercel\.app$/i;

export function isVercelClientHost(hostname?: string, vercelEnvFlag?: string): boolean {
  if (vercelEnvFlag === '1' || vercelEnvFlag === 'true') return true;
  const host = String(hostname || '').trim().toLowerCase();
  if (!host) return false;
  return VERCEL_HOST_RE.test(host);
}
