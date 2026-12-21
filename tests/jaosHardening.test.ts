import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchCompany, type Fetcher } from '../server/ats/connectors.ts';
import { atsLookup } from '../server/govApi/ats.ts';
import { safeFetcher } from '../server/safeFetch.ts';
import { runAts, ungz } from '../server/atsIngest.ts';
import { refresh } from '../server/govApi/ingest.ts';
import { shardsList, shardsHandler } from '../server/govApi/shards.ts';
import { httpsUrl, publicHttpsUrl } from '../src/lib/urlGuard.ts';
import { makeSnapshot, purgeSnapshots } from '../src/lib/snapshot.ts';
import { NO_CONSENT, setConsent } from '../src/lib/consent.ts';

const ok = (body: unknown): Fetcher => async () => ({ status: 200, ok: true, text: async () => JSON.stringify(body) });

test('https-only job URLs: data:, javascript:, http: and credentialed links are dropped at ingest', async () => {
  const feed = { jobs: [
    { id: 1, title: 'A', absolute_url: 'https://boards.greenhouse.io/acme/jobs/1', location: { name: 'Mumbai, India' } },
    { id: 2, title: 'B', absolute_url: 'javascript:alert(1)', location: { name: 'Mumbai, India' } },
    { id: 3, title: 'C', absolute_url: 'data:text/html,<script>1<\/script>', location: { name: 'Mumbai, India' } },
    { id: 4, title: 'D', absolute_url: 'http://boards.greenhouse.io/acme/jobs/4', location: { name: 'Mumbai, India' } },
    { id: 5, title: 'E', absolute_url: 'https://user:pw@boards.greenhouse.io/acme/jobs/5', location: { name: 'Mumbai, India' } },
  ] };
  const r = await fetchCompany({ name: 'Acme', ats: 'greenhouse', slug: 'acme' } as any, ok(feed));
  assert.deepEqual(r.jobs.map((j) => j.title), ['A']); assert.equal(r.meta.droppedUrls, 4);
});
test('urlGuard: httpsUrl / publicHttpsUrl', () => {
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'http://example.com', 'ftp://example.com', 'https://u:p@example.com', 'nope', '']) assert.equal(httpsUrl(bad), '', bad);
  for (const bad of ['https://127.0.0.1/', 'https://10.0.0.5/x', 'https://[::1]/', 'https://localhost/', 'https://intranet.corp/', 'https://printer.local/', 'https://example.com:8443/', 'https://169.254.169.254/latest', 'https://metadata/', 'https://2130706433/']) assert.equal(publicHttpsUrl(bad), '', bad);
  assert.equal(publicHttpsUrl('https://careers.example.com/jobs'), 'https://careers.example.com/jobs');
});
test('add-company: internal, private, IP and non-https URLs are refused up front, never fetched, never echoed', async () => {
  let calls = 0; const f: Fetcher = async () => { calls++; return { status: 200, ok: true, text: async () => '[]' }; };
  for (const u of ['http://jobs.lever.co/acme', 'https://127.0.0.1/careers', 'https://localhost/careers', 'https://10.1.2.3/x', 'https://169.254.169.254/latest/meta-data', 'https://[::1]/', 'https://intranet.corp/jobs', 'javascript:alert(1)', 'file:///etc/passwd', 'https://user:pw@example.com/careers']) {
    await assert.rejects(() => atsLookup(u, f), (e: any) => e.status === 400 && e.code === 'BAD_URL' && !e.message.includes(u) && !/127\.0|169\.254|etc\/passwd|intranet/.test(e.message), u);
  }
  assert.equal(calls, 0);
});
test('safeFetcher: refuses http, IP literals and internal hosts before connecting', async () => {
  for (const u of ['http://example.com/', 'https://127.0.0.1/', 'https://169.254.169.254/latest', 'https://localhost/', 'https://[::1]/', 'https://10.0.0.1/']) await assert.rejects(() => safeFetcher(u), /blocked/, u);
});
test('runAts: keeps only https rows, a feed that misses the deadline keeps its old rows', async () => {
  const prev = new Map([['gh:slow:1', { id: 'gh:slow:1', company: 'Slow', title: 'Old', url: 'https://x.example.com/1', region: 'india', firstSeenAt: '2026-12-01T00:00:00Z' } as any]]);
  const f: Fetcher = (u) => new Promise((res) => { if (/slow/.test(u)) return; if (/robots/.test(u)) return res({ status: 404, ok: false, text: async () => '' }); res({ status: 200, ok: true, text: async () => JSON.stringify({ jobs: [{ id: 1, title: 'Counsel', absolute_url: 'https://boards.greenhouse.io/fast/jobs/1', location: { name: 'Pune, India' } }] }) }); });
  const run = await runAts({ companies: [{ name: 'Fast', ats: 'greenhouse', slug: 'fast' }, { name: 'Slow', ats: 'greenhouse', slug: 'slow' }] as any, prev, fetcher: f, budgetMs: 300 });
  assert.equal(run.timedOut, 1); const ids = run.all.map((j) => j.id).sort(); assert.deepEqual(ids, ['gh:fast:1', 'gh:slow:1']); assert.equal(run.all.find((j) => j.id === 'gh:slow:1')!.removedAt, undefined);
});
test('runAts: with no budget every feed is awaited (no instant timeout)', async () => {
  const f: Fetcher = async (u) => (/robots/.test(u) ? { status: 404, ok: false, text: async () => '' } : { status: 200, ok: true, text: async () => JSON.stringify({ jobs: [{ id: 7, title: 'Counsel', absolute_url: 'https://boards.greenhouse.io/z/jobs/7', location: { name: 'Delhi, India' } }] }) });
  const run = await runAts({ companies: [{ name: 'Z', ats: 'greenhouse', slug: 'z' }] as any, prev: new Map(), fetcher: f }); assert.equal(run.timedOut, 0); assert.equal(run.all.length, 1);
});
test('cron refresh (ats): publishes india+remote shards to Blob; without Blob it publishes nothing and falls back', async () => {
  const puts: Record<string, Buffer> = {}; const api = { put: async (p: string, b: Buffer) => { puts[p] = b; return 'https://abc.public.blob.vercel-storage.com/' + p; }, list: async () => [] };
  const f: Fetcher = async (u) => (/robots/.test(u) ? { status: 404, ok: false, text: async () => '' } : { status: 200, ok: true, text: async () => JSON.stringify({ jobs: [{ id: 1, title: 'Counsel', absolute_url: 'https://x.example.com/j/1', location: { name: 'Mumbai, India' } }] }) });
  const r: any = await refresh('ats', { api, useBlob: true, fetcher: f, budgetMs: 20000 });
  assert.equal(r.published, true); assert.deepEqual(Object.keys(puts).sort(), ['jobs/jobs-india.json.gz', 'jobs/jobs-remote.json.gz']);
  const india = ungz(puts['jobs/jobs-india.json.gz']); assert.ok(india.count > 0 && india.jobs.every((j: any) => j.url.startsWith('https://')));
  for (const k of Object.keys(puts)) assert.ok(!/BLOB_READ_WRITE_TOKEN|vercel_blob_rw/.test(puts[k].toString('latin1')));
  const none: any = await refresh('ats', { api: { ...api, put: async () => { throw new Error('must not be called'); } }, useBlob: false, fetcher: f, budgetMs: 20000 }); assert.equal(none.published, false);
});
test('/api/gov/shards: lists only Blob-host shard URLs; empty without Blob; refuses query strings', async () => {
  const api = { put: async () => '', list: async () => [{ name: 'jobs-india', url: 'https://abc.public.blob.vercel-storage.com/jobs/jobs-india.json.gz', uploadedAt: 'T' }, { name: 'other', url: 'https://abc.public.blob.vercel-storage.com/jobs/other', uploadedAt: 'T' }] };
  assert.deepEqual(Object.keys(await shardsList(api, true)), ['jobs-india']); assert.deepEqual(await shardsList(api, false), {});
  const mk = () => { const r: any = { h: {} as any, code: 0, body: null as any, setHeader(k: string, v: string) { r.h[k] = v; }, status(c: number) { r.code = c; return r; }, json(b: any) { r.body = b; return r; } }; return r; };
  const a = mk(); await shardsHandler({ method: 'GET', url: '/api/gov/shards?x=1' }, a); assert.equal(a.code, 400);
  const b = mk(); await shardsHandler({ method: 'GET', url: '/api/gov/shards' }, b); assert.equal(b.code, 200); assert.ok(b.body.shards);
});
test('resume snapshot is tied to CV consent: no consent no snapshot; purged on withdrawal and on expiry', () => {
  const t0 = '2026-12-13T00:00:00.000Z'; const text = 'My resume text';
  assert.equal(makeSnapshot(text, t0, NO_CONSENT), undefined);
  const given = setConsent(NO_CONSENT, 'cv', true, 'test', t0); const snap = makeSnapshot(text, t0, given)!;
  assert.equal(snap.until, given.cv.until); assert.ok(snap.until! > t0);
  const job: any = { id: '1', title: 'T', company: 'C', resumeSnapshot: snap }; const other: any = { id: '2', title: 'T', company: 'C' };
  assert.equal(purgeSnapshots([job, other], t0, given)[0].resumeSnapshot?.text, text);
  const withdrawn = setConsent(given, 'cv', false, 'test', '2026-12-14T00:00:00.000Z');
  assert.equal(purgeSnapshots([job, other], '2026-12-14T00:00:00.000Z', withdrawn)[0].resumeSnapshot, undefined);
  const later = new Date(Date.parse(given.cv.until!) + 1000).toISOString();
  assert.equal(purgeSnapshots([job], later, given)[0].resumeSnapshot, undefined); // consent record itself not yet rewritten, snapshot expiry alone purges it
  const same = [other]; assert.equal(purgeSnapshots(same, t0, given), same);
});
