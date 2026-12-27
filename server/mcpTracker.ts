// Live Database-Backed MCP Connector (/api/mcp/job-tracker) & Dashboard API (/api/mcp/dashboard).
// Zero fake/sample data: returns strictly 0 counts and [] when unconnected or unconsented.
// Persists to Postgres (DATABASE_URL) or AES-256-GCM encrypted Vercel Blob (BLOB_READ_WRITE_TOKEN).
// Akash Sync Agent.

import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  EMPTY_CEO_STATE,
  addApplication,
  deleteApplication,
  getDashboard,
  logFollowUpSent,
  logTouch,
  normalizeDedupeKey,
  seedFromTracker,
  setApplicationStage,
  syncFromJobOsJobs,
  updateApplication,
} from '../src/lib/ceoDashboard.js';
import {
  recordErasure,
  setPurposeConsent,
  withdrawAllConsents,
  type DpdpPurpose,
} from '../src/lib/dpdpConsent.js';
import {
  emptyPersistedRecord,
  eraseUserDashboardRecord,
  getStorageBackend,
  hashUserKey,
  loadUserDashboardRecord,
  saveUserDashboardRecord,
} from './dashboardDb.js';

const globalRevoked = new Set<string>();

function getTokenSecret(): string {
  return process.env.MCP_SYNC_SECRET || process.env.GMAIL_SYNC_SECRET || process.env.ADMIN_TOKEN || 'jaos-mcp-dev-secret-key-32bytes';
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function generateMcpToken(subject = 'workspace'): { token: string; tokenId: string; createdAt: string } {
  const tokenId = randomBytes(12).toString('base64url');
  const payload = `jaos1.${subject}.${tokenId}`;
  const sig = createHmac('sha256', getTokenSecret()).update(payload).digest('base64url');
  return {
    token: `${payload}.${sig}`,
    tokenId,
    createdAt: new Date().toISOString(),
  };
}

export function verifyMcpToken(authHeader?: string): { valid: boolean; subject?: string; tokenId?: string; token?: string } {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return { valid: false };
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 4 || parts[0] !== 'jaos1') return { valid: false };
  const [ver, subject, tokenId, sig] = parts;
  if (globalRevoked.has(tokenId)) return { valid: false };
  const expected = createHmac('sha256', getTokenSecret()).update(`${ver}.${subject}.${tokenId}`).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { valid: false };
  return { valid: true, subject, tokenId, token };
}

export function revokeMcpToken(tokenOrId: string): void {
  const parts = tokenOrId.replace(/^Bearer\s+/i, '').trim().split('.');
  const id = parts.length === 4 ? parts[2] : tokenOrId.trim();
  if (id) globalRevoked.add(id);
}

export const MCP_TOOLS = [
  {
    name: 'get_dashboard',
    description: 'Return the live CEO Brief + COO Operations dashboard analytics from the database (0 when empty).',
    inputSchema: { type: 'object', properties: { track: { type: 'string' }, stage: { type: 'string' } } },
  },
  {
    name: 'list_dedupe_keys',
    description: 'Return normalized company::role dedupe keys from the live database so agents (Grok, Eevee) never apply twice.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'upsert_application',
    description: 'Persist a job application to the live database with strict company+role deduplication, Golden Rule 1 (queued != applied without confirmationEvidence), and Golden Rule 5 (blocks PAN/Aadhaar/passwords).',
    inputSchema: {
      type: 'object',
      required: ['company', 'role'],
      properties: {
        company: { type: 'string' },
        role: { type: 'string' },
        location: { type: 'string' },
        track: { type: 'string', enum: ['grounded', 'stretch', 'startup', 'wildcard'] },
        stage: { type: 'string', enum: ['queued', 'applied', 'screening', 'interview', 'offer', 'rejected', 'closed'] },
        sourceAccount: { type: 'string', enum: ['user', 'agent', 'other_tool', 'official_email', 'sync_email'] },
        source: { type: 'string' },
        appliedOn: { type: 'string' },
        confirmationEvidence: { type: 'string' },
        salaryLpa: { type: 'number' },
        score: { type: 'number' },
        attainability: { type: 'number' },
        link: { type: 'string' },
        notes: { type: 'string' },
      },
    },
  },
  {
    name: 'log_touch',
    description: 'Log a weekly referral, recruiter outreach, or profile upgrade touch to the live database.',
    inputSchema: {
      type: 'object',
      required: ['kind', 'notes'],
      properties: {
        kind: { type: 'string', enum: ['referral', 'recruiter', 'profile_upgrade'] },
        company: { type: 'string' },
        contact: { type: 'string' },
        date: { type: 'string' },
        notes: { type: 'string' },
      },
    },
  },
  {
    name: 'seed_from_tracker',
    description: 'One-time import from CSV, JSON, or Markdown table into the live database (deduped by company+role, blocks sensitive PII).',
    inputSchema: {
      type: 'object',
      required: ['rawText'],
      properties: { rawText: { type: 'string' } },
    },
  },
];

