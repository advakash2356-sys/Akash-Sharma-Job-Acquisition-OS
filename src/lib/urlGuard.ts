/** Pure URL checks shared by the browser, the API and the ingest script. Akash Sync Agent. */
const LOCAL_TLD = /\.(local|localhost|internal|intranet|lan|home|corp|test|invalid|example|onion|arpa|svc|cluster)$/i;
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/; const IPV6 = /:/;
/** A job link we are willing to store or render: https only, no credentials. Returns the normalised href or "". */
export function httpsUrl(raw: unknown): string {
  try { const u = new URL(String(raw)); return u.protocol === 'https:' && !u.username && !u.password && u.hostname ? u.href : ''; } catch { return ''; }
}
/** A host that could be a public website: a dotted name that is not an IP literal and not an internal-style suffix. */
export function publicHostname(h: string): boolean {
  const x = h.toLowerCase().replace(/\.$/, '').replace(/^\[|\]$/g, '');
  return !!x && x.includes('.') && !IPV4.test(x) && !IPV6.test(x) && !LOCAL_TLD.test(x) && !/^(localhost|metadata)(\.|$)/.test(x) && !/^[0-9.]+$/.test(x) && x.length <= 253;
}
/** For "Add a company career page": https, default port, no credentials, public-looking host. Never echo a rejected URL back. */
export function publicHttpsUrl(raw: unknown): string {
  const s = httpsUrl(raw); if (!s) return ''; const u = new URL(s); return !u.port && publicHostname(u.hostname) ? s : '';
}
