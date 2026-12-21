import { OAuth2Client } from "google-auth-library";
import { ApiError } from "./handlers.js";

export interface VerifiedProfile { sub: string; email: string; name: string; picture: string }

/**
 * Verifies a Google Identity Services ID token (signature, expiry, issuer, audience = our client id)
 * and requires a verified email. Nothing is stored or logged; the profile is just returned.
 */
export async function verifyGoogleIdToken(idToken: unknown): Promise<VerifiedProfile> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) throw new ApiError(503, "Google sign-in is not configured on this server (GOOGLE_CLIENT_ID missing).", "NOT_CONFIGURED");
  if (typeof idToken !== "string" || idToken.length < 20 || idToken.length > 4096) throw new ApiError(400, "Missing or malformed credential.", "BAD_INPUT");
  try {
    const ticket = await new OAuth2Client(clientId).verifyIdToken({ idToken, audience: clientId });
    const p = ticket.getPayload();
    if (!p || !p.sub) throw new Error("no payload");
    if (!p.email || p.email_verified !== true) throw new ApiError(401, "Your Google email is not verified.", "EMAIL_UNVERIFIED");
    return { sub: p.sub, email: p.email, name: p.name || "", picture: p.picture || "" };
  } catch (e: any) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(401, "Google could not verify this sign-in. Try again.", "BAD_TOKEN");
  }
}

/**
 * Verifies a Google OAuth 2.0 access token issued to our GOOGLE_CLIENT_ID via Google's
 * tokeninfo + OIDC userinfo endpoints. Used by the CSP-clean first-party Google Sign-In button.
 */
export async function verifyGoogleAccessToken(accessToken: unknown): Promise<VerifiedProfile> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) throw new ApiError(503, "Google sign-in is not configured on this server (GOOGLE_CLIENT_ID missing).", "NOT_CONFIGURED");
  if (typeof accessToken !== "string" || accessToken.length < 20 || accessToken.length > 4096) throw new ApiError(400, "Missing or malformed access token.", "BAD_INPUT");
  try {
    const infoRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!infoRes.ok) throw new ApiError(401, "Google could not verify this sign-in. Try again.", "BAD_TOKEN");
    const info: any = await infoRes.json().catch(() => null);
    const aud = String(info?.aud || info?.azp || "");
    if (!aud || aud !== clientId) throw new ApiError(401, "Google sign-in token audience mismatch.", "BAD_TOKEN");

    const userRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!userRes.ok) throw new ApiError(401, "Could not load your verified Google profile.", "BAD_TOKEN");
    const p: any = await userRes.json().catch(() => null);
    if (!p || !p.sub) throw new Error("no payload");
    if (!p.email || p.email_verified !== true) throw new ApiError(401, "Your Google email is not verified.", "EMAIL_UNVERIFIED");
    return { sub: String(p.sub), email: String(p.email), name: String(p.name || ""), picture: String(p.picture || "") };
  } catch (e: any) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(401, "Google could not verify this sign-in. Try again.", "BAD_TOKEN");
  }
}
