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

const CONFUSABLE_MAP: Record<string, string> = {
  // Cyrillic lowercase & uppercase look-alikes
  "\u0430": "a", "\u0410": "A", // а А
  "\u0435": "e", "\u0415": "E", // е Е
  "\u043E": "o", "\u041E": "O", // о О
  "\u0440": "p", "\u0420": "P", // р Р
  "\u0441": "c", "\u0421": "C", // с С
  "\u0443": "y", "\u0423": "Y", // у У
  "\u0445": "x", "\u0425": "X", // х Х
  "\u0456": "i", "\u0406": "I", // і І
  "\u0458": "j", "\u0408": "J", // ј Ј
  "\u0455": "s", "\u0405": "S", // ѕ Ѕ
  "\u043A": "k", "\u041A": "K", // к К
  "\u043C": "m", "\u041C": "M", // м М
  "\u043D": "h", "\u041D": "H", // н Н
  "\u0442": "t", "\u0422": "T", // т Т
  "\u0432": "b", "\u0412": "B", // в В
  "\u0433": "r",                 // г
  "\u0501": "d", "\u051B": "q", "\u051D": "w", // ԁ ԛ ԝ
  // Greek lowercase & uppercase look-alikes
  "\u03B1": "a", "\u0391": "A", // α Α
  "\u03B5": "e", "\u0395": "E", // ε Ε
  "\u03BF": "o", "\u039F": "O", // ο Ο
  "\u03C1": "p", "\u03A1": "P", // ρ Ρ
  "\u03B9": "i", "\u0399": "I", // ι Ι
  "\u03BA": "k", "\u039A": "K", // κ Κ
  "\u03C4": "t", "\u03A4": "T", // τ Τ
  "\u03C7": "x", "\u03A7": "X", // χ Χ
  "\u03C5": "u", "\u03BD": "v", // υ ν
  "\u0392": "B", "\u0397": "H", "\u039C": "M", "\u039D": "N", "\u03A5": "Y", "\u0396": "Z",
};

const CONFUSABLE_RE = new RegExp("[" + Object.keys(CONFUSABLE_MAP).join("") + "]", "g");
const ZERO_WIDTH_RE = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF\u00AD]/g;

/**
 * Normalizes Unicode NFKC, strips zero-width evasion characters, and folds Cyrillic/Greek
 * homoglyphs to ASCII Latin so obfuscated scam/offer phrases (e.g. Cyrillic "sесuritу dероsit")
 * cannot bypass deterministic Red verdict rules.
 */
export function normalizeConfusables(input: string): string {
  if (!input) return "";
  return input
    .normalize("NFKC")
    .replace(ZERO_WIDTH_RE, "")
    .replace(CONFUSABLE_RE, (ch) => CONFUSABLE_MAP[ch] ?? ch);
}
