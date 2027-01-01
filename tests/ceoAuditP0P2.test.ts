import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getHighRiskClauses, scanOffer } from '../src/lib/offerShield.ts';
import { incomeTax, STATUTORY_LAST_VERIFIED, TAX_YEAR } from '../src/lib/indiaTax.ts';
import { sanitizeFormulaCell, toCsvCell } from '../src/lib/csvSafe.ts';
import { validateOfferFile, MAX_OFFER_FILE_BYTES } from '../src/lib/docText.ts';
import { lookups } from '../src/lib/employerCheck.ts';
import { handleAction, allowPublicAiFromHeaders } from '../server/handlers.ts';
import { SUPPORT_EMAIL } from '../src/config/app.ts';
import { MONETIZATION } from '../src/config/monetization.ts';

test('P0.1: Offer Shield getHighRiskClauses matches rendered red/amber items and FY 2026-27 tax slabs', () => {
  const sample = 'Annual CTC Rs 9,00,000. You agree to a service bond of 24 months; if you leave before that you shall pay Rs 2,00,000 as liquidated damages. You must submit your original certificates to HR, which will be retained during the bond period. The notice period after confirmation is 90 days. You shall not join any competitor for 12 months after leaving.';
  const clauses = scanOffer(sample);
  const highRisk = getHighRiskClauses(clauses);
  assert.equal(highRisk.length, 5);
  assert.ok(highRisk.every((c) => c.risk === 'red' || c.risk === 'amber'));
  assert.equal(TAX_YEAR, 'FY 2026-27 / Tax Year 2026-27 (new regime)');
  assert.ok(STATUTORY_LAST_VERIFIED.length > 0);
  assert.equal(incomeTax(1_200_000), 0, 's.87A rebate makes taxable income up to 12L nil tax');
  assert.ok(incomeTax(1_600_000) > 0, 'income above 12L is taxed');
});

test('P0.2: Keyless Pollinations fallback requires explicit opt-in consent', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  const prevOff = process.env.FREE_AI_OFF;
  delete process.env.GEMINI_API_KEY;
  delete process.env.FREE_AI_OFF;
  try {
    assert.equal(allowPublicAiFromHeaders({}), false);
    assert.equal(allowPublicAiFromHeaders({ 'x-allow-public-ai': '1' }), true);
    await assert.rejects(
      () => handleAction('parse-resume', { text: 'Sample resume' }, undefined, false),
      (err: any) => err?.code === 'PUBLIC_AI_CONSENT_REQUIRED' && err?.status === 403
    );
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
    if (prevOff !== undefined) process.env.FREE_AI_OFF = prevOff;
  }
});

test('P1.5: Scam Shield blank company guard disables Google complaint query', () => {
  const blank = lookups('', '');
  const compBlank = blank.find((l) => l.label === 'Search for complaints');
  assert.ok(compBlank && 'disabled' in compBlank && compBlank.disabled === true && compBlank.href === '');
  const filled = lookups('Acme Pvt Ltd', '');
  const compFilled = filled.find((l) => l.label === 'Search for complaints');
  assert.ok(compFilled && !('disabled' in compFilled && compFilled.disabled) && compFilled.href.includes('Acme'));
});

test('P1.6: CSV formula-injection sanitization neutralizes =, +, -, @, tab, CR', () => {
  for (const dangerous of ['=CMD()', '+1+1', '-2+3', '@SUM(A1)', '\t=1', '\r+2']) {
    assert.ok(sanitizeFormulaCell(dangerous).startsWith("'"), `Expected leading quote for ${JSON.stringify(dangerous)}`);
    assert.ok(toCsvCell(dangerous).startsWith('"\''));
  }
  assert.equal(sanitizeFormulaCell('UPSC Civil Services'), 'UPSC Civil Services');
});

test('P1.6: Upload guard enforces 10 MB size cap and strict MIME/extension allowlist', () => {
  assert.doesNotThrow(() => validateOfferFile({ name: 'offer.pdf', size: 1024, type: 'application/pdf' }));
  assert.throws(() => validateOfferFile({ name: 'huge.pdf', size: MAX_OFFER_FILE_BYTES + 1, type: 'application/pdf' }), /too large/i);
  assert.throws(() => validateOfferFile({ name: 'payload.html', size: 512, type: 'text/html' }), /Unsupported file type/i);
  assert.throws(() => validateOfferFile({ name: 'script.svg', size: 512, type: 'image/svg+xml' }), /Unsupported file type/i);
});

test('P2.7: Centralized SUPPORT_EMAIL, zero Adv. prefix on public pages, and contextual ₹299 CTA config', () => {
  assert.equal(SUPPORT_EMAIL, '', 'SUPPORT_EMAIL must not hardcode a personal email fallback when VITE_SUPPORT_EMAIL is unset');
  assert.equal(MONETIZATION.offerShield.tripwire.priceInr, 299);
  assert.ok(MONETIZATION.offerShield.roiHeadline.includes('₹299'));
  for (const f of ['src/pages/Privacy.tsx', 'src/pages/Contact.tsx', 'src/pages/Terms.tsx', 'src/pages/Landing.tsx']) {
    const txt = readFileSync(f, 'utf8');
    assert.ok(!/\bAdv\./.test(txt), `Unexpected Adv. prefix in ${f}`);
  }
});
