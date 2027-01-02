/**
 * Voluntary on-device speech-to-text powered by Telegram TinyASR (WebAssembly).
 * Nothing downloads until the user explicitly opts in via enableVoice / preloadTinyASR.
 * Audio stays on this device; only the resulting text transcript is used by the app.
 */

export interface TinyASRCallbacks {
  onInterimText: (text: string, isFinal: boolean) => void;
  onFinalText: (text: string) => void;
  onVolumeChange?: (volume: number) => void;
  onError?: (error: string) => void;
  onStateChange?: (state: 'idle' | 'listening' | 'processing' | 'error') => void;
  onUtteranceFinal?: (text: string) => void;
  onEnd?: () => void;
}

export type TinyASRLanguage = 'en' | 'hi';

export interface TinyASROptions {
  language?: TinyASRLanguage;
  continuous?: boolean;
}

export interface TinyASRLoadState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  language: TinyASRLanguage | null;
  progress: number;
  cached: boolean;
  error?: string;
}

export interface VoicePreference {
  enabled: boolean;
  language: TinyASRLanguage;
  speakQuestions: boolean;
}

const HF = 'https://huggingface.co/TelegramMessenger/TinyASR/resolve/688bb321efd4609a4ff1378647faba0a6ce4e48e/models/';
const BASE = ((import.meta as any).env?.BASE_URL || '/') + 'tinyasr/';
export const TINYASR_CACHE_NAME = 'jaos-tinyasr-v1';
const PREF_KEY = 'jaos_voice_kit_pref';
const RATE = 16000;

export const TINYASR_PACK_INFO: Record<TinyASRLanguage, { label: string; sizeMb: number; file: string; bytes: number }> = {
  en: { label: 'English', sizeMb: 34, file: 'en-ru-uk.tzf.gz', bytes: 33400935 },
  hi: { label: 'Hindi / Hinglish', sizeMb: 32, file: 'hi-mr-ur.tzf.gz', bytes: 31845582 },
};

export const TINYASR_UNAVAILABLE = 'tinyasr-unavailable';
export const TINYASR_UNAVAILABLE_MESSAGE =
  "On-device voice couldn't start. Check your connection and try again, or keep typing your answer.";

export function getVoicePreference(): VoicePreference {
  if (typeof window === 'undefined') return { enabled: false, language: 'en', speakQuestions: true };
  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (!raw) return { enabled: false, language: 'en', speakQuestions: true };
    const parsed = JSON.parse(raw);
    return {
      enabled: parsed?.enabled === true,
      language: parsed?.language === 'hi' ? 'hi' : 'en',
      speakQuestions: parsed?.speakQuestions !== false,
    };
  } catch {
    return { enabled: false, language: 'en', speakQuestions: true };
  }
}

const prefListeners = new Set<() => void>();
export function setVoicePreference(patch: Partial<VoicePreference>): VoicePreference {
  const next = { ...getVoicePreference(), ...patch };
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify(next));
  } catch { /* ignore storage quota */ }
  prefListeners.forEach((fn) => fn());
  return next;
}
export function subscribeVoicePreference(fn: () => void): () => void {
  prefListeners.add(fn);
  return () => { prefListeners.delete(fn); };
}

let loadState: TinyASRLoadState = { status: 'idle', language: null, progress: 0, cached: false };
const loadListeners = new Set<() => void>();
function setLoadState(next: Partial<TinyASRLoadState>) {
  loadState = { ...loadState, ...next };
  loadListeners.forEach((fn) => fn());
}
export function subscribeTinyASRLoad(fn: () => void): () => void {
  loadListeners.add(fn);
  return () => { loadListeners.delete(fn); };
}
export function getTinyASRLoadState(): TinyASRLoadState {
  return loadState;
}

export function isTinyASRSupported(): boolean {
  return typeof window !== 'undefined' &&
    typeof WebAssembly !== 'undefined' &&
    typeof Worker !== 'undefined' &&
    typeof DecompressionStream !== 'undefined' &&
    typeof AudioWorkletNode !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia;
}

const absolute = (url: string) => new URL(url, window.location.href).href;

