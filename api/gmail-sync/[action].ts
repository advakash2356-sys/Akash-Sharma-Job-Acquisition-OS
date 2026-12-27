import {
  handleGmailAuthUrl,
  handleGmailCallback,
  handleGmailRevoke,
  handleGmailRun,
  handleGmailStatus,
} from "../../server/gmailSync.js";
import { checkOrigin } from "../../server/guard.js";

export default async function handler(req: any, res: any) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  const action = String(req.query?.action || "");
  try {
    if (action === "callback" && req.method === "GET") {
      return await handleGmailCallback(req, res);
    }
    checkOrigin(req.headers);
    if (action === "auth-url" && req.method === "GET") return await handleGmailAuthUrl(req, res);
    if (action === "status" && req.method === "GET") return await handleGmailStatus(req, res);
    if (action === "run" && req.method === "POST") return await handleGmailRun(req, res);
    if (action === "revoke" && req.method === "POST") return await handleGmailRevoke(req, res);
    return res.status(404).json({ error: "Not found" });
  } catch (e: any) {
    return res.status(e?.status || 500).json({ error: e?.message || "Gmail sync error", code: e?.code });
  }
}
