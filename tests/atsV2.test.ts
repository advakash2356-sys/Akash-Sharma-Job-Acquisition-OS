import test from 'node:test';
import assert from 'node:assert/strict';
import { detectAts, endpointFor, fetchCompany, fromAshby, fromGreenhouse, fromJsonLd, fromLever, fromWorkday, htmlText, sitemapJobUrls, workdayPosted, type Fetcher } from '../server/ats/connectors.ts';
import { applyFilters, badges, classifyRegion, expandQuery, filtersFromHash, filtersToHash, hiringVelocity, isAgency, keywordCoverage, preflight, type DJob } from '../src/lib/directJobs.ts';
import { atsLookup } from '../server/govApi/ats.ts';

const C = (ats: any, slug: string, x: any = {}) => ({ name: 'Acme', ats, slug, ...x });
test('detectAts: recognises each ATS and refuses junk', () => {
  assert.deepEqual([detectAts('https://boards.greenhouse.io/onetrust')?.ats, detectAts('https://boards.greenhouse.io/onetrust')?.slug], ['greenhouse', 'onetrust']);
  assert.equal(detectAts('https://job-boards.greenhouse.io/embed/job_board?for=stripe')?.slug, 'stripe');
  assert.equal(detectAts('https://jobs.lever.co/cred/abc')?.ats, 'lever');
  assert.equal(detectAts('https://jobs.ashbyhq.com/harvey')?.slug, 'harvey');
  const wd = detectAts('https://salesforce.wd12.myworkdayjobs.com/en-US/External_Career_Site/job/x'); assert.equal(wd?.ats, 'workday'); assert.equal(wd?.site, 'External_Career_Site'); assert.equal(wd?.wd, 12);
  assert.equal(detectAts('https://jobs.smartrecruiters.com/Freshworks')?.ats, 'smartrecruiters');
  assert.equal(detectAts('https://apply.workable.com/juro/')?.ats, 'workable');
  assert.equal(detectAts('https://acme.darwinbox.in/ms/candidate/careers')?.ats, 'darwinbox');
  assert.equal(detectAts('https://acme.keka.com/careers')?.ats, 'keka');
  assert.equal(detectAts('https://acme.zohorecruit.in/jobs/Careers')?.ats, 'zoho');
  assert.equal(detectAts('https://example.com/careers')?.ats, 'jsonld');
  assert.equal(detectAts('javascript:alert(1)'), null); assert.equal(detectAts('not a url'), null);
  assert.equal(endpointFor(C('lever', '../etc')), null);
});
test('normalisers map each feed shape', () => {
  const gh = fromGreenhouse(C('greenhouse', 'a'), { jobs: [{ id: 1, title: 'Privacy Counsel', absolute_url: 'https://x/1', location: { name: 'Bengaluru, India' }, departments: [{ name: 'Legal' }], first_published: '2026-12-12T00:00:00Z', updated_at: '2026-12-12T00:00:00Z', content: '&lt;p&gt;GDPR &amp;amp; DPDP&lt;/p&gt;' }] });
  assert.equal(gh[0].department, 'Legal'); assert.match(gh[0].text, /GDPR & DPDP/);
  const lv = fromLever(C('lever', 'b'), [{ id: 'x', text: 'Contract Manager', hostedUrl: 'https://l/x', categories: { location: 'Remote - India', department: 'Legal' }, createdAt: 1797000000000, workplaceType: 'remote', descriptionPlain: 'CLM' }]);
  assert.equal(lv[0].remote, true);
  const ab = fromAshby(C('ashby', 'c'), { jobs: [{ id: 'y', title: 'Deal Desk Analyst', jobUrl: 'https://a/y', location: 'Remote', isRemote: true, publishedAt: '2026-12-01T00:00:00Z', isListed: true }, { id: 'z', title: 'Hidden', jobUrl: 'https://a/z', isListed: false }] });
  assert.equal(ab.length, 1);
  const wd = fromWorkday({ name: 'S', ats: 'workday', slug: 's', tenant: 's', wd: 12, site: 'Ext' }, { jobPostings: [{ title: 'Legal Ops', externalPath: '/job/1', locationsText: 'Hyderabad, India', postedOn: 'Posted 3 Days Ago', bulletFields: ['JR1'] }] }, Date.parse('2026-12-13T00:00:00Z'));
  assert.equal(wd[0].url, 'https://s.wd12.myworkdayjobs.com/Ext/job/1'); assert.equal(wd[0].postedAt?.slice(0, 10), '2026-12-10');
  assert.equal(workdayPosted('Posted 30+ Days Ago', 0), new Date(-30 * 864e5).toISOString());
  const ld = fromJsonLd(C('jsonld', 'e.com'), '<script type="application/ld+json">{"@context":"https://schema.org","@type":"JobPosting","title":"Compliance Manager","datePosted":"2026-12-10","url":"https://e.com/j/1","jobLocation":{"address":{"addressLocality":"Mumbai","addressCountry":"IN"}},"description":"<p>DPDP</p>"}<\/script>', 'https://e.com/careers');
  assert.equal(ld[0].location, 'Mumbai, IN'); assert.equal(ld[0].text, 'DPDP');
  assert.deepEqual(sitemapJobUrls('<urlset><url><loc>https://e.com/jobs/1</loc></url><url><loc>https://e.com/blog</loc></url></urlset>'), ['https://e.com/jobs/1']);
  assert.equal(htmlText('<script>x<\/script><b>a</b>&nbsp;b'), 'a b');
});
test('one broken feed never throws: returns { jobs, errors, meta }', async () => {
  const boom: Fetcher = async () => { throw new Error('ECONNRESET'); };
  const r = await fetchCompany(C('greenhouse', 'x'), boom); assert.deepEqual(r.jobs, []); assert.match(r.errors[0], /ECONNRESET/); assert.equal(r.meta.ats, 'greenhouse');
  const f403: Fetcher = async () => ({ status: 403, ok: false, text: async () => '' });
  assert.match((await fetchCompany(C('lever', 'x'), f403)).errors[0], /not bypassed/);
  const robotsNo = await fetchCompany(C('keka', 'acme'), f403, { robots: async () => false }); assert.match(robotsNo.errors[0], /robots/);
});
test('Add a company: never fetches the pasted host; generic pages are queue-only', async () => {
  const seen: string[] = []; const f: Fetcher = async (u) => { seen.push(u); return { status: 200, ok: true, text: async () => '[]' }; };
  const r = await atsLookup('https://jobs.lever.co/acme', f); assert.equal(r.live, true); assert.deepEqual(seen, ['https://api.lever.co/v0/postings/acme?mode=json']);
  await assert.rejects(() => atsLookup('http://169.254.169.254/latest', f), (e: any) => e.status === 400 && !/169/.test(e.message)); assert.equal(seen.length, 1);
});
test('eligibility: India / remote-open / excluded, each with a reason', () => {
  assert.equal(classifyRegion('Bengaluru, Karnataka, India', false).region, 'india');
  assert.equal(classifyRegion('Remote - APAC', true).region, 'remote');
  const us = classifyRegion('Remote - US', true); assert.equal(us.region, null); assert.match(us.why, /limited to US/);
  assert.equal(classifyRegion('San Francisco, CA', false).region, null);
});
const now = Date.parse('2026-12-13T12:00:00Z'); const iso = (h: number) => new Date(now - h * 3600e3).toISOString();
const J = (x: Partial<DJob>): DJob => ({ id: Math.random() + '', company: 'Acme', title: 'Legal Counsel', location: 'Mumbai, India', remote: false, department: 'Legal', url: 'https://x', firstSeenAt: iso(1000), lastSeenAt: iso(0), text: '', ats: 'greenhouse', region: 'india', why: '', ...x });
test('badges: Fresh, Direct portal (no overclaim), Team Surge, Stale', () => {
  const all = [J({ postedAt: iso(5) }), J({ postedAt: iso(30) }), J({ postedAt: iso(100) }), J({ postedAt: iso(24 * 50), department: 'Sales' })];
  const b = badges(all[0], all, now).map((x) => x.id); assert.deepEqual(b, ['fresh', 'direct', 'surge']);
  assert.ok(badges(all[3], all, now).some((x) => x.id === 'stale'));
  assert.ok(!JSON.stringify(badges(all[0], all, now)).match(/Not on LinkedIn/));
  assert.ok(badges(J({ baseline: true, firstSeenAt: iso(1) }), [], now).every((x) => x.id !== 'fresh'), 'first-run baseline is never called fresh');
  const v = hiringVelocity('Acme', all, now); assert.ok(v.score > 0 && v.score <= 100); assert.match(v.why, /3 new in 7 days/);
});
test('agency filter, synonyms, share URL round-trip, filter speed', () => {
  assert.equal(isAgency('Randstad India'), true); assert.equal(isAgency('OneTrust'), false);
  const syn = expandQuery('legal counsel'); assert.ok(syn.includes('compliance manager') && syn.includes('corporate counsel'));
  assert.ok(expandQuery('Compliance Manager').includes('contract specialist'));
  const f = filtersFromHash('#/app/jobs?q=legal%20counsel&direct=1&fresh=24h&no_agency=1');
  assert.deepEqual([f.q, f.direct, f.fresh, f.noAgency], ['legal counsel', true, '24h', true]); assert.equal(filtersToHash(f), '#/app/jobs?q=legal+counsel&direct=1&fresh=24h&no_agency=1');
  const big = Array.from({ length: 20000 }, (_, i) => J({ id: 'j' + i, title: i % 7 ? 'Software Engineer' : 'Compliance Manager', company: i % 50 ? 'Acme' : 'Randstad', postedAt: iso(i % 200) }));
  const t = performance.now(); const out = applyFilters(big, { ...f, q: 'legal counsel' }, now); const ms = performance.now() - t;
  assert.ok(out.length > 0 && out.every((x) => x.company !== 'Randstad')); assert.ok(ms < 200, 'filtered 20k jobs in ' + ms.toFixed(1) + ' ms');
});
test('pre-flight blockers and keyword coverage', () => {
  const jd = 'Requires 10+ years. Must be admitted to the state bar. LL.B mandatory. Notice period up to 30 days. Skills: CLM, GDPR, Salesforce, negotiation.';
  const rows = preflight(jd, 'Senior Counsel', 'Remote - US', { years: 9, noticeDays: 0, degrees: 'LL.B', hasBar: false });
  const st = Object.fromEntries(rows.map((r) => [r.id, r.status])); assert.deepEqual(st, { exp: 'block', notice: 'ok', degree: 'ok', bar: 'block', loc: 'block' });
  const cov = keywordCoverage(jd, 'CLM and negotiation at Gartner'); assert.ok(cov.pct < 70); assert.ok(cov.have.includes('clm') && cov.missing.includes('gdpr') && cov.missing.includes('salesforce'));
});
