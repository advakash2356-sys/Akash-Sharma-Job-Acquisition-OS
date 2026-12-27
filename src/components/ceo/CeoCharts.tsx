// Native JobOS Momentum-themed SVG visuals for CEO Brief + COO Operations.
// Warm parchment / espresso ink / ember terracotta (#b13204) / brass-gold (#8a5a00), Instrument Serif + Geist Mono.
// Zero inline HTML style={{}} attributes (100% strict CSP style-src 'self' compliant).
// Honest 0-state rendering whenever no live applications are tracked. Akash Sync Agent.

import React from 'react';
import { Card } from '../ui';
import type {
  CategoryTargetRow,
  FunnelStep,
  MatrixPoint,
  PieSlice,
  QuadrantId,
  WeeklyTrendPoint,
} from '../../lib/ceoDashboard';

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function slicePath(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  const sweep = endAngle - startAngle;
  if (sweep >= 359.9) {
    return `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`;
  }
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = sweep > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)} Z`;
}

export function SmallPieChart({
  title,
  headline,
  slices,
  total,
  footnote,
  onSelect,
}: {
  title: string;
  headline: string;
  slices: PieSlice[];
  total: number;
  footnote: string;
  onSelect?: (key: string) => void;
}) {
  let cursor = 0;
  const computed = slices.map((s) => {
    const angle = total > 0 ? (s.count / total) * 360 : 0;
    const start = cursor;
    const end = cursor + angle;
    const mid = start + angle / 2;
    cursor = end;
    return { ...s, start, end, mid };
  });

  return (
    <Card className="flex flex-col justify-between">
      <div>
        <div className="label text-muted-foreground">
          {title} · <span className="font-mono tabular-nums">n={total}</span>
        </div>
        <h3 className="mt-1.5 text-sm font-medium leading-snug text-foreground">
          {headline}
        </h3>
      </div>

      {total === 0 ? (
        <div className="my-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-6 text-center">
          <span className="font-mono text-2xl font-medium tabular-nums text-muted-foreground">0</span>
          <span className="mt-1 text-xs text-muted-foreground">No verified records yet</span>
        </div>
      ) : (
        <div className="my-4 flex items-center gap-3">
          <svg viewBox="0 0 120 120" className="h-28 w-28 shrink-0" role="img" aria-label={`${title}: ${headline}`}>
            {computed.map((s) => {
              const labelPos = polarToCartesian(60, 60, 36, s.mid);
              return (
                <g
                  key={s.key}
                  onClick={() => onSelect?.(s.key)}
                  className={onSelect ? 'cursor-pointer transition-opacity hover:opacity-85' : ''}
                >
                  <path d={slicePath(60, 60, 54, s.start, s.end)} fill={s.color} stroke="var(--card-solid)" strokeWidth="1.5" />
                  {s.pct >= 14 && (
                    <text
                      x={labelPos.x}
                      y={labelPos.y}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#fffcf6"
                      fontSize="9"
                      fontWeight="700"
                    >
                      {s.pct}%
                    </text>
                  )}
                </g>
              );
            })}
            <circle cx="60" cy="60" r="19" fill="var(--card-solid)" />
            <text x="60" y="60" textAnchor="middle" dominantBaseline="central" fontSize="10" fontWeight="700" fill="var(--foreground)">
              n={total}
            </text>
          </svg>

          <ul className="min-w-0 flex-1 space-y-1.5 text-xs">
            {computed.slice(0, 5).map((s) => (
              <li key={s.key}>
                <button
                  type="button"
                  onClick={() => onSelect?.(s.key)}
                  className="flex min-h-[28px] w-full items-center justify-between gap-2 rounded-lg px-2 py-0.5 text-left hover:bg-muted cursor-pointer"
                >
                  <span className="flex min-w-0 items-center gap-1.5 truncate font-medium text-foreground">
                    <svg width="10" height="10" viewBox="0 0 10 10" className="shrink-0" aria-hidden="true">
                      <rect width="10" height="10" rx="2" fill={s.color} />
                    </svg>
                    <span className="truncate">{s.label}</span>
                  </span>
                  <span className="shrink-0 font-mono tabular-nums font-medium text-foreground">
                    {s.pct}% <span className="text-muted-foreground">({s.count}/{total})</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="border-t border-border pt-2.5 text-[11px] text-muted-foreground">
        {footnote}
      </p>
    </Card>
  );
}

export function FitAttainabilityMatrix({
  title,
  headline,
  points,
  quadrantCounts,
  labels,
  footnote,
  onSelectPoint,
  onSelectQuadrant,
}: {
  title: string;
  headline: string;
  points: MatrixPoint[];
  quadrantCounts: Record<QuadrantId, number>;
  labels: { pursue: string; quick: string; stretch: string; watch: string };
  footnote: string;
  onSelectPoint?: (id: string) => void;
  onSelectQuadrant?: (q: QuadrantId) => void;
}) {
  const mapX = (att: number) => 46 + (Math.min(100, Math.max(0, att)) / 100) * 344;
  const mapY = (fit: number) => 220 - (Math.min(100, Math.max(0, fit)) / 100) * 200;
  const midX = mapX(60);
  const midY = mapY(65);

  const dotColor = (q: QuadrantId) => {
    if (q === 'pursue_now') return '#b13204';
    if (q === 'quick_wins') return '#8a5a00';
    if (q === 'stretch_bets') return '#3a2d24';
    return '#8c8175';
  };

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="label text-muted-foreground">
            {title} · <span className="font-mono tabular-nums">n={points.length} scored</span>
          </div>
          <h3 className="mt-1.5 text-base font-medium text-foreground">{headline}</h3>
        </div>
        <div className="flex flex-wrap gap-1.5 text-xs">
          {([
            ['pursue_now', labels.pursue, quadrantCounts.pursue_now],
            ['quick_wins', labels.quick, quadrantCounts.quick_wins],
            ['stretch_bets', labels.stretch, quadrantCounts.stretch_bets],
            ['watch', labels.watch, quadrantCounts.watch],
          ] as [QuadrantId, string, number][]).map(([qid, lbl, cnt]) => (
            <button
              key={qid}
              type="button"
              onClick={() => onSelectQuadrant?.(qid)}
              className="min-h-[32px] rounded-full border border-border bg-card-solid px-3 py-1 text-xs font-medium text-foreground hover:border-primary hover:text-primary cursor-pointer font-mono tabular-nums"
            >
              {lbl}: {cnt}
            </button>
          ))}
        </div>
      </div>

      {points.length === 0 ? (
        <div className="my-5 flex flex-col items-center justify-center rounded-2xl border border-dashed border-border py-10 text-center">
          <span className="font-mono text-3xl font-medium tabular-nums text-muted-foreground">0</span>
          <p className="mt-1 text-xs text-muted-foreground">
            0 scored roles plotted — connect Gmail/MCP or log a verified application with Fit &amp; Attainability scores.
          </p>
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <svg viewBox="0 0 420 252" className="w-full min-w-[320px] max-h-[290px]" role="img" aria-label={`${title}: ${headline}`}>
            <rect x={midX} y={20} width={390 - midX} height={midY - 20} fill="#b13204" fillOpacity="0.08" />
            <rect x={46} y={20} width={midX - 46} height={midY - 20} fill="#3a2d24" fillOpacity="0.05" />
            <rect x={midX} y={midY} width={390 - midX} height={220 - midY} fill="#8a5a00" fillOpacity="0.07" />
            <rect x={46} y={midY} width={midX - 46} height={220 - midY} fill="#8c8175" fillOpacity="0.06" />

            <rect x="46" y="20" width="344" height="200" fill="none" stroke="var(--border)" strokeWidth="1" />
            <line x1={midX} y1="20" x2={midX} y2="220" stroke="var(--muted-foreground)" strokeOpacity="0.45" strokeWidth="1" strokeDasharray="4 3" />
            <line x1="46" y1={midY} x2="390" y2={midY} stroke="var(--muted-foreground)" strokeOpacity="0.45" strokeWidth="1" strokeDasharray="4 3" />

            <text x={384} y={34} textAnchor="end" fontSize="9.5" fontWeight="700" fill="var(--primary)">
              {labels.pursue.toUpperCase()} (n={quadrantCounts.pursue_now})
            </text>
            <text x={52} y={34} textAnchor="start" fontSize="9.5" fontWeight="700" fill="var(--foreground)">
              {labels.stretch.toUpperCase()} (n={quadrantCounts.stretch_bets})
            </text>
            <text x={384} y={213} textAnchor="end" fontSize="9.5" fontWeight="700" fill="var(--gold)">
              {labels.quick.toUpperCase()} (n={quadrantCounts.quick_wins})
            </text>
            <text x={52} y={213} textAnchor="start" fontSize="9.5" fontWeight="700" fill="var(--muted-foreground)">
              {labels.watch.toUpperCase()} (n={quadrantCounts.watch})
            </text>

            <text x="218" y="244" textAnchor="middle" fontSize="10" fontWeight="600" fill="var(--muted-foreground)">
              Attainability Score (0 → 100)
            </text>
            <text x="14" y="120" textAnchor="middle" fontSize="10" fontWeight="600" fill="var(--muted-foreground)" transform="rotate(-90 14 120)">
              Role Fit Score (0 → 100)
            </text>

            {points.map((pt) => {
              const cx = mapX(pt.attainability);
              const cy = mapY(pt.score);
              const shortCo = pt.company.length > 14 ? pt.company.slice(0, 13) + '…' : pt.company;
              return (
                <g key={pt.id} onClick={() => onSelectPoint?.(pt.id)} className="cursor-pointer">
                  <circle cx={cx} cy={cy} r="6.5" fill={dotColor(pt.quadrant)} stroke="var(--card-solid)" strokeWidth="1.5" />
                  <text
                    x={cx > 315 ? cx - 9 : cx + 9}
                    y={cy + 3}
                    textAnchor={cx > 315 ? 'end' : 'start'}
                    fontSize="8.5"
                    fontWeight="600"
                    fill="var(--foreground)"
                  >
                    {shortCo}
                  </text>
                  <title>{pt.company} — {pt.role} (Fit {pt.score}, Attainability {pt.attainability})</title>
                </g>
              );
            })}
          </svg>
        </div>
      )}

      <p className="mt-3 border-t border-border pt-2.5 text-[11px] text-muted-foreground">
        {footnote}
      </p>
    </Card>
  );
}

export function FunnelChart({
  title,
  steps,
  footnote,
  onSelectStage,
}: {
  title: string;
  steps: FunnelStep[];
  footnote: string;
  onSelectStage?: (stage: FunnelStep['stage']) => void;
}) {
  const max = Math.max(1, ...steps.map((s) => s.count));
  const stageColors: Record<FunnelStep['stage'], string> = {
    queued: '#8c8175',
    applied: '#b13204',
    screening: '#8a5a00',
    interview: '#3a2d24',
    offer: '#c86b3c',
  };
  const labels: Record<FunnelStep['stage'], string> = {
    queued: 'Queued / Total',
    applied: 'Verified Applied',
    screening: 'Screening',
    interview: 'Interview',
    offer: 'Offer',
  };
  const applied = steps.find((s) => s.stage === 'applied')?.count || 0;
  const interviews = steps.find((s) => s.stage === 'interview')?.count || 0;
  const headline = applied > 0
    ? `${Math.round((interviews / applied) * 100)}% of verified applications reached interview (n=${interviews}/${applied})`
    : '0 verified applications in funnel yet';

  return (
    <Card>
      <div className="label text-muted-foreground">{title}</div>
      <h4 className="mt-1.5 text-sm font-medium text-foreground">{headline}</h4>
      <div className="mt-3 space-y-2">
        {steps.map((s) => {
          const barW = s.count === 0 ? 0 : Math.max(8, Math.round((s.count / max) * 220));
          return (
            <button
              key={s.stage}
              type="button"
              onClick={() => onSelectStage?.(s.stage)}
              className="flex min-h-[36px] w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left hover:bg-muted cursor-pointer"
            >
              <span className="w-28 shrink-0 text-xs font-medium text-muted-foreground">{labels[s.stage]}</span>
              <svg viewBox="0 0 240 18" className="h-4 flex-1 text-foreground" aria-hidden="true">
                <rect x="0" y="2" width="240" height="14" rx="4" fill="currentColor" fillOpacity="0.08" />
                {barW > 0 && <rect x="0" y="2" width={barW} height="14" rx="4" fill={stageColors[s.stage]} />}
              </svg>
              <span className="w-24 shrink-0 text-right font-mono text-xs font-medium tabular-nums text-foreground">
                n={s.count} {s.conversionPct !== null ? <span className="text-muted-foreground">({s.conversionPct}%)</span> : ''}
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 border-t border-border pt-2.5 text-[11px] text-muted-foreground">{footnote}</p>
    </Card>
  );
}

export function CategoryTargetBars({
  title,
  rows,
  footnote,
  onSelectTrack,
}: {
  title: string;
  rows: CategoryTargetRow[];
  footnote: string;
  onSelectTrack?: (track: CategoryTargetRow['track']) => void;
}) {
  const totalActual = rows.reduce((s, r) => s + r.actual, 0);
  const totalWeekly = rows.reduce((s, r) => s + r.weeklyTarget, 0);
  const headline = totalActual === 0
    ? `0 tracked vs ${totalWeekly}/week plan (0%)`
    : `${totalActual} tracked vs ${totalWeekly}/week plan (${totalWeekly > 0 ? Math.round((totalActual / totalWeekly) * 100) : 0}% of weekly target)`;

  return (
    <Card>
      <div className="label text-muted-foreground">{title}</div>
      <h4 className="mt-1.5 text-sm font-medium text-foreground">{headline}</h4>
      <div className="mt-3 space-y-2.5">
        {rows.map((r) => {
          const barW = r.actual === 0 ? 0 : Math.max(6, Math.round((r.pctOfWeekly / 100) * 220));
          return (
            <button
              key={r.track}
              type="button"
              onClick={() => onSelectTrack?.(r.track)}
              className="flex min-h-[36px] w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left hover:bg-muted cursor-pointer"
            >
              <span className="w-24 shrink-0 text-xs font-medium capitalize text-muted-foreground">
                {r.track} <span className="opacity-70">({r.dailyTarget}/d)</span>
              </span>
              <svg viewBox="0 0 240 16" className="h-4 flex-1 text-foreground" aria-hidden="true">
                <rect x="0" y="2" width="240" height="12" rx="4" fill="currentColor" fillOpacity="0.08" />
                {barW > 0 && <rect x="0" y="2" width={barW} height="12" rx="4" fill="var(--primary)" />}
              </svg>
              <span className="w-24 shrink-0 text-right font-mono text-xs font-medium tabular-nums text-foreground">
                {r.actual}/{r.weeklyTarget} <span className="text-muted-foreground">({r.pctOfWeekly}%)</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 border-t border-border pt-2.5 text-[11px] text-muted-foreground">{footnote}</p>
    </Card>
  );
}

export function WeeklyTrendChart({
  title,
  points,
  footnote,
}: {
  title: string;
  points: WeeklyTrendPoint[];
  footnote: string;
}) {
  const maxVal = Math.max(2, ...points.map((p) => p.applications));
  const totalApps = points.reduce((s, p) => s + p.applications, 0);
  const totalResps = points.reduce((s, p) => s + p.responses, 0);
  const headline = `Last 6 weeks: ${totalApps} verified applications and ${totalResps} responses`;

  return (
    <Card>
      <div className="label text-muted-foreground">{title}</div>
      <h4 className="mt-1.5 text-sm font-medium text-foreground">{headline}</h4>
      <svg viewBox="0 0 360 135" className="mt-3 w-full max-h-[155px]" role="img" aria-label={`${title}: ${headline}`}>
        <line x1="20" y1="108" x2="345" y2="108" stroke="var(--border)" strokeWidth="1" />
        {points.map((p, idx) => {
          const x = 32 + idx * 52;
          const appH = p.applications === 0 ? 0 : Math.max(3, Math.round((p.applications / maxVal) * 80));
          const respH = p.responses === 0 ? 0 : Math.max(3, Math.round((p.responses / maxVal) * 80));
          return (
            <g key={p.weekStart}>
              {appH > 0 && <rect x={x} y={108 - appH} width="16" height={appH} rx="2" fill="var(--primary)" />}
              <text x={x + 8} y={104 - appH} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="var(--foreground)">
                {p.applications}
              </text>
              {respH > 0 && <rect x={x + 19} y={108 - respH} width="16" height={respH} rx="2" fill="var(--gold)" />}
              <text x={x + 27} y={104 - respH} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="var(--gold)">
                {p.responses}
              </text>
              <text x={x + 17} y="124" textAnchor="middle" fontSize="8.5" fill="var(--muted-foreground)">
                {p.weekLabel}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="mt-1 flex items-center gap-4 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect width="10" height="10" rx="2" fill="var(--primary)" /></svg>
          Verified Applied
        </span>
        <span className="flex items-center gap-1.5">
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect width="10" height="10" rx="2" fill="var(--gold)" /></svg>
          Responses
        </span>
      </div>
      <p className="mt-2.5 border-t border-border pt-2.5 text-[11px] text-muted-foreground">{footnote}</p>
    </Card>
  );
}
