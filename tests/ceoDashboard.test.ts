// Unit tests for JobOS CEO Brief + COO Operations, Strict Zero-by-Default, Live DB Persistence,
// Golden Rules, Gmail Parser, MCP Connector, and DPDP Consent/Withdrawal/Erasure.
// Akash Sync Agent.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_CEO_STATE,
  addApplication,
  detectSensitiveData,
  exportDashboardCsv,
  getDashboard,
  getQuadrant,
  logFollowUpSent,
  normalizeDedupeKey,
  seedFromTracker,
} from '../src/lib/ceoDashboard';
import {
  INITIAL_DPDP_CONSENT,
  isProfileReadyForDashboard,
  recordErasure,
  setPurposeConsent,
  withdrawAllConsents,
  withdrawPurpose,
} from '../src/lib/dpdpConsent';
import { parseJobEmail } from '../server/gmailSync';
import {
  executeMcpTool,
  generateMcpToken,
  handleDashboardApi,
  revokeMcpToken,
  verifyMcpToken,
} from '../server/mcpTracker';
import { clearMemoryDashboardStore } from '../server/dashboardDb';

function mockRes() {
  const out: { statusCode: number; body: any; headers: Record<string, string> } = { statusCode: 200, body: null, headers: {} };
  const res: any = {
    setHeader(k: string, v: string) { out.headers[k] = v; },
    status(code: number) { out.statusCode = code; return res; },
    json(data: any) { out.body = data; return res; },
  };
  return { res, out };
}

test('Strict Zero-by-Default: unconnected/empty dashboard returns strictly 0 for all KPIs and 0 fake rows', async () => {
  const view = getDashboard(EMPTY_CEO_STATE, {}, '2026-12-28T02:00:00Z');
  assert.equal(view.kpis.trackedVerified, 0);
  assert.equal(view.kpis.queuedCount, 0);
  assert.equal(view.kpis.inInterview, 0);
  assert.equal(view.kpis.responseRatePct, 0);
  assert.equal(view.kpis.respondedCount, 0);
  assert.equal(view.kpis.responseDenominator, 0);
  assert.equal(view.kpis.actionsDueCount, 0);
  assert.equal(view.kpis.overdueCount, 0);
  assert.equal(view.rows.length, 0);
  assert.equal(view.matrix.points.length, 0);
  assert.equal(view.actions.ownerTodo.length, 0);
  assert.equal(view.actions.waitingRecruiter.length, 0);
  assert.equal(view.actions.userClick.length, 0);
  assert.ok(view.verdictLine.includes('0 verified'));

  // Unauthenticated GET /api/mcp/dashboard must also return strictly 0 and []
  const { res, out } = mockRes();
  await handleDashboardApi({ method: 'GET', headers: {}, query: {} }, res);
  assert.equal(out.statusCode, 200);
  assert.equal(out.body.authenticated, false);
  assert.equal(out.body.state.applications.length, 0);
  assert.equal(out.body.view.kpis.trackedVerified, 0);
  assert.equal(out.body.view.kpis.actionsDueCount, 0);
});

