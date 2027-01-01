import { GoogleGenAI } from "@google/genai";
import { ApiError } from "./handlers.js";

export interface InterviewerVoiceProfile {
  voiceName: string;
  stylePrompt: string;
}

/**
 * Distinct Gemini prebuilt voices per interview round for Job Acquisition OS.
 */
export const INTERVIEWER_VOICE_MAP: Record<string, InterviewerVoiceProfile> = {
  recruiter: {
    voiceName: "Kore",
    stylePrompt: "articulate, warm, professional Indian English recruiter",
  },
  hr: {
    voiceName: "Kore",
    stylePrompt: "articulate, warm, professional Indian English HR interviewer",
  },
  hiring_manager: {
    voiceName: "Charon",
    stylePrompt: "calm, direct, senior hiring manager speaking clear Indian English",
  },
  hm: {
    voiceName: "Charon",
    stylePrompt: "calm, direct, senior hiring manager speaking clear Indian English",
  },
  manager: {
    voiceName: "Charon",
    stylePrompt: "calm, direct, senior hiring manager speaking clear Indian English",
  },
  technical: {
    voiceName: "Puck",
    stylePrompt: "focused, pragmatic technical interviewer speaking crisp Indian English",
  },
  final: {
    voiceName: "Aoede",
    stylePrompt: "composed, encouraging executive interviewer speaking natural Indian English",
  },
  behavioural: {
    voiceName: "Aoede",
    stylePrompt: "composed, empathetic behavioural interviewer speaking natural Indian English",
  },
  salary: {
    voiceName: "Orus",
    stylePrompt: "steady, candid compensation partner speaking clear Indian English",
  },
};

export const DEFAULT_INTERVIEWER_VOICE: InterviewerVoiceProfile = INTERVIEWER_VOICE_MAP.recruiter;

export const TTS_MODEL_FALLBACK_ORDER = [
  "gemini-3.8-flash-lite-tts",
  "gemini-3.8-flash-tts",
  "gemini-2.5-flash-preview-tts",
  "gemini-3.1-flash-tts-preview",
];

export interface SynthesizeTTSResult {
  wavBuffer: Buffer;
  model: string;
  voiceName: string;
  latencyMs: number;
  cached: boolean;
}

const MAX_CACHE_ENTRIES = 120;
const ttsCache = new Map<string, { wavBuffer: Buffer; model: string; voiceName: string }>();

function setCache(key: string, value: { wavBuffer: Buffer; model: string; voiceName: string }) {
  if (ttsCache.has(key)) {
    ttsCache.delete(key);
  } else if (ttsCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey) ttsCache.delete(oldestKey);
  }
  ttsCache.set(key, value);
}

