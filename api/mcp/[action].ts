import { handleDashboardApi, handleMcpJobTracker } from "../../server/mcpTracker.js";

export default async function handler(req: any, res: any) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  const action = String(req.query?.action || "");
  if (action === "job-tracker") {
    return await handleMcpJobTracker(req, res);
  }
  if (action === "dashboard") {
    return await handleDashboardApi(req, res);
  }
  return res.status(404).json({ error: "Not found" });
}
