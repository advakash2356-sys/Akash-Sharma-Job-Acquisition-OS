// Optional Gemini fallback for the offer parser (t488u). Runs ONLY when the user has saved their own Gemini key in this browser and presses
// the button. The browser calls Google directly with that key (the key and the letter never pass through our server). Fills only the
// fields the deterministic parser could not read; every number is range-checked. Akash Sync Agent.
import type { OfferFacts } from './offerShield';
export const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent';
const KEYS = ['ctc', 'basicPct', 'basicAmount', 'employerPf', 'gratuity', 'variablePct', 'joiningBonus', 'retentionBonus'] as const;
type K = (typeof KEYS)[number];
const RANGE: Record<K, [number, number]> = { ctc: [10000, 1e9], basicPct: [1, 100], basicAmount: [1000, 1e9], employerPf: [0, 1e8], gratuity: [0, 1e8], variablePct: [0, 100], joiningBonus: [0, 1e9], retentionBonus: [0, 1e9] };
/** Keep only finite numbers inside each field's range; anything else is dropped (never guessed). */
export function sanitise(raw: any): Partial<Record<K, number>> {
  const out: Partial<Record<K, number>> = {};
  for (const k of KEYS) { const v = Number(raw?.[k]); if (raw?.[k] != null && raw?.[k] !== '' && Number.isFinite(v) && v >= RANGE[k][0] && v <= RANGE[k][1]) out[k] = Math.round(v * 100) / 100; }
  return out;
}
export const missingFields = (f: OfferFacts) => KEYS.filter((k) => f[k] == null && !(k === 'basicAmount' && f.basicPct != null) && !(k === 'basicPct' && f.basicAmount != null));
export async function geminiOfferFacts(text: string, key: string, fetcher: typeof fetch = (...a: Parameters<typeof fetch>) => fetch(...a)): Promise<Partial<Record<K, number>>> {
  if (!key) throw new Error('Add your own Gemini key in Settings first.');
  const prompt = 'Read this Indian job offer letter. Return JSON with numbers only (rupees per year for amounts, percent for percentages), null when the letter does not state it. Keys: ' + KEYS.join(', ') + '. Do not guess.\n\nLETTER:\n' + text.slice(0, 12000);
  const r = await fetcher(GEMINI_URL, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0 } }) });
  if (!r.ok) throw new Error(r.status === 400 || r.status === 403 ? 'Google refused the key (check it in Settings).' : r.status === 429 ? 'Your Gemini key hit its rate limit. Try again in a minute.' : 'Gemini did not answer (' + r.status + ').');
  const j: any = await r.json(); const t = j?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  try { return sanitise(JSON.parse(t)); } catch { return {}; }
}
