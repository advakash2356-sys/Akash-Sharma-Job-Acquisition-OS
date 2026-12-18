import test from 'node:test';
import assert from 'node:assert/strict';
import { fromSearchRss, unwrapSearchLink } from '../server/govIngest.ts';
import { resolveOfficial } from '../server/govPostings.ts';
import { officialSearchUrl, PINNED_PORTALS } from '../src/components/GovPortals.tsx';

test('search index: keeps only official-domain links, unwraps Bing click-through', () => {
  const rss = '<rss><channel><item><title>UPSC Recruitment Advt No 20/2026 last date 31.12.2099</title><link>http://www.bing.com/news/apiclick.aspx?ref=FexRss&amp;url=https%3a%2f%2fupsc.gov.in%2fsites%2fdefault%2ffiles%2fAdvt-20-2026.pdf&amp;c=1</link><description>Apply by 31.12.2099</description></item>'
    + '<item><title>UPSC admit card out</title><link>http://www.bing.com/news/apiclick.aspx?url=https%3a%2f%2fwww.msn.com%2fx</link></item></channel></rss>';
  assert.equal(unwrapSearchLink('http://www.bing.com/news/apiclick.aspx?ref=FexRss&amp;url=https%3a%2f%2fupsc.gov.in%2fa.pdf'), 'https://upsc.gov.in/a.pdf');
  const r = fromSearchRss(rss, 'Union Public Service Commission', '2026-12-13');
  assert.equal(r.found, 1); assert.equal(r.postings.length, 1); assert.match(r.postings[0].source, /found via search index/); assert.equal(r.postings[0].noticeUrl, 'https://upsc.gov.in/sites/default/files/Advt-20-2026.pdf');
});
test('aggregator resolution prefers the link that carries the advertisement number', async () => {
  const p: any = { id: 'x', title: 'Law Officer', org: 'NHPC', state: '', location: '', lastDate: '2099-01-01', pay: '', vacancies: '', eligibility: '', noticeUrl: 'https://sarkarimap.org/x', official: false, postedAt: '', source: 'SarkariMap', lesserKnown: false, verifiedAt: '' };
  const html = '<p>Advt No. NH/Rectt/05/2026</p><a href="https://www.nhpcindia.gov.in/">home</a><a href="https://www.nhpcindia.gov.in/files/NHRectt052026.pdf">pdf</a><a href="https://example.com/a.pdf">x</a>';
  await resolveOfficial([p], async () => html);
  assert.equal(p.official, true); assert.equal(p.noticeUrl, 'https://www.nhpcindia.gov.in/files/NHRectt052026.pdf'); assert.equal(p.aggregatorUrl, 'https://sarkarimap.org/x');
});
test('unverified items get a site: search on the right official domain; pinned portals are https official links', () => {
  assert.match(officialSearchUrl('Union Public Service Commission', 'Assistant Legal Adviser'), /site%3Aupsc\.gov\.in/);
  assert.match(officialSearchUrl('Some Body', 'Clerk'), /site%3Agov\.in/);
  assert.equal(PINNED_PORTALS.length, 7); for (const p of PINNED_PORTALS) assert.match(p.url, /^https:\/\/[^/]*\.(gov\.in|ibps\.in)\//);
});
