// Expandable COO Operations Layer — Native JobOS Momentum design tokens.
// Zero fake data; shows honest 0 empty states until real verified applications are logged or synced.
// Akash Sync Agent.

import React, { useState } from 'react';
import {
  Plus, Upload, Target, Handshake, ShieldAlert, FileSearch,
  ChevronDown, ChevronRight, ExternalLink, Trash2, AlertTriangle, CheckCircle2,
} from 'lucide-react';
import { Badge, Button, Card, Dialog, Input } from '../ui';
import {
  OWNER_KINDS,
  SOURCE_ACCOUNT_KINDS,
  STAGE_KINDS,
  TRACK_KINDS,
  type ActionItem,
  type CeoApplication,
  type DashboardFilters,
  type DashboardView,
  type OwnerKind,
  type SourceAccountKind,
  type StageKind,
  type TrackKind,
  type UserGoal,
} from '../../lib/ceoDashboard';
import type { CeoStrings } from '../../lib/ceoI18n';
import { CategoryTargetBars, FunnelChart, WeeklyTrendChart } from './CeoCharts';

export function CooOperations({
  view,
  goal,
  filters,
  isLive,
  strings,
  expandedRowId,
  onSetExpandedRowId,
  onChangeFilters,
  onClearFilters,
  onAddApplication,
  onSetStage,
  onLogFollowUp,
  onMarkUserActionDone,
  onDeleteApplication,
  onLogTouch,
  onSaveGoal,
  onSeedImport,
  onNavigate,
}: {
  view: DashboardView;
  goal: UserGoal;
  filters: DashboardFilters;
  isLive: boolean;
  strings: CeoStrings;
  expandedRowId: string | null;
  onSetExpandedRowId: (id: string | null) => void;
  onChangeFilters: (patch: Partial<DashboardFilters>) => void;
  onClearFilters: () => void;
  onAddApplication: (input: Omit<CeoApplication, 'id' | 'updatedAt' | 'belowSalaryFloor'>) => Promise<{ ok: boolean; error?: string; warnings?: string[] }>;
  onSetStage: (id: string, stage: StageKind, evidence?: string) => Promise<void>;
  onLogFollowUp: (id: string) => Promise<void>;
  onMarkUserActionDone: (id: string) => Promise<void>;
  onDeleteApplication: (id: string) => Promise<void>;
  onLogTouch: (input: { kind: 'referral' | 'recruiter' | 'profile_upgrade'; company?: string; contact?: string; date: string; notes: string }) => Promise<{ ok: boolean; error?: string }>;
  onSaveGoal: (goal: UserGoal) => Promise<void>;
  onSeedImport: (rawText: string) => Promise<{ imported: number; duplicatesSkipped: number; blockedPii: number; warnings: string[] }>;
  onNavigate: (page: 'scam-shield' | 'offer-shield') => void;
}) {
  const [modal, setModal] = useState<'add' | 'touch' | 'goal' | 'import' | null>(null);
  const [feedback, setFeedback] = useState<string>('');
  const [busy, setBusy] = useState(false);

  // Add Application form state
  const [fCompany, setFCompany] = useState('');
  const [fRole, setFRole] = useState('');
  const [fLocation, setFLocation] = useState('Remote / India');
  const [fTrack, setFTrack] = useState<TrackKind>('grounded');
  const [fStage, setFStage] = useState<StageKind>('applied');
  const [fSourceAccount, setFSourceAccount] = useState<SourceAccountKind>('user');
  const [fSource, setFSource] = useState('Official careers page');
  const [fEvidence, setFEvidence] = useState('');
  const [fSalary, setFSalary] = useState('');
  const [fScore, setFScore] = useState('');
  const [fAtt, setFAtt] = useState('');
  const [fLink, setFLink] = useState('');
  const [fResume, setFResume] = useState('');
  const [fNotes, setFNotes] = useState('');

  // Touch form state
  const [tKind, setTKind] = useState<'referral' | 'recruiter' | 'profile_upgrade'>('referral');
  const [tCompany, setTCompany] = useState('');
  const [tContact, setTContact] = useState('');
  const [tNotes, setTNotes] = useState('');

  // Goal form state
  const [gTargetSalary, setGTargetSalary] = useState(goal.targetSalaryLpa ? String(goal.targetSalaryLpa) : '');
  const [gFloorSalary, setGFloorSalary] = useState(goal.salaryFloorLpa ? String(goal.salaryFloorLpa) : '');
  const [gRespTarget, setGRespTarget] = useState(goal.responseRateTargetPct ? String(goal.responseRateTargetPct) : '25');
  const [gGrounded, setGGrounded] = useState(String(goal.dailyTargets.grounded));
  const [gStretch, setGStretch] = useState(String(goal.dailyTargets.stretch));
  const [gStartup, setGStartup] = useState(String(goal.dailyTargets.startup));
  const [gWildcard, setGWildcard] = useState(String(goal.dailyTargets.wildcard));
  const [gWorkAuth, setGWorkAuth] = useState(Boolean(goal.workAuthConfirmed));

  // Import state
  const [importText, setImportText] = useState('');

  const footnote = `Source: JobOS Live Database · As of ${view.asOfDate}`;
  const hasFilter = Boolean(filters.track || filters.stage || filters.sourceAccount || filters.nextOwner || filters.quadrant);

  const selectCls = 'min-h-[44px] rounded-xl border border-border bg-card-solid px-3 text-xs font-medium text-foreground focus:border-primary';

  const submitAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await onAddApplication({
        company: fCompany,
        role: fRole,
        location: fLocation,
        track: fTrack,
        stage: fStage,
        sourceAccount: fSourceAccount,
        source: fSource,
        nextStep: fStage === 'queued' ? 'Submit on official portal & save confirmation' : 'Check for reply on Day 4',
        nextOwner: fStage === 'queued' ? 'user' : 'agent',
        score: fScore ? Number(fScore) : undefined,
        attainability: fAtt ? Number(fAtt) : undefined,
        salaryLpa: fSalary ? Number(fSalary) : undefined,
        resumeVersion: fResume || undefined,
        link: fLink || undefined,
        confirmationEvidence: fEvidence || undefined,
        notes: fNotes,
      });
      if (!res.ok) {
        setFeedback(res.error || 'Could not add application.');
        return;
      }
      setFeedback(res.warnings?.length ? res.warnings.join(' ') : 'Application saved to live database.');
      setFCompany(''); setFRole(''); setFEvidence(''); setFLink(''); setFNotes('');
      setModal(null);
    } finally {
      setBusy(false);
    }
  };

  const submitTouch = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await onLogTouch({
        kind: tKind,
        company: tCompany,
        contact: tContact,
        date: new Date().toISOString().slice(0, 10),
        notes: tNotes,
      });
      if (!res.ok) {
        setFeedback(res.error || 'Could not log touch.');
        return;
      }
      setFeedback('Weekly touch saved to live database.');
      setTCompany(''); setTContact(''); setTNotes('');
      setModal(null);
    } finally {
      setBusy(false);
    }
  };

  const submitGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onSaveGoal({
        ...goal,
        targetSalaryLpa: gTargetSalary ? Number(gTargetSalary) : undefined,
        salaryFloorLpa: gFloorSalary ? Number(gFloorSalary) : undefined,
        responseRateTargetPct: gRespTarget ? Number(gRespTarget) : undefined,
        dailyTargets: {
          grounded: Math.max(0, Number(gGrounded) || 0),
          stretch: Math.max(0, Number(gStretch) || 0),
          startup: Math.max(0, Number(gStartup) || 0),
          wildcard: Math.max(0, Number(gWildcard) || 0),
        },
        workAuthConfirmed: gWorkAuth,
      });
      setFeedback('Goals & salary floor saved.');
      setModal(null);
    } finally {
      setBusy(false);
    }
  };

  const submitImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await onSeedImport(importText);
      setFeedback(`Imported ${res.imported} row(s), skipped ${res.duplicatesSkipped} duplicate(s), blocked ${res.blockedPii} PII row(s).`);
      setImportText('');
      setModal(null);
    } finally {
      setBusy(false);
    }
  };

  const renderActionGroup = (title: string, items: ActionItem[], emptyText: string, groupKey: 'owner' | 'waiting' | 'user') => (
    <div className="rounded-2xl border border-border bg-muted p-4">
      <div className="mb-2.5 flex items-center justify-between">
        <h4 className="label text-foreground">{title}</h4>
        <Badge tone={items.length > 0 ? 'primary' : 'muted'}>
          <span className="font-mono tabular-nums">n={items.length}</span>
        </Badge>
      </div>
      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground">{emptyText}</p>
      ) : (
        <ul className="space-y-2.5">
          {items.map((item) => (
            <li key={item.application.id} className="rounded-xl border border-border bg-card-solid p-3 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium text-foreground">
                    {item.application.company} — {item.application.role}
                  </p>
                  <p className="mt-0.5 text-muted-foreground">
                    <b>Last:</b> {item.lastEvent}
                  </p>
                  <p className="mt-0.5 text-foreground">
                    <b>Next ({item.application.nextOwner}):</b> {item.application.nextStep}
                  </p>
                </div>
                <Badge tone={item.overdue ? 'danger' : 'gold'}>
                  <span className="font-mono tabular-nums">Due {item.dueDate} · {item.reason}</span>
                </Badge>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <Button size="sm" variant="ghost" onClick={() => onSetExpandedRowId(item.application.id)} className="min-h-[36px] text-xs">
                  {strings.btnViewDetail}
                </Button>
                {isLive && groupKey === 'owner' && (
                  <Button size="sm" variant="outline" onClick={() => void onLogFollowUp(item.application.id)} className="min-h-[36px] text-xs">
                    {strings.btnLogFollowUp}
                  </Button>
                )}
                {isLive && groupKey === 'user' && (
                  <Button size="sm" variant="outline" onClick={() => void onMarkUserActionDone(item.application.id)} className="min-h-[36px] text-xs">
                    {strings.btnMarkResolved}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <div className="mt-6 space-y-5 border-t border-border pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="label text-primary">Expandable Layer</p>
          <h2 className="mt-0.5 text-3xl text-foreground">{strings.cooTitle}</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {isLive && (
            <>
              <Button size="sm" variant="primary" onClick={() => setModal('add')} className="min-h-[44px]">
                <Plus size={15} /> {strings.addAppBtn}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setModal('touch')} className="min-h-[44px]">
                <Handshake size={15} /> {strings.logTouchBtn}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setModal('goal')} className="min-h-[44px]">
                <Target size={15} /> {strings.goalBtn}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setModal('import')} className="min-h-[44px]">
                <Upload size={15} /> {strings.importBtn}
              </Button>
            </>
          )}
          <Button size="sm" variant="ghost" onClick={() => onNavigate('scam-shield')} className="min-h-[44px]">
            <ShieldAlert size={15} className="text-gold" /> {strings.scamShieldCta}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onNavigate('offer-shield')} className="min-h-[44px]">
            <FileSearch size={15} className="text-primary" /> {strings.offerShieldCta}
          </Button>
        </div>
      </div>

      {feedback && (
        <div className="flex items-center justify-between rounded-2xl border border-primary/25 bg-accent px-4 py-2.5 text-xs font-medium text-foreground">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback('')} className="text-muted-foreground hover:text-foreground cursor-pointer">✕</button>
        </div>
      )}

      {/* Cross-Filter Slicers */}
      <Card>
        <div className="mb-3 flex items-center justify-between">
          <span className="label text-muted-foreground">
            {strings.slicersTitle} · Showing <span className="font-mono tabular-nums text-foreground">{view.filteredCount}/{view.totalRowCount}</span>
          </span>
          {hasFilter && (
            <button type="button" onClick={onClearFilters} className="text-xs font-medium text-primary hover:underline cursor-pointer">
              {strings.clearFilters}
            </button>
          )}
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <select aria-label="Filter by Track" value={filters.track || ''} onChange={(e) => onChangeFilters({ track: e.target.value as TrackKind | '' })} className={selectCls}>
            <option value="">All Tracks</option>
            {TRACK_KINDS.map((t) => <option key={t} value={t}>{t.toUpperCase()}</option>)}
          </select>

          <select aria-label="Filter by Stage" value={filters.stage || ''} onChange={(e) => onChangeFilters({ stage: e.target.value as StageKind | '' })} className={selectCls}>
            <option value="">All Stages</option>
            {STAGE_KINDS.map((s) => <option key={s} value={s}>{s.toUpperCase()}</option>)}
          </select>

          <select aria-label="Filter by Source Account" value={filters.sourceAccount || ''} onChange={(e) => onChangeFilters({ sourceAccount: e.target.value as SourceAccountKind | '' })} className={selectCls}>
            <option value="">All Sources</option>
            {SOURCE_ACCOUNT_KINDS.map((s) => <option key={s} value={s}>{s.replace('_', ' ').toUpperCase()}</option>)}
          </select>

          <select aria-label="Filter by Owner" value={filters.nextOwner || ''} onChange={(e) => onChangeFilters({ nextOwner: e.target.value as OwnerKind | '' })} className={selectCls}>
            <option value="">All Owners</option>
            {OWNER_KINDS.map((o) => <option key={o} value={o}>{o.toUpperCase()}</option>)}
          </select>
        </div>
      </Card>

      {/* COO Analytical Charts */}
      <div className="grid gap-4 lg:grid-cols-3">
        <FunnelChart title={strings.funnelTitle} steps={view.funnel} footnote={footnote} onSelectStage={(stage) => onChangeFilters({ stage })} />
        <CategoryTargetBars title={strings.categoryTargetTitle} rows={view.categoryVsTarget} footnote={footnote} onSelectTrack={(track) => onChangeFilters({ track })} />
        <WeeklyTrendChart title={strings.weeklyTrendTitle} points={view.weeklyTrend} footnote={footnote} />
      </div>

      {/* Action Needed (3 Plain Groups) */}
      <Card>
        <div className="mb-3">
          <div className="label text-muted-foreground">{strings.actionNeededTitle}</div>
          <p className="mt-1 text-xs text-muted-foreground">
            Buttons say exactly what they do — clicking in the dashboard never silently sends email. Cadence stops after Day 4 and Day 10.
          </p>
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          {renderActionGroup(strings.groupOwnerTodo, view.actions.ownerTodo, '0 actions due today or overdue.', 'owner')}
          {renderActionGroup(strings.groupWaiting, view.actions.waitingRecruiter, '0 active recruiter waits.', 'waiting')}
          {renderActionGroup(strings.groupUserClick, view.actions.userClick, '0 portal logins, CAPTCHAs, or decisions pending.', 'user')}
        </div>
      </Card>

      {/* Drill-Down Table */}
      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-medium text-foreground">
            {strings.drillDownTitle} (<span className="font-mono text-sm tabular-nums text-muted-foreground">n={view.rows.length}</span>)
          </h3>
          {view.aggregateBatches.length > 0 && (
            <Badge tone="gold">
              +{view.aggregateBatches.reduce((s, b) => s + b.count, 0)} unverified aggregate rows (excluded from rates)
            </Badge>
          )}
        </div>

        {view.rows.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border py-10 text-center">
            <p className="font-mono text-2xl tabular-nums text-muted-foreground">0</p>
            <p className="mt-1 text-xs text-muted-foreground">
              No tracked applications in the current view. Connect Gmail/MCP, import your tracker, or add a verified application.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  <th className="py-2.5 pr-2">Company &amp; Role</th>
                  <th className="py-2.5 px-2">Track</th>
                  <th className="py-2.5 px-2">Stage</th>
                  <th className="py-2.5 px-2">Fit / Att</th>
                  <th className="py-2.5 px-2">Salary</th>
                  <th className="py-2.5 px-2">Applied / Next Due</th>
                  <th className="py-2.5 pl-2 text-right">Owner</th>
                </tr>
              </thead>
              <tbody>
                {view.rows.map((row) => {
                  const open = expandedRowId === row.id;
                  return (
                    <React.Fragment key={row.id}>
                      <tr
                        onClick={() => onSetExpandedRowId(open ? null : row.id)}
                        className="border-b border-border hover:bg-muted cursor-pointer"
                      >
                        <td className="py-3 pr-2">
                          <div className="flex items-start gap-1.5">
                            {open ? <ChevronDown size={15} className="mt-0.5 shrink-0 text-muted-foreground" /> : <ChevronRight size={15} className="mt-0.5 shrink-0 text-muted-foreground" />}
                            <div>
                              <div className="font-medium text-foreground">{row.company}</div>
                              <div className="text-muted-foreground">{row.role} · {row.location}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-2 capitalize font-medium text-foreground">{row.track}</td>
                        <td className="py-3 px-2">
                          <Badge tone={row.stage === 'interview' || row.stage === 'offer' ? 'primary' : row.stage === 'rejected' ? 'danger' : 'muted'}>
                            <span className="inline-flex items-center gap-1 capitalize">
                              {row.confirmationEvidence && row.stage !== 'queued' && <CheckCircle2 size={11} />}
                              {row.stage}
                            </span>
                          </Badge>
                        </td>
                        <td className="py-3 px-2 font-mono tabular-nums text-foreground">
                          {row.score != null ? `${row.score}` : '—'} / {row.attainability != null ? `${row.attainability}` : '—'}
                        </td>
                        <td className="py-3 px-2 font-mono tabular-nums">
                          {row.salaryLpa ? (
                            <span className={row.belowSalaryFloor ? 'font-medium text-danger' : 'text-foreground'}>
                              ₹{row.salaryLpa} LPA {row.belowSalaryFloor && <AlertTriangle size={12} className="inline" />}
                            </span>
                          ) : '—'}
                        </td>
                        <td className="py-3 px-2 font-mono tabular-nums text-muted-foreground">
                          <div>{row.appliedOn || 'Queued'}</div>
                          {row.followUpOn && <div className="text-[11px] text-primary">Due {row.followUpOn}</div>}
                        </td>
                        <td className="py-3 pl-2 text-right capitalize text-muted-foreground">{row.nextOwner}</td>
                      </tr>
                      {open && (
                        <tr className="border-b border-border bg-muted">
                          <td colSpan={7} className="p-4">
                            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs text-foreground">
                              <div><b>Source Account:</b> {row.sourceAccount.replace('_', ' ')}</div>
                              <div><b>Source:</b> {row.source}</div>
                              <div><b>Resume Version:</b> {row.resumeVersion || '—'}</div>
                              <div className="sm:col-span-2"><b>Confirmation Evidence:</b> {row.confirmationEvidence || 'None yet (Golden Rule 1: queued until confirmed)'}</div>
                              <div><b>Follow-ups Sent:</b> <span className="font-mono">{row.followUpsSent || 0} / 2</span></div>
                              <div className="sm:col-span-3"><b>Next Step:</b> {row.nextStep}</div>
                              <div className="sm:col-span-3"><b>Notes:</b> {row.notes || '—'}</div>
                            </div>
                            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                              {row.link && (
                                <a
                                  href={row.link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-border bg-card-solid px-3 text-xs font-medium text-primary hover:underline"
                                >
                                  Open Official Link <ExternalLink size={12} />
                                </a>
                              )}
                              {isLive && (
                                <>
                                  <select
                                    aria-label="Update stage"
                                    value={row.stage}
                                    onChange={(e) => {
                                      const nextStage = e.target.value as StageKind;
                                      const ev = nextStage === 'applied' && !row.confirmationEvidence
                                        ? `Confirmed manually on ${new Date().toISOString().slice(0, 10)}`
                                        : row.confirmationEvidence;
                                      void onSetStage(row.id, nextStage, ev);
                                    }}
                                    className="min-h-[36px] rounded-full border border-border bg-card-solid px-3 text-xs font-medium text-foreground"
                                  >
                                    {STAGE_KINDS.map((s) => <option key={s} value={s}>Stage: {s}</option>)}
                                  </select>
                                  <Button size="sm" variant="outline" onClick={() => void onLogFollowUp(row.id)} className="min-h-[36px] text-xs">
                                    {strings.btnLogFollowUp}
                                  </Button>
                                  <Button size="sm" variant="ghost" onClick={() => void onDeleteApplication(row.id)} className="min-h-[36px] text-xs text-danger">
                                    <Trash2 size={13} /> Delete
                                  </Button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Add Application Modal */}
      <Dialog open={modal === 'add'} onClose={() => setModal(null)} title="Add Application (Saved to Live Database)" wide>
        <form onSubmit={(e) => void submitAdd(e)} className="grid gap-3 sm:grid-cols-2">
          <Input required placeholder="Company *" value={fCompany} onChange={(e) => setFCompany(e.target.value)} />
          <Input required placeholder="Role Title *" value={fRole} onChange={(e) => setFRole(e.target.value)} />
          <Input placeholder="Location" value={fLocation} onChange={(e) => setFLocation(e.target.value)} />
          <Input placeholder="Source (e.g. Official portal, Referral)" value={fSource} onChange={(e) => setFSource(e.target.value)} />
          <select value={fTrack} onChange={(e) => setFTrack(e.target.value as TrackKind)} className={selectCls}>
            {TRACK_KINDS.map((t) => <option key={t} value={t}>Track: {t}</option>)}
          </select>
          <select value={fStage} onChange={(e) => setFStage(e.target.value as StageKind)} className={selectCls}>
            {STAGE_KINDS.map((s) => <option key={s} value={s}>Stage: {s}</option>)}
          </select>
          <select value={fSourceAccount} onChange={(e) => setFSourceAccount(e.target.value as SourceAccountKind)} className={selectCls}>
            {SOURCE_ACCOUNT_KINDS.map((s) => <option key={s} value={s}>Applied by: {s.replace('_', ' ')}</option>)}
          </select>
          <Input type="number" placeholder="Salary / Ask (LPA)" value={fSalary} onChange={(e) => setFSalary(e.target.value)} />
          <Input type="number" min={0} max={100} placeholder="Fit Score (0-100, optional)" value={fScore} onChange={(e) => setFScore(e.target.value)} />
          <Input type="number" min={0} max={100} placeholder="Attainability (0-100, optional)" value={fAtt} onChange={(e) => setFAtt(e.target.value)} />
          <Input className="sm:col-span-2" placeholder="Confirmation Evidence (email date / screen — required for Applied)" value={fEvidence} onChange={(e) => setFEvidence(e.target.value)} />
          <Input placeholder="Apply Link (URL)" value={fLink} onChange={(e) => setFLink(e.target.value)} />
          <Input placeholder="Resume Version (filename)" value={fResume} onChange={(e) => setFResume(e.target.value)} />
          <Input className="sm:col-span-2" placeholder="Notes (never enter passwords, PAN, Aadhaar, or bank details)" value={fNotes} onChange={(e) => setFNotes(e.target.value)} />
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setModal(null)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Saving…' : 'Save Application'}</Button>
          </div>
        </form>
      </Dialog>

      {/* Log Touch Modal */}
      <Dialog open={modal === 'touch'} onClose={() => setModal(null)} title="Log Weekly Referral / Recruiter Touch">
        <form onSubmit={(e) => void submitTouch(e)} className="space-y-3">
          <select value={tKind} onChange={(e) => setTKind(e.target.value as any)} className={`w-full ${selectCls}`}>
            <option value="referral">Referral Outreach</option>
            <option value="recruiter">Recruiter Outreach</option>
            <option value="profile_upgrade">Weekly Profile Upgrade</option>
          </select>
          <Input placeholder="Company" value={tCompany} onChange={(e) => setTCompany(e.target.value)} />
          <Input placeholder="Contact Name / Role" value={tContact} onChange={(e) => setTContact(e.target.value)} />
          <Input required placeholder="What happened / personalised pitch summary *" value={tNotes} onChange={(e) => setTNotes(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setModal(null)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Saving…' : 'Log Touch'}</Button>
          </div>
        </form>
      </Dialog>

      {/* UserGoal Modal */}
      <Dialog open={modal === 'goal'} onClose={() => setModal(null)} title="User Goals, Salary Floor & Daily Track Plan">
        <form onSubmit={(e) => void submitGoal(e)} className="grid gap-3 sm:grid-cols-2">
          <Input type="number" placeholder="Target Salary (LPA)" value={gTargetSalary} onChange={(e) => setGTargetSalary(e.target.value)} />
          <Input type="number" placeholder="Hard Salary Floor (LPA)" value={gFloorSalary} onChange={(e) => setGFloorSalary(e.target.value)} />
          <Input type="number" placeholder="Response Rate Target (%)" value={gRespTarget} onChange={(e) => setGRespTarget(e.target.value)} />
          <label className="flex items-center gap-2 rounded-xl border border-border bg-card-solid px-3 text-xs font-medium text-foreground">
            <input type="checkbox" checked={gWorkAuth} onChange={(e) => setGWorkAuth(e.target.checked)} className="h-4 w-4 accent-primary" />
            Work authorisation confirmed truthful
          </label>
          <Input type="number" placeholder="Daily Grounded Target" value={gGrounded} onChange={(e) => setGGrounded(e.target.value)} />
          <Input type="number" placeholder="Daily Stretch Target" value={gStretch} onChange={(e) => setGStretch(e.target.value)} />
          <Input type="number" placeholder="Daily Startup Target" value={gStartup} onChange={(e) => setGStartup(e.target.value)} />
          <Input type="number" placeholder="Daily Wildcard Target" value={gWildcard} onChange={(e) => setGWildcard(e.target.value)} />
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setModal(null)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Saving…' : 'Save Goals'}</Button>
          </div>
        </form>
      </Dialog>

      {/* seedFromTracker Import Modal */}
      <Dialog open={modal === 'import'} onClose={() => setModal(null)} title="One-Time Import (seedFromTracker — CSV, JSON, or Markdown Table)" wide>
        <form onSubmit={(e) => void submitImport(e)} className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Paste a CSV, JSON array, or Markdown table (such as <code className="font-mono">grok-export-for-eevee.md</code>). Rows are strictly deduped by <b>company + role</b>, never invented, and any row containing PAN, Aadhaar, or passwords is automatically blocked.
          </p>
          <textarea
            required
            rows={8}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder="| Date | Company | Role title | Location | Status | Confirmation evidence |&#10;| --- | --- | --- | --- | --- | --- |"
            className="w-full rounded-xl border border-border bg-card-solid p-3 font-mono text-xs text-foreground"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setModal(null)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Importing…' : 'Import & Dedupe'}</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
