import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { isVercelClientHost } from '../src/lib/runtime.ts';
import { checkOrigin, isAllowedOrigin } from '../server/guard.ts';
import { blobEnabled, createMemoryBlobStore, getBlobApi, memoryBlob, readBlobShard, realBlob } from '../server/blobStore.ts';
import {
  clearMemoryDashboardStore,
  emptyPersistedRecord,
  eraseUserDashboardRecord,
  getStorageBackend,
  loadUserDashboardRecord,
  saveUserDashboardRecord,
} from '../server/dashboardDb.ts';
import { isCampaignTag } from '../src/lib/keywords.ts';

test('runtime: Vercel analytics gate enables only on Vercel hosts or VITE_VERCEL=1', () => {
  assert.equal(isVercelClientHost('akash-sharma-job-acquisition-os.vercel.app'), true);
  assert.equal(isVercelClientHost('akash-sharma-job-acquisition-os-git-feat-foo.vercel.app'), true);
  assert.equal(isVercelClientHost('localhost', '1'), true);
  assert.equal(isVercelClientHost('localhost'), false);
  assert.equal(isVercelClientHost('127.0.0.1'), false);
  assert.equal(isVercelClientHost('aistudio.google.com'), false);
  assert.equal(isVercelClientHost('ais-dev-abc123-us-west1.run.app'), false);
  assert.equal(isVercelClientHost('preview-xyz.googleusercontent.com'), false);
  assert.equal(isVercelClientHost('evil-vercel.app.attacker.com'), false);
});

test('guard: allows production, Vercel preview, localhost, and AI Studio preview origins; rejects spoofed origins', () => {
  const allowed = [
    'https://akash-sharma-job-acquisition-os.vercel.app',
    'https://akash-sharma-job-acquisition-os-git-feat-aistudio.vercel.app',
    'https://akash-sharma-job-acquisition-abc123-akash-sync-agent.vercel.app',
    'http://localhost:3000',
    'http://127.0.0.1:5173',
    'https://aistudio.google.com',
    'https://preview.aistudio.google.com',
    'https://ais-dev-xyz123-us-west1.run.app',
    'https://12345-dot-preview.googleusercontent.com',
    'https://app-preview.scf.usercontent.goog',
  ];
  for (const origin of allowed) {
    assert.equal(isAllowedOrigin(origin), true, `expected allowed: ${origin}`);
    assert.doesNotThrow(() => checkOrigin({ origin }));
  }

  const blocked = [
    'https://evil.com',
    'http://ais-dev-xyz.run.app', // http not allowed for remote origins
    'https://aistudio.google.com.evil.com',
    'https://foo.run.app.evil.com',
    'https://foo.run.app:8080',
    'https://user@foo.run.app',
    'https://foo.run.app/path',
    '*',
  ];
  for (const origin of blocked) {
    assert.equal(isAllowedOrigin(origin), false, `expected blocked: ${origin}`);
    assert.throws(() => checkOrigin({ origin }), (err: any) => err?.status === 403 && err?.code === 'BAD_ORIGIN');
  }
});

test('blobStore: selects Vercel Blob when BLOB_READ_WRITE_TOKEN is set and in-memory adapter otherwise', async () => {
  const prev = process.env.BLOB_READ_WRITE_TOKEN;
  try {
    delete process.env.BLOB_READ_WRITE_TOKEN;
    assert.equal(blobEnabled(), false);
    assert.equal(getBlobApi(), memoryBlob);

    const store = createMemoryBlobStore();
    const payload = { updatedAt: '2027-01-02T00:00:00.000Z', jobs: [{ id: 'j1', title: 'Staff Engineer' }] };
    const gz = gzipSync(Buffer.from(JSON.stringify(payload)));
    const url = await store.put('jobs/jobs-india.json.gz', gz);
    assert.equal(url, 'memory://jobs/jobs-india.json.gz');

    const listed = await store.list();
    assert.equal(listed.length, 1);
    assert.equal(listed[0].name, 'jobs-india');

    const decoded = await readBlobShard('jobs-india', store);
    assert.deepEqual(decoded, payload);
    assert.equal(await readBlobShard('missing-shard', store), null);

    process.env.BLOB_READ_WRITE_TOKEN = 'vercel_blob_rw_test_token';
    assert.equal(blobEnabled(), true);
    assert.equal(getBlobApi(), realBlob);
  } finally {
    if (prev === undefined) delete process.env.BLOB_READ_WRITE_TOKEN;
    else process.env.BLOB_READ_WRITE_TOKEN = prev;
  }
});