export function cleanTextForSpeech(raw: string): string {
  return String(raw || "")
    .replace(/[*_`#~]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 1200);
}

export function wrapPcmAsWav(pcmBuf: Buffer, sampleRate = 24000, channels = 1, bitsPerSample = 16): Buffer {
  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const blockAlign = channels * (bitsPerSample / 8);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcmBuf.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcmBuf.length, 40);
  return Buffer.concat([header, pcmBuf]);
}

export function toWavBuffer(rawBuf: Buffer, mimeType?: string): Buffer {
  if (
    rawBuf.length >= 12 &&
    rawBuf.subarray(0, 4).toString("ascii") === "RIFF" &&
    rawBuf.subarray(8, 12).toString("ascii") === "WAVE"
  ) {
    return rawBuf;
  }
  const rateMatch = (mimeType || "").match(/rate=(\d+)/i);
  const channelsMatch = (mimeType || "").match(/channels=(\d+)/i);
  const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
  const channels = channelsMatch ? Number(channelsMatch[1]) : 1;
  return wrapPcmAsWav(rawBuf, sampleRate, channels, 16);
}

function extractStatus(err: any): number | null {
  const direct = Number(err?.status ?? err?.code);
  if (Number.isFinite(direct) && direct >= 400) return direct;
  const msg = String(err?.message || err || "");
  const m = msg.match(/"code"\s*:\s*(\d{3})/) || msg.match(/\b(4\d\d|5\d\d)\b/);
  return m ? Number(m[1]) : null;
}

function isRetryableStatus(status: number | null): boolean {
  return status === null || status === 429 || status === 408 || status >= 500;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function resolveInterviewerVoice(voiceId?: string): InterviewerVoiceProfile {
  if (!voiceId) return DEFAULT_INTERVIEWER_VOICE;
  const key = voiceId.trim().toLowerCase().replace(/\s+/g, "_");
  if (INTERVIEWER_VOICE_MAP[key]) return INTERVIEWER_VOICE_MAP[key];
  for (const [id, profile] of Object.entries(INTERVIEWER_VOICE_MAP)) {
    if (id.includes(key) || key.includes(id)) return profile;
  }
  return DEFAULT_INTERVIEWER_VOICE;
}

export async function synthesizeInterviewerSpeech(
  rawText: string,
  voiceId?: string,
  apiKey?: string,
  lang?: "en" | "hi"
): Promise<SynthesizeTTSResult> {
  const startTime = Date.now();
  const text = cleanTextForSpeech(rawText);
  if (!text) {
    throw new ApiError(400, "Text is required for speech synthesis.", "BAD_INPUT");
  }

  const key = apiKey || process.env.GEMINI_API_KEY;
  if (!key) {
    throw new ApiError(400, "Add your free Gemini API key in Settings to use interviewer voice.", "NO_API_KEY");
  }

  const profile = resolveInterviewerVoice(voiceId);
  const langKey = lang === "hi" ? "hi" : "en";
  const cacheKey = `${profile.voiceName}::${langKey}::${text}`;
  const hit = ttsCache.get(cacheKey);
  if (hit) {
    setCache(cacheKey, hit);
    return {
      wavBuffer: hit.wavBuffer,
      model: hit.model,
      voiceName: hit.voiceName,
      latencyMs: Date.now() - startTime,
      cached: true,
    };
  }

  const gemini = new GoogleGenAI({ apiKey: key });
  const style = lang === "hi"
    ? `${profile.stylePrompt}, speaking natural conversational Hinglish`
    : profile.stylePrompt;
  const prompt = `Speak in a ${style} tone:\n${text}`;

  const MAX_ROUNDS = 2;
  let lastError: any = null;

  for (let round = 0; round < MAX_ROUNDS; round++) {
    let sawRetryable = false;

    for (const model of TTS_MODEL_FALLBACK_ORDER) {
      try {
        const resp = await gemini.models.generateContent({
          model,
          contents: [{ parts: [{ text: prompt }] }],
          config: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: profile.voiceName },
              },
            },
          },
        });

        const audioPart = resp.candidates?.[0]?.content?.parts?.find(
          (p: any) => p?.inlineData?.data
        );
        if (!audioPart?.inlineData?.data) {
          throw new Error(`Model ${model} returned no audio payload`);
        }

        const rawBuf = Buffer.from(audioPart.inlineData.data, "base64");
        if (rawBuf.length < 100) {
          throw new Error(`Model ${model} returned too few audio bytes (${rawBuf.length})`);
        }

        const wavBuffer = toWavBuffer(rawBuf, audioPart.inlineData.mimeType);
        setCache(cacheKey, { wavBuffer, model, voiceName: profile.voiceName });

        return {
          wavBuffer,
          model,
          voiceName: profile.voiceName,
          latencyMs: Date.now() - startTime,
          cached: false,
        };
      } catch (err: any) {
        lastError = err;
        const status = extractStatus(err);
        if (status === 400 || status === 401 || status === 403) {
          if (/api key|permission|unauth/i.test(String(err?.message || ""))) {
            throw new ApiError(401, "Gemini API key was rejected for voice synthesis.", "BAD_API_KEY");
          }
        }
        if (isRetryableStatus(status)) {
          sawRetryable = true;
        }
      }
    }

    if (!sawRetryable || round === MAX_ROUNDS - 1) {
      break;
    }
    await sleep(450 * (round + 1));
  }

  const status = extractStatus(lastError);
  if (status === 429) {
    throw new ApiError(429, "Voice rate limit reached for a moment. Showing text instead.", "RATE_LIMIT");
  }
  throw new ApiError(502, "Interviewer voice is temporarily unavailable.", "TTS_UNAVAILABLE");
}
