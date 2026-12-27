// Analyst-report SVG visuals for CEO Brief + COO Operations.
// Deep navy (#0F1E36), calm teal accent (#1D6F72), warm greys, hairlines, tabular-nums.
// Zero inline HTML style={{}} attributes (100% strict CSP style-src 'self' compliant).
// Akash Sync Agent.

import React from 'react';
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
    <section className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/90">
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {title} · <span className="tabular-nums">n={total}</span>
        </div>
        <h3 className="mt-1 text-sm font-semibold leading-snug text-[#0F1E36] dark:text-slate-100">
          {headline}
        </h3>
      </div>

      {total === 0 ? (
        <div className="my-6 text-center text-xs text-slate-500">No rows in current filter</div>
      ) : (
        <div className="my-3 flex items-center gap-3">
          <svg viewBox="0 0 120 120" className="h-28 w-28 shrink-0" role="img" aria-label={`${title}: ${headline}`}>
            {computed.map((s) => {
              const labelPos = polarToCartesian(60, 60, 36, s.mid);
              return (
                <g
                  key={s.key}
                  onClick={() => onSelect?.(s.key)}
                  className={onSelect ? 'cursor-pointer transition-opacity hover:opacity-85' : ''}
                >
                  <path d={slicePath(60, 60, 54, s.start, s.end)} fill={s.color} stroke="#ffffff" strokeWidth="1.5" />
                  {s.pct >= 14 && (
                    <text
                      x={labelPos.x}
                      y={labelPos.y}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#ffffff"
                      fontSize="9"
                      fontWeight="700"
                    >
                      {s.pct}%
                    </text>
                  )}
                </g>
              );
            })}
            <circle cx="60" cy="60" r="19" fill="#ffffff" className="dark:fill-slate-900" />
            <text x="60" y="60" textAnchor="middle" dominantBaseline="central" fontSize="10" fontWeight="700" fill="#0F1E36" className="dark:fill-slate-100">
              n={total}
            </text>
          </svg>

          {/* Direct data labels beside chart — tap-through to COO slice */}
          <ul className="min-w-0 flex-1 space-y-1.5 text-xs">
            {computed.slice(0, 5).map((s) => (
              <li key={s.key}>
                <button
                  type="button"
                  onClick={() => onSelect?.(s.key)}
                  className="flex min-h-[28px] w-full items-center justify-between gap-2 rounded-md px-1.5 py-0.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <span className="flex min-w-0 items-center gap-1.5 truncate font-medium text-slate-800 dark:text-slate-200">
                    <svg width="10" height="10" viewBox="0 0 10 10" className="shrink-0" aria-hidden="true">
                      <rect width="10" height="10" rx="2" fill={s.color} />
                    </svg>
                    <span className="truncate">{s.label}</span>
                  </span>
                  <span className="shrink-0 tabular-nums font-semibold text-[#0F1E36] dark:text-slate-100">
                    {s.pct}% <span className="font-normal text-slate-500">({s.count}/{total})</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="border-t border-slate-100 pt-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
        {footnote}
      </p>
    </section>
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
  // Chart inner box: x 46..390 (Attainability 0..100), y 20..220 (Fit 100..0)
  const mapX = (att: number) => 46 + (Math.min(100, Math.max(0, att)) / 100) * 344;
  const mapY = (fit: number) => 220 - (Math.min(100, Math.max(0, fit)) / 100) * 200;
  const midX = mapX(60);
  const midY = mapY(65);

  const dotColor = (q: QuadrantId) => {
    if (q === 'pursue_now') return '#1D6F72';
    if (q === 'quick_wins') return '#2B8A6E';
    if (q === 'stretch_bets') return '#0F1E36';
    return '#8C96A5';
  };

  return (
    <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/90">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {title} · <span className="tabular-nums">n={points.length} scored</span>
          </div>
          <h3 className="mt-1 text-base font-semibold text-[#0F1E36] dark:text-slate-100">{headline}</h3>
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
              className="min-h-[32px] rounded-full border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-[#1D6F72] hover:text-[#1D6F72] dark:border-slate-700 dark:text-slate-300 cursor-pointer tabular-nums"
            >
              {lbl}: {cnt}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 overflow-x-auto">
        <svg viewBox="0 0 420 252" className="w-full min-w-[320px] max-h-[290px]" role="img" aria-label={`${title}: ${headline}`}>
          {/* Quadrant fills */}
          <rect x={midX} y={20} width={390 - midX} height={midY - 20} fill="#1D6F72" fillOpacity="0.08" />
          <rect x={46} y={20} width={midX - 46} height={midY - 20} fill="#0F1E36" fillOpacity="0.04" />
          <rect x={midX} y={midY} width={390 - midX} height={220 - midY} fill="#2B8A6E" fillOpacity="0.05" />
          <rect x={46} y={midY} width={midX - 46} height={220 - midY} fill="#94A3B8" fillOpacity="0.06" />

          {/* Outer border & hairlines */}
          <rect x="46" y="20" width="344" height="200" fill="none" stroke="#CBD5E1" strokeWidth="1" />
          <line x1={midX} y1="20" x2={midX} y2="220" stroke="#94A3B8" strokeWidth="1" strokeDasharray="4 3" />
          <line x1="46" y1={midY} x2="390" y2={midY} stroke="#94A3B8" strokeWidth="1" strokeDasharray="4 3" />

          {/* Direct quadrant labels */}
          <text x={384} y={34} textAnchor="end" fontSize="9.5" fontWeight="700" fill="#1D6F72">
            {labels.pursue.toUpperCase()} (n={quadrantCounts.pursue_now})
          </text>
          <text x={52} y={34} textAnchor="start" fontSize="9.5" fontWeight="700" fill="#0F1E36">
            {labels.stretch.toUpperCase()} (n={quadrantCounts.stretch_bets})
          </text>
          <text x={384} y={213} textAnchor="end" fontSize="9.5" fontWeight="700" fill="#2B8A6E">
            {labels.quick.toUpperCase()} (n={quadrantCounts.quick_wins})
          </text>
          <text x={52} y={213} textAnchor="start" fontSize="9.5" fontWeight="700" fill="#64748B">
            {labels.watch.toUpperCase()} (n={quadrantCounts.watch})
          </text>

          {/* Axis labels */}
          <text x="218" y="244" textAnchor="middle" fontSize="10" fontWeight="600" fill="#475569">
            Attainability Score (0 → 100)
          </text>
          <text x="14" y="120" textAnchor="middle" fontSize="10" fontWeight="600" fill="#475569" transform="rotate(-90 14 120)">
            Role Fit Score (0 → 100)
          </text>

          {/* Plotted points with direct company labels */}
          {points.map((pt) => {
            const cx = mapX(pt.attainability);
            const cy = mapY(pt.score);
            const shortCo = pt.company.length > 14 ? pt.company.slice(0, 13) + '…' : pt.company;
            return (
              <g
                key={pt.id}
                onClick={() => onSelectPoint?.(pt.id)}
                className="cursor-pointer"
              >
                <circle cx={cx} cy={cy} r="6.5" fill={dotColor(pt.quadrant)} stroke="#ffffff" strokeWidth="1.5" />
                <text
                  x={cx > 315 ? cx - 9 : cx + 9}
                  y={cy + 3}
                  textAnchor={cx > 315 ? 'end' : 'start'}
                  fontSize="8.5"
                  fontWeight="600"
                  fill="#0F1E36"
                  className="dark:fill-slate-200"
                >
                  {shortCo}
                </text>
                <title>{pt.company} — {pt.role} (Fit {pt.score}, Attainability {pt.attainability})</title>
              </g>
            );
          })}
        </svg>
      </div>

      <p className="mt-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
        {footnote}
      </p>
    </section>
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
    queued: '#64748B',
    applied: '#0F1E36',
    screening: '#1D6F72',
    interview: '#2B8A6E',
    offer: '#B87333',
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
    : 'Record confirmed applications to populate your conversion funnel';

  return (
    <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/90">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{title}</div>
      <h4 className="mt-1 text-sm font-semibold text-[#0F1E36] dark:text-slate-100">{headline}</h4>
      <div className="mt-3 space-y-2">
        {steps.map((s) => {
          const barW = Math.max(8, Math.round((s.count / max) * 220));
          return (
            <button
              key={s.stage}
              type="button"
              onClick={() => onSelectStage?.(s.stage)}
              className="flex min-h-[36px] w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
            >
              <span className="w-28 shrink-0 text-xs font-medium text-slate-700 dark:text-slate-300">{labels[s.stage]}</span>
              <svg viewBox="0 0 240 18" className="h-4 flex-1" aria-hidden="true">
                <rect x="0" y="2" width="240" height="14" rx="4" fill="#F1F5F9" />
                <rect x="0" y="2" width={barW} height="14" rx="4" fill={stageColors[s.stage]} />
              </svg>
              <span className="w-24 shrink-0 text-right text-xs font-semibold tabular-nums text-[#0F1E36] dark:text-slate-100">
                n={s.count} {s.conversionPct !== null ? <span className="font-normal text-slate-500">({s.conversionPct}%)</span> : ''}
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 border-t border-slate-100 pt-2 text-[11px] text-slate-500 dark:border-slate-800">{footnote}</p>
    </section>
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
  const headline = `${totalActual} tracked vs ${totalWeekly}/week plan (${totalWeekly > 0 ? Math.round((totalActual / totalWeekly) * 100) : 0}% of weekly target)`;

  return (
    <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/90">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{title}</div>
      <h4 className="mt-1 text-sm font-semibold text-[#0F1E36] dark:text-slate-100">{headline}</h4>
      <div className="mt-3 space-y-2.5">
        {rows.map((r) => {
          const barW = Math.max(4, Math.round((r.pctOfWeekly / 100) * 220));
          return (
            <button
              key={r.track}
              type="button"
              onClick={() => onSelectTrack?.(r.track)}
              className="flex min-h-[36px] w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
            >
              <span className="w-24 shrink-0 text-xs font-medium capitalize text-slate-700 dark:text-slate-300">
                {r.track} <span className="text-slate-400">({r.dailyTarget}/d)</span>
              </span>
              <svg viewBox="0 0 240 16" className="h-4 flex-1" aria-hidden="true">
                <rect x="0" y="2" width="240" height="12" rx="4" fill="#F1F5F9" />
                <rect x="0" y="2" width={barW} height="12" rx="4" fill="#1D6F72" />
              </svg>
              <span className="w-24 shrink-0 text-right text-xs font-semibold tabular-nums text-[#0F1E36] dark:text-slate-100">
                {r.actual}/{r.weeklyTarget} <span className="font-normal text-slate-500">({r.pctOfWeekly}%)</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 border-t border-slate-100 pt-2 text-[11px] text-slate-500 dark:border-slate-800">{footnote}</p>
    </section>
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
    <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/90">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{title}</div>
      <h4 className="mt-1 text-sm font-semibold text-[#0F1E36] dark:text-slate-100">{headline}</h4>
      <svg viewBox="0 0 360 135" className="mt-3 w-full max-h-[155px]" role="img" aria-label={`${title}: ${headline}`}>
        <line x1="20" y1="108" x2="345" y2="108" stroke="#CBD5E1" strokeWidth="1" />
        {points.map((p, idx) => {
          const x = 32 + idx * 52;
          const appH = Math.round((p.applications / maxVal) * 80);
          const respH = Math.round((p.responses / maxVal) * 80);
          return (
            <g key={p.weekStart}>
              <rect x={x} y={108 - appH} width="16" height={Math.max(2, appH)} rx="2" fill="#0F1E36" />
              <text x={x + 8} y={104 - appH} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#0F1E36">
                {p.applications}
              </text>
              <rect x={x + 19} y={108 - respH} width="16" height={Math.max(2, respH)} rx="2" fill="#1D6F72" />
              <text x={x + 27} y={104 - respH} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#1D6F72">
                {p.responses}
              </text>
              <text x={x + 17} y="124" textAnchor="middle" fontSize="8.5" fill="#64748B">
                {p.weekLabel}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="mt-1 flex items-center gap-4 text-[11px] text-slate-600 dark:text-slate-400">
        <span className="flex items-center gap-1.5">
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect width="10" height="10" rx="2" fill="#0F1E36" /></svg>
          Verified Applied
        </span>
        <span className="flex items-center gap-1.5">
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect width="10" height="10" rx="2" fill="#1D6F72" /></svg>
          Responses
        </span>
      </div>
      <p className="mt-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500 dark:border-slate-800">{footnote}</p>
    </section>
  );
}
