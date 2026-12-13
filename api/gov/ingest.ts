import { timingSafeEqual } from "node:crypto";
import { govPostings } from "../../server/govPostings.js";
/**
 * Daily Vercel cron (and the optional GitHub Action) call this to refresh the official-source ingest from bom1 (Mumbai).
 * Protected by CRON_SECRET (Vercel sends "Authorization: Bearer <CRON_SECRET>" to cron jobs). The value lives only in Vercel env vars.
 * No secret configured = endpoint refuses (fails closed). Returns only counts and per-source status, never data about people. Akash Sync Agent.
 */
export function authorised(header: string | undefined, secret = process.env.CRON_SECRET || ""): boolean {
  if (!secret) return false; const want = Buffer.from("Bearer " + secret), got = Buffer.from(String(header || ""));
  return got.length === want.length && timingSafeEqual(got, want);
}
export default async function handler(req: any, res: any) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ error: "GET only" });
  if (!process.env.CRON_SECRET) return res.status(503).json({ error: "CRON_SECRET is not set for this deployment." });
  if (!authorised(req.headers?.authorization)) return res.status(401).json({ error: "Unauthorised" });
  try { const f = await govPostings(Date.now(), true); res.status(200).json({ checkedAt: f.checkedAt, region: process.env.VERCEL_REGION || "local", stats: f.stats, report: f.report, warnings: f.warnings }); }
  catch (e: any) { res.status(502).json({ error: e?.message || "Failed" }); }
}
