import { DowGuard } from "./dowGuard.js";
import { clientIp } from "../../server/guard.js";

/** Dedicated rate limiter: 20 req/min/IP for /api/check-domain. */
export const domainCheckGuard = new DowGuard({
  maxInputChars: 512,
  maxOutputTokens: 1,
  windowMs: 60_000,
  maxRequestsPerWindow: 20,
  dailyUserTokenCap: 50_000,
  globalDailyTokenCap: 10_000_000,
});

const HOSTNAME_RE = /^[a-z0-9.-]+\.[a-z]{2,}$/;
const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const BLOCKED_EXACT = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata.google.internal",
  "metadata.goog",
  "instance-data",
]);
const BLOCKED_SUFFIXES = [
  ".localhost",
  ".local",
  ".internal",
  ".lan",
  ".home",
  ".corp",
  ".arpa",
  ".invalid",
  ".test",
  ".example",
  ".intranet",
  ".localdomain",
];

export type HostnameValidation =
  | { ok: true; domain: string }
  | { ok: false; error: string };

/**
 * Strict hostname validator for /api/check-domain:
 * rejects IPs, localhost, private/internal domains, URLs/paths, and malformed labels.
 */
export function validateHostname(raw: unknown): HostnameValidation {
  const s = String(raw ?? "").trim().toLowerCase();
  if (!s) return { ok: false, error: "Domain parameter is required." };
  if (s.length > 253) return { ok: false, error: "Domain name is too long." };
  if (s.includes("://") || s.includes("/") || s.includes("@") || s.includes(":") || s.includes("..")) {
    return { ok: false, error: "Pass a bare hostname only (e.g. example.com)." };
  }
  if (s.startsWith(".") || s.endsWith(".")) {
    return { ok: false, error: "Invalid domain format." };
  }
  if (IPV4_RE.test(s)) {
    return { ok: false, error: "IP addresses are not allowed." };
  }
  if (BLOCKED_EXACT.has(s) || BLOCKED_SUFFIXES.some((sfx) => s.endsWith(sfx))) {
    return { ok: false, error: "Private or internal hostnames are not allowed." };
  }
  if (!HOSTNAME_RE.test(s)) {
    return { ok: false, error: "Invalid hostname format." };
  }
  const labels = s.split(".");
  if (labels.length < 2) return { ok: false, error: "Domain must include a public TLD." };
  for (const label of labels) {
    if (!label || label.length > 63 || label.startsWith("-") || label.endsWith("-")) {
      return { ok: false, error: "Invalid hostname label." };
    }
  }
  return { ok: true, domain: s };
}

export interface DomainCheckResult {
  domain: string;
  registrationDate: string | null;
  ageDays: number | null;
  isNewlyRegistered: boolean;
  hasMxRecord: boolean;
  hasDmarc: boolean;
  riskLevel: "high" | "medium" | "low" | "unknown";
  checkedAt: string;
}

async function fetchRdap(domain: string): Promise<{ registrationDate: string | null; ageDays: number | null; ok: boolean }> {
  try {
    const r = await fetch(`https://rdap.org/domain/${encodeURIComponent(domain)}`, {
      headers: { Accept: "application/rdap+json, application/json", "User-Agent": "JobAcquisitionOS-DomainCheck/1.0" },
      redirect: "follow",
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) return { registrationDate: null, ageDays: null, ok: false };
    const data: any = await r.json().catch(() => null);
    const events: any[] = Array.isArray(data?.events) ? data.events : [];
    const regEvent =
      events.find((e) => /registration|registered|creation/i.test(String(e?.eventAction || ""))) ||
      null;
    const rawDate = regEvent?.eventDate ? String(regEvent.eventDate) : null;
    if (!rawDate) return { registrationDate: null, ageDays: null, ok: true };
    const ts = Date.parse(rawDate);
    if (!Number.isFinite(ts)) return { registrationDate: null, ageDays: null, ok: true };
    const ageDays = Math.max(0, Math.floor((Date.now() - ts) / 86_400_000));
    return { registrationDate: new Date(ts).toISOString().slice(0, 10), ageDays, ok: true };
  } catch {
    return { registrationDate: null, ageDays: null, ok: false };
  }
}

async function fetchDnsJson(name: string, type: "MX" | "TXT"): Promise<any | null> {
  try {
    const url = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`;
    const r = await fetch(url, {
      headers: { Accept: "application/dns-json" },
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) return null;
    return await r.json().catch(() => null);
  } catch {
    return null;
  }
}

/**
 * Pure risk classifier: reserves "high" for newly registered domains (<90d) or <1y domains
 * lacking both MX and DMARC. Established domains (>=365d, e.g. tcs.co.in) are never flagged
 * "high" solely for missing MX/DMARC records.
 */
export function classifyDomainRisk(
  ageDays: number | null,
  hasMxRecord: boolean,
  hasDmarc: boolean,
  hasDnsResponse: boolean
): DomainCheckResult["riskLevel"] {
  if (ageDays !== null && ageDays < 90) return "high";
  if (ageDays !== null && ageDays >= 365) return "low";
  if (ageDays !== null && ageDays < 365) return !hasMxRecord && !hasDmarc ? "high" : "medium";
  if (hasMxRecord && hasDmarc) return "low";
  if (hasDnsResponse) return "medium";
  return "unknown";
}

export async function checkDomainLive(domain: string): Promise<DomainCheckResult> {
  const [rdap, mxDns, dmarcDns] = await Promise.all([
    fetchRdap(domain),
    fetchDnsJson(domain, "MX"),
    fetchDnsJson(`_dmarc.${domain}`, "TXT"),
  ]);

  const hasMxRecord = Boolean(
    Array.isArray(mxDns?.Answer) && mxDns.Answer.some((a: any) => Number(a?.type) === 15)
  );
  const hasDmarc = Boolean(
    Array.isArray(dmarcDns?.Answer) &&
      dmarcDns.Answer.some((a: any) => /v=DMARC1/i.test(String(a?.data || "")))
  );
  const isNewlyRegistered = rdap.ageDays !== null && rdap.ageDays < 90;

  const riskLevel = classifyDomainRisk(rdap.ageDays, hasMxRecord, hasDmarc, Boolean(mxDns || dmarcDns));

  return {
    domain,
    registrationDate: rdap.registrationDate,
    ageDays: rdap.ageDays,
    isNewlyRegistered,
    hasMxRecord,
    hasDmarc,
    riskLevel,
    checkedAt: new Date().toISOString(),
  };
}

export async function checkDomainHandler(req: any, res: any) {
  if (req.method && req.method !== "GET") {
    return res.status(405).json({ error: "GET only" });
  }
  const ip = clientIp(req.headers || {}, req.socket?.remoteAddress);
  const rawDomain = req.query?.domain ?? new URL(String(req.url || "/"), "https://localhost").searchParams.get("domain") ?? "";
  const guard = domainCheckGuard.checkAndConsume(ip, String(rawDomain).length);
  if (!guard.allowed) {
    if (guard.retryAfterSec) res.setHeader?.("Retry-After", String(guard.retryAfterSec));
    return res.status(guard.status).json({ error: guard.message || "Rate limit exceeded", code: guard.code });
  }
  const validated = validateHostname(rawDomain);
  if ("error" in validated) {
    return res.status(400).json({ error: validated.error, code: "INVALID_DOMAIN" });
  }
  const result = await checkDomainLive(validated.domain);
  res.setHeader?.("Cache-Control", "public, s-maxage=86400, stale-while-revalidate=3600");
  return res.status(200).json(result);
}
