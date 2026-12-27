import { ApiError } from "../../server/handlers.js";
import { signIn, visit } from "../../server/users.js";
import { funnelEvent } from "../../server/events.js";
import { checkOrigin, clientIp } from "../../server/guard.js";

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  try {
    checkOrigin(req.headers);
    const a = String(req.query?.action || "");
    if (a === "google") return res.status(200).json(await signIn(req.body, String(req.headers["user-agent"] || "")));
    if (a === "visit") return res.status(200).json(await visit(req.body, clientIp(req.headers, req.socket?.remoteAddress)));
    if (a === "event") return res.status(200).json(await funnelEvent(req.body, clientIp(req.headers, req.socket?.remoteAddress)));
    throw new ApiError(404, "Not found", "NOT_FOUND");
  } catch (e: any) {
    res.status(e instanceof ApiError ? e.status : 500).json({ error: e.message || "Failed", code: e.code });
  }
}
