// bom1 ingest: SSC JSON parser, CRON_SECRET guard, PR #39 parsers on real page fixtures. Akash Sync Agent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fromSsc } from '../server/govIngest.ts';
import { authorised } from '../server/govApi/ingest.ts';
import { fromEmploymentNews, fromS3waas, S3_SITES } from '../server/govOfficial.ts';

test('SSC notice board JSON: open recruitment with end date kept; answer keys dropped', () => {
  const j = { data: [
    { id: 'a', headline: 'Selection Post Phase-XIV/2026: Recruitment of posts in ministries', endDate: '2026-12-31T00:00:00Z', createdAt: '2026-12-01T00:00:00Z' },
    { id: 'b', headline: 'Junior Engineer Examination, 2026: Uploading of Tentative Answer Keys', endDate: null },
    { id: 'c', headline: 'Recruitment notice without any date', endDate: null }] };
  const out = fromSsc(j, '2026-12-13'); assert.equal(out.length, 1); assert.equal(out[0].lastDate, '2026-12-31'); assert.equal(out[0].official, true);
});
test('ingest endpoint: CRON_SECRET bearer only, fails closed when unset', () => {
  assert.equal(authorised('Bearer s3cret-test-value', 's3cret-test-value'), true);
  assert.equal(authorised('Bearer wrong', 's3cret-test-value'), false);
  assert.equal(authorised('Bearer ', ''), false); assert.equal(authorised(undefined, 'x'), false);
});
test('PR #39 parsers still read their fixtures', () => {
  const en = fromEmploymentNews(readFileSync('tests/fixtures/gov/employmentnews-alljobs.html', 'utf8'), '2020-01-01');
  assert.ok(en.length > 0); assert.ok(en.every((p) => p.official));
  const site = S3_SITES.find((s) => s.host.startsWith('patna'))!; const dc = fromS3waas(readFileSync('tests/fixtures/gov/dcourts-patna.html', 'utf8'), site, '2020-01-01');
  assert.ok(Array.isArray(dc));
});
import { extraQuery } from '../server/govApi/postings.ts';
test('postings: dynamic-route action param allowed, other query params refused', () => {
  assert.equal(extraQuery('/api/gov/postings'), false); assert.equal(extraQuery('/api/gov/postings?action=postings'), false);
  assert.equal(extraQuery('/api/gov/postings?bust=1'), true);
});
