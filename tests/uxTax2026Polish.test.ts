import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ctcToInHand, incomeTax, TAX_YEAR } from '../src/lib/indiaTax.ts';
import { buildHrClarificationEmail, scanOffer } from '../src/lib/offerShield.ts';
import { CHECKLIST, estimate44ADA, SOURCES } from '../src/lib/remoteKit.ts';
import { LOCKED_PDF_RECOVERY } from '../src/lib/docText.ts';

test('Tax 2026: TAX_YEAR and Income-tax Act, 2025 dual citations are centralized', () => {
  assert.equal(TAX_YEAR, 'FY 2026-27 / Tax Year 2026-27 (new regime)');
  const pay = ctcToInHand({ ctc: 1_500_000, pfCapped: true });
  const payUncapped = ctcToInHand({ ctc: 1_500_000, pfCapped: false });
  assert.ok(pay.assumptions[0].includes('s.115BAC (now Sec. 202)'));
  assert.ok(pay.assumptions[0].includes('s.87A rebate (now Sec. 156)'));
  assert.ok(pay.monthlyInHand > payUncapped.monthlyInHand, 'PF cap at ₹1,800/mo increases monthly in-hand vs 12% of full basic');
  assert.equal(incomeTax(1_200_000), 0);
  assert.ok(SOURCES.some((s) => s.label.includes('now Sec. 58, Income-tax Act, 2025')));
  assert.ok(CHECKLIST.some((c) => c.step.includes('Section 44ADA (now Sec. 58, Income-tax Act, 2025)')));
  const e = estimate44ADA(2_400_000);
  assert.equal(e.deemedIncome, 1_200_000);
  assert.equal(e.tax, 0);
  const remotePage = readFileSync('src/pages/RemoteKit.tsx', 'utf8');
  assert.ok(!remotePage.includes('FY 2025-26'), 'RemoteKit must not hardcode stale FY 2025-26');
  assert.ok(remotePage.includes('TAX_YEAR'), 'RemoteKit must import centralized TAX_YEAR');
});

test('Offer Shield: clean India Code statute link + tailored HR clarification email + OCR recovery copy', () => {
  const sample = 'Annual CTC Rs 9,00,000. You agree to a service bond of 24 months; if you leave before that you shall pay Rs 2,00,000. You shall not join any competitor for 12 months after leaving. The notice period is 90 days.';
  const clauses = scanOffer(sample);
  const nc = clauses.find((c) => c.kind === 'Non-compete');
  assert.ok(nc);
  assert.equal(nc.statuteLabel, 'View Section 27 on India Code ↗');
  assert.equal(nc.statuteUrl, 'https://indiacode.gov.in/items/bed694e8-33e7-4d81-94f8-fb894b85f111');
  assert.ok(!nc.why.includes('https://'), 'Raw URL must not appear in plain-text why');
  const email = buildHrClarificationEmail(clauses, 20);
  assert.ok(email.includes('Subject: Clarification'));
  assert.ok(email.includes('20% variable'));
  assert.ok(email.includes('Service bond'));
  assert.ok(email.includes('Notice period'));
  assert.ok(email.includes('Section 27'));
  assert.ok(LOCKED_PDF_RECOVERY.includes('Paste the salary table or clause text directly below'));
});

test('CSP-safe static hero shell in index.html has zero inline styles or inline scripts', () => {
  const html = readFileSync('index.html', 'utf8');
  assert.ok(html.includes('class="boot-hero"'));
  assert.ok(!/\sstyle\s*=\s*["\']/i.test(html), 'index.html must have zero inline style attributes');
  assert.ok(!/<style\b/i.test(html), 'index.html must have zero inline <style> tags');
});
