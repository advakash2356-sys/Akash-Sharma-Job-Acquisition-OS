// Auto-Operating Gmail Read-Only Sync + MCP / External Agent Connector Panel.
// Strictly gated by DPDP granular consents; zero tokens in localStorage for Gmail (HttpOnly cookie only).
// Akash Sync Agent.

import React, { useState } from 'react';
import { Mail, RefreshCw, Unlink, Bot, Copy, Check, KeyRound, ShieldAlert } from 'lucide-react';
import { Button } from '../ui';
import type { DpdpConsentState } from '../../lib/dpdpConsent';

export interface GmailStatusInfo {
  configured: boolean;
  connected: boolean;
  redirectUri?: string;
  setupGuide?: string;
}

export function SyncConnectorPanel({
  consent,
  gmailStatus,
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
    <div className="grid gap-4 lg:grid-cols-2">
      {/* Gmail Read-Only Auto-Sync Card */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/90">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <Mail size={18} className="text-[#1D6F72]" />
            <h3 className="text-sm font-semibold text-[#0F1E36] dark:text-slate-100">
              Gmail Read-Only Auto-Sync
            </h3>
          </div>
          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${gmailStatus.connected && consent.purposes.gmailSync.given ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'}`}>
            {gmailStatus.connected && consent.purposes.gmailSync.given ? 'Connected · Auto-Sync Active' : 'Not Connected'}
          </span>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          Detects application confirmations, recruiter replies, interview invites, rejections, and Grok/Eevee nightly digests using read-only scope (<code className="text-[11px]">gmail.readonly</code>). Auto-syncs on load when &gt;15 min since last sync.
        </p>

        {!consent.purposes.gmailSync.given ? (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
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
                  <Button size="sm" variant="outline" disabled={syncing} onClick={() => void onRevokeGmail()} className="min-h-[44px] border-red-300 text-red-700 hover:bg-red-50">
                    <Unlink size={15} /> Disconnect &amp; Revoke
                  </Button>
                </>
              )}
            </div>

            {!gmailStatus.configured && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                <div className="flex items-start gap-2">
                  <ShieldAlert size={15} className="mt-0.5 shrink-0 text-amber-600" />
                  <div>
                    <p className="font-semibold">Production Gmail OAuth Setup Required</p>
                    <p className="mt-1">
                      Set <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> in Vercel Environment Variables, and add{' '}
                      <code className="break-all">{gmailStatus.redirectUri || `${origin}/api/gmail-sync/callback`}</code> as an Authorized Redirect URI in Google Cloud Console.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {syncMessage && (
              <p className="text-xs font-medium text-[#1D6F72]">{syncMessage}</p>
            )}
          </div>
        )}
      </section>

      {/* MCP / External Agent Connector Card */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/90">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bot size={18} className="text-[#0F1E36] dark:text-slate-200" />
            <h3 className="text-sm font-semibold text-[#0F1E36] dark:text-slate-100">
              MCP / Agent Connector (Grok, Eevee, Claude, Cursor)
            </h3>
          </div>
          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${mcpToken && consent.purposes.mcpSync.given ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'}`}>
            {mcpToken && consent.purposes.mcpSync.given ? 'Token Active' : 'Inactive'}
          </span>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          JSON-RPC 2.0 MCP endpoint exposing <code>get_dashboard</code>, <code>list_dedupe_keys</code>, <code>upsert_application</code>, <code>log_touch</code>, and <code>seed_from_tracker</code> so multiple agents share one dedupe list.
        </p>

        {!consent.purposes.mcpSync.given ? (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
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
                  <Button size="sm" variant="outline" onClick={() => void onRevokeMcpToken()} className="min-h-[44px] border-red-300 text-red-700 hover:bg-red-50">
                    <Unlink size={15} /> Revoke Token
                  </Button>
                </>
              )}
              <Button size="sm" variant="ghost" onClick={() => copyText('url', mcpUrl)} className="min-h-[44px]">
                {copied === 'url' ? <Check size={15} /> : <Copy size={15} />} {copied === 'url' ? 'Copied URL' : 'Copy Endpoint URL'}
              </Button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800/70">
              <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-500">
                <span>MCP Client Config Snippet</span>
                <button type="button" onClick={() => copyText('snippet', mcpSnippet)} className="text-[#1D6F72] hover:underline cursor-pointer">
                  {copied === 'snippet' ? 'Copied!' : 'Copy JSON'}
                </button>
              </div>
              <pre className="max-h-28 overflow-x-auto text-[11px] leading-snug text-slate-800 dark:text-slate-200">{mcpSnippet}</pre>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
