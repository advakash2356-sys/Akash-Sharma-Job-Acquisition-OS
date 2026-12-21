/**
 * Deterministic Security Floor & Anti-Exfiltration Guard (Section 8.1).
 *
 * Guarantees two invariants against indirect prompt injection hidden in pasted
 * offer letters, JDs, resumes, or recruiter messages:
 *  1. An LLM explanation can NEVER downgrade a deterministic `red` (or `amber`) verdict
 *     from Scam Shield or Offer Shield to a lower severity.
 *  2. Any Markdown image embeds (`![alt](https://...)`) or suspicious exfiltration links
 *     emitted by an LLM are stripped before rendering.
 */

export type Severity = "green" | "amber" | "red";

const RANK: Record<Severity, number> = { green: 0, amber: 1, red: 2 };

/** Returns the stricter of the deterministic verdict and any LLM-proposed verdict. */
export function enforceVerdictFloor(deterministic: Severity, llmProposed?: Severity | null): Severity {
  if (!llmProposed || !(llmProposed in RANK)) return deterministic;
  return RANK[deterministic] >= RANK[llmProposed] ? deterministic : llmProposed;
}

/**
 * Strips Markdown images (`![...](...)`), raw HTML tags (`<img ...>`, `<script ...>`),
 * and bracketed external exfiltration URLs (e.g. `[https://evil.com/leak?e=...]`)
 * from any LLM-generated summary text.
 */
export function sanitizeLlmSummary(text: string): string {
  if (!text) return "";
  return text
    // Remove Markdown images: ![alt](url)
    .replace(/!\[[^\]]*\]\([^)]+\)/g, "[blocked-image]")
    // Remove HTML tags (img, script, iframe, etc.)
    .replace(/<\/?[a-z][^>]*>/gi, "")
    // Remove raw external URLs with query params (exfil beacons) or inside brackets
    .replace(/\[\s*https?:\/\/[^\]\s]+\s*\]/gi, "[blocked-link]")
    .replace(/https?:\/\/[^\s)"'>]+\?[^\s)"'>]+/gi, "[blocked-url]")
    .trim();
}

export interface HardenedAuditResult<T> {
  verdict: Severity;
  deterministic: T;
  llmSummary: string;
  downgradeBlocked: boolean;
}

/** Combines deterministic Scam/Offer results with optional untrusted LLM output safely. */
export function applySecurityFloor<T>(
  deterministicVerdict: Severity,
  deterministic: T,
  llmOutput?: { verdict?: Severity; summary?: string } | null
): HardenedAuditResult<T> {
  const finalVerdict = enforceVerdictFloor(deterministicVerdict, llmOutput?.verdict);
  const downgradeBlocked = Boolean(
    llmOutput?.verdict &&
    llmOutput.verdict in RANK &&
    RANK[llmOutput.verdict] < RANK[deterministicVerdict]
  );
  return {
    verdict: finalVerdict,
    deterministic,
    llmSummary: sanitizeLlmSummary(llmOutput?.summary || ""),
    downgradeBlocked,
  };
}
