import { postingsHandler } from "../../server/govApi/postings.js";
import { ingestHandler } from "../../server/govApi/ingest.js";
import { atsHandler } from "../../server/govApi/ats.js";
import { shardsHandler } from "../../server/govApi/shards.js";
import { checkDomainHandler } from "../_lib/domainCheck.js";
import { getStorageBackend } from "../../server/dashboardDb.js";

const POLICY_VERSION = "2026-12-v2";

/**
 * Multiplexed public/cron endpoint handler (Hobby allows 12 functions per deployment).
 * Handles: postings, ingest, ats, shards, check-domain (/api/check-domain), health (/api/health).
 * Runs in bom1. Akash Sync Agent.
 */
export default async function handler(req: any, res: any) {
  const action = String(req.query?.action || String(req.url || "").split("?")[0].split("/").pop() || "");
  if (action === "postings") return postingsHandler(req, res);
  if (action === "ingest") return ingestHandler(req, res);
  if (action === "ats") return atsHandler(req, res);
  if (action === "shards") return shardsHandler(req, res);
  if (action === "check-domain") return checkDomainHandler(req, res);
  if (action === "health") {
    res.setHeader?.("Cache-Control", "no-store");
    return res.status(200).json({
      ok: true,
      status: "healthy",
      runtime: process.env.VERCEL === "1" ? "vercel" : "node",
      storage: getStorageBackend(),
      policyVersion: POLICY_VERSION,
      timestamp: new Date().toISOString(),
    });
  }
  return res.status(404).json({ error: "Not found" });
}
