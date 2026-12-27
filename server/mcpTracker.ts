// MCP / External Agent Connector for JobOS CEO Brief + COO Operations (/api/mcp/job-tracker).
// Supports JSON-RPC 2.0 (initialize, tools/list, tools/call) AND REST actions.
// Authenticated via user-generated personal Bearer sync token (Generate / Rotate / Revoke).
// Akash Sync Agent.

import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  EMPTY_CEO_STATE,
  addApplication,
  getDashboard,
  logTouch,
  normalizeDedupeKey,
  seedFromTracker,
  type CeoDashboardState,
} from '../src/lib/ceoDashboard.js';

interface McpSessionStore {
  state: CeoDashboardState;
  revokedTokens: Set<string>;
}

// Per-user-id in-memory store (serverless warm cache; client also persists canonically in browser localStorage)
const stores = new Map<string, McpSessionStore>();
const globalRevoked = new Set<string>();

function getTokenSecret(): string {
  return process.env.MCP_SYNC_SECRET || process.env.GMAIL_SYNC_SECRET || process.env.ADMIN_TOKEN || 'jaos-mcp-dev-secret-key-32bytes';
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

export function verifyMcpToken(authHeader?: string): { valid: boolean; subject?: string; tokenId?: string } {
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
  return { valid: true, subject, tokenId };
}

export function revokeMcpToken(tokenOrId: string): void {
  const parts = tokenOrId.replace(/^Bearer\s+/i, '').trim().split('.');
  const id = parts.length === 4 ? parts[2] : tokenOrId.trim();
  if (id) globalRevoked.add(id);
}

function getStore(subject: string): McpSessionStore {
  let s = stores.get(subject);
  if (!s) {
    s = {
      state: { ...EMPTY_CEO_STATE, applications: [], touches: [], goal: { ...EMPTY_CEO_STATE.goal, dailyTargets: { ...EMPTY_CEO_STATE.goal.dailyTargets } } },
      revokedTokens: new Set(),
    };
    stores.set(subject, s);
  }
  return s;
}

export const MCP_TOOLS = [
  {
    name: 'get_dashboard',
    description: 'Return the CEO Brief + COO Operations dashboard analytics (KPIs, Coach Audit risks, 2x2 matrix, funnel, Action Needed).',
    inputSchema: { type: 'object', properties: { track: { type: 'string' }, stage: { type: 'string' } } },
  },
  {
    name: 'list_dedupe_keys',
    description: 'Return normalized company::role dedupe keys so agents (Grok, Eevee) never apply twice to the same role.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'upsert_application',
    description: 'Add a job application with strict company+role deduplication, Golden Rule 1 (queued != applied without confirmationEvidence), and Golden Rule 5 (blocks PAN/Aadhaar/passwords).',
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
    description: 'Log a weekly referral, recruiter outreach, or profile upgrade touch.',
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
    description: 'One-time import from CSV, JSON, or Markdown table (deduped by company+role, blocks sensitive PII).',
    inputSchema: {
      type: 'object',
      required: ['rawText'],
      properties: { rawText: { type: 'string' } },
    },
  },
];

export function executeMcpTool(subject: string, name: string, args: Record<string, any> = {}): unknown {
  const store = getStore(subject);
  const nowIso = new Date().toISOString();

  if (name === 'get_dashboard') {
    return getDashboard(store.state, {
      track: args.track || '',
      stage: args.stage || '',
      sourceAccount: args.sourceAccount || '',
      nextOwner: args.nextOwner || '',
    }, nowIso);
  }

  if (name === 'list_dedupe_keys') {
    const keys = store.state.applications
      .filter((a) => !a.aggregateBatch)
      .map((a) => ({
        key: normalizeDedupeKey(a.company, a.role),
        company: a.company,
        role: a.role,
        stage: a.stage,
        appliedOn: a.appliedOn || null,
      }));
    return { count: keys.length, keys };
  }

  if (name === 'upsert_application') {
    const res = addApplication(store.state, {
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
    store.state = { ...res.state, lastSyncedAt: nowIso, syncSource: 'MCP Connector' };
    return {
      duplicate: res.duplicate,
      application: res.application,
      warnings: res.warnings,
    };
  }

  if (name === 'log_touch') {
    store.state = logTouch(store.state, {
      kind: args.kind || 'recruiter',
      company: args.company,
      contact: args.contact,
      date: args.date || nowIso.slice(0, 10),
      notes: String(args.notes || ''),
    });
    return { logged: true, totalTouches: store.state.touches.length };
  }

  if (name === 'seed_from_tracker') {
    const res = seedFromTracker(store.state, String(args.rawText || ''), nowIso);
    store.state = res.state;
    return {
      imported: res.imported,
      duplicatesSkipped: res.duplicatesSkipped,
      blockedPii: res.blockedPii,
      warnings: res.warnings,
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
    const subject = String(body.subject || 'workspace').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'workspace';
    if (body.previousToken) revokeMcpToken(String(body.previousToken));
    return res.status(200).json(generateMcpToken(subject));
  }

  if (req.method === 'POST' && body.action === 'revoke_token') {
    if (body.token) revokeMcpToken(String(body.token));
    return res.status(200).json({ revoked: true, at: new Date().toISOString() });
  }

  // GET returns public MCP discovery metadata
  if (req.method === 'GET') {
    return res.status(200).json({
      protocol: 'mcp-jsonrpc-2.0',
      name: 'jobos-ceo-tracker',
      version: '1.0.0',
      auth: 'Authorization: Bearer <personal-sync-token>',
      tools: MCP_TOOLS,
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'GET or POST only' });
  }

  // Authenticate Bearer token for MCP JSON-RPC or REST tool execution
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
            serverInfo: { name: 'jobos-ceo-tracker', version: '1.0.0' },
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
        const data = executeMcpTool(auth.subject, toolName, toolArgs);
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

  // Simple REST fallback: { tool: "...", arguments: {...} }
  if (body.tool) {
    try {
      const data = executeMcpTool(auth.subject, String(body.tool), body.arguments || {});
      return res.status(200).json({ ok: true, result: data });
    } catch (e: any) {
      return res.status(400).json({ ok: false, error: e?.message || 'Tool execution failed' });
    }
  }

  return res.status(400).json({ error: 'Provide JSON-RPC 2.0 payload or { tool, arguments }.' });
}
