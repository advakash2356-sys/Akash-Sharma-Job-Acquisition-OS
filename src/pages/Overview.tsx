import { ENABLE_GMAIL_SYNC } from '../config/app';
// Job Tracking Method — CEO Brief (Default, 30 seconds) + COO Operations (Expandable).
// 100% Native JobOS Momentum Design Language (warm parchment, espresso ink, ember terracotta, brass-gold, Instrument Serif).
// STRICT ZERO-BY-DEFAULT: Zero sample/placeholder/mock data — shows 0 across every metric until real access & records exist.
// Persisted to JobOS's live database via /api/mcp/dashboard (Postgres DATABASE_URL or AES-256-GCM encrypted Vercel Blob).
// Akash Sync Agent.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck, Volume2, VolumeX, ChevronDown, ChevronUp, AlertTriangle,
  CheckCircle2, Languages, Clock, Lock, Database,
} from 'lucide-react';
import { useApp } from '../lib/state';
import { Badge, Button, Card, PageHeader } from '../components/ui';
import {
  CEO_STORAGE_KEY,
  EMPTY_CEO_STATE,
  addApplication,
  deleteApplication,
  exportDashboardCsv,
  exportDashboardJson,
  getDashboard,
  logFollowUpSent,
  logTouch,
  seedFromTracker,
  setApplicationStage,
  syncFromJobOsJobs,
  updateApplication,
  type CeoApplication,
  type CeoDashboardState,
  type DashboardFilters,
  type QuadrantId,
  type SourceAccountKind,
  type StageKind,
  type TrackKind,
  type UserGoal,
} from '../lib/ceoDashboard';
import {
  isProfileReadyForDashboard,
  loadDpdpConsent,
  recordErasure,
  saveDpdpConsent,
  setPurposeConsent,
  withdrawAllConsents,
  type DpdpConsentState,
  type DpdpPurpose,
} from '../lib/dpdpConsent';
import { CEO_STRINGS, type Lang } from '../lib/ceoI18n';
import { FitAttainabilityMatrix, SmallPieChart } from '../components/ceo/CeoCharts';
import { DpdpConsentModal } from '../components/ceo/DpdpConsentModal';
import { SyncConnectorPanel, type GmailStatusInfo } from '../components/ceo/SyncConnectorPanel';
import { CooOperations } from '../components/ceo/CooOperations';

const MCP_TOKEN_STORAGE = 'jaos_mcp_sync_token_v1';
const AUTO_SYNC_INTERVAL_MS = 15 * 60 * 1000;

function readInitialFiltersFromUrl(): DashboardFilters {
  if (typeof window === 'undefined') return {};
  const q = new URLSearchParams(window.location.search);
  return {
    track: (q.get('track') as TrackKind) || '',
    stage: (q.get('stage') as StageKind) || '',
    sourceAccount: (q.get('source') as SourceAccountKind) || '',
    nextOwner: (q.get('owner') as DashboardFilters['nextOwner']) || '',
    quadrant: (q.get('quadrant') as QuadrantId) || '',
  };
}

function writeFiltersToUrl(filters: DashboardFilters): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    const setOrDel = (k: string, v?: string) => { if (v) url.searchParams.set(k, v); else url.searchParams.delete(k); };
    setOrDel('track', filters.track);
    setOrDel('stage', filters.stage);
    setOrDel('source', filters.sourceAccount);
    setOrDel('owner', filters.nextOwner);
    setOrDel('quadrant', filters.quadrant);
    window.history.replaceState({}, '', url.pathname + url.search + url.hash);
  } catch {
    // ignore history errors
  }
}

