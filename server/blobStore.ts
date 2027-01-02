/**
 * Env-aware Blob store for daily-refreshed job shards.
 * - Production (BLOB_READ_WRITE_TOKEN set): lazily loads @vercel/blob (Free Hobby tier).
 * - Local / Google AI Studio Build (no token): uses an isolated in-memory BlobApi adapter.
 * Akash Sync Agent.
 */
import { ungz } from "./atsIngest.js";

export interface BlobApi {
  put(path: string, body: Buffer): Promise<string>;
  list(): Promise<{ name: string; url: string; uploadedAt: string }[]>;
  getBuffer?(name: string): Buffer | null;
}

const HOST = /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\/jobs\//;

export const blobEnabled = () => Boolean((process.env.BLOB_READ_WRITE_TOKEN || "").trim());

const normalizeShardName = (p: string) => p.replace(/^jobs\//, "").replace(/\.json\.gz$/, "");

async function loadVercelBlob() {
  return import("@vercel/blob");
}

export const realBlob: BlobApi = {
  async put(path, body) {
    const { put } = await loadVercelBlob();
    const r = await put(path, body, {
      access: "public",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/gzip",
      cacheControlMaxAge: 300,
    });
    return r.url;
  },
  async list() {
    const { list } = await loadVercelBlob();
    const r = await list({ prefix: "jobs/", limit: 20 });
    return r.blobs
      .filter((b) => HOST.test(b.url))
      .map((b) => ({
        name: normalizeShardName(b.pathname),
        url: b.url,
        uploadedAt: new Date(b.uploadedAt).toISOString(),
      }));
  },
};

export interface MemoryBlobApi extends BlobApi {
  clear(): void;
}

export function createMemoryBlobStore(): MemoryBlobApi {
  const entries = new Map<string, { body: Buffer; uploadedAt: string }>();
  return {
    async put(path, body) {
      const name = normalizeShardName(path);
      entries.set(name, { body: Buffer.from(body), uploadedAt: new Date().toISOString() });
      return `memory://jobs/${name}.json.gz`;
    },
    async list() {
      return [...entries.entries()].map(([name, entry]) => ({
        name,
        url: `memory://jobs/${name}.json.gz`,
        uploadedAt: entry.uploadedAt,
      }));
    },
    getBuffer(name: string) {
      return entries.get(normalizeShardName(name))?.body ?? null;
    },
    clear() {
      entries.clear();
    },
  };
}

export const memoryBlob: MemoryBlobApi = createMemoryBlobStore();

export const getBlobApi = (on: boolean = blobEnabled()): BlobApi => (on ? realBlob : memoryBlob);

/** Previous rows for the diff: the Blob copy if there is one, else null (caller falls back to the committed shard). */
export async function readBlobShard(
  name: string,
  api: BlobApi = getBlobApi(),
  fetcher: typeof fetch = fetch
): Promise<any | null> {
  try {
    if (typeof api.getBuffer === "function") {
      const buf = api.getBuffer(name);
      return buf ? ungz(buf) : null;
    }
    const e = (await api.list()).find((x) => x.name === name);
    if (!e) return null;
    const r = await fetcher(e.url);
    return r.ok ? ungz(Buffer.from(await r.arrayBuffer())) : null;
  } catch {
    return null;
  }
}
