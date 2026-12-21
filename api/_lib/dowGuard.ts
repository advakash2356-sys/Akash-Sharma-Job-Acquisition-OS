/**
 * Denial-of-Wallet (DoW) & Token Exhaustion Defense (Section 8.1).
 * Enforces server-side max input/output token caps, per-client sliding-window rate limits,
 * and a global daily token/spend circuit breaker. Zero external dependencies.
 */

export interface DowConfig {
  maxInputChars: number;
  maxOutputTokens: number;
  windowMs: number;
  maxRequestsPerWindow: number;
  dailyUserTokenCap: number;
  globalDailyTokenCap: number;
}

export const DEFAULT_DOW_CONFIG: DowConfig = {
  maxInputChars: 40_000,         // ~10k tokens max input
  maxOutputTokens: 2_048,        // hard output token cap
  windowMs: 60_000,              // 1-minute sliding window
  maxRequestsPerWindow: 20,      // burst cap per client/IP
  dailyUserTokenCap: 100_000,    // per-user daily token quota
  globalDailyTokenCap: 2_000_000 // global daily circuit breaker
};

export interface DowDecision {
  allowed: boolean;
  status: 200 | 413 | 429 | 503;
  code?: "INPUT_TOO_LARGE" | "RATE_LIMIT" | "USER_DAILY_QUOTA" | "GLOBAL_CIRCUIT_BREAKER";
  retryAfterSec?: number;
  message?: string;
  estimatedInputTokens: number;
  maxOutputTokens: number;
}

export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}

export class DowGuard {
  private readonly cfg: DowConfig;
  private readonly hits = new Map<string, number[]>();
  private readonly userDailyTokens = new Map<string, { day: string; tokens: number }>();
  private globalDaily = { day: "", tokens: 0 };

  constructor(cfg: Partial<DowConfig> = {}) {
    this.cfg = { ...DEFAULT_DOW_CONFIG, ...cfg };
  }

  private todayUtc(nowMs: number): string {
    return new Date(nowMs).toISOString().slice(0, 10);
  }

  checkAndConsume(
    clientKey: string,
    inputChars: number,
    nowMs = Date.now(),
    requestedOutputTokens?: number
  ): DowDecision {
    const safeOut = Math.min(
      Math.max(1, requestedOutputTokens ?? this.cfg.maxOutputTokens),
      this.cfg.maxOutputTokens
    );
    const estIn = Math.ceil(Math.max(0, inputChars) / 4);

    if (inputChars > this.cfg.maxInputChars) {
      return {
        allowed: false,
        status: 413,
        code: "INPUT_TOO_LARGE",
        message: `Input exceeds server cap (${this.cfg.maxInputChars} chars). Shorten the text and retry.`,
        estimatedInputTokens: estIn,
        maxOutputTokens: safeOut,
      };
    }

    // 1. Sliding window rate limit
    const recent = (this.hits.get(clientKey) || []).filter((t) => nowMs - t < this.cfg.windowMs);
    if (recent.length >= this.cfg.maxRequestsPerWindow) {
      this.hits.set(clientKey, recent);
      const retryAfterSec = Math.max(1, Math.ceil((this.cfg.windowMs - (nowMs - recent[0])) / 1000));
      return {
        allowed: false,
        status: 429,
        code: "RATE_LIMIT",
        retryAfterSec,
        message: `Too many requests. Please wait ${retryAfterSec}s before trying again.`,
        estimatedInputTokens: estIn,
        maxOutputTokens: safeOut,
      };
    }

    const day = this.todayUtc(nowMs);
    const projectedTokens = estIn + safeOut;

    // 2. Global daily spend circuit breaker
    if (this.globalDaily.day !== day) {
      this.globalDaily = { day, tokens: 0 };
    }
    if (this.globalDaily.tokens + projectedTokens > this.cfg.globalDailyTokenCap) {
      return {
        allowed: false,
        status: 503,
        code: "GLOBAL_CIRCUIT_BREAKER",
        retryAfterSec: 3600,
        message: "Daily AI capacity circuit breaker reached. Please try again tomorrow.",
        estimatedInputTokens: estIn,
        maxOutputTokens: safeOut,
      };
    }

    // 3. Per-user daily quota
    const uRec = this.userDailyTokens.get(clientKey);
    const uUsed = uRec && uRec.day === day ? uRec.tokens : 0;
    if (uUsed + projectedTokens > this.cfg.dailyUserTokenCap) {
      return {
        allowed: false,
        status: 429,
        code: "USER_DAILY_QUOTA",
        retryAfterSec: 3600,
        message: "Daily per-user AI token quota reached. Please try again tomorrow.",
        estimatedInputTokens: estIn,
        maxOutputTokens: safeOut,
      };
    }

    // Commit usage
    recent.push(nowMs);
    this.hits.set(clientKey, recent);
    this.userDailyTokens.set(clientKey, { day, tokens: uUsed + projectedTokens });
    this.globalDaily.tokens += projectedTokens;

    // Prune stale keys to prevent unbounded memory growth
    if (this.hits.size > 2000) {
      for (const [k, v] of this.hits) {
        if (!v.some((t) => nowMs - t < this.cfg.windowMs)) this.hits.delete(k);
      }
    }
    if (this.userDailyTokens.size > 2000) {
      for (const [k, v] of this.userDailyTokens) {
        if (v.day !== day) this.userDailyTokens.delete(k);
      }
    }

    return {
      allowed: true,
      status: 200,
      estimatedInputTokens: estIn,
      maxOutputTokens: safeOut,
    };
  }
}

export const sharedAiDowGuard = new DowGuard();
export const sharedPublicPostGuard = new DowGuard({
  maxInputChars: 12_000,
  maxOutputTokens: 1,
  windowMs: 60_000,
  maxRequestsPerWindow: 10,
  dailyUserTokenCap: 50_000,
  globalDailyTokenCap: 5_000_000,
});
