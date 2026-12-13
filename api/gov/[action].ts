import { postingsHandler } from "../../server/govApi/postings.js";
import { ingestHandler } from "../../server/govApi/ingest.js";
import { atsHandler } from "../../server/govApi/ats.js";
import { shardsHandler } from "../../server/govApi/shards.js";
/** /api/gov/postings (public feed) and /api/gov/ingest (CRON_SECRET cron) share one function: Hobby allows 12 functions per deployment. Runs in bom1. Akash Sync Agent. */
export default async function handler(req: any, res: any) {
  const action = String(req.query?.action || String(req.url || "").split("?")[0].split("/").pop() || "");
  if (action === "postings") return postingsHandler(req, res);
  if (action === "ingest") return ingestHandler(req, res);
  if (action === "ats") return atsHandler(req, res);
  if (action === "shards") return shardsHandler(req, res);
  return res.status(404).json({ error: "Not found" });
}
