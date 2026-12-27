// Unit tests for JobOS CEO Brief + COO Operations, Golden Rules, Gmail Parser, MCP Connector, and DPDP Consent.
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
  logTouch,
  normalizeDedupeKey,
  seedFromTracker,
  setApplicationStage,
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
  revokeMcpToken,
  verifyMcpToken,
} from '../server/mcpTracker';

test('Golden Rule 1: queued != applied without confirmation evidence, and excluded from response rate', () => {
  let s = EMPTY_CEO_STATE;
  // Attempting to add as applied without confirmationEvidence demotes to queued
  const r1 = addApplication(s, {
    company: 'Alpha Corp',
    role: 'Legal Ops Lead',
    location: 'Gurugram',
    track: 'grounded',
    stage: 'applied',
    sourceAccount: 'user',
    source: 'Portal',
    nextStep: 'Submit',
    nextOwner: 'user',
    notes: '',
  }, '2026-12-20T10:00:00Z');
  assert.equal(r1.application.stage, 'queued');
  assert.ok(r1.warnings.some((w) => w.includes('Golden Rule 1')));
  s = r1.state;

  // Add verified applied + screening + aggregateBatch
  s = addApplication(s, {
    company: 'Beta Cloud',
    role: 'Contracts Manager',
    location: 'Remote',
    track: 'grounded',
    stage: 'applied',
    sourceAccount: 'agent',
    source: 'Official careers',
    appliedOn: '2026-12-20',
    confirmationEvidence: 'Confirmation email 20 Dec',
    nextStep: 'Day 4 check',
    nextOwner: 'agent',
    score: 80,
    attainability: 75,
    notes: '',
  }, '2026-12-20T10:00:00Z').state;

  s = addApplication(s, {
    company: 'Gamma FinTech',
    role: 'Head of Legal Ops',
    location: 'Bengaluru',
    track: 'stretch',
    stage: 'interview',
    sourceAccount: 'sync_email',
    source: 'Referral',
    appliedOn: '2026-12-18',
    confirmationEvidence: 'Interview invite email 24 Dec',
    nextStep: 'Prep HM round',
    nextOwner: 'recruiter',
    score: 85,
    attainability: 50,
    notes: '',
  }, '2026-12-24T10:00:00Z').state;

  // Unverified aggregate batch of 15 roles — must be excluded from response rate
  s = addApplication(s, {
    company: 'Legacy Batch',
    role: 'Unverified Excel Import',
    location: 'India',
    track: 'grounded',
    stage: 'applied',
    sourceAccount: 'other_tool',
    source: 'Old sheet',
    nextStep: 'Verify row-level',
    nextOwner: 'user',
    notes: '',
    aggregateBatch: { count: 15, label: 'Unverified Nov batch' },
  }, '2026-12-24T10:00:00Z').state;

  const view = getDashboard(s, {}, '2026-12-28T10:00:00Z');
  assert.equal(view.kpis.trackedVerified, 2); // Beta + Gamma only!
  assert.equal(view.kpis.queuedCount, 1); // Alpha
  assert.equal(view.kpis.inInterview, 1); // Gamma
  assert.equal(view.kpis.responseDenominator, 2); // Strictly excludes queued + 15-row aggregate
  assert.equal(view.kpis.respondedCount, 1);
  assert.equal(view.kpis.responseRatePct, 50);
  assert.equal(view.aggregateBatches.length, 1);
  assert.equal(view.aggregateBatches[0].count, 15);
  assert.ok(view.coachRisks.some((r) => r.id === 'unverified_aggregates'));
});