export async function isTinyASRCached(language: TinyASRLanguage): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    if (!(await caches.has(TINYASR_CACHE_NAME))) return false;
    const cache = await caches.open(TINYASR_CACHE_NAME);
    const packUrl = absolute(HF + TINYASR_PACK_INFO[language].file);
    const vadUrl = absolute(HF + 'silero_vad.onnx.gz');
    const [m, v] = await Promise.all([cache.match(packUrl), cache.match(vadUrl)]);
    return !!(m && v);
  } catch {
    return false;
  }
}

export async function clearTinyASRCache(): Promise<void> {
  resetRuntime();
  setLoadState({ status: 'idle', language: null, progress: 0, cached: false, error: undefined });
  setVoicePreference({ enabled: false });
  if (typeof caches !== 'undefined') {
    try {
      await caches.delete(TINYASR_CACHE_NAME);
    } catch { /* ignore */ }
  }
}

async function fetchCached(
  url: string,
  expected: number,
  onProgress: (loaded: number, total: number) => void,
): Promise<{ data: ArrayBuffer; cached: boolean }> {
  url = absolute(url);
  let cache: Cache | undefined;
  try {
    cache = await caches.open(TINYASR_CACHE_NAME);
    const hit = await cache.match(url);
    if (hit) {
      const data = await hit.arrayBuffer();
      onProgress(1, 1);
      return { data, cached: true };
    }
  } catch {
    // Continue without persistent caching if storage is blocked.
  }

  const response = await fetch(url);
  if (!response.ok) throw new Error('Download failed (' + response.status + '): ' + url);
  const total = Number(response.headers.get('content-length')) || expected;
  let data: ArrayBuffer;
  if (response.body) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.length;
      onProgress(Math.min(loaded, total), total);
    }
    const all = new Uint8Array(loaded);
    let offset = 0;
    for (const c of chunks) { all.set(c, offset); offset += c.length; }
    data = all.buffer;
  } else {
    data = await response.arrayBuffer();
  }
  try {
    await cache?.put(url, new Response(data.slice(0)));
  } catch {
    // Quota or private browsing; the current session can still use the model.
  }
  onProgress(1, 1);
  return { data, cached: false };
}

async function unpack(data: ArrayBuffer): Promise<ArrayBuffer> {
  const b = new Uint8Array(data);
  if (b[0] !== 0x1f || b[1] !== 0x8b) return data;
  return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

class WorkerClient {
  worker: Worker;
  private seq = 0;
  private pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
  private closed = false;

  constructor(public language: TinyASRLanguage) {
    this.worker = new Worker(absolute(BASE + 'worker.js'));
    this.worker.onmessage = (ev) => {
      const p = this.pending.get(ev.data.id);
      if (!p) return;
      this.pending.delete(ev.data.id);
      if (ev.data.error) p.reject(new Error(ev.data.error));
      else p.resolve(ev.data.result);
    };
    this.worker.onerror = (ev) => {
      ev.preventDefault();
      this.close(new Error(ev.message || 'TinyASR worker failed'));
    };
  }

  send<T>(message: Record<string, unknown>, transfer: Transferable[] = []): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      if (this.closed) { reject(new Error('TinyASR worker is closed')); return; }
      const id = ++this.seq;
      this.pending.set(id, { resolve, reject });
      try {
        this.worker.postMessage({ ...message, id }, transfer);
      } catch (e) {
        this.pending.delete(id);
        reject(e instanceof Error ? e : new Error(String(e)));
      }
    });
  }

  close(error = new Error('TinyASR worker closed')) {
    this.closed = true;
    this.worker.terminate();
    for (const p of this.pending.values()) p.reject(error);
    this.pending.clear();
  }
}

let runtime: { language: TinyASRLanguage; client: WorkerClient | null; promise: Promise<WorkerClient> } | null = null;
let runtimeQueue: Promise<any> = Promise.resolve();

