// t488u acceptance unit tests. Akash Sync Agent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeEntities, cleanUrl, isJobNotice } from '../src/lib/gov/entities.ts';
import { classify } from '../scripts/gov-ingest/health.ts';
import { parseLinks, datesIn, allowed } from '../scripts/gov-ingest/ingest.ts';
import { matchResume, resumeFacts, ageOn } from '../src/lib/gov/resumeMatch.ts';
import { clampPct, parseOfferText, scanOffer } from '../src/lib/offerShield.ts';
import { ctcToInHand } from '../src/lib/indiaTax.ts';
import { fillRole, QUESTIONS } from '../src/lib/voiceInterview.ts';
import { designationPack } from '../src/lib/voiceGame.ts';
import { getStatus, resetStatus } from '../src/lib/status.ts';
import { fromSnapshot } from '../server/govPostings.ts';

test('entities: &amp;amp; and &#38; decode to &', () => {
  assert.equal(cleanUrl('https://nielit.gov.in/form?formName=Recruitments&amp;amp;center=DEL'), 'https://nielit.gov.in/form?formName=Recruitments&center=DEL');
  assert.equal(decodeEntities('A &#38; B &amp; C'), 'A & B & C');
});
test('noise filter drops revised exam dates, admit cards, answer keys', () => {
  for (const t of ['Revised Examination Dates 2026 for recruitment', 'Admit card for recruitment of clerks', 'Answer key: recruitment of stenographers']) assert.equal(isJobNotice(t), false, t);
  assert.equal(isJobNotice('Recruitment of Law Officer on contract basis'), true);
});
test('link health: 404/410/5xx dead, 2xx/3xx live, 403 unknown', () => {
  assert.equal(classify(404), 'dead'); assert.equal(classify(410), 'dead'); assert.equal(classify(503), 'dead'); assert.equal(classify(200), 'live'); assert.equal(classify(301), 'live'); assert.equal(classify(403), 'unknown');
});
test('listing parser keeps open notices with a future date and an official link', () => {
  const html = '<table><tr><td><a href="/docs/advt1.pdf">Recruitment of Legal Consultant (Advt 12/2026)</a></td><td>Last date 31.12.2026</td></tr><tr><td><a href="/r.pdf">Result of recruitment exam</a></td><td>01.01.2027</td></tr><tr><td><a href="/old.pdf">Recruitment of Clerk</a></td><td>01.01.2025</td></tr></table>';
  const out = parseLinks(html, { id: 't', name: 'T', group: 'g', url: 'https://example.gov.in/jobs/', org: 'Test Dept', kind: 'links' }, '2026-12-13');
  assert.equal(out.length, 1); assert.equal(out[0].noticeUrl, 'https://example.gov.in/docs/advt1.pdf'); assert.equal(out[0].lastDate, '2026-12-31'); assert.equal(out[0].official, true);
  assert.deepEqual(datesIn('from 5 Dec 2026 to December 20, 2026'), ['2026-12-05', '2026-12-20']);
});
test('robots.txt: wildcard rules only block what they match', async () => {
  const get = async () => ({ status: 200, body: 'User-agent: *\nDisallow: /*/media/oembed\nDisallow: /private' });
  assert.equal((await allowed('https://r1.gov.in/job-opportunities', get)).ok, true);
  assert.equal((await allowed('https://r1.gov.in/private/x', get)).ok, false);
});
test('snapshot: dead links and past dates never reach the feed; URLs decoded', () => {
  const j = { at: '2026-12-13T00:00:00Z', postings: [
    { id: 'a', title: 'Recruitment of APP', org: 'X', lastDate: '2026-12-30', noticeUrl: 'https://x.gov.in/a?b=1&amp;amp;c=2', official: true, health: { state: 'live' } },
    { id: 'b', title: 'Recruitment of Clerk', org: 'X', lastDate: '2026-12-30', noticeUrl: 'https://x.gov.in/b', official: true, health: { state: 'dead' } },
    { id: 'c', title: 'Recruitment of Peon', org: 'X', lastDate: '2026-01-01', noticeUrl: 'https://x.gov.in/c', official: true, health: { state: 'live' } }] };
  const out = fromSnapshot(j, '2026-12-13'); assert.equal(out.length, 1); assert.equal(out[0].noticeUrl, 'https://x.gov.in/a?b=1&c=2');
});
test('resume match: LL.B maps to legal cadres with a reason', () => {
  const f = resumeFacts('LL.B, 2 years litigation and compliance experience at a law firm', { age: 27 });
  assert.ok(f.cadres.includes('Assistant Public Prosecutor'));
  const m = matchResume({ title: 'Assistant Public Prosecutor', org: 'Govt of NCT of Delhi', eligibility: 'Degree in Law', state: 'Delhi', maxAge: 30 }, f);
  assert.equal(m.eligible, true); assert.match(m.why, /Matches: LL\.B \+ 2 yrs exp/); assert.match(m.why, /Age eligible/);
  const it = matchResume({ title: 'Scientist-B (IT)', org: 'NIC', eligibility: 'B.Tech', state: '' }, resumeFacts('Software developer, B.Tech computer science, 3 years'));
  assert.equal(it.eligible, true);
  assert.equal(ageOn('2000-12-14', '2026-12-13'), 25);
});
test('offer shield: variable % clamps 0-100 and in-hand is never negative', () => {
  assert.equal(clampPct('150').pct, 100); assert.ok(clampPct('150').error); assert.equal(clampPct('-5').pct, 0); assert.equal(clampPct('20').error, '');
  const r = ctcToInHand({ ctc: 900000, variablePct: 150 }); assert.ok(r.monthlyInHand >= 0, String(r.monthlyInHand));
});
test('offer shield: parser reads CTC, basic, PF, gratuity, variable, joining bonus + clawback warning', () => {
  const f = parseOfferText('Your CTC is Rs 12,00,000 per annum. Basic salary is 40% of CTC. Employer contribution to PF: Rs 21,600. Gratuity: Rs 23,077. Variable pay of 10% of CTC. Joining bonus of Rs 1,00,000, to be repaid in full if you leave within 12 months.');
  assert.equal(f.ctc, 1200000); assert.equal(f.basicPct, 40); assert.equal(f.employerPf, 21600); assert.equal(f.gratuity, 23077); assert.equal(f.variablePct, 10); assert.equal(f.joiningBonus, 100000);
  assert.ok(f.warnings.some((w) => /clawed back/.test(w)));
  assert.ok(scanOffer('There is a 2 year service bond of Rs 2,00,000. Notice period is 90 days.').length > 0);
});
test('voice practice: no "this this role" / "a this role" with a blank role or title', () => {
  const all = [...Object.values(QUESTIONS).flat().map((q) => fillRole(q.q, '')), ...designationPack('').flatMap((x) => [x.q, x.model, x.what])].join('\n');
  assert.doesNotMatch(all, /this this role|a this role|an? this position|\{role\}/i);
  assert.match(fillRole('Which tools do you use daily as a {role}, and why those?', 'Analyst'), /as an Analyst/);
});
test('/api/status: one request however many callers', async () => {
  resetStatus(); let n = 0; const f = async () => { n++; return new Response('{"banner":""}'); };
  await Promise.all([getStatus(f), getStatus(f), getStatus(f)]); await getStatus(f); assert.equal(n, 1);
});
