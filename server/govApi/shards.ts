import { extraQuery } from "./postings.js";
import { blobEnabled, realBlob, type BlobApi } from "../blobStore.js";
/** GET /api/gov/shards: where the latest cron-published job shards live in Blob ({shards:{india:{url,uploadedAt},...}}). Public, read-only, no personal data; CDN-cached 5 minutes. Empty when Blob is not configured, and the app then uses the committed shards. */
export async function shardsList(api: BlobApi = realBlob, on = blobEnabled()) {
  if (!on) return {}; const m: Record<string, { url: string; uploadedAt: string }> = {};
  for (const b of await api.list()) { const n = b.name.replace(/^jobs-/, ""); if (["india", "remote", "gov"].includes(n)) m[n === "india" ? "jobs-india" : n === "remote" ? "jobs-remote" : "jobs-gov"] = { url: b.url, uploadedAt: b.uploadedAt }; }
  return m;
}
export async function shardsHandler(req: any, res: any) {
  if (req.method !== "GET") return res.status(405).json({ error: "GET only" });
  if (extraQuery(req.url)) return res.status(400).json({ error: "No query parameters accepted" });
  try { res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600"); res.status(200).json({ shards: await shardsList() }); }
  catch { res.setHeader("Cache-Control", "no-store"); res.status(200).json({ shards: {} }); }
}