export default function Overview() {
  const { profile, jobs, user, go } = useApp();
  const [lang, setLang] = useState<Lang>('en');
  const strings = CEO_STRINGS[lang];

  const userIdentity = (user?.email || profile.email || '').trim().toLowerCase();

  const [consent, setConsent] = useState<DpdpConsentState>(() => loadDpdpConsent());
  const [liveState, setLiveState] = useState<CeoDashboardState>(EMPTY_CEO_STATE);
  const [storageBackend, setStorageBackend] = useState<string>('live-db');
  const [filters, setFilters] = useState<DashboardFilters>(() => readInitialFiltersFromUrl());
  const [cooOpen, setCooOpen] = useState<boolean>(() => {
    const init = readInitialFiltersFromUrl();
    return Boolean(init.track || init.stage || init.sourceAccount || init.nextOwner || init.quadrant);
  });
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const [consentModalOpen, setConsentModalOpen] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  // Sync & MCP state
  const [gmailStatus, setGmailStatus] = useState<GmailStatusInfo>({ configured: false, connected: false });
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');
  const [mcpToken, setMcpToken] = useState<string>(() => {
    try { return sessionStorage.getItem(MCP_TOKEN_STORAGE) || ''; } catch { return ''; }
  });

  const profileReady = useMemo(() => isProfileReadyForDashboard(profile), [profile]);
  const isLive = profileReady && consent.purposes.tracking.given;

  // Helper to call the live DB API (/api/mcp/dashboard)
  const callDashboardDb = useCallback(async (payload: Record<string, unknown>) => {
    if (!userIdentity) return null;
    const r = await fetch('/api/mcp/dashboard', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-JAOS-User': userIdentity,
      },
      body: JSON.stringify({ ...payload, user: userIdentity }),
    });
    const data = await r.json().catch(() => null);
    if (data?.storageBackend) setStorageBackend(String(data.storageBackend));
    if (r.ok && data?.state) setLiveState(data.state);
    if (r.ok && data?.consent) {
      setConsent(data.consent);
      saveDpdpConsent(data.consent);
    }
    return { ok: r.ok, data };
  }, [userIdentity]);

  // Load live user records from the database on mount / identity change
  useEffect(() => {
    let cancelled = false;
    const url = userIdentity
      ? `/api/mcp/dashboard?user=${encodeURIComponent(userIdentity)}`
      : '/api/mcp/dashboard';
    fetch(url, { headers: userIdentity ? { 'X-JAOS-User': userIdentity } : {} })
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        if (data?.storageBackend) setStorageBackend(String(data.storageBackend));
        if (data?.authenticated && data?.consent) {
          setConsent(data.consent);
          saveDpdpConsent(data.consent);
        }
        if (data?.authenticated && data?.state && data?.consent?.purposes?.tracking?.given) {
          setLiveState(data.state);
        } else {
          setLiveState(EMPTY_CEO_STATE);
        }
      })
      .catch(() => {
        if (!cancelled) setLiveState(EMPTY_CEO_STATE);
      });
    return () => { cancelled = true; };
  }, [userIdentity]);

  // Bridge real JobOS workspace jobs into the live DB once consent is granted
  useEffect(() => {
    if (!isLive || jobs.length === 0) return;
    if (userIdentity) {
      void callDashboardDb({ action: 'sync_jobs', jobs });
    } else {
      setLiveState((prev) => syncFromJobOsJobs(prev, jobs));
    }
  }, [isLive, jobs, userIdentity, callDashboardDb]);

  // Sync filters to URL query params
  useEffect(() => { writeFiltersToUrl(filters); }, [filters]);

  // STRICT ZERO-BY-DEFAULT: when not live/consented, ALWAYS compute over EMPTY_CEO_STATE (0s across the board)
  const activeState = isLive ? liveState : EMPTY_CEO_STATE;
  const view = useMemo(() => getDashboard(activeState, filters), [activeState, filters]);

  const footnote = isLive
    ? `Source: JobOS Live DB (${storageBackend}) · As of ${view.asOfDate}`
    : `Not connected (0 records) · As of ${view.asOfDate}`;

  // Run Gmail sync against /api/gmail-sync/run and persist directly to live DB
  const handleSyncGmailNow = useCallback(async () => {
    if (!ENABLE_GMAIL_SYNC || !consent.purposes.gmailSync.given) return;
    setSyncing(true);
    setSyncMessage('');
    try {
      const r = await fetch('/api/gmail-sync/run', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-DPDP-Gmail-Consent': 'granted',
        },
        body: JSON.stringify({ consentGranted: true }),
      });
      const data = await r.json();
      if (!r.ok) {
        setSyncMessage(data.error || 'Gmail sync failed.');
        return;
      }
      const items = Array.isArray(data.items) ? data.items : [];
      if (userIdentity) {
        const dbRes = await callDashboardDb({ action: 'ingest_gmail_items', items });
        setSyncMessage(`Synced ${data.scannedMessages || 0} email(s) to live DB: ${dbRes?.data?.added || 0} new role(s), ${dbRes?.data?.duplicatesSkipped || 0} deduped.`);
      } else {
        setSyncMessage(`Scanned ${data.scannedMessages || 0} email(s). Add your email in Profile to persist to live DB.`);
      }
    } catch {
      setSyncMessage('Network error during Gmail sync.');
    } finally {
      setSyncing(false);
    }
  }, [consent.purposes.gmailSync.given, userIdentity, callDashboardDb]);

  // Fetch Gmail connection status & auto-operate sync on load when >15m stale
  useEffect(() => {
    if (!isLive) return;
    let cancelled = false;
    if (!ENABLE_GMAIL_SYNC) return;
    fetch('/api/gmail-sync/status')
      .then((r) => r.json())
      .then((info) => {
        if (cancelled) return;
        setGmailStatus({
          configured: Boolean(info.configured),
          connected: Boolean(info.connected),
          redirectUri: info.redirectUri,
        });
        if (info.connected && consent.purposes.gmailSync.given) {
          const lastMs = liveState.lastSyncedAt ? Date.parse(liveState.lastSyncedAt) : 0;
          if (!lastMs || Date.now() - lastMs > AUTO_SYNC_INTERVAL_MS) {
            void handleSyncGmailNow();
          }
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [isLive, consent.purposes.gmailSync.given]);

  const handleConnectGmail = async () => {
    if (!ENABLE_GMAIL_SYNC) { setSyncMessage('Gmail sync is not enabled.'); return; }
    const r = await fetch('/api/gmail-sync/auth-url');
    const data = await r.json();
    if (!data.configured) {
      setGmailStatus((s) => ({ ...s, configured: false, redirectUri: data.redirectUri, setupGuide: data.setupGuide }));
      setSyncMessage(data.setupGuide || 'Gmail OAuth env vars not configured yet.');
      return;
    }
    if (data.authUrl) window.location.href = data.authUrl;
  };

  const handleRevokeGmail = async () => {
    await fetch('/api/gmail-sync/revoke', { method: 'POST' }).catch(() => {});
    setGmailStatus((s) => ({ ...s, connected: false }));
    setSyncMessage('Gmail token revoked and auto-sync stopped.');
    if (userIdentity) {
      await callDashboardDb({ action: 'set_consent', purpose: 'gmailSync', given: false });
    } else {
      setConsent((prev) => { const next = setPurposeConsent(prev, 'gmailSync', false); saveDpdpConsent(next); return next; });
    }
  };

  const handleGenerateMcpToken = async (rotate: boolean) => {
    const r = await fetch('/api/mcp/job-tracker', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-DPDP-MCP-Consent': 'granted' },
      body: JSON.stringify({
        action: 'generate_token',
        consentGranted: true,
        subject: userIdentity || 'workspace',
        previousToken: rotate ? mcpToken : undefined,
      }),
    });
    const data = await r.json();
    if (r.ok && data.token) {
      setMcpToken(data.token);
      try { sessionStorage.setItem(MCP_TOKEN_STORAGE, data.token); } catch { /* ignore */ }
    }
  };

  const handleRevokeMcpToken = async () => {
    if (mcpToken) {
      await fetch('/api/mcp/job-tracker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'revoke_token', token: mcpToken, subject: userIdentity || undefined }),
      }).catch(() => {});
    }
    setMcpToken('');
    try { sessionStorage.removeItem(MCP_TOKEN_STORAGE); } catch { /* ignore */ }
  };

  // DPDP Consent Handlers (persisted to live DB!)
  const handleTogglePurpose = async (purpose: DpdpPurpose, nextVal: boolean) => {
    if (!nextVal && purpose === 'gmailSync') {
      await fetch('/api/gmail-sync/revoke', { method: 'POST' }).catch(() => {});
      setGmailStatus((s) => ({ ...s, connected: false }));
    }
    if (!nextVal && purpose === 'mcpSync') {
      await handleRevokeMcpToken();
    }
    if (userIdentity) {
      await callDashboardDb({ action: 'set_consent', purpose, given: nextVal });
    } else {
      setConsent((prev) => { const next = setPurposeConsent(prev, purpose, nextVal); saveDpdpConsent(next); return next; });
    }
  };

  const handleWithdrawAll = async () => {
    await fetch('/api/gmail-sync/revoke', { method: 'POST' }).catch(() => {});
    await handleRevokeMcpToken();
    setGmailStatus((s) => ({ ...s, connected: false }));
    setSyncMessage('All consents withdrawn and sync tokens revoked.');
    if (userIdentity) {
      await callDashboardDb({ action: 'withdraw_all' });
    } else {
      setConsent((prev) => { const next = withdrawAllConsents(prev); saveDpdpConsent(next); return next; });
    }
  };

  const handleEraseAll = async () => {
    await fetch('/api/gmail-sync/revoke', { method: 'POST' }).catch(() => {});
    await handleRevokeMcpToken();
    setGmailStatus((s) => ({ ...s, connected: false }));
    setLiveState(EMPTY_CEO_STATE);
    try { localStorage.removeItem(CEO_STORAGE_KEY); } catch { /* ignore */ }
    if (userIdentity) {
      await callDashboardDb({ action: 'erase_all' });
    } else {
      setConsent((prev) => { const next = recordErasure(prev); saveDpdpConsent(next); return next; });
    }
  };

  const downloadFile = (content: string, mime: string, name: string) => {
    const blob = new Blob([content], { type: mime });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  const toggleSpeak = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const text = [
      view.verdictLine,
      `${strings.whatRunning}: ${view.statusLines.whatIsRunning}`,
      `${strings.howRunning}: ${view.statusLines.howItIsRunning}`,
      `${strings.whatNeeded}: ${view.statusLines.whatIsNeeded}`,
    ].join(' ');
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
    setSpeaking(true);
  };

  const tapThrough = (patch: Partial<DashboardFilters>, rowId?: string) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    if (rowId) setExpandedRowId(rowId);
    setCooOpen(true);
  };

  return (
    <div className="space-y-5 pb-12 fade-up">
      {/* Native JobOS Momentum PageHeader */}
      <PageHeader
        eyebrow={strings.eyebrow}
        title={strings.title}
        subtitle={strings.subtitle}
        action={(
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => setLang((l) => (l === 'en' ? 'hi' : 'en'))} className="min-h-[44px] border-white/25 bg-black/30 text-[#f4ede2] hover:bg-black/50">
              <Languages size={15} /> {lang === 'en' ? 'हिन्दी' : 'English'}
            </Button>
            <Button size="sm" variant="outline" onClick={toggleSpeak} className="min-h-[44px] border-white/25 bg-black/30 text-[#f4ede2] hover:bg-black/50">
              {speaking ? <VolumeX size={15} /> : <Volume2 size={15} />}
              {speaking ? strings.stopReading : strings.readAloud}
            </Button>
            <Button size="sm" variant="primary" onClick={() => setConsentModalOpen(true)} className="min-h-[44px]">
              <ShieldCheck size={15} /> {strings.privacyBtn}
            </Button>
          </div>
        )}
      />

      {/* Connection Status & Live DB Stamp */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card px-4 py-3 text-xs backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={isLive ? 'primary' : 'muted'}>
            <span className="inline-flex items-center gap-1.5">
              {isLive ? <CheckCircle2 size={13} /> : <Lock size={13} />}
              {isLive ? strings.liveBadge : strings.notConnectedBadge}
            </span>
          </Badge>
          <Badge tone="gold">
            <span className="inline-flex items-center gap-1 font-mono">
              <Database size={12} /> DB: {storageBackend}
            </span>
          </Badge>
        </div>
        <span className="inline-flex items-center gap-1.5 font-mono text-muted-foreground tabular-nums">
          <Clock size={13} />
          {strings.lastSynced}: {view.lastSyncedAt ? new Date(view.lastSyncedAt).toLocaleString() : strings.neverSynced}
        </span>
      </div>

      {/* 2-Step Activation Card (when Profile or DPDP Consent is not yet active) */}
      {!isLive && (
        <Card className="border-primary/35">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="label text-primary">Profile &amp; DPDP Consent Gate</p>
              <h2 className="mt-1 text-2xl text-foreground">{strings.activateTitle}</h2>
              <ul className="mt-2.5 space-y-1.5 text-sm text-foreground">
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={16} className={profileReady ? 'text-primary' : 'text-muted-foreground/40'} />
                  <span className={profileReady ? 'line-through text-muted-foreground' : 'font-medium'}>{strings.step1Profile}</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={16} className={consent.purposes.tracking.given ? 'text-primary' : 'text-muted-foreground/40'} />
                  <span className={consent.purposes.tracking.given ? 'line-through text-muted-foreground' : 'font-medium'}>{strings.step2Consent}</span>
                </li>
              </ul>
            </div>
            <div className="flex flex-wrap gap-2">
              {!profileReady && (
                <Button variant="outline" onClick={() => go('setup')} className="min-h-[44px]">
                  {strings.completeProfileBtn}
                </Button>
              )}
              <Button variant="primary" onClick={() => setConsentModalOpen(true)} className="min-h-[44px]">
                <ShieldCheck size={16} /> {strings.grantConsentBtn}
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* CEO BRIEF — ONE VERDICT LINE */}
      <Card className="border-l-4 border-l-primary">
        <div className="label text-muted-foreground">CEO Verdict · 30-Second Brief</div>
        <p className="mt-1.5 text-base font-medium leading-snug text-foreground">
          {view.verdictLine}
        </p>
      </Card>

      {/* CEO BRIEF — FOUR KPI BOXES (Strictly 0 when nothing is connected) */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => tapThrough({ stage: '' })}
          className="min-h-[116px] rounded-[20px] border border-border bg-card p-5 text-left backdrop-blur-md transition-colors hover:border-primary cursor-pointer"
        >
          <div className="label text-muted-foreground">{strings.kpiTracked}</div>
          <div className="mt-1.5 font-mono text-3xl font-medium tabular-nums text-foreground">
            {view.kpis.trackedVerified}
          </div>
          <div className="mt-1 text-xs text-muted-foreground font-mono tabular-nums">
            Verified applied · {view.kpis.queuedCount} queued
          </div>
        </button>

        <button
          type="button"
          onClick={() => tapThrough({ stage: 'interview' })}
          className="min-h-[116px] rounded-[20px] border border-border bg-card p-5 text-left backdrop-blur-md transition-colors hover:border-primary cursor-pointer"
        >
          <div className="label text-muted-foreground">{strings.kpiInterview}</div>
          <div className="mt-1.5 font-mono text-3xl font-medium tabular-nums text-primary">
            {view.kpis.inInterview}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            Active screening + interview loops
          </div>
        </button>

        <button
          type="button"
          onClick={() => tapThrough({ stage: 'applied' })}
          className="min-h-[116px] rounded-[20px] border border-border bg-card p-5 text-left backdrop-blur-md transition-colors hover:border-primary cursor-pointer"
        >
          <div className="label text-muted-foreground">{strings.kpiResponse}</div>
          <div className="mt-1.5 font-mono text-3xl font-medium tabular-nums text-gold">
            {view.kpis.responseRatePct}%
          </div>
          <div className="mt-1 text-xs text-muted-foreground font-mono tabular-nums">
            n={view.kpis.respondedCount}/{view.kpis.responseDenominator} ·{' '}
            {view.kpis.responseDenominator === 0
              ? strings.noDataYet
              : view.kpis.responseTargetPct != null
                ? `${view.kpis.responseDeltaPct! >= 0 ? '+' : ''}${view.kpis.responseDeltaPct}% vs ${view.kpis.responseTargetPct}%`
                : strings.noTargetSet}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setCooOpen(true)}
          className="min-h-[116px] rounded-[20px] border border-border bg-card p-5 text-left backdrop-blur-md transition-colors hover:border-primary cursor-pointer"
        >
          <div className="label text-muted-foreground">{strings.kpiActionsDue}</div>
          <div className={`mt-1.5 font-mono text-3xl font-medium tabular-nums ${view.kpis.overdueCount > 0 ? 'text-danger' : 'text-foreground'}`}>
            {view.kpis.actionsDueCount}
          </div>
          <div className="mt-1 text-xs text-muted-foreground font-mono tabular-nums">
            {view.kpis.overdueCount} overdue · {view.kpis.actionsDueCount - view.kpis.overdueCount} due today
          </div>
        </button>
      </div>

      {/* CEO BRIEF — THREE PLAIN STATUS LINES */}
      <Card className="grid gap-4 md:grid-cols-3">
        <div className="border-b border-border pb-3 md:border-b-0 md:border-r md:pb-0 md:pr-4">
          <div className="label text-primary">{strings.whatRunning}</div>
          <p className="mt-1.5 text-sm text-foreground">{view.statusLines.whatIsRunning}</p>
        </div>
        <div className="border-b border-border pb-3 md:border-b-0 md:border-r md:pb-0 md:pr-4">
          <div className="label text-primary">{strings.howRunning}</div>
          <p className="mt-1.5 text-sm text-foreground">{view.statusLines.howItIsRunning}</p>
        </div>
        <div>
          <div className="label text-primary">{strings.whatNeeded}</div>
          <p className="mt-1.5 text-sm text-foreground">{view.statusLines.whatIsNeeded}</p>
        </div>
      </Card>

      {/* CEO BRIEF — THREE SMALL PIE CHARTS */}
      <div className="grid gap-4 lg:grid-cols-3">
        <SmallPieChart
          title={strings.stageMixTitle}
          headline={view.pies.stage.headline}
          slices={view.pies.stage.slices}
          total={view.pies.stage.total}
          footnote={footnote}
          onSelect={(k) => tapThrough({ stage: k as StageKind })}
        />
        <SmallPieChart
          title={strings.trackMixTitle}
          headline={view.pies.track.headline}
          slices={view.pies.track.slices}
          total={view.pies.track.total}
          footnote={footnote}
          onSelect={(k) => tapThrough({ track: k as TrackKind })}
        />
        <SmallPieChart
          title={strings.sourceMixTitle}
          headline={view.pies.source.headline}
          slices={view.pies.source.slices}
          total={view.pies.source.total}
          footnote={footnote}
          onSelect={(k) => tapThrough({ sourceAccount: k as SourceAccountKind })}
        />
      </div>

      {/* CEO BRIEF — HERO 2x2 FIT VS ATTAINABILITY MATRIX */}
      <FitAttainabilityMatrix
        title={strings.matrixTitle}
        headline={view.matrix.headline}
        points={view.matrix.points}
        quadrantCounts={view.matrix.quadrantCounts}
        labels={{
          pursue: strings.quadPursue,
          quick: strings.quadQuick,
          stretch: strings.quadStretch,
          watch: strings.quadWatch,
        }}
        footnote={footnote}
        onSelectPoint={(id) => tapThrough({}, id)}
        onSelectQuadrant={(quadrant) => tapThrough({ quadrant })}
      />

      {/* COACH AUDIT (STANDING RISKS — only shown when live) */}
      {isLive && view.coachRisks.length > 0 && (
        <Card className="border-gold/40">
          <div className="flex items-center gap-2 label text-gold">
            <AlertTriangle size={14} /> {strings.coachAuditTitle} ({view.coachRisks.length})
          </div>
          <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {view.coachRisks.slice(0, 4).map((r) => (
              <li key={r.id} className="rounded-xl border border-border bg-card-solid p-3 text-xs">
                <p className="font-medium text-foreground">{r.headline}</p>
                <p className="mt-0.5 text-muted-foreground">{r.detail}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* AUTO-OPERATING GMAIL SYNC & MCP CONNECTOR PANEL (Shown when Live) */}
      {isLive && (
        <SyncConnectorPanel
          consent={consent}
          gmailStatus={gmailStatus}
          storageBackend={storageBackend}
          syncing={syncing}
          syncMessage={syncMessage}
          mcpToken={mcpToken}
          onOpenConsent={() => setConsentModalOpen(true)}
          onConnectGmail={handleConnectGmail}
          onSyncGmailNow={handleSyncGmailNow}
          onRevokeGmail={handleRevokeGmail}
          onGenerateMcpToken={handleGenerateMcpToken}
          onRevokeMcpToken={handleRevokeMcpToken}
        />
      )}

      {/* EXPAND / COLLAPSE COO OPERATIONS BUTTON */}
      <div className="flex justify-center pt-1">
        <Button
          variant="primary"
          onClick={() => setCooOpen((v) => !v)}
          className="min-h-[48px] px-7"
        >
          {cooOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          {cooOpen ? strings.collapseCoo : strings.expandCoo}
        </Button>
      </div>

      {/* EXPANDABLE COO OPERATIONS LAYER */}
      {cooOpen && (
        <CooOperations
          view={view}
          goal={activeState.goal}
          filters={filters}
          isLive={isLive}
          strings={strings}
          expandedRowId={expandedRowId}
          onSetExpandedRowId={setExpandedRowId}
          onChangeFilters={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
          onClearFilters={() => setFilters({})}
          onAddApplication={async (input) => {
            if (userIdentity) {
              const r = await callDashboardDb({ action: 'add_application', input });
              return { ok: Boolean(r?.ok), error: r?.data?.error, warnings: r?.data?.warnings };
            }
            try {
              const res = addApplication(liveState, input);
              setLiveState(res.state);
              return { ok: true, warnings: res.warnings };
            } catch (e: any) {
              return { ok: false, error: e?.message || 'Failed to add' };
            }
          }}
          onSetStage={async (id, stage, evidence) => {
            if (userIdentity) {
              await callDashboardDb({ action: 'set_stage', id, stage, confirmationEvidence: evidence });
            } else {
              setLiveState((prev) => setApplicationStage(prev, id, stage, evidence));
            }
          }}
          onLogFollowUp={async (id) => {
            if (userIdentity) {
              await callDashboardDb({ action: 'log_follow_up', id });
            } else {
              setLiveState((prev) => logFollowUpSent(prev, id));
            }
          }}
          onMarkUserActionDone={async (id) => {
            const patch = { userActionRequired: undefined, nextOwner: 'agent' as const, nextStep: 'Verified user action completed' };
            if (userIdentity) {
              await callDashboardDb({ action: 'update_application', id, patch });
            } else {
              setLiveState((prev) => updateApplication(prev, id, patch));
            }
          }}
          onDeleteApplication={async (id) => {
            if (userIdentity) {
              await callDashboardDb({ action: 'delete_application', id });
            } else {
              setLiveState((prev) => deleteApplication(prev, id));
            }
          }}
          onLogTouch={async (input) => {
            if (userIdentity) {
              const r = await callDashboardDb({ action: 'log_touch', input });
              return { ok: Boolean(r?.ok), error: r?.data?.error };
            }
            try {
              setLiveState((prev) => logTouch(prev, input));
              return { ok: true };
            } catch (e: any) {
              return { ok: false, error: e?.message || 'Failed to log touch' };
            }
          }}
          onSaveGoal={async (g: UserGoal) => {
            if (userIdentity) {
              await callDashboardDb({ action: 'save_goal', goal: g });
            } else {
              setLiveState((prev) => ({ ...prev, goal: g }));
            }
          }}
          onSeedImport={async (rawText) => {
            if (userIdentity) {
              const r = await callDashboardDb({ action: 'seed_from_tracker', rawText });
              return {
                imported: r?.data?.imported || 0,
                duplicatesSkipped: r?.data?.duplicatesSkipped || 0,
                blockedPii: r?.data?.blockedPii || 0,
                warnings: r?.data?.warnings || [],
              };
            }
            const res = seedFromTracker(liveState, rawText);
            setLiveState(res.state);
            return { imported: res.imported, duplicatesSkipped: res.duplicatesSkipped, blockedPii: res.blockedPii, warnings: res.warnings };
          }}
          onNavigate={(p) => go(p)}
        />
      )}

      {/* DPDP CONSENT & ONE-CLICK WITHDRAWAL MODAL */}
      <DpdpConsentModal
        open={consentModalOpen}
        onClose={() => setConsentModalOpen(false)}
        lang={lang}
        strings={strings}
        consent={consent}
        onTogglePurpose={handleTogglePurpose}
        onWithdrawAll={handleWithdrawAll}
        onExportJson={() => downloadFile(exportDashboardJson(liveState), 'application/json', `jobos-ceo-dashboard-${new Date().toISOString().slice(0, 10)}.json`)}
        onExportCsv={() => downloadFile(exportDashboardCsv(liveState), 'text/csv;charset=utf-8', `jobos-ceo-dashboard-${new Date().toISOString().slice(0, 10)}.csv`)}
        onEraseAll={handleEraseAll}
      />
    </div>
  );
}