export async function executeMcpTool(subject: string, name: string, args: Record<string, any> = {}): Promise<unknown> {
  const userKey = hashUserKey(subject);
  const { record, backend } = await loadUserDashboardRecord(userKey);
  const nowIso = new Date().toISOString();

  if (name === 'get_dashboard') {
    const view = getDashboard(record.state, {
      track: args.track || '',
      stage: args.stage || '',
      sourceAccount: args.sourceAccount || '',
      nextOwner: args.nextOwner || '',
    }, nowIso);
    return { ...view, storageBackend: backend };
  }

  if (name === 'list_dedupe_keys') {
    const keys = record.state.applications
      .filter((a) => !a.aggregateBatch)
      .map((a) => ({
        key: normalizeDedupeKey(a.company, a.role),
        company: a.company,
        role: a.role,
        stage: a.stage,
        appliedOn: a.appliedOn || null,
      }));
    return { count: keys.length, keys, storageBackend: backend };
  }

  if (name === 'upsert_application') {
    const res = addApplication(record.state, {
      company: String(args.company || ''),
      role: String(args.role || ''),
      location: String(args.location || 'Remote / India'),
      track: args.track || 'grounded',
      stage: args.stage || 'queued',
      sourceAccount: args.sourceAccount || 'agent',
      source: String(args.source || 'MCP Agent Connector'),
      appliedOn: args.appliedOn,
      nextStep: String(args.nextStep || 'Check for reply on Day 4'),
      nextOwner: args.nextOwner || 'agent',
      score: typeof args.score === 'number' ? args.score : undefined,
      attainability: typeof args.attainability === 'number' ? args.attainability : undefined,
      salaryLpa: typeof args.salaryLpa === 'number' ? args.salaryLpa : undefined,
      resumeVersion: args.resumeVersion,
      link: args.link,
      confirmationEvidence: args.confirmationEvidence,
      notes: String(args.notes || ''),
    }, nowIso);
    record.state = { ...res.state, lastSyncedAt: nowIso, syncSource: 'MCP Connector' };
    await saveUserDashboardRecord(userKey, record);
    return {
      duplicate: res.duplicate,
      application: res.application,
      warnings: res.warnings,
      storageBackend: backend,
    };
  }

  if (name === 'log_touch') {
    record.state = logTouch(record.state, {
      kind: args.kind || 'recruiter',
      company: args.company,
      contact: args.contact,
      date: args.date || nowIso.slice(0, 10),
      notes: String(args.notes || ''),
    });
    await saveUserDashboardRecord(userKey, record);
    return { logged: true, totalTouches: record.state.touches.length, storageBackend: backend };
  }

  if (name === 'seed_from_tracker') {
    const res = seedFromTracker(record.state, String(args.rawText || ''), nowIso);
    record.state = res.state;
    await saveUserDashboardRecord(userKey, record);
    return {
      imported: res.imported,
      duplicatesSkipped: res.duplicatesSkipped,
      blockedPii: res.blockedPii,
      warnings: res.warnings,
      storageBackend: backend,
    };
  }

  throw new Error(`Unknown MCP tool: ${name}`);
}