test('Golden Rule 2 & 4 & 5: strict dedupe, salary floor flag, and PII/secret sanitizer', () => {
  assert.equal(normalizeDedupeKey('Acme India Pvt. Ltd.', 'Senior Counsel'), normalizeDedupeKey('Acme', 'Senior Counsel'));

  // PII sanitizer blocks PAN, Aadhaar, passwords, IFSC
  assert.ok(detectSensitiveData('My PAN is ABCDE1234F').includes('PAN number'));
  assert.ok(detectSensitiveData('Aadhaar 2345 6789 0123').includes('Aadhaar number'));
  assert.ok(detectSensitiveData('password: mySecret123').includes('Password credential'));
  assert.ok(detectSensitiveData('IFSC HDFC0001234').includes('IFSC / bank detail'));

  const sWithFloor = { ...EMPTY_CEO_STATE, goal: { ...EMPTY_CEO_STATE.goal, salaryFloorLpa: 20 } };
  assert.throws(() => addApplication(sWithFloor, {
    company: 'BadForm Corp',
    role: 'Counsel',
    location: 'Delhi',
    track: 'grounded',
    stage: 'queued',
    sourceAccount: 'user',
    source: 'Portal',
    nextStep: 'None',
    nextOwner: 'user',
    notes: 'Entered PAN ABCDE1234F on portal',
  }), /Golden Rule 5/);

  const first = addApplication(sWithFloor, {
    company: 'LowPay Pvt Ltd',
    role: 'Contracts Analyst',
    location: 'Noida',
    track: 'grounded',
    stage: 'applied',
    sourceAccount: 'user',
    source: 'Portal',
    confirmationEvidence: 'Email 20 Dec',
    salaryLpa: 14,
    nextStep: 'Review',
    nextOwner: 'user',
    notes: 'Clean note',
  });
  assert.equal(first.application.belowSalaryFloor, true);
  assert.ok(first.warnings.some((w) => w.includes('Golden Rule 4')));

  // Duplicate skipped even with Pvt Ltd suffix removed
  const dup = addApplication(first.state, {
    company: 'LowPay',
    role: 'Contracts Analyst',
    location: 'Noida',
    track: 'grounded',
    stage: 'applied',
    sourceAccount: 'agent',
    source: 'Portal',
    confirmationEvidence: 'Email 21 Dec',
    nextStep: 'Review',
    nextOwner: 'agent',
    notes: '',
  });
  assert.equal(dup.duplicate, true);
  assert.equal(dup.state.applications.length, 1);
});

test('2x2 Fit vs Attainability quadrants, Funnel conversion, and Day 4 / Day 10 Action Needed cadence', () => {
  assert.equal(getQuadrant(80, 70), 'pursue_now');
  assert.equal(getQuadrant(50, 70), 'quick_wins');
  assert.equal(getQuadrant(80, 40), 'stretch_bets');
  assert.equal(getQuadrant(40, 40), 'watch');

  let s = EMPTY_CEO_STATE;
  const r = addApplication(s, {
    company: 'Cadence Tech',
    role: 'CLM Manager',
    location: 'Remote',
    track: 'grounded',
    stage: 'applied',
    sourceAccount: 'agent',
    source: 'Greenhouse',
    appliedOn: '2026-12-20',
    confirmationEvidence: 'Confirmation email 20 Dec',
    nextStep: 'Check reply',
    nextOwner: 'agent',
    score: 82,
    attainability: 76,
    notes: '',
  }, '2026-12-20T09:00:00Z');
  s = r.state;
  const appId = r.application.id;

  // On Dec 25 (Day 5), Day 4 follow-up is overdue in ownerTodo
  const v1 = getDashboard(s, {}, '2026-12-25T10:00:00Z');
  assert.equal(v1.actions.ownerTodo.length, 1);
  assert.equal(v1.actions.ownerTodo[0].overdue, true);
  assert.ok(v1.actions.ownerTodo[0].reason.includes('Day 4'));

  // Log follow-up #1 on Dec 25 -> moves to waitingRecruiter (next chase Dec 31)
  s = logFollowUpSent(s, appId, '2026-12-25T12:00:00Z');
  const v2 = getDashboard(s, {}, '2026-12-26T10:00:00Z');
  assert.equal(v2.actions.ownerTodo.length, 0);
  assert.equal(v2.actions.waitingRecruiter.length, 1);

  // Log follow-up #2 on Dec 31 -> cadence stops after 2 follow-ups!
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
  assert.equal(res.state.applications[0].company, 'Stripe');

  const csv = exportDashboardCsv(res.state);
  assert.ok(csv.includes('Stripe'));
});

