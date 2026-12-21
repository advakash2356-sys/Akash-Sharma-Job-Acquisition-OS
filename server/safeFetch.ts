import https from "node:https";
import dns from "node:dns";
import net from "node:net";
import { classify, type Health } from "../scripts/gov-ingest/health.js";
import { inDomain } from "../src/lib/gov/domain.js";

/**
 * SSRF-safe HEAD/GET for link checks (found by Website Testing Final on be2aa37). Rules, all enforced before and during the request:
 *  1) https only, default port only, no userinfo, and the host must be an official domain (inDomain) -- checked BEFORE any network call;
 *  2) the IP the socket actually connects to is validated inside the DNS lookup (so DNS rebinding can't swap it afterwards):
 *     loopback, private, link-local (incl. cloud metadata 169.254.169.254), CGNAT, multicast, reserved and IPv4-mapped IPv6 are refused;
 *  3) redirects are never followed automatically: each hop is re-validated with the same rules, at most MAX_HOPS hops;
 *  4) per-request timeout. Akash Sync Agent.
 */
export const MAX_HOPS = 2;
export function isPrivateIp(ip: string): boolean {
  const v = net.isIP(ip); if (!v) return true;
  if (v === 6) {
    const s = ip.toLowerCase();
    const m = s.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/); if (m) return isPrivateIp(m[1]);
    const mh = s.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/); if (mh) { const a = parseInt(mh[1], 16), b = parseInt(mh[2], 16); return isPrivateIp([a >> 8, a & 255, b >> 8, b & 255].join(".")); }
    return s === "::" || s === "::1" || /^(fc|fd)/.test(s) || /^fe[89ab]/.test(s) || /^ff/.test(s) || /^2001:db8/.test(s) || /^64:ff9b:/.test(s) || /^100::/.test(s) || /^2002:/.test(s);
  }
  const [a, b, c] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 0 && (c === 0 || c === 2)) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113) || a >= 224;
}
/** Pre-flight on the URL text itself. Returns the parsed URL or a reason. */
export function checkUrl(raw: string, official = true): { url?: URL; why?: string } {
  let u: URL; try { u = new URL(raw); } catch { return { why: "not a URL" }; }
  if (u.protocol !== "https:") return { why: "not https" };
  if (u.username || u.password) return { why: "credentials in URL" };
  if (u.port && u.port !== "443") return { why: "non-standard port" };
  if (net.isIP(u.hostname.replace(/^\[|\]$/g, ""))) return { why: "IP literal" };
  if (official && !inDomain(u.href).trusted) return { why: "not an official domain" };
  return { url: u };
}
const guardedLookup: any = (host: string, opts: any, cb: any) => {
  dns.lookup(host, { all: true, verbatim: true }, (err, addrs) => {
    if (err) return cb(err);
    if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) return cb(Object.assign(new Error("blocked: resolves to a non-public address"), { code: "EBLOCKED" }));
    if (opts?.all) return cb(null, addrs);
    cb(null, addrs[0].address, addrs[0].family);
  });
};
export interface SafeResult { status: number; finalUrl: string; hops: number; blocked?: string }
type Req = (u: URL, method: "HEAD" | "GET", headers: Record<string, string>, ms: number) => Promise<{ status: number; location?: string }>;
const realReq: Req = (u, method, headers, ms) => new Promise((resolve, reject) => {
  const r = https.request(u, { method, headers, lookup: guardedLookup, timeout: ms, agent: false }, (res) => { res.destroy(); resolve({ status: res.statusCode || 0, location: res.headers.location as string | undefined }); });
  r.on("timeout", () => r.destroy(Object.assign(new Error("timeout"), { code: "ETIMEDOUT" }))); r.on("error", reject); r.end();
});
/** One request with manual, re-validated redirects. Never throws: a refusal or failure comes back as status 0 and a reason. */
export async function safeRequest(url: string, method: "HEAD" | "GET", ua: string, opts: { ms?: number; official?: boolean; req?: Req } = {}): Promise<SafeResult> {
  let cur = url; const send = opts.req || realReq;
  for (let hop = 0; hop <= MAX_HOPS; hop++) {
    const c = checkUrl(cur, opts.official !== false); if (!c.url) return { status: 0, finalUrl: cur, hops: hop, blocked: c.why };
    try {
      const r = await send(c.url, method, { "user-agent": ua, ...(method === "GET" ? { range: "bytes=0-2047" } : {}) }, opts.ms ?? 5000);
      if (r.status >= 300 && r.status < 400 && r.location) { try { cur = new URL(r.location, c.url).href; } catch { return { status: 0, finalUrl: cur, hops: hop, blocked: "bad redirect" }; } continue; }
      return { status: r.status, finalUrl: c.url.href, hops: hop };
    } catch (e: any) { return { status: 0, finalUrl: cur, hops: hop, blocked: e?.code === "EBLOCKED" ? "non-public address" : undefined }; }
  }
  return { status: 0, finalUrl: cur, hops: MAX_HOPS + 1, blocked: "too many redirects" };
}
/** HEAD then GET (like scripts/gov-ingest/health.ts) but through safeRequest. "unchecked" = we refused or never made a request. */
export async function checkHealthSafe(url: string, ua: string, opts: { req?: Req } = {}): Promise<Omit<Health, "state"> & { state: Health["state"] | "unchecked"; blocked?: string }> {
  const at = new Date().toISOString(); const pre = checkUrl(url); if (!pre.url) return { state: "unchecked", status: 0, checkedAt: at, blocked: pre.why };
  let r = await safeRequest(url, "HEAD", ua, opts);
  if (r.blocked) return { state: "unchecked", status: 0, checkedAt: at, blocked: r.blocked };
  if (r.status === 0 || [403, 404, 405, 501].includes(r.status) || r.status >= 500) { const g = await safeRequest(url, "GET", ua, opts); if (g.blocked) return { state: "unchecked", status: 0, checkedAt: at, blocked: g.blocked }; if (g.status) r = g; }
  return { state: r.status ? classify(r.status) : "unknown", status: r.status, checkedAt: at };
}