async function createRuntime(language: TinyASRLanguage, holder: { client: WorkerClient | null }): Promise<WorkerClient> {
  if (typeof WebAssembly === 'undefined' || typeof Worker === 'undefined' ||
      typeof DecompressionStream === 'undefined' || typeof AudioWorkletNode === 'undefined') {
    throw new Error('This browser does not support on-device TinyASR');
  }
  const info = TINYASR_PACK_INFO[language];
  const sizes = [info.bytes, 1936861];
  const fractions = [0, 0];
  let allCached = true;
  setLoadState({ status: 'loading', language, progress: 0, cached: false, error: undefined });
  const progress = (i: number) => (loaded: number, total: number) => {
    fractions[i] = total ? loaded / total : 0;
    const p = (fractions[0] * sizes[0] + fractions[1] * sizes[1]) / (sizes[0] + sizes[1]);
    setLoadState({ progress: Math.min(95, Math.round(p * 95)) });
  };

  let wasm: ArrayBuffer | undefined;
  let wasmCached = true;
  try {
    const relaxed = await fetchCached(BASE + 'tinyasr-relaxed.wasm', 881201, () => {});
    if (WebAssembly.validate(relaxed.data)) {
      wasm = relaxed.data;
      wasmCached = relaxed.cached;
    }
  } catch { /* fallback to plain wasm */ }
  if (!wasm) {
    const plain = await fetchCached(BASE + 'tinyasr.wasm', 885977, () => {});
    if (!WebAssembly.validate(plain.data)) throw new Error('This browser cannot run TinyASR WebAssembly');
    wasm = plain.data;
    wasmCached = plain.cached;
  }
  allCached = wasmCached;

  const urls = [HF + info.file, HF + 'silero_vad.onnx.gz'];
  const [m, v] = await Promise.all(urls.map((url, i) => fetchCached(url, sizes[i], progress(i))));
  allCached = allCached && m.cached && v.cached;
  const client = new WorkerClient(language);
  holder.client = client;
  try {
    const [model, vad] = await Promise.all([unpack(m.data), unpack(v.data)]);
    await client.send({ type: 'load', wasm, model, vad }, [wasm, model, vad]);
  } catch (e) {
    client.close();
    try {
      const cache = await caches.open(TINYASR_CACHE_NAME);
      await Promise.all(urls.map((url) => cache.delete(url)));
    } catch { /* ignore */ }
    throw e;
  }
  setLoadState({ status: 'ready', language, progress: 100, cached: allCached, error: undefined });
  return client;
}

function resetRuntime() {
  runtime?.client?.close();
  runtime = null;
}

async function ensureRuntime(language: TinyASRLanguage): Promise<WorkerClient> {
  if (runtime && runtime.language !== language) resetRuntime();
  if (!runtime) {
    const holder: { language: TinyASRLanguage; client: WorkerClient | null; promise: Promise<WorkerClient> } = {
      language, client: null, promise: Promise.resolve(null as any),
    };
    holder.promise = createRuntime(language, holder);
    runtime = holder;
    holder.promise.catch((e) => {
      if (runtime === holder) {
        holder.client?.close();
        runtime = null;
        setLoadState({ status: 'error', language, error: e instanceof Error ? e.message : String(e) });
      }
    });
  }
  return runtime.promise;
}

function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const p = runtimeQueue.then(fn, fn);
  runtimeQueue = p.catch(() => {});
  return p;
}

export function preloadTinyASR(language: TinyASRLanguage): Promise<void> {
  return enqueue(async () => { await ensureRuntime(language); });
}

function transcribe(language: TinyASRLanguage, pcm: Float32Array<ArrayBuffer>, interim = false): Promise<string> {
  return enqueue(async () => {
    const client = await ensureRuntime(language);
    return client.send<string>({ type: 'transcribe', lang: language, pcm, interim }, [pcm.buffer]);
  });
}

function concat(chunks: Float32Array[]): Float32Array<ArrayBuffer> {
  const out = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
  let offset = 0;
  for (const c of chunks) { out.set(c, offset); offset += c.length; }
  return out;
}

interface Run {
  language: TinyASRLanguage;
  phase: 'starting' | 'listening' | 'stopping' | 'done';
  stream: MediaStream | null;
  ctx: AudioContext | null;
  node: AudioWorkletNode | null;
  ready: boolean;
  pendingAudio: Float32Array[];
  finals: string[];
  interim: string;
  utterance: Float32Array[];
  preRoll: Float32Array[];
  utteranceSamples: number;
  silenceSamples: number;
  speechSamples: number;
  inSpeech: boolean;
  noise: number;
  lastInterimSamples: number;
  interimBusy: boolean;
  utteranceId: number;
  chain: Promise<void>;
  noSpeechTimer: number | null;
  started: number;
}

