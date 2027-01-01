import { freeAiAvailable, serverKeyConfigured } from "../server/handlers.js";
import { googleClientId } from "../server/users.js";
import { publicBanner } from "../server/admin.js";

export default async function handler(_req: any, res: any) {
  res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
  res.status(200).json({ serverKey: serverKeyConfigured(), freeAi: freeAiAvailable(), googleClientId: googleClientId() || null, banner: await publicBanner() });
}
