/**
 * Gemini Neural TTS playback for Job Acquisition OS mock interviews.
 * Uses POST /api/ai/tts with sentence-level chunking and lookahead prefetching.
 * Never falls back to robotic browser speechSynthesis; shows a calm notice on error.
 */
import { authedFetch } from './api';
import { getUserApiKey } from './userApiKey';
import type { TinyASRLanguage } from './tinyasrSTT';
import { splitIntoSentences } from './voiceSentences';
export { splitIntoSentences };

export interface InterviewerVoiceMeta {
  model: string;
  voice: string;
  latencyMs: number;
  cached: boolean;
}

export interface InterviewerVoiceCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
  onMeta?: (meta: InterviewerVoiceMeta) => void;
}

export const TTS_UNAVAILABLE_NOTICE =
  'Interviewer voice is temporarily unavailable — question shown in text.';

interface ActiveSession {
  id: number;
  stopped: boolean;
  abortController: AbortController;
  currentAudio: HTMLAudioElement | null;
  currentUrl: string | null;
}

let sessionCounter = 0;
let activeSession: ActiveSession | null = null;

function cleanupAudio(session: ActiveSession) {
  if (session.currentAudio) {
    try {
      session.currentAudio.onended = null;
      session.currentAudio.onerror = null;
      session.currentAudio.pause();
      session.currentAudio.removeAttribute('src');
    } catch { /* ignore */ }
    session.currentAudio = null;
  }
  if (session.currentUrl) {
    try {
      URL.revokeObjectURL(session.currentUrl);
    } catch { /* ignore */ }
    session.currentUrl = null;
  }
}

export function stopInterviewerVoice(): void {
  if (!activeSession) return;
  const session = activeSession;
  activeSession = null;
  session.stopped = true;
  try {
    session.abortController.abort();
  } catch { /* ignore */ }
  cleanupAudio(session);
}

async function fetchSentenceAudio(
  sentence: string,
  voiceId: string | undefined,
  lang: TinyASRLanguage,
  signal: AbortSignal
): Promise<{ blob: Blob; meta: InterviewerVoiceMeta }> {
  const t0 = performance.now();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const userKey = getUserApiKey();
  if (userKey) headers['x-user-gemini-key'] = userKey;

  const res = await authedFetch(
    '/api/ai/tts',
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ text: sentence, voiceId, lang }),
    },
    { timeoutMs: 30000, signal },
    'Interviewer voice'
  );

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `TTS HTTP ${res.status}`);
  }

  const blob = await res.blob();
  const meta: InterviewerVoiceMeta = {
    model: res.headers.get('X-TTS-Model') || 'gemini-tts',
    voice: res.headers.get('X-TTS-Voice') || 'default',
    latencyMs: Number(res.headers.get('X-TTS-Latency-Ms')) || Math.round(performance.now() - t0),
    cached: res.headers.get('X-TTS-Cache') === 'hit',
  };
  return { blob, meta };
}

function playBlob(session: ActiveSession, blob: Blob): Promise<void> {
  return new Promise((resolve, reject) => {
    if (session.stopped) {
      resolve();
      return;
    }
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.preload = 'auto';
    session.currentAudio = audio;
    session.currentUrl = url;

    const finish = (err?: any) => {
      cleanupAudio(session);
      if (err) reject(err);
      else resolve();
    };

    audio.onended = () => finish();
    audio.onerror = () => finish(new Error('Audio playback failed'));

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch((err) => finish(err));
    }
  });
}

export async function speakInterviewer(
  text: string,
  voiceId?: string,
  lang: TinyASRLanguage = 'en',
  callbacks: InterviewerVoiceCallbacks = {}
): Promise<void> {
  stopInterviewerVoice();
  const sentences = splitIntoSentences(text);
  if (sentences.length === 0) {
    callbacks.onEnd?.();
    return;
  }

  const session: ActiveSession = {
    id: ++sessionCounter,
    stopped: false,
    abortController: new AbortController(),
    currentAudio: null,
    currentUrl: null,
  };
  activeSession = session;

  // Prefetch sentences in parallel so playback starts immediately on sentence 1
  const fetches = sentences.map((sentence) => {
    const p = fetchSentenceAudio(sentence, voiceId, lang, session.abortController.signal);
    p.catch(() => {});
    return p;
  });

  let started = false;
  let hadError = false;

  try {
    for (const p of fetches) {
      if (session.stopped) break;
      try {
        const { blob, meta } = await p;
        if (session.stopped) break;
        callbacks.onMeta?.(meta);
        if (!started) {
          started = true;
          callbacks.onStart?.();
        }
        await playBlob(session, blob);
      } catch (err: any) {
        if (session.stopped || err?.name === 'AbortError' || err?.code === 'CANCELLED') {
          break;
        }
        if (!hadError) {
          hadError = true;
          callbacks.onError?.(err?.message || TTS_UNAVAILABLE_NOTICE);
        }
        break;
      }
    }
  } finally {
    if (activeSession?.id === session.id) {
      activeSession = null;
    }
    callbacks.onEnd?.();
  }
}
