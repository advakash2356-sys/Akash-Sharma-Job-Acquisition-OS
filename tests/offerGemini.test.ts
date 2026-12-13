import test from 'node:test';
import assert from 'node:assert/strict';
import { geminiOfferFacts, sanitise, missingFields, GEMINI_URL } from '../src/lib/offerGemini.ts';
test('gemini fallback: user key in header only, calls Google directly, range-checks values', async () => {
  let seen: any = null; const f = (async (u: any, init: any) => { seen = { u, init }; return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"ctc":1200000,"variablePct":150,"gratuity":"abc","employerPf":21600}' }] } }] })); }) as any;
  const g = await geminiOfferFacts('letter', 'user-key-test', f);
  assert.equal(seen.u, GEMINI_URL); assert.equal(seen.init.headers['x-goog-api-key'], 'user-key-test'); assert.ok(!String(seen.u).includes('user-key-test'));
  assert.deepEqual(g, { ctc: 1200000, employerPf: 21600 });
  await assert.rejects(geminiOfferFacts('x', '', f));
  assert.deepEqual(sanitise({ basicPct: 40, retentionBonus: -1 }), { basicPct: 40 });
  assert.ok(missingFields({ warnings: [] }).includes('ctc'));
});