async function resumeAudioContext(ctx: AudioContext): Promise<void> {
  if (ctx.state === 'running') return;
  try { await ctx.resume(); } catch { /* ignore */ }
  if ((ctx.state as string) === 'running') return;
  const resume = () => {
    if (ctx.state === 'closed') { detach(); return; }
    void ctx.resume().then(() => { if ((ctx.state as string) === 'running') detach(); }).catch(() => {});
  };
  const detach = () => {
    window.removeEventListener('pointerdown', resume, true);
    window.removeEventListener('keydown', resume, true);
    window.removeEventListener('touchend', resume, true);
  };
  window.addEventListener('pointerdown', resume, true);
  window.addEventListener('keydown', resume, true);
  window.addEventListener('touchend', resume, true);
  ctx.addEventListener('statechange', () => { if (ctx.state !== 'suspended') detach(); });
}

function micError(e: any): string {
  if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') return 'not-allowed';
  if (e?.name === 'NotFoundError') return 'audio-capture';
  return e?.message || String(e);
}

export class TinyASRSTTEngine {
  private run: Run | null = null;

  constructor(protected callbacks: TinyASRCallbacks, protected options: TinyASROptions = {}) {}

  public setLanguage(language: TinyASRLanguage): void {
    this.options = { ...this.options, language };
  }

  public isActive(): boolean {
    return !!this.run && this.run.phase !== 'done';
  }

  public async start(): Promise<void> {
    if (this.run && this.run.phase !== 'done') return;
    const language = this.options.language || 'en';
    const r: Run = {
      language,
      phase: 'starting', stream: null, ctx: null, node: null, ready: false,
      pendingAudio: [],
      finals: [], interim: '', utterance: [], preRoll: [], utteranceSamples: 0,
      silenceSamples: 0, speechSamples: 0, inSpeech: false, noise: 0.0001,
      lastInterimSamples: 0, interimBusy: false, utteranceId: 0,
      chain: Promise.resolve(), noSpeechTimer: null, started: Date.now(),
    };
    this.run = r;

    const loading = preloadTinyASR(r.language);
    let loadError: unknown = null;
    let loadFailed = false;
    loading.then(
      () => { r.ready = true; },
      (e) => { loadFailed = true; loadError = e; },
    );

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw Object.assign(new Error('Microphone access requires HTTPS'), { name: 'NotFoundError' });
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (r.phase !== 'starting') {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      r.stream = stream;
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx: AudioContext = new AudioCtx();
      r.ctx = ctx;
      await ctx.audioWorklet.addModule(absolute(BASE + 'capture-worklet.js'));
      if ((r.phase as string) !== 'starting') {
        this.releaseAudio(r);
        return;
      }
      const node = new AudioWorkletNode(ctx, 'tinyasr-capture');
      r.node = node;
      node.port.onmessage = (ev) => {
        if (!(ev.data instanceof Float32Array)) return;
        if (r.phase === 'listening') {
          this.onAudio(r, ev.data);
        } else if (r.phase === 'starting') {
          r.pendingAudio.push(ev.data);
          if (r.pendingAudio.length > 600) r.pendingAudio.shift();
        }
      };
      const source = ctx.createMediaStreamSource(stream);
      const silent = ctx.createGain();
      silent.gain.value = 0;
      source.connect(node);
      node.connect(silent);
      silent.connect(ctx.destination);
      await resumeAudioContext(ctx);
      if ((r.phase as string) !== 'starting') {
        this.releaseAudio(r);
        return;
      }
    } catch (e: any) {
      if (r.phase !== 'starting') return;
      this.releaseAudio(r);
      if (e?.name === 'NotAllowedError' || e?.name === 'NotFoundError' || e?.name === 'SecurityError') {
        this.fail(r, micError(e));
        return;
      }
      this.failTinyASR(r, e);
      return;
    }

    r.phase = 'listening';
    const early = r.pendingAudio;
    r.pendingAudio = [];
    for (const chunk of early) this.onAudio(r, chunk);
    this.callbacks.onStateChange?.('listening');
    try {
      await loading;
      if (r.phase === 'listening') this.armNoSpeechTimer(r);
    } catch (e) {
      if (r.phase === 'listening') this.failTinyASR(r, loadFailed ? loadError : e);
    }
  }

  private text(r: Run): string {
    return [...r.finals, r.interim].map((s) => s.trim()).filter(Boolean).join(' ');
  }

  private clearTimer(r: Run) {
    if (r.noSpeechTimer !== null) {
      window.clearTimeout(r.noSpeechTimer);
      r.noSpeechTimer = null;
    }
  }

