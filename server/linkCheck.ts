import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { ApiError } from "./handlers.js";

// Live check for whether a job page is still open. Runs on our server so CORS does not block it,
// with strict https-only + SSRF guards (blocks loopback, private, link-local, 6to4, NAT64, non-standard ports).
export function privateIp(ip: string): boolean {
  const s = ip.toLowerCase().replace(/^\[|\]$/g, "").split("%")[0];
  if (s.includes(":")) {
    if (
      s === "::1" ||
      s === "::" ||
      s.startsWith("fc") ||
      s.startsWith("fd") ||
      s.startsWith("fe8") ||
      s.startsWith("fe9") ||
      s.startsWith("fea") ||
      s.startsWith("feb") ||
      s.startsWith("ff") ||
      s.startsWith("2002:") ||
      s.startsWith("64:ff9b:") ||
      s.startsWith("100::") ||
      s.startsWith("2001:db8:")
    ) return true;
    const m = s.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (m) return privateIp(m[1]);
    const mh = s.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (mh) {
      const a = parseInt(mh[1], 16), b = parseInt(mh[2], 16);
      return privateIp([a >> 8, a & 255, b >> 8, b & 255].join("."));
    }
    return false;
  }
  const p = s.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  return p[0] === 0 || p[0] === 10 || p[0] === 127 || (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168) || (p[0] === 100 && p[1] >= 64 && p[1] <= 127) || p[0] >= 224;
}

const CLOSED = /\b(no longer accepting applications|this job (?:has |is )?(?:expired|closed|filled|no longer available)|position (?:has been )?(?:filled|closed)|job posting (?:has )?expired|application deadline has passed|role is no longer open|we are no longer hiring for this)\b/i;

async function safe(u: URL) {
  if (u.protocol !== "https:" || u.username || u.password) throw new ApiError(400, "Only public https:// links can be checked.", "BAD_URL");
  if (u.port && u.port !== "443") throw new ApiError(400, "Only standard HTTPS port 443 can be checked.", "BAD_URL");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const ips = isIP(host) ? [host] : (await lookup(host, { all: true })).map((r) => r.address);
  if (!ips.length || ips.some(privateIp)) throw new ApiError(400, "That address is not public.", "BAD_URL");
}

export async function checkLink(raw: string): Promise<{ alive: "live" | "dead" | "unknown"; status: number; reason: string }> {
  let u: URL; try { u = new URL(String(raw || "")); } catch { throw new ApiError(400, "Not a valid link.", "BAD_URL"); }
  for (let hop = 0; hop <= 2; hop++) {
    await safe(u);
    let r: Response;
    try { r = await fetch(u, { redirect: "manual", signal: AbortSignal.timeout(8000), headers: { "user-agent": "Mozilla/5.0 (JobAcquisitionOS link check)", accept: "text/html" } }); }
    catch { return { alive: "unknown", status: 0, reason: "The site did not answer in time." }; }
    if (r.status >= 300 && r.status < 400 && r.headers.get("location")) {
      if (hop >= 2) return { alive: "unknown", status: 0, reason: "Too many redirects." };
      u = new URL(r.headers.get("location")!, u);
      continue;
    }
    if (r.status === 404 || r.status === 410) return { alive: "dead", status: r.status, reason: `The page returns ${r.status} (gone).` };
    if (r.status >= 400) return { alive: "unknown", status: r.status, reason: `The site blocked the check (${r.status}). Open it yourself.` };
    const text = (await r.text()).slice(0, 400_000).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ");
    const m = text.match(CLOSED);
    return m ? { alive: "dead", status: r.status, reason: `The page says "${m[0]}".` } : { alive: "live", status: r.status, reason: "The page opens and does not say it is closed." };
  }
  return { alive: "unknown", status: 0, reason: "Too many redirects." };
}