export async function handleMcpJobTracker(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  const body = req.body || {};

  // Token management actions (gated by DPDP MCP consent)
  if (req.method === 'POST' && body.action === 'generate_token') {
    if (body.consentGranted !== true && req.headers?.['x-dpdp-mcp-consent'] !== 'granted') {
      return res.status(403).json({ error: 'DPDP External Agent / MCP Connector consent is required.', code: 'CONSENT_REQUIRED' });
    }
    const subject = String(body.subject || 'workspace').replace(/[^a-zA-Z0-9_@.-]/g, '').slice(0, 80) || 'workspace';
    if (body.previousToken) revokeMcpToken(String(body.previousToken));
    const gen = generateMcpToken(subject);
    const userKey = hashUserKey(subject);
    const { record } = await loadUserDashboardRecord(userKey);
    record.mcpTokenHash = hashToken(gen.token);
    await saveUserDashboardRecord(userKey, record);
    return res.status(200).json({ ...gen, storageBackend: getStorageBackend() });
  }

  if (req.method === 'POST' && body.action === 'revoke_token') {
    if (body.token) revokeMcpToken(String(body.token));
    if (body.subject) {
      const userKey = hashUserKey(String(body.subject));
      const { record } = await loadUserDashboardRecord(userKey);
      record.mcpTokenHash = null;
      await saveUserDashboardRecord(userKey, record);
    }
    return res.status(200).json({ revoked: true, at: new Date().toISOString() });
  }

  // GET returns public MCP discovery metadata + live DB backend health
  if (req.method === 'GET') {
    return res.status(200).json({
      protocol: 'mcp-jsonrpc-2.0',
      name: 'jobos-ceo-tracker',
      version: '2.0.0',
      storageBackend: getStorageBackend(),
      auth: 'Authorization: Bearer <personal-sync-token>',
      tools: MCP_TOOLS,
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'GET or POST only' });
  }

  const auth = verifyMcpToken(req.headers?.authorization);
  if (!auth.valid || !auth.subject) {
    return res.status(401).json({
      jsonrpc: body.jsonrpc || '2.0',
      id: body.id ?? null,
      error: { code: -32001, message: 'Unauthorized: valid personal Bearer sync token required.' },
    });
  }

  // JSON-RPC 2.0 MCP protocol
  if (body.jsonrpc === '2.0' && body.method) {
    const id = body.id ?? null;
    try {
      if (body.method === 'initialize') {
        return res.status(200).json({
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: '2024-11-05',
            serverInfo: { name: 'jobos-ceo-tracker', version: '2.0.0' },
            capabilities: { tools: {} },
          },
        });
      }
      if (body.method === 'tools/list') {
        return res.status(200).json({ jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } });
      }
      if (body.method === 'tools/call') {
        const toolName = String(body.params?.name || '');
        const toolArgs = (body.params?.arguments || {}) as Record<string, any>;
        const data = await executeMcpTool(auth.subject, toolName, toolArgs);
        return res.status(200).json({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(data) }],
            structuredContent: data,
          },
        });
      }
      return res.status(404).json({
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${body.method}` },
      });
    } catch (e: any) {
      return res.status(400).json({
        jsonrpc: '2.0',
        id,
        error: { code: -32602, message: e?.message || 'Tool execution failed' },
      });
    }
  }

  // Simple REST fallback: { tool, arguments }
  if (body.tool) {
    try {
      const data = await executeMcpTool(auth.subject, String(body.tool), body.arguments || {});
      return res.status(200).json({ ok: true, result: data });
    } catch (e: any) {
      return res.status(400).json({ ok: false, error: e?.message || 'Tool execution failed' });
    }
  }

  return res.status(400).json({ error: 'Provide JSON-RPC 2.0 payload or { tool, arguments }.' });
}

// ── Live Web Dashboard API (/api/mcp/dashboard) ──────────────────────────────

function extractUserIdentity(req: any): string {
  const fromHeader = String(req.headers?.['x-jaos-user'] || '').trim();
  const fromQuery = String(req.query?.user || '').trim();
  const fromBody = String(req.body?.user || '').trim();
  return fromHeader || fromQuery || fromBody;
}

export async function handleDashboardApi(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  const backend = getStorageBackend();
  const identity = extractUserIdentity(req);

  // Strict Zero-by-Default: unauthenticated requests always receive empty 0 state, never fake data
  if (!identity) {
    const empty = emptyPersistedRecord();
    return res.status(200).json({
      authenticated: false,
      storageBackend: backend,
      state: empty.state,
      consent: empty.consent,
      view: getDashboard(empty.state),
    });
  }

  const userKey = hashUserKey(identity);

  if (req.method === 'GET') {
    const { record } = await loadUserDashboardRecord(userKey);
    const activeState = record.consent.purposes.tracking.given ? record.state : EMPTY_CEO_STATE;
    return res.status(200).json({
      authenticated: true,
      storageBackend: backend,
      state: activeState,
      consent: record.consent,
      view: getDashboard(activeState),
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'GET or POST only' });
  }

  const body = req.body || {};
  const action = String(body.action || '');
  const nowIso = new Date().toISOString();
  const { record } = await loadUserDashboardRecord(userKey);

  try {
    if (action === 'set_consent') {
      const purpose = body.purpose as DpdpPurpose;
      const given = Boolean(body.given);
      record.consent = setPurposeConsent(record.consent, purpose, given, nowIso);
      if (!given && purpose === 'mcpSync') record.mcpTokenHash = null;
      if (!given && purpose === 'gmailSync') record.gmailConnected = false;
      await saveUserDashboardRecord(userKey, record);
      return res.status(200).json({ ok: true, storageBackend: backend, consent: record.consent, state: record.consent.purposes.tracking.given ? record.state : EMPTY_CEO_STATE });
    }

    if (action === 'withdraw_all') {
      record.consent = withdrawAllConsents(record.consent, nowIso);
      record.mcpTokenHash = null;
      record.gmailConnected = false;
      await saveUserDashboardRecord(userKey, record);
      return res.status(200).json({ ok: true, storageBackend: backend, consent: record.consent, state: EMPTY_CEO_STATE });
    }

    if (action === 'erase_all') {
      const erasedConsent = recordErasure(record.consent, nowIso);
      const erasureEntry = erasedConsent.auditLog[0];
      await eraseUserDashboardRecord(userKey, erasureEntry);
      return res.status(200).json({ ok: true, erased: true, storageBackend: backend, consent: erasedConsent, state: EMPTY_CEO_STATE });
    }

    // All tracker writes require active DPDP tracking consent
    if (!record.consent.purposes.tracking.given) {
      return res.status(403).json({ error: 'DPDP Application Tracking consent is required before saving dashboard data.', code: 'CONSENT_REQUIRED' });
    }

    let warnings: string[] = [];
    let meta: Record<string, unknown> = {};

    if (action === 'add_application') {
      const r = addApplication(record.state, body.input, nowIso);
      record.state = r.state;
      warnings = r.warnings;
      meta = { duplicate: r.duplicate, application: r.application };
    } else if (action === 'update_application') {
      record.state = updateApplication(record.state, String(body.id), body.patch || {}, nowIso);
    } else if (action === 'set_stage') {
      record.state = setApplicationStage(record.state, String(body.id), body.stage, body.confirmationEvidence, nowIso);
    } else if (action === 'log_follow_up') {
      record.state = logFollowUpSent(record.state, String(body.id), nowIso);
    } else if (action === 'delete_application') {
      record.state = deleteApplication(record.state, String(body.id));
    } else if (action === 'log_touch') {
      record.state = logTouch(record.state, body.input);
    } else if (action === 'save_goal') {
      record.state = { ...record.state, goal: body.goal };
    } else if (action === 'seed_from_tracker') {
      const r = seedFromTracker(record.state, String(body.rawText || ''), nowIso);
      record.state = r.state;
      warnings = r.warnings;
      meta = { imported: r.imported, duplicatesSkipped: r.duplicatesSkipped, blockedPii: r.blockedPii };
    } else if (action === 'sync_jobs') {
      const jobsArr = Array.isArray(body.jobs) ? body.jobs : [];
      record.state = syncFromJobOsJobs(record.state, jobsArr);
    } else if (action === 'ingest_gmail_items') {
      const items = Array.isArray(body.items) ? body.items : [];
      let added = 0;
      let dupes = 0;
      for (const item of items) {
        try {
          const r = addApplication(record.state, {
            company: item.company,
            role: item.role,
            location: 'Synced from Gmail',
            track: 'grounded',
            stage: item.stage,
            sourceAccount: item.sourceAccount || 'sync_email',
            source: item.source || 'Gmail Read-Only Sync',
            appliedOn: item.appliedOn,
            nextStep: item.stage === 'applied' ? 'Check for reply on Day 4' : 'Review latest email update',
            nextOwner: item.stage === 'interview' || item.stage === 'screening' ? 'recruiter' : 'agent',
            confirmationEvidence: item.confirmationEvidence,
            notes: item.notes || '',
          }, nowIso);
          if (r.duplicate) dupes++;
          else { record.state = r.state; added++; }
        } catch {
          // skip PII-flagged items
        }
      }
      record.state = { ...record.state, lastSyncedAt: nowIso, syncSource: 'Gmail Read-Only Auto-Sync' };
      record.gmailConnected = true;
      meta = { added, duplicatesSkipped: dupes };
    } else {
      return res.status(400).json({ error: `Unknown dashboard action: ${action}` });
    }

    await saveUserDashboardRecord(userKey, record);
    return res.status(200).json({
      ok: true,
      storageBackend: backend,
      state: record.state,
      consent: record.consent,
      warnings,
      ...meta,
    });
  } catch (e: any) {
    return res.status(400).json({ ok: false, error: e?.message || 'Dashboard operation failed' });
  }
}
