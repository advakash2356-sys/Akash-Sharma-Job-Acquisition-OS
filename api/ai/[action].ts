import { handleAction, keyFromHeaders, allowPublicAiFromHeaders, ApiError } from "../../server/handlers.js";
import { synthesizeInterviewerSpeech } from "../../server/ttsService.js";
import { requireUser } from "../../server/requireUser.js";
import { aiRateLimit, checkBody, checkOrigin, clientIp } from "../../server/guard.js";
import { sharedAiDowGuard } from "../_lib/dowGuard.js";

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  try {
    checkOrigin(req.headers);
    const user = await requireUser(req.headers);
    checkBody(req.body);
    const ip = clientIp(req.headers, req.socket?.remoteAddress);
    aiRateLimit(ip);
    const bodyChars = JSON.stringify(req.body || {}).length;
    const dow = sharedAiDowGuard.checkAndConsume(`${user.email || ip}`, bodyChars);
    if (!dow.allowed) {
      if (dow.retryAfterSec) res.setHeader?.("Retry-After", String(dow.retryAfterSec));
      throw new ApiError(dow.status, dow.message || "AI quota exceeded.", dow.code || "RATE_LIMIT");
    }
    const action = String(req.query.action || "");
    if (action === "tts") {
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
    const out = await handleAction(action, req.body || {}, keyFromHeaders(req.headers), allowPublicAiFromHeaders(req.headers));
    res.status(200).json(out);
  } catch (e: any) {
    const status = e instanceof ApiError ? e.status : 500;
    res.status(status).json({ error: e.message || "Failed", code: e.code });
  }
}