/** A Fetcher for the ATS connectors: any public https host (not only .gov.in), same connect-time IP guard, manual re-validated
 *  redirects (max MAX_HOPS), 3 MB body cap, timeout. Used by the cron function, scripts/ingest-ats.mjs and "Add a company". */
export const safeFetcher = (url: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}, ms = 5000): Promise<{ status: number; ok: boolean; text(): Promise<string> }> =>
  new Promise((resolve, reject) => {
    const go = (cur: string, hop: number) => {
      const c = checkUrl(cur, false); if (!c.url) return reject(new Error("blocked: " + c.why)); if (hop > MAX_HOPS) return reject(new Error("blocked: too many redirects"));
      const r = https.request(c.url, { method: init.method || "GET", headers: { ...(init.headers || {}), ...(init.body ? { "content-length": String(Buffer.byteLength(init.body)) } : {}) }, lookup: guardedLookup, timeout: ms, agent: false }, (res) => {
        const st = res.statusCode || 0;
        if (st >= 300 && st < 400 && res.headers.location) { res.destroy(); try { return go(new URL(res.headers.location, c.url).href, hop + 1); } catch { return reject(new Error("blocked: bad redirect")); } }
        const chunks: Buffer[] = []; let n = 0;
        res.on("data", (b: Buffer) => { n += b.length; if (n > 3_000_000) { res.destroy(); } else chunks.push(b); });
        const fin = () => resolve({ status: st, ok: st >= 200 && st < 300, text: async () => Buffer.concat(chunks).toString("utf8") });
        res.on("end", fin); res.on("close", fin);
      });
      r.on("timeout", () => r.destroy(Object.assign(new Error("timeout"), { name: "TimeoutError" }))); r.on("error", reject); if (init.body) r.write(init.body); r.end();
    };
    go(url, 0);
  });