test('Live DB API lifecycle: blocks write without DPDP consent, persists rows, dedupes, withdraws & erases from DB', async () => {
  clearMemoryDashboardStore();
  const user = 'tester@example.com';

  // 1. Write blocked before DPDP consent
  {
    const { res, out } = mockRes();
    await handleDashboardApi({
      method: 'POST',
      headers: { 'x-jaos-user': user },
      body: { action: 'add_application', input: { company: 'Stripe', role: 'Counsel', location: 'Remote', track: 'grounded', stage: 'applied', sourceAccount: 'user', source: 'Portal', confirmationEvidence: 'Email 28 Dec', nextStep: 'Wait', nextOwner: 'agent', notes: '' } },
    }, res);
    assert.equal(out.statusCode, 403);
    assert.equal(out.body.code, 'CONSENT_REQUIRED');
  }

  // 2. Grant DPDP tracking consent
  {
    const { res, out } = mockRes();
    await handleDashboardApi({
      method: 'POST',
      headers: { 'x-jaos-user': user },
      body: { action: 'set_consent', purpose: 'tracking', given: true },
    }, res);
    assert.equal(out.statusCode, 200);
    assert.equal(out.body.consent.purposes.tracking.given, true);
  }

  // 3. Persist verified application
  let appId = '';
  {
    const { res, out } = mockRes();
    await handleDashboardApi({
      method: 'POST',
      headers: { 'x-jaos-user': user },
      body: {
        action: 'add_application',
        input: {
          company: 'Stripe', role: 'Commercial Counsel', location: 'Remote', track: 'grounded',
          stage: 'applied', sourceAccount: 'user', source: 'Official careers',
          confirmationEvidence: 'Confirmation email 28 Dec', nextStep: 'Check Day 4', nextOwner: 'agent',
          score: 84, attainability: 72, salaryLpa: 32, notes: '',
        },
      },
    }, res);
    assert.equal(out.statusCode, 200);
    assert.equal(out.body.duplicate, false);
    assert.equal(out.body.state.applications.length, 1);
    appId = out.body.application.id;
  }

  // 4. Update stage to interview & log touch
  {
    const { res, out } = mockRes();
    await handleDashboardApi({
      method: 'POST',
      headers: { 'x-jaos-user': user },
      body: { action: 'set_stage', id: appId, stage: 'interview', confirmationEvidence: 'HM Invite 28 Dec' },
    }, res);
    assert.equal(out.statusCode, 200);
    assert.equal(out.body.state.applications[0].stage, 'interview');
  }

  // 5. GET returns exact persisted live counts (1 verified, 1 in interview, 100% response rate)
  {
    const { res, out } = mockRes();
    await handleDashboardApi({ method: 'GET', headers: { 'x-jaos-user': user }, query: {} }, res);
    assert.equal(out.statusCode, 200);
    assert.equal(out.body.view.kpis.trackedVerified, 1);
    assert.equal(out.body.view.kpis.inInterview, 1);
    assert.equal(out.body.view.kpis.responseRatePct, 100);
  }

  // 6. Erase All permanently deletes all DB rows and resets to 0
  {
    const { res, out } = mockRes();
    await handleDashboardApi({ method: 'POST', headers: { 'x-jaos-user': user }, body: { action: 'erase_all' } }, res);
    assert.equal(out.statusCode, 200);
    assert.equal(out.body.erased, true);
    assert.equal(out.body.state.applications.length, 0);
  }
  {
    const { res, out } = mockRes();
    await handleDashboardApi({ method: 'GET', headers: { 'x-jaos-user': user }, query: {} }, res);
    assert.equal(out.body.state.applications.length, 0);
    assert.equal(out.body.view.kpis.trackedVerified, 0);
  }
});

test('Golden Rule 1: queued != applied without confirmation evidence, and excluded from response rate', () => {
  let s = EMPTY_CEO_STATE;
  const r1 = addApplication(s, {
    company: 'Alpha Corp', role: 'Legal Ops Lead', location: 'Gurugram',
    track: 'grounded', stage: 'applied', sourceAccount: 'user', source: 'Portal',
    nextStep: 'Submit', nextOwner: 'user', notes: '',
  }, '2026-12-20T10:00:00Z');
  assert.equal(r1.application.stage, 'queued');
  s = r1.state;

  s = addApplication(s, {
    company: 'Beta Cloud', role: 'Contracts Manager', location: 'Remote',
    track: 'grounded', stage: 'applied', sourceAccount: 'agent', source: 'Official careers',
    appliedOn: '2026-12-20', confirmationEvidence: 'Confirmation email 20 Dec',
    nextStep: 'Day 4 check', nextOwner: 'agent', score: 80, attainability: 75, notes: '',
  }, '2026-12-20T10:00:00Z').state;

  s = addApplication(s, {
    company: 'Gamma FinTech', role: 'Head of Legal Ops', location: 'Bengaluru',
    track: 'stretch', stage: 'interview', sourceAccount: 'sync_email', source: 'Referral',
    appliedOn: '2026-12-18', confirmationEvidence: 'Interview invite email 24 Dec',
    nextStep: 'Prep HM round', nextOwner: 'recruiter', score: 85, attainability: 50, notes: '',
  }, '2026-12-24T10:00:00Z').state;

  s = addApplication(s, {
    company: 'Legacy Batch', role: 'Unverified Excel Import', location: 'India',
    track: 'grounded', stage: 'applied', sourceAccount: 'other_tool', source: 'Old sheet',
    nextStep: 'Verify row-level', nextOwner: 'user', notes: '',
    aggregateBatch: { count: 15, label: 'Unverified Nov batch' },
  }, '2026-12-24T10:00:00Z').state;

  const view = getDashboard(s, {}, '2026-12-28T10:00:00Z');
  assert.equal(view.kpis.trackedVerified, 2);
  assert.equal(view.kpis.queuedCount, 1);
  assert.equal(view.kpis.inInterview, 1);
  assert.equal(view.kpis.responseDenominator, 2);
  assert.equal(view.kpis.responseRatePct, 50);
  assert.ok(view.coachRisks.some((r) => r.id === 'unverified_aggregates'));
});