test('Gmail parser handles confirmations, interviews, rejections, and multi-row nightly digests', () => {
  const conf = parseJobEmail({
    id: 'm1',
    subject: 'Thank you for applying to Senior Legal Ops Manager at Datadog',
    from: 'Datadog Recruiting <no-reply@greenhouse.io>',
    date: '2026-12-26T12:00:00Z',
    snippet: 'We received your application and will review shortly.',
  });
  assert.equal(conf.length, 1);
  assert.equal(conf[0].company, 'Datadog');
  assert.equal(conf[0].stage, 'applied');

  const interview = parseJobEmail({
    id: 'm2',
    subject: 'Interview invitation for Commercial Counsel at Razorpay',
    from: 'Talent Team <hr@razorpay.com>',
    date: '2026-12-27T09:00:00Z',
    snippet: 'Please schedule your hiring manager interview this week.',
  });
  assert.equal(interview.length, 1);
  assert.equal(interview[0].stage, 'interview');

  const rej = parseJobEmail({
    id: 'm3',
    subject: 'Update on your application for CLM Lead at Notion',
    from: 'Notion Recruiting <jobs@notion.so>',
    date: '2026-12-27T15:00:00Z',
    snippet: 'Unfortunately we are not moving forward with your application.',
  });
  assert.equal(rej.length, 1);
  assert.equal(rej[0].stage, 'rejected');

  const digest = parseJobEmail({
    id: 'm4',
    subject: 'Daily Job Application Summary — 27 Dec 2026 (Eevee update)',
    from: 'sharmatakash2@gmail.com',
    date: '2026-12-27T18:20:00Z',
    snippet: '',
    body: '| Company | Role | Status |\n| --- | --- | --- |\n| Atlassian | Legal Ops Lead | Confirmed |\n| Snowflake | Deal Desk Manager | Confirmed |',
  });
  assert.equal(digest.length, 2);
  assert.equal(digest[0].company, 'Atlassian');
  assert.equal(digest[1].company, 'Snowflake');
  assert.equal(digest[0].sourceAccount, 'other_tool');
});

test('MCP connector token lifecycle (generate, verify, revoke) and tool execution', () => {
  const { token } = generateMcpToken('akash');
  const v = verifyMcpToken(`Bearer ${token}`);
  assert.equal(v.valid, true);
  assert.equal(v.subject, 'akash');

  const upsert: any = executeMcpTool('akash', 'upsert_application', {
    company: 'Cloudflare',
    role: 'Commercial Contracts Lead',
    stage: 'applied',
    confirmationEvidence: 'Greenhouse confirmation 27 Dec',
    score: 84,
    attainability: 70,
  });
  assert.equal(upsert.duplicate, false);

  const keys: any = executeMcpTool('akash', 'list_dedupe_keys', {});
  assert.equal(keys.count, 1);
  assert.equal(keys.keys[0].key, 'cloudflare::commercial contracts lead');

  revokeMcpToken(token);
  assert.equal(verifyMcpToken(`Bearer ${token}`).valid, false);
});

test('DPDP Act 2023 & Rules 2025: opt-in defaults false, granular consent, withdrawal, and erasure audit log', () => {
  assert.equal(INITIAL_DPDP_CONSENT.purposes.tracking.given, false);
  assert.equal(INITIAL_DPDP_CONSENT.purposes.gmailSync.given, false);
  assert.equal(INITIAL_DPDP_CONSENT.purposes.mcpSync.given, false);

  let c = setPurposeConsent(INITIAL_DPDP_CONSENT, 'tracking', true, '2026-12-28T01:00:00Z');
  c = setPurposeConsent(c, 'gmailSync', true, '2026-12-28T01:01:00Z');
  assert.equal(c.purposes.tracking.given, true);
  assert.equal(c.purposes.gmailSync.given, true);
  assert.equal(c.purposes.mcpSync.given, false);
  assert.equal(c.auditLog.length, 2);

  // Granular withdrawal of Gmail sync keeps tracking active
  c = withdrawPurpose(c, 'gmailSync', '2026-12-28T01:05:00Z');
  assert.equal(c.purposes.gmailSync.given, false);
  assert.equal(c.purposes.tracking.given, true);

  // Withdraw All
  c = withdrawAllConsents(c, '2026-12-28T01:10:00Z');
  assert.equal(c.purposes.tracking.given, false);
  assert.equal(c.purposes.gmailSync.given, false);
  assert.equal(c.purposes.mcpSync.given, false);

  // Erasure records audit event
  c = recordErasure(c, '2026-12-28T01:15:00Z');
  assert.equal(c.auditLog[0].action, 'erased');

  // Profile gate check
  assert.equal(isProfileReadyForDashboard({ name: '', email: '', targetRoles: '' }), false);
  assert.equal(isProfileReadyForDashboard({ name: 'Akash Sharma', targetRoles: 'Legal Ops Lead' }), true);
});
