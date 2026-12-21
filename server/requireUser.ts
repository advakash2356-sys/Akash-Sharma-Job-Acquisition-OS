import { createHash } from "crypto";
import { ApiError } from "./handlers.js";
import { verifyGoogleIdToken, type VerifiedProfile } from "./googleAuth.js";

// DAL/handler-level auth guard (Section 8.2): never trusts Edge middleware headers
// (e.g. forged x-middleware-subrequest) and returns identical error messages on
// missing/invalid/expired tokens to prevent account/session enumeration.
const cache = new Map<string, { p: VerifiedProfile; exp: number }>();
const GENERIC_AUTH_ERR = "Authentication required. Please sign in with Google.";

export async function requireUser(headers: any): Promise<VerifiedProfile> {
  const m = /^Bearer ([A-Za-z0-9._-]{20,4096})$/.exec(String(headers?.authorization || ""));
  if (!m) throw new ApiError(401, GENERIC_AUTH_ERR, "AUTH_REQUIRED");
  const k = createHash("sha256").update(m[1]).digest("hex");
  const hit = cache.get(k);
  if (hit && hit.exp > Date.now()) return hit.p;
  let p: VerifiedProfile;
  try { p = await verifyGoogleIdToken(m[1]); }
  catch (e: any) {
    if (e instanceof ApiError && e.code === "NOT_CONFIGURED") throw e;
    throw new ApiError(401, GENERIC_AUTH_ERR, "AUTH_REQUIRED");
  }
  let exp = Date.now() + 5 * 60_000;
  try { exp = Math.min(exp, JSON.parse(Buffer.from(m[1].split(".")[1], "base64url").toString()).exp * 1000); } catch { /* keep 5 min */ }
  if (cache.size > 2000) cache.clear();
  cache.set(k, { p, exp });
  return p;
}