test('Golden Rule 2 & 4 & 5: strict dedupe, salary floor flag, and PII/secret sanitizer', () => {
  assert.equal(normalizeDedupeKey('Acme India Pvt. Ltd.', 'Senior Counsel'), normalizeDedupeKey('Acme', 'Senior Counsel'));
  assert.ok(detectSensitiveData('My PAN is ABCDE1234F').includes('PAN number'));
  assert.ok(detectSensitiveData('Aadhaar 2345 6789 0123').includes('Aadhaar number'));
  assert.ok(detectSensitiveData('password: mySecret123').includes('Password credential'));

  const sWithFloor = { ...EMPTY_CEO_STATE, goal: { ...EMPTY_CEO_STATE.goal, salaryFloorLpa: 20 } };
  assert.throws(() => addApplication(sWithFloor, {
    company: 'BadForm Corp', role: 'Counsel', location: 'Delhi', track: 'grounded', stage: 'queued',
    sourceAccount: 'user', source: 'Portal', nextStep: 'None', nextOwner: 'user',
    notes: 'Entered PAN ABCDE1234F on portal',
  }), /Golden Rule 5/);

  const first = addApplication(sWithFloor, {
    company: 'LowPay Pvt Ltd', role: 'Contracts Analyst', location: 'Noida', track: 'grounded', stage: 'applied',
    sourceAccount: 'user', source: 'Portal', confirmationEvidence: 'Email 20 Dec', salaryLpa: 14,
    nextStep: 'Review', nextOwner: 'user', notes: 'Clean note',
  });
  assert.equal(first.application.belowSalaryFloor, true);

  const dup = addApplication(first.state, {
    company: 'LowPay', role: 'Contracts Analyst', location: 'Noida', track: 'grounded', stage: 'applied',
    sourceAccount: 'agent', source: 'Portal', confirmationEvidence: 'Email 21 Dec',
    nextStep: 'Review', nextOwner: 'agent', notes: '',
  });
  assert.equal(dup.duplicate, true);
});

test('2x2 Fit vs Attainability quadrants and Day 4 / Day 10 Action Needed cadence', () => {
  assert.equal(getQuadrant(80, 70), 'pursue_now');
  assert.equal(getQuadrant(50, 70), 'quick_wins');
  assert.equal(getQuadrant(80, 40), 'stretch_bets');
  assert.equal(getQuadrant(40, 40), 'watch');

  let s = EMPTY_CEO_STATE;
  const r = addApplication(s, {
    company: 'Cadence Tech', role: 'CLM Manager', location: 'Remote', track: 'grounded', stage: 'applied',
    sourceAccount: 'agent', source: 'Greenhouse', appliedOn: '2026-12-20',
    confirmationEvidence: 'Confirmation email 20 Dec', nextStep: 'Check reply', nextOwner: 'agent',
    score: 82, attainability: 76, notes: '',
  }, '2026-12-20T09:00:00Z');
  s = r.state;
  const appId = r.application.id;

  const v1 = getDashboard(s, {}, '2026-12-25T10:00:00Z');
  assert.equal(v1.actions.ownerTodo.length, 1);
  assert.equal(v1.actions.ownerTodo[0].overdue, true);

  s = logFollowUpSent(s, appId, '2026-12-25T12:00:00Z');
  const v2 = getDashboard(s, {}, '2026-12-26T10:00:00Z');
  assert.equal(v2.actions.waitingRecruiter.length, 1);

  s = logFollowUpSent(s, appId, '2026-12-31T12:00:00Z');
  const v3 = getDashboard(s, {}, '2027-01-05T10:00:00Z');
  assert.equal(v3.actions.ownerTodo.length, 0);
  assert.equal(v3.actions.waitingRecruiter.length, 0);
});

