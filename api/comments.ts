import { ApiError } from "../server/handlers.js";
import { checkBody, checkOrigin, clientIp } from "../server/guard.js";
import { listComments, postComment } from "../server/community.js";

function readJsonBody(req: any): any {
  let raw: any;
  try {
    raw = req.body;
  } catch {
    throw new ApiError(400, "Invalid JSON", "BAD_JSON");
  }
  if (typeof raw === "string") {
    try {
      return raw.trim() ? JSON.parse(raw) : {};
    } catch {
      throw new ApiError(400, "Invalid JSON", "BAD_JSON");
    }
  }
  if (raw != null && typeof raw !== "object") {
    throw new ApiError(400, "Invalid JSON", "BAD_JSON");
  }
  return raw || {};
}

export default async function handler(req: any, res: any) {
  try {
    if (req.method === "GET") { res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300"); return res.status(200).json(await listComments()); }
    if (req.method !== "POST") return res.status(405).json({ error: "GET or POST only" });
    const body = readJsonBody(req);
    checkOrigin(req.headers); checkBody(body);
    if (!req.headers.origin) throw new ApiError(403, "Comment from the website.", "BAD_ORIGIN");
    res.status(200).json(await postComment(body, clientIp(req.headers, req.socket?.remoteAddress)));
  } catch (e: any) {
    const isBadJson = e instanceof SyntaxError || /invalid json/i.test(String(e?.message || ""));
    const status = e instanceof ApiError ? e.status : isBadJson ? 400 : 500;
    res.status(status).json({ error: isBadJson ? "Invalid JSON" : (e.message || "Failed"), code: isBadJson ? "BAD_JSON" : e.code });
  }
}
