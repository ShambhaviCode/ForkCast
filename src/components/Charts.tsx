import type { ArmSummary } from '../lib/stats';
import { VARIANTS, type VariantId } from '../lib/variants';

const pct = (x: number, d = 1) => `${(x * 100).toFixed(d)}%`;
const COLOR: Record<VariantId, string> = { six_field: 'var(--a)', three_field: 'var(--b)' };

/** Completion rate per path, with 95% Wilson intervals. */
export function RateChart({ arms }: { arms: Record<VariantId, ArmSummary> }) {
  const W = 560;
  const rowH = 64;
  const left = 96;
  const right = 24;
  const top = Math.max(0.2, ...Object.values(arms).map((a) => a.ci[1])) * 1.05;
  const step = top > 0.5 ? 0.2 : 0.1;
  const max = Math.min(1, Math.ceil(top / step) * step);
  const x = (v: number) => left + (v / max) * (W - left - right);
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  const ids: VariantId[] = ['six_field', 'three_field'];
  return (
    <svg viewBox={`0 0 ${W} ${rowH * 2 + 40}`} className="chart" role="img" aria-label="Completion rate by path with 95% confidence intervals">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={x(t)} x2={x(t)} y1={8} y2={rowH * 2 + 12} className="grid" />
          <text x={x(t)} y={rowH * 2 + 30} className="axis" textAnchor="middle">
            {pct(t, 0)}
          </text>
        </g>
      ))}
      {ids.map((id, i) => {
        const a = arms[id];
        const y = 16 + i * rowH;
        return (
          <g key={id}>
            <text x={0} y={y + 18} className="label">
              Path {VARIANTS[id].letter}
            </text>
            <text x={0} y={y + 36} className="axis">
              {VARIANTS[id].fields.length} fields
            </text>
            <rect x={left} y={y + 6} width={Math.max(0, x(a.rate) - left)} height={28} rx={6} fill={COLOR[id]} opacity={0.9} className="bar" />
            {a.exposed > 0 && (
              <g className="whisker">
                <line x1={x(a.ci[0])} x2={x(a.ci[1])} y1={y + 20} y2={y + 20} />
                <line x1={x(a.ci[0])} x2={x(a.ci[0])} y1={y + 12} y2={y + 28} />
                <line x1={x(a.ci[1])} x2={x(a.ci[1])} y1={y + 12} y2={y + 28} />
              </g>
            )}
            <text x={Math.min(W - right, x(a.ci[1]) + 8)} y={y + 25} className="value" textAnchor={x(a.ci[1]) + 60 > W ? 'end' : 'start'}>
              {pct(a.rate)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Share of exposed visitors still in the flow at each step. */
export function FunnelChart({ arms }: { arms: Record<VariantId, ArmSummary> }) {
  const ids: VariantId[] = ['six_field', 'three_field'];
  return (
    <div className="funnels">
      {ids.map((id) => {
        const a = arms[id];
        const v = VARIANTS[id];
        const steps = [
          { label: 'Saw form', n: a.exposed },
          { label: 'Started', n: a.started },
          ...v.fields.map((f) => ({ label: f.label, n: a.fieldReach[f.id] ?? 0 })),
          { label: 'Completed', n: a.completed },
        ];
        return (
          <div key={id} className="funnel">
            <div className="funnel-head">
              <span className={`dot dot--${v.letter.toLowerCase()}`} /> Path {v.letter} <span className="muted">· {v.name}</span>
            </div>
            {steps.map((s, i) => {
              const share = a.exposed ? s.n / a.exposed : 0;
              return (
                <div key={`${s.label}-${i}`} className="funnel-row">
                  <span className="funnel-label">{s.label}</span>
                  <span className="funnel-track">
                    <span className="funnel-bar" style={{ width: `${share * 100}%`, background: COLOR[id], opacity: i === steps.length - 1 ? 1 : 0.38 + 0.5 * share }} />
                  </span>
                  <span className="funnel-val mono">{a.exposed ? pct(share, 0) : '—'}</span>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

/** Running completion rate as visitors accumulate: watch the paths separate. */
export function ConvergenceChart({ series }: { series: Record<VariantId, { n: number; rate: number }[]> }) {
  const W = 560;
  const H = 220;
  const pad = { l: 40, r: 16, t: 12, b: 28 };
  const all = [...series.six_field, ...series.three_field];
  const maxN = Math.max(10, ...all.map((p) => p.n));
  const maxR = Math.min(1, Math.max(0.2, ...all.map((p) => p.rate)) * 1.15);
  const x = (n: number) => pad.l + (n / maxN) * (W - pad.l - pad.r);
  const y = (r: number) => pad.t + (1 - r / maxR) * (H - pad.t - pad.b);
  const path = (pts: { n: number; rate: number }[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.n).toFixed(1)},${y(p.rate).toFixed(1)}`).join(' ');
  const yt = [0, 0.5, 1].map((t) => t * maxR);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="Running completion rate by path as visitors accumulate">
      {yt.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="grid" />
          <text x={pad.l - 8} y={y(t) + 4} className="axis" textAnchor="end">
            {pct(t, 0)}
          </text>
        </g>
      ))}
      <text x={W - pad.r} y={H - 6} className="axis" textAnchor="end">
        {maxN} visitors →
      </text>
      {(['six_field', 'three_field'] as VariantId[]).map((id) =>
        series[id].length > 1 ? <path key={id} d={path(series[id])} fill="none" stroke={COLOR[id]} strokeWidth={2.2} strokeLinejoin="round" /> : null,
      )}
      {(['six_field', 'three_field'] as VariantId[]).map((id) => {
        const last = series[id][series[id].length - 1];
        return last ? <circle key={id} cx={x(last.n)} cy={y(last.rate)} r={4} fill={COLOR[id]} /> : null;
      })}
    </svg>
  );
}
