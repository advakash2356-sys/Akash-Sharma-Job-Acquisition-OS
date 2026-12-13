/**
 * Keyless free AI fallback (Akash Sync Agent). When neither the user nor the site owner has a Gemini key, AI calls go to
 * Pollinations' free anonymous OpenAI-compatible text API (no key, no account, $0). It mimics the tiny part of the
 * @google/genai client that handlers.ts uses: client.models.generateContent({ contents, config }) -> { text }.
 */
import { ApiError } from "./handlers.js";

export const FREE_AI_URL = process.env.FREE_AI_URL || "https://text.pollinations.ai/openai";

/** Gemini Type schema -> a plain JSON-schema-ish hint the free model can follow. */
const lower = (s: any): any => Array.isArray(s) ? s.map(lower) : s && typeof s === "object"
  ? Object.fromEntries(Object.entries(s).map(([k, v]) => [k, k === "type" && typeof v === "string" ? v.toLowerCase() : lower(v)])) : s;

export const stripFences = (t: string) => t.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();

export function keylessClient(fetchImpl: typeof fetch = fetch) {
  return {
    keyless: true,
    models: {
      async generateContent({ contents, config = {} }: { model?: string; contents: string; config?: any }) {
        const json = config.responseMimeType === "application/json";
        const sys = [config.systemInstruction || "", json ? `Reply with ONLY valid JSON, no prose and no code fences.${config.responseSchema ? ` It must match this schema: ${JSON.stringify(lower(config.responseSchema))}` : ""}` : ""].filter(Boolean).join("\n\n");
        const r = await fetchImpl(FREE_AI_URL, {
          method: "POST", signal: config.abortSignal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ model: "openai", messages: [...(sys ? [{ role: "system", content: sys }] : []), { role: "user", content: String(contents) }], ...(json ? { response_format: { type: "json_object" } } : {}) }),
        });
        if (!r.ok) throw new ApiError(r.status === 429 ? 429 : 503, `The free AI service is busy (HTTP ${r.status}). Try again in a minute, or add your own free Gemini key in Settings.`, r.status === 429 ? "RATE_LIMIT" : "OVERLOADED");
        const d: any = await r.json().catch(() => ({}));
        const raw = String(d?.choices?.[0]?.message?.content || "");
        return { text: json ? stripFences(raw) : raw };
      },
    },
  };
}
