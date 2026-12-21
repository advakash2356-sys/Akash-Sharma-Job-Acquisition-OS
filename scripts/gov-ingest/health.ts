// Link health for government notices (t488u): HEAD, then GET when HEAD is refused or unsupported; 5 s timeout each. Akash Sync Agent.
export type Health = { state: 'live' | 'dead' | 'unknown'; status: number; checkedAt: string };
/** 404, 410 and 5xx = dead (quarantined). 2xx/3xx = live. 401/403/405/429 and timeouts = unknown (kept, marked unverified). */
export function classify(status: number): Health['state'] { return status === 404 || status === 410 || status >= 500 ? 'dead' : status >= 200 && status < 400 ? 'live' : 'unknown'; }
export async function checkHealth(url: string, ua: string, f: typeof fetch = fetch): Promise<Health> {
  const at = new Date().toISOString();
  const one = async (method: 'HEAD' | 'GET') => { const r = await f(url, { method, redirect: 'follow', signal: AbortSignal.timeout(5000), headers: { 'user-agent': ua, ...(method === 'GET' ? { range: 'bytes=0-2047' } : {}) } }); try { await r.body?.cancel(); } catch { /* ignore */ } return r.status; };
  let s = 0; try { s = await one('HEAD'); } catch { s = 0; }
  if (s === 0 || s === 405 || s === 403 || s === 501 || s >= 500 || s === 404) { try { s = await one('GET'); } catch { /* keep HEAD result */ } }
  return { state: s ? classify(s) : 'unknown', status: s, checkedAt: at };
}
