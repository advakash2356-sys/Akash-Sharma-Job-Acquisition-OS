/**
 * Assume-Breach Data Protection Vault (Section 8.4 — DPDPA 2023 + GDPR + CERT-In Ready).
 * Uses Node built-in `crypto` ONLY (zero third-party dependencies):
 *  - AES-256-GCM application-layer field encryption for high-sensitivity PII
 *    (resume_text, phone, offer_letter_text, expected_ctc)
 *  - HMAC-SHA256 tamper-evident signing & constant-time verification for consent_ledger rows
 *  - Salted SHA-256 IP hashing (zero raw IP storage in logs or consent proofs)
 */
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const ALGO = "aes-256-gcm";
const IV_BYTES = 12;
const TAG_BYTES = 16;
const VERSION = "v1";

function deriveKey32(rawKey: string | Buffer): Buffer {
  if (Buffer.isBuffer(rawKey) && rawKey.length === 32) return rawKey;
  if (typeof rawKey === "string") {
    const trimmed = rawKey.trim();
    if (/^[0-9a-f]{64}$/i.test(trimmed)) return Buffer.from(trimmed, "hex");
    const b64 = Buffer.from(trimmed, "base64");
    if (b64.length === 32) return b64;
    if (trimmed.length >= 16) return createHash("sha256").update(trimmed).digest();
  }
  throw new Error("Encryption key must be a 32-byte Buffer, 64-char hex, 32-byte base64, or >=16-char secret.");
}

/**
 * Encrypts a sensitive PII field using AES-256-GCM with optional AAD (e.g. user_id + field_name)
 * so ciphertext cannot be transplanted across users or columns.
 * Format: v1:<iv_b64>:<tag_b64>:<ciphertext_b64>
 */
export function encryptField(plaintext: string, masterKey: string | Buffer, aad = ""): string {
  const key = deriveKey32(masterKey);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGO, key, iv, { authTagLength: TAG_BYTES });
  if (aad) cipher.setAAD(Buffer.from(aad, "utf8"));
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${VERSION}:${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

/**
 * Decrypts and authenticates an AES-256-GCM field envelope.
 * Throws if the ciphertext, IV, tag, or AAD was tampered with.
 */
export function decryptField(envelope: string, masterKey: string | Buffer, aad = ""): string {
  const parts = envelope.split(":");
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new Error("Invalid encrypted field envelope format.");
  }
  const key = deriveKey32(masterKey);
  const iv = Buffer.from(parts[1], "base64");
  const tag = Buffer.from(parts[2], "base64");
  const ciphertext = Buffer.from(parts[3], "base64");
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) {
    throw new Error("Malformed IV or authentication tag.");
  }
  const decipher = createDecipheriv(ALGO, key, iv, { authTagLength: TAG_BYTES });
  if (aad) decipher.setAAD(Buffer.from(aad, "utf8"));
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString("utf8");
}

export interface ConsentLedgerPayload {
  userId: string;
  consentType: "age_18_plus" | "privacy_notice" | "job_alerts" | "b2b_talent_pool" | "analytics";
  granted: boolean;
  policyVersion: string;
  timestampUtc: string;
}

function canonicalConsentPayload(p: ConsentLedgerPayload): string {
  return [
    p.userId,
    p.consentType,
    p.granted ? "1" : "0",
    p.policyVersion,
    p.timestampUtc,
  ].join("|");
}

/** Produces a hex HMAC-SHA256 signature for an append-only consent_ledger row. */
export function signConsentRow(payload: ConsentLedgerPayload, signingKey: string | Buffer): string {
  const key = typeof signingKey === "string" ? Buffer.from(signingKey, "utf8") : signingKey;
  if (key.length < 16) throw new Error("Consent signing key must be at least 16 bytes.");
  return createHmac("sha256", key).update(canonicalConsentPayload(payload)).digest("hex");
}

/** Constant-time verification of a consent_ledger HMAC-SHA256 signature. */
export function verifyConsentRow(payload: ConsentLedgerPayload, signatureHex: string, signingKey: string | Buffer): boolean {
  if (!/^[0-9a-f]{64}$/i.test(signatureHex)) return false;
  const expected = Buffer.from(signConsentRow(payload, signingKey), "hex");
  const provided = Buffer.from(signatureHex, "hex");
  if (expected.length !== provided.length) return false;
  return timingSafeEqual(expected, provided);
}

/** Salted SHA-256 hash of a client IP so raw IPs are never stored in logs or consent proofs. */
export function hashIp(ip: string, salt: string): string {
  if (!salt || salt.length < 8) throw new Error("IP hash salt must be at least 8 characters.");
  return createHash("sha256").update(`${salt}:${ip.trim()}`).digest("hex");
}