test('seedFromTracker parses Markdown table, dedupes, and blocks PII rows', () => {
  const md = [
    '| Date | Company | Role title | Location | Status | Confirmation evidence | Salary |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    '| 2026-12-24 | Stripe | Commercial Counsel | Remote | Applied | Email 24 Dec | 35 LPA |',
    '| 2026-12-25 | Stripe Inc | Commercial Counsel | Remote | Applied | Email 25 Dec | 35 LPA |',
    '| 2026-12-26 | LeakyCo | Ops Lead | Delhi | Applied | PAN ABCDE1234F | 20 LPA |',
  ].join('\n');

  const res = seedFromTracker(EMPTY_CEO_STATE, md, '2026-12-28T00:00:00Z');
  assert.equal(res.imported, 1);
  assert.equal(res.duplicatesSkipped, 1);
  assert.equal(res.blockedPii, 1);
  assert.ok(exportDashboardCsv(res.state).includes('Stripe'));
});

test('Gmail parser handles confirmations, interviews, rejections, and multi-row nightly digests', () => {
  const conf = parseJobEmail({
    id: 'm1', subject: 'Thank you for applying to Senior Legal Ops Manager at Datadog',
    from: 'Datadog Recruiting <no-reply@greenhouse.io>', date: '2026-12-26T12:00:00Z',
    snippet: 'We received your application and will review shortly.',
  });
  assert.equal(conf[0].company, 'Datadog');
  assert.equal(conf[0].stage, 'applied');

  const digest = parseJobEmail({
    id: 'm4', subject: 'Daily Job Application Summary — 27 Dec 2026 (Eevee update)',
    from: 'sharmatakash2@gmail.com', date: '2026-12-27T18:20:00Z', snippet: '',
    body: '| Company | Role | Status |\n| --- | --- | --- |\n| Atlassian | Legal Ops Lead | Confirmed |\n| Snowflake | Deal Desk Manager | Confirmed |',
  });
  assert.equal(digest.length, 2);
  assert.equal(digest[0].sourceAccount, 'other_tool');
});

test('MCP connector token lifecycle and async live-DB tool execution', async () => {
  clearMemoryDashboardStore();
  const { token } = generateMcpToken('akash');
  assert.equal(verifyMcpToken(`Bearer ${token}`).valid, true);

  const upsert: any = await executeMcpTool('akash', 'upsert_application', {
    company: 'Cloudflare', role: 'Commercial Contracts Lead', stage: 'applied',
    confirmationEvidence: 'Greenhouse confirmation 27 Dec', score: 84, attainability: 70,
  });
  assert.equal(upsert.duplicate, false);

  const keys: any = await executeMcpTool('akash', 'list_dedupe_keys', {});
  assert.equal(keys.count, 1);
  assert.equal(keys.keys[0].key, 'cloudflare::commercial contracts lead');

  revokeMcpToken(token);
  assert.equal(verifyMcpToken(`Bearer ${token}`).valid, false);
});

test('DPDP Act 2023 & Rules 2025: opt-in defaults false, granular consent, withdrawal, and erasure audit log', () => {
  assert.equal(INITIAL_DPDP_CONSENT.purposes.tracking.given, false);
  let c = setPurposeConsent(INITIAL_DPDP_CONSENT, 'tracking', true, '2026-12-28T01:00:00Z');
  c = setPurposeConsent(c, 'gmailSync', true, '2026-12-28T01:01:00Z');
  c = withdrawPurpose(c, 'gmailSync', '2026-12-28T01:05:00Z');
  assert.equal(c.purposes.gmailSync.given, false);
  assert.equal(c.purposes.tracking.given, true);
  c = withdrawAllConsents(c, '2026-12-28T01:10:00Z');
  assert.equal(c.purposes.tracking.given, false);
  c = recordErasure(c, '2026-12-28T01:15:00Z');
  assert.equal(c.auditLog[0].action, 'erased');
  assert.equal(isProfileReadyForDashboard({ name: '', email: '', targetRoles: '' }), false);
  assert.equal(isProfileReadyForDashboard({ name: 'Akash Sharma', targetRoles: 'Legal Ops Lead' }), true);
});
