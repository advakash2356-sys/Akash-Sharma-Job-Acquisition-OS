/** Free Vercel Blob (Hobby) store for the daily-refreshed job shards. Optional: with no BLOB_READ_WRITE_TOKEN the app serves the committed shards. Akash Sync Agent. */
import { put, list } from "@vercel/blob";
import { ungz } from "./atsIngest.js";
export interface BlobApi {
  put(path: string, body: Buffer): Promise<string>;
  list(): Promise<{ name: string; url: string; uploadedAt: string }[]>;
}
const HOST = /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\/jobs\//;
export const blobEnabled = () => !!process.env.BLOB_READ_WRITE_TOKEN;
export const realBlob: BlobApi = {
  async put(path, body) { const r = await put(path, body, { access: "public", addRandomSuffix: false, allowOverwrite: true, contentType: "application/gzip", cacheControlMaxAge: 300 }); return r.url; },
  async list() { const r = await list({ prefix: "jobs/", limit: 20 }); return r.blobs.filter((b) => HOST.test(b.url)).map((b) => ({ name: b.pathname.replace(/^jobs\//, "").replace(/\.json\.gz$/, ""), url: b.url, uploadedAt: new Date(b.uploadedAt).toISOString() })); },
};
/** Previous rows for the diff: the Blob copy if there is one, else null (caller falls back to the committed shard). */
export async function readBlobShard(name: string, api: BlobApi = realBlob, fetcher: typeof fetch = fetch): Promise<any | null> {
  try { const e = (await api.list()).find((x) => x.name === name); if (!e) return null; const r = await fetcher(e.url); return r.ok ? ungz(Buffer.from(await r.arrayBuffer())) : null; } catch { return null; }
}
