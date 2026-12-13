import { ApiError } from "../../server/handlers.js";
import { rateLimit } from "../../server/jobsSearch.js";
import { findJobs } from "../../server/finder.js";
import { requireUser } from "../../server/requireUser.js";
import { checkBody, checkOrigin, clientIp } from "../../server/guard.js";

/** Profile-driven job finder (server/finder.ts). Akash Sync Agent. */
export default async function handler(req: any, res: any) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  try {
    checkOrigin(req.headers); await requireUser(req.headers); checkBody(req.body);
    rateLimit(clientIp(req.headers, req.socket?.remoteAddress));
    res.status(200).json({ result: await findJobs(req.body?.profile || {}) });
  } catch (e: any) {
    const status = e instanceof ApiError ? e.status : e?.status || 500;
    res.status(status).json({ error: e.message || "Failed", code: e.code });
  }
}