  private armNoSpeechTimer(r: Run) {
    this.clearTimer(r);
    if (this.options.continuous || r.inSpeech || r.finals.length) return;
    r.noSpeechTimer = window.setTimeout(() => {
      r.noSpeechTimer = null;
      if (r.phase === 'listening' && !r.inSpeech && !r.finals.length) {
        this.fail(r, 'no-speech');
      }
    }, 12000);
  }

  private onAudio(r: Run, pcm: Float32Array) {
    let sum = 0;
    for (let i = 0; i < pcm.length; i++) sum += pcm[i] * pcm[i];
    const rms = Math.sqrt(sum / Math.max(1, pcm.length));
    this.callbacks.onVolumeChange?.(Math.min(100, Math.round(Math.sqrt(rms) * 180)));

    const threshold = Math.max(0.00025, Math.min(0.03, r.noise * 3.2));
    const voiced = rms > (r.inSpeech ? threshold * 0.7 : threshold);

    if (!r.inSpeech) {
      if (!voiced) {
        r.noise = r.noise * 0.95 + Math.max(rms, 0.00005) * 0.05;
        this.keepPreRoll(r, pcm);
        return;
      }
      r.inSpeech = true;
      this.clearTimer(r);
      r.utterance = [...r.preRoll];
      r.preRoll = [];
      r.utteranceSamples = r.utterance.reduce((n, c) => n + c.length, 0);
      r.silenceSamples = 0;
      r.speechSamples = 0;
      r.lastInterimSamples = 0;
      r.utteranceId++;
    }

    r.utterance.push(pcm);
    r.utteranceSamples += pcm.length;
    if (voiced) {
      r.silenceSamples = 0;
      r.speechSamples += pcm.length;
    } else {
      r.silenceSamples += pcm.length;
    }

    if (r.silenceSamples >= RATE * 1.2 || r.utteranceSamples >= RATE * 20) {
      this.endUtterance(r);
      return;
    }

    if (r.ready && !r.interimBusy && r.speechSamples >= RATE * 0.5 &&
        r.utteranceSamples - r.lastInterimSamples >= RATE * 2) {
      this.makeInterim(r);
    }
  }

  private keepPreRoll(r: Run, pcm: Float32Array) {
    r.preRoll.push(pcm);
    while (r.preRoll.reduce((n, c) => n + c.length, 0) > RATE * 1.0 && r.preRoll.length > 1) {
      r.preRoll.shift();
    }
  }

  private makeInterim(r: Run) {
    r.interimBusy = true;
    r.lastInterimSamples = r.utteranceSamples;
    const id = r.utteranceId;
    const pcm = concat(r.utterance);
    const began = performance.now();
    transcribe(r.language, pcm, true).then((text) => {
      if (r.phase !== 'listening' || r.utteranceId !== id || !r.inSpeech || !text) return;
      r.interim = text;
      this.callbacks.onInterimText(this.text(r), false);
    }).catch((e) => {
      if (r.phase === 'listening' || r.phase === 'stopping') this.runtimeFailure(r, e);
    }).finally(() => {
      r.interimBusy = false;
      const elapsed = performance.now() - began;
      if (elapsed > 1000 && r.inSpeech) {
        r.lastInterimSamples = Math.max(r.lastInterimSamples, r.utteranceSamples - RATE);
      }
    });
  }

  private endUtterance(r: Run) {
    if (!r.inSpeech) return;
    const pcm = concat(r.utterance);
    const enoughSpeech = r.speechSamples >= RATE * 0.2;
    r.utterance = [];
    r.utteranceSamples = 0;
    r.silenceSamples = 0;
    r.speechSamples = 0;
    r.inSpeech = false;
    r.utteranceId++;

    const single = !this.options.continuous;
    if (single && enoughSpeech) {
      r.phase = 'stopping';
      this.releaseAudio(r);
    }

    r.chain = r.chain.then(async () => {
      if ((r.phase as string) === 'done' || !enoughSpeech) return;
      const text = await transcribe(r.language, pcm, false);
      if ((r.phase as string) === 'done') return;
      r.interim = '';
      if (text) {
        r.finals.push(text);
        this.callbacks.onUtteranceFinal?.(text);
        this.callbacks.onInterimText(this.text(r), true);
      } else {
        this.callbacks.onInterimText(this.text(r), false);
      }
    }).catch((e) => {
      if (r.phase !== 'done') this.runtimeFailure(r, e);
    });

    if (single && enoughSpeech) {
      void r.chain.then(() => {
        if (r.phase === 'stopping') {
          if (!this.text(r)) this.callbacks.onError?.('no-speech');
          this.complete(r);
        }
      });
    } else if (single && r.phase === 'listening') {
      this.armNoSpeechTimer(r);
    }
  }

