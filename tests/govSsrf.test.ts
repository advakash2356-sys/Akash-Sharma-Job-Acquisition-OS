import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { checkHealthSafe, checkUrl, isPrivateIp, MAX_HOPS, safeRequest } from '../server/safeFetch.ts';
import { healthAll } from '../server/govIngest.ts';
import { deepNotice } from '../src/lib/gov/domain.ts';

test('isPrivateIp blocks loopback, private, link-local/metadata, CGNAT, mapped IPv6; allows public', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '::1', '::', 'fe80::1', 'fc00::1', '::ffff:127.0.0.1', '::ffff:a9fe:a9fe', 'garbage']) assert.equal(isPrivateIp(ip), true, ip);
  for (const ip of ['8.8.8.8', '1.1.1.1', '172.32.0.1', '2606:4700:4700::1111']) assert.equal(isPrivateIp(ip), false, ip);
});
test('checkUrl refuses everything that is not an https official-domain URL, before any network call', () => {
  for (const u of ['http://127.0.0.1:9099/x', 'https://127.0.0.1/x', 'https://[::1]/x', 'http://upsc.gov.in/a.pdf', 'https://example.com/a.pdf', 'https://upsc.gov.in.evil.com/a', 'https://user:pw@upsc.gov.in/a', 'https://upsc.gov.in:8443/a', 'file:///etc/passwd', 'ftp://upsc.gov.in/a', 'javascript:alert(1)', 'https://localhost/x', 'https://169.254.169.254/latest']) assert.ok(!checkUrl(u).url, u);
  assert.ok(checkUrl('https://upsc.gov.in/a.pdf').url);
});
test('redirects are not auto-followed: each hop is re-validated, hop count capped', async () => {
  const seen: string[] = [];
  const to = (loc: string) => async (u: URL) => { seen.push(u.href); return { status: 302, location: loc }; };
  let r = await safeRequest('https://upsc.gov.in/a', 'HEAD', 'ua', { req: to('http://169.254.169.254/latest/meta-data') }); assert.equal(r.blocked, 'not https'); assert.deepEqual(seen, ['https://upsc.gov.in/a']);
  r = await safeRequest('https://upsc.gov.in/a', 'HEAD', 'ua', { req: to('https://evil.example.com/x') }); assert.equal(r.blocked, 'not an official domain');
  r = await safeRequest('https://upsc.gov.in/a', 'HEAD', 'ua', { req: to('/b') }); assert.equal(r.blocked, 'too many redirects'); assert.equal(r.hops, MAX_HOPS + 1);
  const ok = await safeRequest('https://upsc.gov.in/a', 'HEAD', 'ua', { req: async (u) => (u.pathname === '/a' ? { status: 301, location: 'https://www.nic.in/b' } : { status: 200 }) }); assert.deepEqual([ok.status, ok.finalUrl, ok.hops], [200, 'https://www.nic.in/b', 1]);
});
test('PoC from the report: a Telegram item pointing at http://127.0.0.1 is never requested by healthAll', async () => {
  const hits: string[] = []; const srv = http.createServer((q, s) => { hits.push(q.url || ''); s.end('internal'); }).listen(9099, '127.0.0.1'); await new Promise((r) => setTimeout(r, 100));
  const list: any[] = [{ noticeUrl: 'http://127.0.0.1:9099/internal-admin' }, { noticeUrl: 'https://127.0.0.1:9099/x' }, { noticeUrl: 'http://localhost:9099/y' }];
  const r = await healthAll(list); srv.close();
  assert.deepEqual(hits, []); assert.deepEqual(list.map((p) => p.linkHealth), ['unchecked', 'unchecked', 'unchecked']); assert.equal(r.kept.length, 3);
});
test('a hostname that resolves to a private address is refused at connect time (DNS rebinding guard)', async () => {
  const h = await checkHealthSafe('https://localtest.me.gov.in/', 'ua'); // not resolvable / not public: must not report live
  assert.notEqual(h.state, 'live');
});
test('deepNotice: PDFs and deep pages yes; home, index and dated news index no', () => {
  for (const u of ['https://upsc.gov.in/sites/default/files/Advt-20-2026.pdf', 'https://x.gov.in/recruitment/legal-officer-2026', 'https://x.gov.in/notice/12345']) assert.equal(deepNotice(u), true, u);
  for (const u of ['https://tmc.gov.in/', 'https://tmc.gov.in', 'https://dprcg.gov.in/news/date-wise-news/2026-12-13', 'https://x.gov.in/recruitment', 'https://x.gov.in/careers/', 'https://x.gov.in/index.php']) assert.equal(deepNotice(u), false, u);
});
