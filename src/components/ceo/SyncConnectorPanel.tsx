// Auto-Operating Gmail Read-Only Sync + MCP / External Agent Connector Panel.
// Native JobOS Momentum design tokens. Strictly gated by DPDP granular consents. Akash Sync Agent.

import React, { useState } from 'react';
import { Mail, RefreshCw, Unlink, Bot, Copy, Check, KeyRound, ShieldAlert, Database } from 'lucide-react';
import { Badge, Button, Card } from '../ui';
import type { DpdpConsentState } from '../../lib/dpdpConsent';
import { ENABLE_GMAIL_SYNC } from '../../config/app';

export interface GmailStatusInfo {
  configured: boolean;
  connected: boolean;
  redirectUri?: string;
  setupGuide?: string;
}

export function SyncConnectorPanel({
  consent,
  gmailStatus,
  storageBackend,
  syncing,
  syncMessage,
  mcpToken,
  onOpenConsent,
  onConnectGmail,
  onSyncGmailNow,
  onRevokeGmail,
  onGenerateMcpToken,
  onRevokeMcpToken,
}: {
  consent: DpdpConsentState;
  gmailStatus: GmailStatusInfo;
  storageBackend: string;
  syncing: boolean;
  syncMessage: string;
  mcpToken: string;
  onOpenConsent: () => void;
  onConnectGmail: () => Promise<void>;
  onSyncGmailNow: () => Promise<void>;
  onRevokeGmail: () => Promise<void>;
  onGenerateMcpToken: (rotate: boolean) => Promise<void>;
  onRevokeMcpToken: () => Promise<void>;
}) {
  const [copied, setCopied] = useState<string>('');
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://akash-sharma-job-acquisition-os.vercel.app';
  const mcpUrl = `${origin}/api/mcp/job-tracker`;

  const mcpSnippet = JSON.stringify({
    mcpServers: {
      'jobos-ceo-tracker': {
        url: mcpUrl,
        headers: {
          Authorization: `Bearer ${mcpToken || '<GENERATE_TOKEN_ABOVE>'}`,
        },
      },
    },
  }, null, 2);

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(key);
      setTimeout(() => setCopied(''), 2000);
    }).catch(() => {});
  };

  return (
    <div className={ENABLE_GMAIL_SYNC ? "grid gap-4 lg:grid-cols-2" : "grid gap-4"}>
      {/* Gmail Read-Only Auto-Sync Card */}
      {ENABLE_GMAIL_SYNC && <Card>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <Mail size={18} className="text-primary" />
            <h3 className="text-base font-medium text-foreground">Gmail Read-Only Auto-Sync</h3>
          </div>
          <Badge tone={gmailStatus.connected && consent.purposes.gmailSync.given ? 'primary' : 'muted'}>
            {gmailStatus.connected && consent.purposes.gmailSync.given ? 'Connected · Auto-Sync' : 'Not Connected'}
          </Badge>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Detects application confirmations, recruiter replies, interview invites, rejections, and AI agent nightly digests using read-only scope (<code className="font-mono text-[11px]">gmail.readonly</code>). Syncs into your live database on load when &gt;15 min stale.
        </p>

        {!consent.purposes.gmailSync.given ? (
          <div className="mt-3 rounded-xl border border-border bg-muted p-3 text-xs text-foreground">
            <div className="flex items-center justify-between gap-2">
              <span>Enable <b>Gmail Read-Only Auto-Sync</b> in DPDP Consent Manager first.</span>
              <Button size="sm" variant="outline" onClick={onOpenConsent} className="min-h-[36px] shrink-0">
                Open Consent
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            <div className="flex flex-wrap gap-2">
              {!gmailStatus.connected ? (
                <Button size="sm" variant="primary" disabled={syncing} onClick={() => void onConnectGmail()} className="min-h-[44px]">
                  <Mail size={15} /> Connect Gmail (Read-Only)
                </Button>
              ) : (
                <>
                  <Button size="sm" variant="primary" disabled={syncing} onClick={() => void onSyncGmailNow()} className="min-h-[44px]">
                    <RefreshCw size={15} className={syncing ? 'animate-spin' : ''} /> {syncing ? 'Syncing…' : 'Sync Now'}
                  </Button>
                  <Button size="sm" variant="outline" disabled={syncing} onClick={() => void onRevokeGmail()} className="min-h-[44px] border-danger text-danger">
                    <Unlink size={15} /> Disconnect &amp; Revoke
                  </Button>
                </>
              )}
            </div>

            {!gmailStatus.configured && (
              <div className="rounded-xl border border-border bg-muted p-3 text-xs text-muted-foreground">
                <div className="flex items-start gap-2">
                  <ShieldAlert size={15} className="mt-0.5 shrink-0 text-gold" />
                  <div>
                    <p className="font-medium text-foreground">Production Gmail OAuth Setup Required</p>
                    <p className="mt-1">
                      Set <code className="font-mono">GOOGLE_CLIENT_ID</code> and <code className="font-mono">GOOGLE_CLIENT_SECRET</code> in Vercel Environment Variables, and add{' '}
                      <code className="break-all font-mono">{gmailStatus.redirectUri || `${origin}/api/gmail-sync/callback`}</code> as an Authorized Redirect URI in Google Cloud Console.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {syncMessage && <p className="text-xs font-medium text-primary">{syncMessage}</p>}
          </div>
        )}
      </Card>}

      {/* MCP / External Agent Connector Card */}
      <Card>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bot size={18} className="text-primary" />
            <h3 className="text-base font-medium text-foreground">MCP / Agent Connector</h3>
          </div>
          <div className="flex items-center gap-1.5">
            <Badge tone="gold">
              <span className="inline-flex items-center gap-1">
                <Database size={11} /> {storageBackend}
              </span>
            </Badge>
            <Badge tone={mcpToken && consent.purposes.mcpSync.given ? 'primary' : 'muted'}>
              {mcpToken && consent.purposes.mcpSync.given ? 'Token Active' : 'Inactive'}
            </Badge>
          </div>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          JSON-RPC 2.0 MCP endpoint exposing <code className="font-mono">get_dashboard</code>, <code className="font-mono">list_dedupe_keys</code>, <code className="font-mono">upsert_application</code>, <code className="font-mono">log_touch</code>, and <code className="font-mono">seed_from_tracker</code> backed by the live database.
        </p>

        {!consent.purposes.mcpSync.given ? (
          <div className="mt-3 rounded-xl border border-border bg-muted p-3 text-xs text-foreground">
            <div className="flex items-center justify-between gap-2">
              <span>Enable <b>External Agent / MCP Connector Sync</b> in DPDP Consent Manager first.</span>
              <Button size="sm" variant="outline" onClick={onOpenConsent} className="min-h-[36px] shrink-0">
                Open Consent
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            <div className="flex flex-wrap gap-2">
              {!mcpToken ? (
                <Button size="sm" variant="primary" onClick={() => void onGenerateMcpToken(false)} className="min-h-[44px]">
                  <KeyRound size={15} /> Generate Sync Token
                </Button>
              ) : (
                <>
                  <Button size="sm" variant="outline" onClick={() => void onGenerateMcpToken(true)} className="min-h-[44px]">
                    <RefreshCw size={15} /> Rotate Token
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => void onRevokeMcpToken()} className="min-h-[44px] border-danger text-danger">
                    <Unlink size={15} /> Revoke Token
                  </Button>
                </>
              )}
              <Button size="sm" variant="ghost" onClick={() => copyText('url', mcpUrl)} className="min-h-[44px]">
                {copied === 'url' ? <Check size={15} /> : <Copy size={15} />} {copied === 'url' ? 'Copied URL' : 'Copy Endpoint URL'}
              </Button>
            </div>

            <div className="rounded-xl border border-border bg-muted p-3">
              <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-muted-foreground">
                <span>MCP Client Config Snippet (Claude / Cursor / MCP Clients)</span>
                <button type="button" onClick={() => copyText('snippet', mcpSnippet)} className="text-primary hover:underline cursor-pointer">
                  {copied === 'snippet' ? 'Copied!' : 'Copy JSON'}
                </button>
              </div>
              <pre className="max-h-28 overflow-x-auto font-mono text-[11px] leading-snug text-foreground">{mcpSnippet}</pre>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