test('dashboardDb: env-aware backend selection and in-memory persistence lifecycle', async () => {
  const prevDb = process.env.DATABASE_URL;
  const prevBlob = process.env.BLOB_READ_WRITE_TOKEN;
  try {
    delete process.env.DATABASE_URL;
    delete process.env.BLOB_READ_WRITE_TOKEN;
    assert.equal(getStorageBackend(), 'memory');

    clearMemoryDashboardStore();
    const userKey = 'dual-runtime-test-user';
    const rec = emptyPersistedRecord();
    rec.state.goal.salaryFloorLpa = 32;
    const savedBackend = await saveUserDashboardRecord(userKey, rec);
    assert.equal(savedBackend, 'memory');

    const loaded = await loadUserDashboardRecord(userKey);
    assert.equal(loaded.backend, 'memory');
    assert.equal(loaded.record.state.goal.salaryFloorLpa, 32);

    await eraseUserDashboardRecord(userKey, {
      id: 'erase-1',
      purpose: 'tracking',
      action: 'erased',
      policyVersion: '2026-12-v2',
      at: new Date().toISOString(),
      summary: 'User requested erasure in dual-runtime test',
    });
    const afterErase = await loadUserDashboardRecord(userKey);
    assert.equal(afterErase.record.state.applications.length, 0);

    process.env.BLOB_READ_WRITE_TOKEN = 'vercel_blob_rw_dummy';
    assert.equal(getStorageBackend(), 'vercel-blob-encrypted');

    process.env.DATABASE_URL = 'postgres://user:pass@localhost:5432/jaos';
    assert.equal(getStorageBackend(), 'postgres');
  } finally {
    clearMemoryDashboardStore();
    if (prevDb === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDb;
    if (prevBlob === undefined) delete process.env.BLOB_READ_WRITE_TOKEN;
    else process.env.BLOB_READ_WRITE_TOKEN = prevBlob;
  }
});

test('route preservation: all published reel URLs, SPA routes, and ?src=reel50 tracking remain intact', () => {
  const requiredRoutes = [
    'scam-shield',
    'offer-shield',
    'gov-jobs',
    'voice-practice',
    'remote-kit',
    'h1b-sprint',
    'employers',
    'privacy',
    'security',
    'accessibility',
    'refund-policy',
    'contact',
    'about',
    'terms',
    'feedback',
  ];

  const vercel = JSON.parse(readFileSync(path.resolve('vercel.json'), 'utf8'));
  const rewriteRule = vercel.rewrites.find((r: any) => String(r.source).includes('scam-shield'));
  assert.ok(rewriteRule, 'vercel.json public route rewrite rule must exist');

  const routeHtmlScript = readFileSync(path.resolve('scripts/generate-route-html.mjs'), 'utf8');
  const appTsx = readFileSync(path.resolve('src/App.tsx'), 'utf8');

  for (const route of requiredRoutes) {
    assert.ok(rewriteRule.source.includes(route), `vercel.json missing route /${route}`);
    assert.ok(routeHtmlScript.includes(route), `generate-route-html.mjs missing route /${route}`);
    assert.ok(appTsx.includes(`'${route}'`), `src/App.tsx missing route ${route}`);
  }

  assert.equal(isCampaignTag('reel50'), true);
  assert.equal(isCampaignTag('reel52'), true);
});
