import { ApiError } from "../handlers.js";
import { govPostings } from "../govPostings.js";
import { checkOrigin, clientIp } from "../guard.js";

/**
 * Public, read-only list of live government postings (no sign-in, no personal data). Akash Sync Agent.
 * Rate limiting, in layers:
 *  1) Vercel Firewall rule "Rate limit gov postings API": 12 requests / 60 s per IP on /api/gov/postings, enforced at the
 *     edge across all instances and regions (shared counter, returns 429 before this function runs). Free, project config.
 *  2) This in-memory per-instance limiter (same limit) as a backstop for local dev and if the rule is ever disabled.
 *  3) Upstream cost is capped by the 30-minute server cache in govPostings(). No CDN caching, because CDN cache hits
 *     were served without being counted by the firewall rule.
 * Query strings are rejected so they can't be used to bust the cache. Vary: Origin keeps the CDN from serving a cached
 * response to a request whose Origin would have been refused.
 */
const WINDOW = 60_000, MAX = 12; const hits = new Map<string, number[]>();
export function postingsLimit(ip: string, now = Date.now()) {
  const list = (hits.get(ip) || []).filter((t) => now - t < WINDOW);
  if (list.length >= MAX) { hits.set(ip, list); throw new ApiError(429, `Too many requests for government postings from this connection. Wait ${Math.ceil((WINDOW - (now - list[0])) / 1000)} seconds and try again.`, "RATE_LIMIT"); }
  list.push(now); hits.set(ip, list);
  if (hits.size > 2000) for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW)) hits.delete(k);
}
/** Only the route's own [action] segment (and Vercel's preview share token) may appear in the query; anything else is refused. */
export function extraQuery(url: string | undefined): boolean {
  const q = String(url || "").split("?")[1];
  if (!q) return false;
  return [...new URLSearchParams(q).keys()].some((k) => k !== "action" && k !== "_vercel_share");
}

export async function postingsHandler(req: any, res: any) {
  res.setHeader("Vary", "Origin");
  if (req.method !== "GET") return res.status(405).json({ error: "GET only" });
  try {
    if (extraQuery(req.url)) throw new ApiError(400, "This endpoint takes no query parameters.", "BAD_QUERY");
    checkOrigin(req.headers); postingsLimit(clientIp(req.headers, req.socket?.remoteAddress));
    res.setHeader("Cache-Control", "private, no-store"); // no CDN cache: every request passes the firewall limit; upstream is still cached 30 min in govPostings()
    res.status(200).json(await govPostings());
  } catch (e: any) { res.setHeader("Cache-Control", "no-store"); res.status(e instanceof ApiError ? e.status : 502).json({ error: e.message || "Failed" }); }
}
