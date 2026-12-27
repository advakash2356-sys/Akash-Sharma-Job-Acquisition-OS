// Job Tracking Method — CEO Brief (Default, 30 seconds) + COO Operations (Expandable).
// Free forever, no login required to learn the method; activates live once Profile + DPDP Consent are granted.
// Includes auto-operating Gmail Read-Only Sync, MCP/Agent Connector, bilingual EN/HI, and Voice Summary.
// Akash Sync Agent.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck, Volume2, VolumeX, ChevronDown, ChevronUp, AlertTriangle,
  CheckCircle2, Languages, Clock, Sparkles, Lock,
} from 'lucide-react';
import { useApp } from '../lib/state';
import { Button } from '../components/ui';
import {
  CEO_STORAGE_KEY,
  EMPTY_CEO_STATE,
  SAMPLE_PREVIEW_STATE,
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
  INITIAL_DPDP_CONSENT,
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

function loadCeoState(): CeoDashboardState {
  try {
    const raw = localStorage.getItem(CEO_STORAGE_KEY);
    if (!raw) return EMPTY_CEO_STATE;
    const parsed = JSON.parse(raw);
    return {
      applications: Array.isArray(parsed.applications) ? parsed.applications : [],
      touches: Array.isArray(parsed.touches) ? parsed.touches : [],
      goal: { ...EMPTY_CEO_STATE.goal, ...(parsed.goal || {}), dailyTargets: { ...EMPTY_CEO_STATE.goal.dailyTargets, ...(parsed.goal?.dailyTargets || {}) } },
      lastSyncedAt: parsed.lastSyncedAt,
      syncSource: parsed.syncSource,
    };
  } catch {
    return EMPTY_CEO_STATE;
  }
}

export default function Overview() {
  const { profile, jobs, go } = useApp();
  const [lang, setLang] = useState<Lang>('en');
  const strings = CEO_STRINGS[lang];

  const [consent, setConsent] = useState<DpdpConsentState>(() => loadDpdpConsent());
  const [liveState, setLiveState] = useState<CeoDashboardState>(() => loadCeoState());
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

  // Persist liveState only when DPDP tracking consent is active
  useEffect(() => {
    if (!consent.purposes.tracking.given) return;
    try { localStorage.setItem(CEO_STORAGE_KEY, JSON.stringify(liveState)); } catch { /* ignore */ }
  }, [liveState, consent.purposes.tracking.given]);

  // Bridge existing JobOS tracker jobs into CEO Dashboard when live
  useEffect(() => {
    if (!isLive || jobs.length === 0) return;
    setLiveState((prev) => syncFromJobOsJobs(prev, jobs));
  }, [isLive, jobs]);

  // Sync filters to URL query params
  useEffect(() => { writeFiltersToUrl(filters); }, [filters]);

  const activeState = isLive ? liveState : SAMPLE_PREVIEW_STATE;
  const view = useMemo(() => getDashboard(activeState, filters), [activeState, filters]);

  const footnote = isLive
    ? `Source: JobOS Tracker (${activeState.syncSource || 'live'}) · As of ${view.asOfDate}`
    : `Sample preview dataset (learn the method free) · As of ${view.asOfDate}`;

  // Run Gmail sync against /api/gmail-sync/run
  const handleSyncGmailNow = useCallback(async () => {
    if (!consent.purposes.gmailSync.given) return;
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
      let added = 0;
      let dupes = 0;
      setLiveState((prev) => {
        let cur = prev;
        for (const item of items) {
          try {
            const res = addApplication(cur, {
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
            }, data.syncedAt);
            if (res.duplicate) dupes++;
            else { cur = res.state; added++; }
          } catch {
            // skip PII-flagged rows
          }
        }
        return { ...cur, lastSyncedAt: data.syncedAt || new Date().toISOString(), syncSource: 'Gmail Read-Only Auto-Sync' };
      });
      setSyncMessage(`Synced ${data.scannedMessages || 0} email(s): ${added} new role(s), ${dupes} deduped.`);
    } catch {
      setSyncMessage('Network error during Gmail sync.');
    } finally {
      setSyncing(false);
    }
  }, [consent.purposes.gmailSync.given]);

  // Fetch Gmail connection status & auto-operate sync on load when >15m stale
  useEffect(() => {
    if (!isLive) return;
    let cancelled = false;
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

  // Handlers for Gmail OAuth & MCP Token
  const handleConnectGmail = async () => {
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
    setConsent((prev) => {
      const next = setPurposeConsent(prev, 'gmailSync', false);
      saveDpdpConsent(next);
      return next;
    });
  };

  const handleGenerateMcpToken = async (rotate: boolean) => {
    const r = await fetch('/api/mcp/job-tracker', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-DPDP-MCP-Consent': 'granted' },
      body: JSON.stringify({
        action: 'generate_token',
        consentGranted: true,
        subject: (profile.email || 'workspace').split('@')[0],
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
        body: JSON.stringify({ action: 'revoke_token', token: mcpToken }),
      }).catch(() => {});
    }
    setMcpToken('');
    try { sessionStorage.removeItem(MCP_TOKEN_STORAGE); } catch { /* ignore */ }
  };

  // DPDP Consent Handlers
  const handleTogglePurpose = async (purpose: DpdpPurpose, nextVal: boolean) => {
    if (!nextVal && purpose === 'gmailSync') {
      await fetch('/api/gmail-sync/revoke', { method: 'POST' }).catch(() => {});
      setGmailStatus((s) => ({ ...s, connected: false }));
    }
    if (!nextVal && purpose === 'mcpSync') {
      await handleRevokeMcpToken();
    }
    setConsent((prev) => {
      const next = setPurposeConsent(prev, purpose, nextVal);
      saveDpdpConsent(next);
      return next;
    });
  };

  const handleWithdrawAll = async () => {
    await fetch('/api/gmail-sync/revoke', { method: 'POST' }).catch(() => {});
    await handleRevokeMcpToken();
    setGmailStatus((s) => ({ ...s, connected: false }));
    setSyncMessage('All consents withdrawn and sync tokens revoked.');
    setConsent((prev) => {
      const next = withdrawAllConsents(prev);
      saveDpdpConsent(next);
      return next;
    });
  };

  const handleEraseAll = async () => {
    await fetch('/api/gmail-sync/revoke', { method: 'POST' }).catch(() => {});
    await handleRevokeMcpToken();
    setGmailStatus((s) => ({ ...s, connected: false }));
    setLiveState(EMPTY_CEO_STATE);
    try { localStorage.removeItem(CEO_STORAGE_KEY); } catch { /* ignore */ }
    setConsent((prev) => {
      const next = recordErasure(prev);
      saveDpdpConsent(next);
      return next;
    });
  };

  // Export Helpers
  const downloadFile = (content: string, mime: string, name: string) => {
    const blob = new Blob([content], { type: mime });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  // Voice-Friendly CEO Brief Summary (Web Speech API)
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

  // Tap-through helper: clicking any CEO tile opens COO Operations pre-filtered
  const tapThrough = (patch: Partial<DashboardFilters>, rowId?: string) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    if (rowId) setExpandedRowId(rowId);
    setCooOpen(true);
  };

  return (
    <div className="space-y-5 pb-12">
      {/* Analyst-Report Navy Header */}
      <header className="rounded-3xl bg-[#0F1E36] p-6 text-white shadow-sm sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-[#7DD3D6]">
              {strings.eyebrow}
            </p>
            <h1 className="mt-1.5 text-3xl font-bold tracking-tight sm:text-4xl">{strings.title}</h1>
            <p className="mt-2 text-sm text-slate-300">{strings.subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setLang((l) => (l === 'en' ? 'hi' : 'en'))}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
            >
              <Languages size={15} /> {lang === 'en' ? 'हिन्दी' : 'English'}
            </button>
            <button
              type="button"
              onClick={toggleSpeak}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
            >
              {speaking ? <VolumeX size={15} /> : <Volume2 size={15} />}
              {speaking ? strings.stopReading : strings.readAloud}
            </button>
            <button
              type="button"
              onClick={() => setConsentModalOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#1D6F72] px-3.5 text-xs font-semibold text-white hover:bg-[#175B5E] cursor-pointer"
            >
              <ShieldCheck size={15} /> {strings.privacyBtn}
            </button>
          </div>
        </div>

        {/* Status Bar: Sample vs Live + Last Synced Stamp */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-3 text-xs">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold ${isLive ? 'bg-emerald-500/20 text-emerald-200' : 'bg-amber-400/20 text-amber-200'}`}>
            {isLive ? <CheckCircle2 size={14} /> : <Sparkles size={14} />}
            {isLive ? strings.liveBadge : strings.sampleBadge}
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-300 tabular-nums">
            <Clock size={13} />
            {strings.lastSynced}: {view.lastSyncedAt ? new Date(view.lastSyncedAt).toLocaleString() : strings.neverSynced}
          </span>
        </div>
      </header>

      {/* 2-Step Activation Card (Shown whenever Profile or DPDP Tracking Consent is incomplete) */}
      {!isLive && (
        <section className="rounded-2xl border-2 border-[#1D6F72]/40 bg-white p-5 shadow-xs dark:bg-slate-900/90">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#1D6F72]">
                <Lock size={14} /> Profile &amp; DPDP Consent Gate
              </div>
              <h2 className="mt-1 text-lg font-bold text-[#0F1E36] dark:text-slate-100">{strings.activateTitle}</h2>
              <ul className="mt-2 space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={16} className={profileReady ? 'text-emerald-600' : 'text-slate-300'} />
                  <span className={profileReady ? 'line-through text-slate-500' : 'font-medium'}>{strings.step1Profile}</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={16} className={consent.purposes.tracking.given ? 'text-emerald-600' : 'text-slate-300'} />
                  <span className={consent.purposes.tracking.given ? 'line-through text-slate-500' : 'font-medium'}>{strings.step2Consent}</span>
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
        </section>
      )}

      {/* CEO BRIEF — ONE VERDICT LINE */}
      <section className="rounded-2xl border-l-4 border-[#1D6F72] border-y border-r border-slate-200 bg-white px-5 py-4 shadow-xs dark:border-y-slate-800 dark:border-r-slate-800 dark:bg-slate-900/90">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">CEO Verdict · 30-Second Brief</div>
        <p className="mt-1 text-base font-semibold leading-snug text-[#0F1E36] dark:text-slate-100">
          {view.verdictLine}
        </p>
      </section>

      {/* CEO BRIEF — FOUR KPI BOXES (All tap-through to COO Operations) */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => tapThrough({ stage: '' })}
          className="min-h-[112px] rounded-2xl border border-slate-200/90 bg-white p-4 text-left shadow-xs transition-colors hover:border-[#1D6F72] dark:border-slate-800 dark:bg-slate-900/90 cursor-pointer"
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{strings.kpiTracked}</div>
          <div className="mt-1 text-3xl font-bold tabular-nums text-[#0F1E36] dark:text-slate-100">
            {view.kpis.trackedVerified}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            Verified applied · {view.kpis.queuedCount} queued (excluded from rates)
          </div>
        </button>

        <button
          type="button"
          onClick={() => tapThrough({ stage: 'interview' })}
          className="min-h-[112px] rounded-2xl border border-slate-200/90 bg-white p-4 text-left shadow-xs transition-colors hover:border-[#1D6F72] dark:border-slate-800 dark:bg-slate-900/90 cursor-pointer"
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{strings.kpiInterview}</div>
          <div className="mt-1 text-3xl font-bold tabular-nums text-[#1D6F72]">
            {view.kpis.inInterview}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            Active screening + interview loops
          </div>
        </button>

        <button
          type="button"
          onClick={() => tapThrough({ stage: 'applied' })}
          className="min-h-[112px] rounded-2xl border border-slate-200/90 bg-white p-4 text-left shadow-xs transition-colors hover:border-[#1D6F72] dark:border-slate-800 dark:bg-slate-900/90 cursor-pointer"
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{strings.kpiResponse}</div>
          <div className="mt-1 text-3xl font-bold tabular-nums text-[#0F1E36] dark:text-slate-100">
            {view.kpis.responseRatePct}%
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            n={view.kpis.respondedCount}/{view.kpis.responseDenominator} ·{' '}
            {view.kpis.responseTargetPct != null
              ? `${view.kpis.responseDeltaPct! >= 0 ? '+' : ''}${view.kpis.responseDeltaPct}% vs ${view.kpis.responseTargetPct}% target`
              : strings.noTargetSet}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setCooOpen(true)}
          className="min-h-[112px] rounded-2xl border border-slate-200/90 bg-white p-4 text-left shadow-xs transition-colors hover:border-[#1D6F72] dark:border-slate-800 dark:bg-slate-900/90 cursor-pointer"
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{strings.kpiActionsDue}</div>
          <div className={`mt-1 text-3xl font-bold tabular-nums ${view.kpis.overdueCount > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-[#0F1E36] dark:text-slate-100'}`}>
            {view.kpis.actionsDueCount}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {view.kpis.overdueCount} overdue · {view.kpis.actionsDueCount - view.kpis.overdueCount} due today
          </div>
        </button>
      </div>

      {/* CEO BRIEF — THREE PLAIN STATUS LINES */}
      <section className="grid gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/90 md:grid-cols-3">
        <div className="border-b border-slate-100 pb-3 md:border-b-0 md:border-r md:pb-0 md:pr-3 dark:border-slate-800">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#1D6F72]">{strings.whatRunning}</div>
          <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{view.statusLines.whatIsRunning}</p>
        </div>
        <div className="border-b border-slate-100 pb-3 md:border-b-0 md:border-r md:pb-0 md:pr-3 dark:border-slate-800">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#1D6F72]">{strings.howRunning}</div>
          <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{view.statusLines.howItIsRunning}</p>
        </div>
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#1D6F72]">{strings.whatNeeded}</div>
          <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{view.statusLines.whatIsNeeded}</p>
        </div>
      </section>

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

      {/* COACH AUDIT (STANDING RISKS) */}
      {view.coachRisks.length > 0 && (
        <section className="rounded-2xl border border-amber-200/90 bg-amber-50/40 p-4 dark:border-amber-900/40 dark:bg-amber-950/20">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-900 dark:text-amber-300">
            <AlertTriangle size={14} /> {strings.coachAuditTitle} ({view.coachRisks.length})
          </div>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {view.coachRisks.slice(0, 4).map((r) => (
              <li key={r.id} className="rounded-xl border border-amber-200/70 bg-white/90 p-3 text-xs dark:border-amber-900/40 dark:bg-slate-900/80">
                <p className="font-semibold text-[#0F1E36] dark:text-slate-100">{r.headline}</p>
                <p className="mt-0.5 text-slate-600 dark:text-slate-400">{r.detail}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* AUTO-OPERATING GMAIL SYNC & MCP CONNECTOR PANEL (Shown when Live) */}
      {isLive && (
        <SyncConnectorPanel
          consent={consent}
          gmailStatus={gmailStatus}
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
        <button
          type="button"
          onClick={() => setCooOpen((v) => !v)}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border-2 border-[#0F1E36] bg-[#0F1E36] px-6 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#192F52] cursor-pointer"
        >
          {cooOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          {cooOpen ? strings.collapseCoo : strings.expandCoo}
        </button>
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
          onAddApplication={(input) => {
            try {
              const res = addApplication(liveState, input);
              setLiveState(res.state);
              return { ok: true, warnings: res.warnings };
            } catch (e: any) {
              return { ok: false, error: e?.message || 'Failed to add' };
            }
          }}
          onSetStage={(id, stage, evidence) => setLiveState((prev) => setApplicationStage(prev, id, stage, evidence))}
          onLogFollowUp={(id) => setLiveState((prev) => logFollowUpSent(prev, id))}
          onMarkUserActionDone={(id) => setLiveState((prev) => updateApplication(prev, id, { userActionRequired: undefined, nextOwner: 'agent', nextStep: 'Verified user action completed' }))}
          onDeleteApplication={(id) => setLiveState((prev) => deleteApplication(prev, id))}
          onLogTouch={(input) => {
            try {
              setLiveState((prev) => logTouch(prev, input));
              return { ok: true };
            } catch (e: any) {
              return { ok: false, error: e?.message || 'Failed to log touch' };
            }
          }}
          onSaveGoal={(g: UserGoal) => setLiveState((prev) => ({ ...prev, goal: g }))}
          onSeedImport={(raw) => {
            const res = seedFromTracker(liveState, raw);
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