  private releaseAudio(r: Run) {
    r.stream?.getTracks().forEach((t) => t.stop());
    r.stream = null;
    if (r.node) {
      r.node.port.onmessage = null;
      try { r.node.disconnect(); } catch { /* ignore */ }
      r.node = null;
    }
    if (r.ctx && r.ctx.state !== 'closed') void r.ctx.close().catch(() => {});
    r.ctx = null;
  }

  private runtimeFailure(r: Run, e: unknown) {
    resetRuntime();
    if (r.phase === 'listening') {
      this.failTinyASR(r, e);
    } else if (r.phase === 'stopping') {
      setLoadState({ status: 'error', error: String(e) });
      if (!this.text(r)) this.callbacks.onError?.(micError(e));
      this.complete(r);
    }
  }

  private failTinyASR(r: Run, cause: unknown) {
    if (r.phase === 'done') return;
    setLoadState({ status: 'error', language: r.language, error: micError(cause) });
    this.fail(r, TINYASR_UNAVAILABLE);
  }

  private fail(r: Run, error: string) {
    this.clearTimer(r);
    r.phase = 'done';
    this.releaseAudio(r);
    if (this.run === r) {
      this.callbacks.onError?.(error);
      if (error !== 'no-speech') this.callbacks.onStateChange?.('error');
      this.callbacks.onStateChange?.('idle');
      this.callbacks.onEnd?.();
    }
  }

  private complete(r: Run) {
    if (r.phase === 'done') return;
    const finalResult = this.text(r);
    this.clearTimer(r);
    r.phase = 'done';
    this.releaseAudio(r);
    if (this.run !== r) return;
    this.callbacks.onFinalText(finalResult);
    this.callbacks.onVolumeChange?.(0);
    this.callbacks.onStateChange?.('idle');
    this.callbacks.onEnd?.();
  }

  public stop(): string {
    const r = this.run;
    if (!r || r.phase === 'done') return '';
    this.clearTimer(r);
    const current = this.text(r);
    if (r.phase === 'stopping') return current;

    if (r.phase === 'starting') {
      r.phase = 'stopping';
      this.releaseAudio(r);
      this.complete(r);
      return current;
    }

    r.phase = 'stopping';
    const node = r.node;
    r.stream?.getTracks().forEach((t) => t.stop());
    const flush = () => {
      if (r.phase !== 'stopping') return;
      this.releaseAudio(r);
      this.endUtterance(r);
      void r.chain.then(() => {
        if (r.phase === 'stopping') this.complete(r);
      });
    };
    if (node) {
      let done = false;
      const once = () => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        flush();
      };
      const timer = window.setTimeout(once, 300);
      node.port.onmessage = (ev) => {
        if (ev.data instanceof Float32Array) {
          if (r.inSpeech) {
            r.utterance.push(ev.data);
            r.utteranceSamples += ev.data.length;
          } else {
            this.onFinalAudio(r, ev.data);
          }
        } else if (ev.data?.flushed) {
          once();
        }
      };
      node.port.postMessage('flush');
    } else {
      flush();
    }
    return current;
  }

  private onFinalAudio(r: Run, pcm: Float32Array) {
    let sum = 0;
    for (let i = 0; i < pcm.length; i++) sum += pcm[i] * pcm[i];
    const rms = Math.sqrt(sum / Math.max(1, pcm.length));
    if (rms > Math.max(0.00025, Math.min(0.03, r.noise * 3.2))) {
      r.inSpeech = true;
      r.utterance = [...r.preRoll, pcm];
      r.speechSamples = pcm.length;
      r.utteranceId++;
    }
  }

  public discard(): void {
    const r = this.run;
    if (!r || r.phase === 'done') {
      this.callbacks.onStateChange?.('idle');
      return;
    }
    r.phase = 'done';
    this.clearTimer(r);
    this.releaseAudio(r);
    this.callbacks.onVolumeChange?.(0);
    this.callbacks.onStateChange?.('idle');
  }
}
