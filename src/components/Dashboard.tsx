import { useMemo, useState } from 'react';
import { eventStore, type EventSource } from '../lib/events';
import { forecast } from '../lib/forecast';
import { usePlan } from '../lib/plan';
import {
  MIN_CONVERSIONS,
  MIN_PER_ARM,
  WIN_THRESHOLD,
  compare,
  cumulative,
  filterEvents,
  fmtChance,
  fmtInterval,
  fmtLift,
  summarize,
  verdict,
  wiringChecks,
  type CheckStatus,
} from '../lib/stats';
import { useEvents } from '../lib/useEvents';
import { ConvergenceChart, FunnelChart, RateChart } from './Charts';

type Filter = EventSource | 'all';
const pct = (x: number, d = 1) => `${(x * 100).toFixed(d)}%`;
const ICON: Record<CheckStatus, string> = { ok: '✓', fail: '!', warn: '!', pending: '…' };

export function Dashboard() {
  const events = useEvents();
  const plan = usePlan();
  const [filter, setFilter] = useState<Filter>('all');
  const plannedPerArm = useMemo(() => forecast(plan.cfg, plan.daily).perArm, [plan]);

  const counts = useMemo(() => {
    const c = { live: new Set<string>(), simulated: new Set<string>() };
    for (const e of events) if (e.name === 'exposure') c[e.source].add(e.visitor);
    return { live: c.live.size, simulated: c.simulated.size };
  }, [events]);

  const view = useMemo(() => {
    const ev = filterEvents(events, filter);
    const arms = summarize(ev);
    const cmp = compare(arms.six_field, arms.three_field);
    const exposedSim = new Set(ev.filter((e) => e.name === 'exposure' && e.source === 'simulated').map((e) => e.visitor)).size;
    const total = arms.six_field.exposed + arms.three_field.exposed;
    return {
      arms,
      cmp,
      total,
      v: verdict(arms.six_field, arms.three_field, cmp, exposedSim, plannedPerArm),
      series: cumulative(ev),
      checks: wiringChecks(ev),
    };
  }, [events, filter, plannedPerArm]);

  const { arms, cmp, total, v, series, checks } = view;
  const A = arms.six_field;
  const B = arms.three_field;

  return (
    <div className="dash">
      <div className="dash-bar">
        <div className="seg" role="tablist" aria-label="Data source">
          {(
            [
              ['all', `All · ${counts.live + counts.simulated}`],
              ['live', `Live · ${counts.live}`],
              ['simulated', `Simulated · ${counts.simulated}`],
            ] as [Filter, string][]
          ).map(([k, label]) => (
            <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)} role="tab" aria-selected={filter === k}>
              {label}
            </button>
          ))}
        </div>
        <span className="muted small dash-note">
          This is ForkCast's instant read of the events sent from this browser. Flagsmith's Experiments page has the full result across all visitors.
          <button className="linkish" onClick={() => eventStore.clear()} disabled={events.length === 0}>
            Reset local events
          </button>
        </span>
      </div>

      <div className="kpis">
        <div className="kpi">
          <span className="kpi-label">Visitors</span>
          <span className="kpi-value mono">{total}</span>
          <span className="kpi-sub mono">
            A {A.exposed} · B {B.exposed}
            {plannedPerArm ? ` · plan ${plannedPerArm}/path` : ''}
          </span>
        </div>
        <div className="kpi kpi--a">
          <span className="kpi-label">Path A completion</span>
          <span className="kpi-value mono">{A.exposed ? pct(A.rate) : '—'}</span>
          <span className="kpi-sub mono">{A.completed} signups</span>
        </div>
        <div className="kpi kpi--b">
          <span className="kpi-label">Path B completion</span>
          <span className="kpi-value mono">{B.exposed ? pct(B.rate) : '—'}</span>
          <span className="kpi-sub mono">{B.completed} signups</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">Lift (B vs A)</span>
          <span className="kpi-value mono">{cmp.relUplift === null ? '—' : fmtLift(cmp.relUplift)}</span>
          <span className="kpi-sub mono">{cmp.relUplift !== null && cmp.liftCi ? `95% CI ${fmtInterval(cmp.liftCi)}` : 'needs signups on both paths'}</span>
        </div>
        <div className="kpi kpi--hero">
          <span className="kpi-label">Chance B beats A</span>
          <span className="kpi-value mono">{cmp.chance === null ? '—' : fmtChance(cmp.chance)}</span>
          <span className="kpi-sub mono">{cmp.chance === null ? 'Bayesian, Beta posterior' : `Bayesian · z-test p ${cmp.p < 0.001 ? '< 0.001' : `= ${cmp.p.toFixed(3)}`}`}</span>
        </div>
      </div>

      <div className={`verdict verdict--${v.kind}`}>
        <div className="verdict-tag">Verdict</div>
        <div>
          <h3>{v.title}</h3>
          <p>{v.body}</p>
          {v.guardrail && <p className={`verdict-guard ${v.guardrail.startsWith('Guardrail breached') ? 'verdict-guard--bad' : ''}`}>{v.guardrail}</p>}
          <p className="verdict-rule mono">
            Decision rule: wait for ≥ {MIN_PER_ARM} visitors and ≥ {MIN_CONVERSIONS} signups per path and for the planned sample, then ship only when the chance to beat the control reaches {WIN_THRESHOLD * 100}% and the 95% credible interval on the lift clears zero.
          </p>
        </div>
      </div>

      <div className="dash-grid">
        <div className="panel">
          <div className="panel-head">
            <span>Wiring checks</span>
            <span className="muted small">mistakes that quietly invalidate a result</span>
          </div>
          <ul className="checks">
            {checks.map((c) => (
              <li key={c.id}>
                <span className={`check-ic check-ic--${c.status}`}>{ICON[c.status]}</span>
                <div>
                  <b>{c.title}</b>
                  <span className="muted">{c.detail}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="panel">
          <div className="panel-head">
            <span>Guardrail · validation errors</span>
            <span className="muted small">should not increase</span>
          </div>
          <div className="guard-row">
            <span>
              <i className="dot dot--a" /> A <b className="mono">{A.exposed ? pct(A.errorRate) : '—'}</b>
            </span>
            <span>
              <i className="dot dot--b" /> B <b className="mono">{B.exposed ? pct(B.errorRate) : '—'}</b>
            </span>
            <span className="muted mono small">{cmp.errorChance === null ? '' : `chance B is higher: ${fmtChance(cmp.errorChance)}`}</span>
          </div>
          <p className="hint">
            <code>signup_error</code> fires once per visitor when a submit fails validation. A shorter form that converts better but makes more people hit errors would not be a clean win, so this is tracked as a second metric in Flagsmith with the direction "should not increase".
          </p>
        </div>
        <div className="panel">
          <div className="panel-head">
            <span>Signup completion</span>
            <span className="muted small">bar = rate · whiskers = 95% CI</span>
          </div>
          <RateChart arms={arms} />
        </div>
        <div className="panel">
          <div className="panel-head">
            <span>Running completion rate</span>
            <span className="muted small">the paths separate as traffic grows</span>
          </div>
          <ConvergenceChart series={series} />
        </div>
        <div className="panel panel--wide">
          <div className="panel-head">
            <span>Where visitors drop off</span>
            <span className="muted small">share of visitors who saw the form</span>
          </div>
          <FunnelChart arms={arms} />
        </div>
      </div>
    </div>
  );
}
