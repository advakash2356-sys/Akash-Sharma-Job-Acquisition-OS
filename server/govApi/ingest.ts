import { timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { govPostings } from "../govPostings.js";
import { govRows, runAts, shardBuf, ungz, type Row } from "../atsIngest.js";
import { safeFetcher } from "../safeFetch.js";
import { blobEnabled, readBlobShard, realBlob, type BlobApi } from "../blobStore.js";
/**
 * Daily Vercel crons call this from bom1 (Mumbai): "30 0 * * *" (00:30 UTC) refreshes the official-source (gov) feed and its shard,
 * "45 0 * * *" (?part=ats) refreshes the employer-board (ATS) shards. Shards are published to free Vercel Blob; the app reads Blob first and
 * falls back to the committed public/data/*.json.gz. Protected by CRON_SECRET (Vercel sends "Authorization: Bearer <CRON_SECRET>").
 * No secret configured = endpoint refuses (fails closed). Returns only counts and per-source status, never data about people. Akash Sync Agent.
 */
export function authorised(header: string | undefined, secret = process.env.CRON_SECRET || ""): boolean {
  if (!secret) return false; const want = Buffer.from("Bearer " + secret), got = Buffer.from(String(header || ""));
  return got.length === want.length && timingSafeEqual(got, want);
}
const committed = (name: string): any => { try { return ungz(readFileSync(join(process.cwd(), "public", "data", "jobs-" + name + ".json.gz"))); } catch { return null; } };
const readJson = (p: string, d: any) => { try { return JSON.parse(readFileSync(join(process.cwd(), p), "utf8")); } catch { return d; } };
const prevShard = async (name: string, api: BlobApi, useBlob: boolean) => (useBlob ? await readBlobShard(name, api) : null) || committed(name);
const BUDGET_MS = 42_000;
/** Refresh one part and publish it. Exported for tests (injectable Blob and fetcher). */
export async function refresh(part: "gov" | "ats", o: { api?: BlobApi; useBlob?: boolean; now?: number; fetcher?: any; budgetMs?: number } = {}) {
  const api = o.api || realBlob, useBlob = o.useBlob ?? blobEnabled(), now = o.now ?? Date.now(), nowIso = new Date(now).toISOString();
  const out: Record<string, unknown> = { part, published: false };
  if (part === "gov") {
    const f = await govPostings(now, true);
    const prev = new Map<string, Row>(((await prevShard("gov", api, useBlob))?.jobs || []).map((j: Row) => [j.id, j] as [string, Row]));
    const jobs = govRows(f.postings || [], prev, nowIso);
    if (useBlob) { await api.put("jobs/jobs-gov.json.gz", shardBuf(jobs, nowIso, { stats: f.stats })); out.published = true; }
    return { ...out, count: jobs.length, checkedAt: f.checkedAt, region: process.env.VERCEL_REGION || "local", stats: f.stats, report: f.report, warnings: f.warnings };
  }
  const seed = readJson("data/companies.json", { companies: [] }).companies || [], queued = readJson("data/discovered_slugs.json", { companies: [] }).companies || [];
  const seen = new Set<string>(); const companies = [...seed, ...queued].filter((c: any) => { const k = c.ats + ":" + (c.tenant || c.slug); if (seen.has(k)) return false; seen.add(k); return true; });
  const prev = new Map<string, Row>();
  for (const n of ["india", "remote"]) for (const j of (await prevShard(n, api, useBlob))?.jobs || []) prev.set(j.id, j);
  const run = await runAts({ companies, prev, fetcher: o.fetcher || ((u: string, i: any) => safeFetcher(u, i, 12000)), now, maxPages: 6, budgetMs: o.budgetMs ?? BUDGET_MS });
  const india = run.all.filter((j) => j.region === "india"), remote = run.all.filter((j) => j.region === "remote");
  if (useBlob) { await api.put("jobs/jobs-india.json.gz", shardBuf(india, nowIso)); await api.put("jobs/jobs-remote.json.gz", shardBuf(remote, nowIso)); out.published = true; }
  return { ...out, region: process.env.VERCEL_REGION || "local", companies: companies.length, india: india.length, remote: remote.length, removedThisRun: run.removedNow, notFetchedInTime: run.timedOut, perConnector: run.perConnector, excluded: run.excluded };
}
export async function ingestHandler(req: any, res: any) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ error: "GET only" });
  if (!process.env.CRON_SECRET) return res.status(503).json({ error: "CRON_SECRET is not set for this deployment." });
  if (!authorised(req.headers?.authorization)) return res.status(401).json({ error: "Unauthorised" });
  const part = new URLSearchParams(String(req.url || "").split("?")[1] || "").get("part") === "ats" ? "ats" : "gov";
  try { res.status(200).json(await refresh(part)); }
  catch (e: any) { res.status(502).json({ error: e?.message || "Failed" }); }
}
