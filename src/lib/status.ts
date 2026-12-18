// One /api/status request per page load, shared by every caller (AI readiness, Google client ID, site banner). Akash Sync Agent.
let p: Promise<any> | null = null;
export function getStatus(fetcher: (u: string) => Promise<Response> = (u) => fetch(u)): Promise<any> {
  if (!p) p = fetcher('/api/status').then((r) => r.json()).catch(() => ({}));
  return p;
}
/** Tests only. */
export function resetStatus() { p = null; }
