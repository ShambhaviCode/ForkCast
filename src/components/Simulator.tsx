import { useMemo, useRef, useState } from 'react';
import { EXPERIMENTS_ENABLED, IS_LIVE } from '../lib/config';
import { eventStore, type ExperimentEvent } from '../lib/events';
import { forecast } from '../lib/forecast';
import { planStore, usePlan } from '../lib/plan';
import { runSimulation, type SimMode, type SimProgress } from '../lib/simulator';
import { compare, fmtChance, fmtInterval, summarize } from '../lib/stats';
import { useEvents } from '../lib/useEvents';
import { VARIANTS } from '../lib/variants';

const SIZES = [100, 200, 500];
const MAX_VISITORS = 2000;

export function Simulator() {
  const { cfg, daily } = usePlan();
  const setCfg = (patch: Partial<typeof cfg>) => planStore.set({ cfg: { ...cfg, ...patch } });
  const [mode, setMode] = useState<SimMode>('ab');
  const [progress, setProgress] = useState<SimProgress | null>(null);
  const [running, setRunning] = useState(false);
  const [runIds, setRunIds] = useState<Record<SimMode, string | null>>({ ab: null, aa: null });
  const runId = runIds[mode];
  const setRunId = (id: string | null) => setRunIds((r) => (r[mode] === id ? r : { ...r, [mode]: id }));
  const [aaEvents, setAaEvents] = useState<ExperimentEvent[]>([]);
  const abort = useRef<AbortController | null>(null);
  const events = useEvents();
  const fc = useMemo(() => forecast(cfg, daily), [cfg, daily]);
  const canUseForecast = fc.total !== null && fc.total <= MAX_VISITORS;

  const run = async () => {
    const ctrl = new AbortController();
    abort.current = ctrl;
    setRunning(true);
    setProgress({ done: 0, total: cfg.visitors, failed: 0, byVariant: { six_field: 0, three_field: 0 } });
    if (mode === 'aa') setAaEvents([]);
    let pending: ExperimentEvent[] = [];
    let frame = 0;
    const flush = () => {
      frame = 0;
      // Take the batch before resetting it: React runs the state updater later.
      const batch = pending;
      pending = [];
      if (batch.length === 0) return;
      // A/A rehearsal events stay in this panel: they never reach the results or Flagsmith.
      if (mode === 'aa') setAaEvents((prev) => [...prev, ...batch]);
      else eventStore.addMany(batch);
    };
    await runSimulation(
      cfg,
      {
        signal: ctrl.signal,
        onEvents: (e) => {
          setRunId(e[0]?.run ?? null);
          pending.push(...e);
          if (!frame) frame = requestAnimationFrame(flush);
        },
        onProgress: setProgress,
      },
      mode,
    );
    if (frame) cancelAnimationFrame(frame);
    flush();
    setRunning(false);
  };

  const source = mode === 'aa' ? aaEvents : events;
  const cells = useMemo(() => {
    const sim = source.filter((e) => e.source === 'simulated' && (!runId || e.run === runId));
    const done = new Set(sim.filter((e) => e.name === 'signup_completed').map((e) => e.visitor));
    return sim.filter((e) => e.name === 'exposure').slice(-600).map((e) => ({ id: e.visitor, v: e.variant, ok: done.has(e.visitor) }));
  }, [source, runId]);

  const aa = useMemo(() => {
    if (mode !== 'aa' || aaEvents.length === 0) return null;
    const arms = summarize(aaEvents);
    return { arms, cmp: compare(arms.six_field, arms.three_field) };
  }, [mode, aaEvents]);

  const simTotal = useMemo(() => new Set(events.filter((e) => e.source === 'simulated' && e.name === 'exposure').map((e) => e.visitor)).size, [events]);
  const pct = progress ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div className="sim">
      <div className="panel sim-controls">
        <div className="panel-head">
          <span>Behaviour model</span>
          <span className="tag tag--sim">Simulated data</span>
        </div>

        <label className="field-row">
          <span className="field-label">
            Abandonment per field <b className="mono">{Math.round(cfg.abandonPerField * 100)}%</b>
          </span>
          <input type="range" min={0} max={0.2} step={0.01} value={cfg.abandonPerField} disabled={running} onChange={(e) => setCfg({ abandonPerField: Number(e.target.value) })} />
        </label>

        <label className="field-row">
          <span className="field-label">
            Bounce before first field <b className="mono">{Math.round(cfg.bounce * 100)}%</b>
          </span>
          <input type="range" min={0} max={0.5} step={0.01} value={cfg.bounce} disabled={running} onChange={(e) => setCfg({ bounce: Number(e.target.value) })} />
        </label>

        <div className="forecast">
          <div className="forecast-k">Forecast · decide the traffic before you start</div>
          <div className="forecast-rates">
            <span>
              <i className="dot dot--a" /> A <b className="mono">{(fc.a * 100).toFixed(1)}%</b>
            </span>
            <span className="muted">→</span>
            <span>
              <i className="dot dot--b" /> B <b className="mono">{(fc.b * 100).toFixed(1)}%</b>
            </span>
            <span className="muted small">expected completion</span>
          </div>
          {fc.perArm === null ? (
            <p className="forecast-big">No difference to detect. With these assumptions both paths convert the same, so no amount of traffic will pick a winner.</p>
          ) : (
            <p className="forecast-big">
              <b className="mono">{fc.perArm.toLocaleString()}</b> visitors per path to detect this difference
              <span className="muted small"> (80% power, α = 0.05). This becomes the planned sample on the results.</span>
            </p>
          )}
          <label className="forecast-days">
            <span className="muted">At</span>
            <input type="number" min={1} step={50} value={daily} onChange={(e) => planStore.set({ daily: Math.max(1, Number(e.target.value) || 1) })} aria-label="Visitors per day" />
            <span className="muted">visitors a day, that's</span>
            <b className="mono">{fc.days === null ? '—' : `${fc.days} day${fc.days === 1 ? '' : 's'}`}</b>
            <span className="muted">of real traffic.</span>
          </label>
        </div>

        <div className="field-row">
          <span className="field-label">Run</span>
          <div className="seg">
            <button className={mode === 'ab' ? 'on' : ''} onClick={() => setMode('ab')} disabled={running}>
              A/B experiment
            </button>
            <button className={mode === 'aa' ? 'on' : ''} onClick={() => setMode('aa')} disabled={running}>
              A/A rehearsal
            </button>
          </div>
        </div>

        <div className="field-row">
          <span className="field-label">Simulated visitors</span>
          <div className="seg">
            {SIZES.map((n) => (
              <button key={n} className={cfg.visitors === n ? 'on' : ''} onClick={() => setCfg({ visitors: n })} disabled={running}>
                {n}
              </button>
            ))}
            <button
              className={!SIZES.includes(cfg.visitors) ? 'on' : ''}
              onClick={() => fc.total && setCfg({ visitors: fc.total })}
              disabled={running || !canUseForecast}
              title={canUseForecast ? 'Run exactly the sample the forecast asks for' : `The forecast needs more than ${MAX_VISITORS} visitors`}
            >
              forecast{fc.total && canUseForecast ? ` · ${fc.total}` : ''}
            </button>
          </div>
        </div>

        <div className="sim-actions">
          {running ? (
            <button className="btn btn--primary" onClick={() => abort.current?.abort()}>
              ■ Stop
            </button>
          ) : (
            <button className="btn btn--primary" onClick={run}>
              ▶ Run {cfg.visitors} {mode === 'aa' ? 'A/A' : 'simulated'} visits
            </button>
          )}
          <button
            className="btn btn--ghost"
            disabled={running || simTotal === 0}
            onClick={() => {
              eventStore.clear('simulated');
              setRunId(null);
              setProgress(null);
            }}
          >
            Clear simulated data
          </button>
        </div>

        <p className="hint">
          {mode === 'aa'
            ? 'A/A rehearsal: both paths behave identically, so any gap between them is noise. It runs locally only, never touches Flagsmith, and stays out of your results.'
            : IS_LIVE
              ? `Each simulated visitor is a real Flagsmith identity (sim_…, trait simulated=true), and Flagsmith picks the path.${EXPERIMENTS_ENABLED ? ' Exposures, signup_completed and signup_error events go to Flagsmith Experimentation.' : ''} Only what visitors do after assignment is modelled, including a ${Math.round(cfg.errorPerField * 100)}% chance of a validation error per field.`
              : 'Demo mode: paths come from a local hash, not Flagsmith. What visitors do after assignment is modelled with the sliders above.'}
        </p>
      </div>

      <div className="panel sim-stage">
        <div className="panel-head">
          <span>{mode === 'aa' ? 'A/A rehearsal · local only' : 'Visitors in the latest run'}</span>
          <span className="muted mono">
            {progress ? `${progress.done}/${progress.total}` : `${cells.length} shown`}
            {progress && progress.failed > 0 ? ` · ${progress.failed} failed` : ''}
          </span>
        </div>
        <div className="progress">
          <div style={{ width: `${pct}%` }} />
        </div>
        {cells.length === 0 ? (
          <div className="empty">
            <p>{mode === 'aa' ? 'Run an A/A rehearsal to see what noise looks like before it matters.' : 'Run the simulator to watch visitors split down both paths.'}</p>
          </div>
        ) : (
          <div className="matrix" aria-label="Simulated visitors">
            {cells.map((c) => (
              <i key={c.id} className={`cell cell--${VARIANTS[c.v].letter.toLowerCase()} ${c.ok ? 'cell--ok' : ''}`} title={`${c.id} · path ${VARIANTS[c.v].letter} · ${c.ok ? 'completed' : 'dropped'}`} />
            ))}
          </div>
        )}
        {aa && aa.cmp.chance !== null && (
          <div className="aa-card">
            <b>What noise looks like.</b> A {(aa.arms.six_field.rate * 100).toFixed(1)}% vs B {(aa.arms.three_field.rate * 100).toFixed(1)}% with identical behaviour. Chance B is better: {fmtChance(aa.cmp.chance)}, lift interval {aa.cmp.liftCi ? fmtInterval(aa.cmp.liftCi) : '—'}. A real result has to clear this.
          </div>
        )}
        <div className="legend">
          <span>
            <i className="cell cell--a cell--ok" /> A completed
          </span>
          <span>
            <i className="cell cell--a" /> A dropped
          </span>
          <span>
            <i className="cell cell--b cell--ok" /> B completed
          </span>
          <span>
            <i className="cell cell--b" /> B dropped
          </span>
        </div>
        {progress?.lastError && <p className="reason reason--warn">Last Flagsmith error: {progress.lastError}. Failed visitors are skipped, never invented.</p>}
      </div>
    </div>
  );
}
