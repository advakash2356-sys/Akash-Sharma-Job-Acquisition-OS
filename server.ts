import { atsHandler } from "./server/govApi/ats.js";
import { shardsHandler } from "./server/govApi/shards.js";
import { govPostings } from "./server/govPostings.js";
import { requireUser } from "./server/requireUser.js";
import { publicBanner } from "./server/admin.js";
import { adminCheck, adminData, adminOp, adminSaveConfig, adminWhoami } from "./server/admin.js";
import { funnelEvent } from "./server/events.js";
import { googleClientId, signIn, visit } from "./server/users.js";
import { aiRateLimit, checkBody, checkOrigin, clientIp } from "./server/guard.js";
import express from "express";
import aliveHandler from "./api/jobs/alive.js";
import feedbackHandler from "./api/feedback.js";
import commentsHandler from "./api/comments.js";
import gmailSyncHandler from "./api/gmail-sync/[action].js";
import mcpHandler from "./api/mcp/[action].js";
import path from "path";
import { createServer as createViteServer } from "vite";
import { verifyGoogleIdToken } from "./server/googleAuth.js";
import { rateLimit, searchJobs } from "./server/jobsSearch.js";
import { findJobs } from "./server/finder.js";
import { handleAction, keyFromHeaders, allowPublicAiFromHeaders, serverKeyConfigured, freeAiAvailable, ApiError } from "./server/handlers.js";
import { synthesizeInterviewerSpeech } from "./server/ttsService.js";
import { checkDomainHandler } from "./api/_lib/domainCheck.js";
import { getStorageBackend } from "./server/dashboardDb.js";

async function startServer() {
  const app = express();
  app.disable("x-powered-by");
  const PORT = Number(process.env.PORT) || 3000;

  // Baseline security headers for Express / AI Studio Build (no X-Frame-Options: DENY here so AI Studio preview iframe works; Vercel production enforces DENY via vercel.json).
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(self), geolocation=(), payment=(), usb=()");
    next();
  });

  app.use(express.json({ limit: "5mb" }));

  app.get("/api/health", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true, status: "ok", runtime: process.env.VERCEL === "1" ? "vercel" : "node", storage: getStorageBackend(), timestamp: new Date().toISOString() });
  });
  app.all("/api/check-domain", (req, res) => checkDomainHandler(req, res));
  app.all("/api/gov/check-domain", (req, res) => checkDomainHandler(req, res));
  app.get("/api/gov/postings", async (_req, res) => { try { res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=3600"); res.json(await govPostings()); } catch (e: any) { res.status(502).json({ error: e.message }); } });
  app.post("/api/gov/ats", (req, res) => atsHandler(req, res));
  app.get("/api/gov/shards", (req, res) => shardsHandler(req, res));
  app.get("/api/status", async (_req, res) => res.json({ serverKey: serverKeyConfigured(), freeAi: freeAiAvailable(), googleClientId: googleClientId() || null, banner: await publicBanner() }));
  app.post("/api/auth/google", async (req, res) => {
    try {
      checkOrigin(req.headers);
      res.json(await signIn(req.body, String(req.headers["user-agent"] || "")));
    } catch (e: any) {
      res.status(e instanceof ApiError ? e.status : 500).json({ error: e.message || "Failed", code: e.code });
    }
  });
  app.post("/api/auth/event", async (req, res) => {
    try { checkOrigin(req.headers); res.json(await funnelEvent(req.body, clientIp(req.headers, req.socket?.remoteAddress))); }
    catch (e: any) { res.status(e instanceof ApiError ? e.status : 500).json({ error: e.message || "Failed", code: e.code }); }
  });
  app.all("/api/admin/:action", async (req, res) => {
    res.setHeader("X-Robots-Tag", "noindex, nofollow"); res.setHeader("Cache-Control", "no-store");
    try {
      checkOrigin(req.headers);
      const a = req.params.action;
      if (a === "check" && req.method === "POST") return res.json(await adminCheck(req.body));
      if (a === "op" && req.method === "POST") return res.json(await adminOp(req.headers.authorization, req.body));
      if (a === "whoami" && req.method === "GET") return res.json(await adminWhoami(req.headers.authorization));
      if (a === "data" && req.method === "GET") return res.json(await adminData(req.headers.authorization));
      if (a === "config" && req.method === "POST") return res.json(await adminSaveConfig(req.headers.authorization, req.body));
      throw new ApiError(404, "Not found", "NOT_FOUND");
    } catch (e: any) { res.status(e instanceof ApiError ? e.status : 500).json({ error: e.message || "Failed", code: e.code }); }
  });
  app.post("/api/auth/visit", async (req, res) => {
    try { checkOrigin(req.headers); res.json(await visit(req.body, clientIp(req.headers, req.socket?.remoteAddress))); }
    catch (e: any) { res.status(e instanceof ApiError ? e.status : 500).json({ error: e.message || "Failed", code: e.code }); }
  });
  app.all("/api/feedback", (req, res) => feedbackHandler(req, res));
  app.all("/api/comments", (req, res) => commentsHandler(req, res));
  app.all("/api/gmail-sync/:action", (req, res) => { (req as any).query = { ...req.query, action: req.params.action }; return gmailSyncHandler(req, res); });
  app.all("/api/mcp/:action", (req, res) => { (req as any).query = { ...req.query, action: req.params.action }; return mcpHandler(req, res); });
  app.post("/api/jobs/alive", (req, res) => aliveHandler(req, res));
  app.post("/api/jobs/search", async (req, res) => {
    try {
      checkOrigin(req.headers); await requireUser(req.headers); checkBody(req.body);
      rateLimit(clientIp(req.headers, req.ip));
      res.json({ result: await searchJobs(req.body || {}) });
    } catch (e: any) {
      res.status(e instanceof ApiError ? e.status : 500).json({ error: e.message || "Failed", code: e.code });
    }
  });
  app.post("/api/jobs/find", async (req, res) => {
    try {
      checkOrigin(req.headers); await requireUser(req.headers); checkBody(req.body);
      rateLimit(clientIp(req.headers, req.ip));
      res.json({ result: await findJobs(req.body?.profile || {}) });
    } catch (e: any) {
      res.status(e instanceof ApiError ? e.status : e?.status || 500).json({ error: e.message || "Failed", code: e.code });
    }
  });
  app.post("/api/ai/:action", async (req, res) => {
    try {
      checkOrigin(req.headers); await requireUser(req.headers); checkBody(req.body); aiRateLimit(clientIp(req.headers, req.ip));
      if (req.params.action === "tts") {
        const { text, voiceId, lang } = req.body || {};
        const tts = await synthesizeInterviewerSpeech(
          String(text || ""),
          typeof voiceId === "string" ? voiceId : undefined,
          keyFromHeaders(req.headers),
          lang === "hi" ? "hi" : "en"
        );
        res.setHeader("Content-Type", "audio/wav");
        res.setHeader("Cache-Control", "private, max-age=300");
        res.setHeader("X-TTS-Model", tts.model);
        res.setHeader("X-TTS-Voice", tts.voiceName);
        res.setHeader("X-TTS-Latency-Ms", String(tts.latencyMs));
        res.setHeader("X-TTS-Cache", tts.cached ? "hit" : "miss");
        return res.status(200).send(tts.wavBuffer);
      }
      res.json(await handleAction(req.params.action, req.body || {}, keyFromHeaders(req.headers), allowPublicAiFromHeaders(req.headers)));
    } catch (e: any) {
      res.status(e instanceof ApiError ? e.status : 500).json({ error: e.message || "Failed", code: e.code });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath, { dotfiles: "allow", redirect: false }));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
