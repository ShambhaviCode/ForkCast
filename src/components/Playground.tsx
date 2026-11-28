import { useCallback, useEffect, useMemo, useState } from 'react';
import { FLAG_KEY, IS_LIVE } from '../lib/config';
import { eventStore, type EventName } from '../lib/events';
import { assignVisitor, newIdentity, type AssignedVisitor } from '../lib/flagsmith';
import { useEvents } from '../lib/useEvents';
import { REASON_TEXT, VARIANTS } from '../lib/variants';
import { SignupForm } from './SignupForm';

const VISITOR_KEY = 'forkcast.visitor';

function storedVisitor() {
  try {
    const v = localStorage.getItem(VISITOR_KEY);
    if (v) return v;
    const id = newIdentity('visitor');
    localStorage.setItem(VISITOR_KEY, id);
    return id;
  } catch {
    return newIdentity('visitor');
  }
}

const EVENT_LABEL: Record<EventName, string> = {
  exposure: 'exposure',
  signup_started: 'signup_started',
  field_completed: 'field_completed',
  signup_error: 'signup_error',
  signup_completed: 'signup_completed',
};

export function Playground() {
  const [identity, setIdentity] = useState(storedVisitor);
  const [visitor, setVisitor] = useState<AssignedVisitor | null>(null);
  const [loading, setLoading] = useState(true);
  const [completed, setCompleted] = useState(false);
  const events = useEvents();

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setCompleted(eventStore.has((e) => e.visitor === identity && e.name === 'signup_completed'));
    assignVisitor(identity, { source: 'playground' }, { analytics: true }).then((v) => {
      if (cancelled) return;
      setVisitor(v);
      setLoading(false);
      const a = v.assignment;
      if (a.reason !== 'error' && !eventStore.has((e) => e.visitor === identity && e.name === 'exposure')) {
        eventStore.add({ name: 'exposure', visitor: identity, variant: a.variant, source: 'live', assignment: a.source });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [identity]);

  // When this visitor is replaced, flush its buffered Experimentation events and stop its SDK instance.
  useEffect(() => {
    if (!visitor) return;
    return () => {
      visitor.dispose().catch(() => {});
    };
  }, [visitor]);

  const a = visitor?.assignment;
  const track = useCallback(
    (name: EventName, field?: string) => {
      if (!a || a.reason === 'error') return;
      eventStore.add({ name, field, visitor: identity, variant: a.variant, source: 'live', assignment: a.source });
    },
    [a, identity],
  );

  const reroll = () => {
    const id = newIdentity('visitor');
    try {
      localStorage.setItem(VISITOR_KEY, id);
    } catch {
      /* ignore */
    }
    setVisitor(null);
    setIdentity(id);
  };

  const feed = useMemo(() => events.filter((e) => e.source === 'live').slice(-7).reverse(), [events]);
  const variant = a ? VARIANTS[a.variant] : null;

  return (
    <div className="pg">
      <div className="browser">
        <div className="browser-bar">
          <span className="dots">
            <i />
            <i />
            <i />
          </span>
          <span className="url">tideline.app/signup</span>
          {variant && (
            <span className={`chip chip--${variant.letter.toLowerCase()}`}>
              Path {variant.letter} · {variant.id}
            </span>
          )}
        </div>
        <div className="browser-body">
          <div className="product">
            <div className="product-brand">
              <span className="product-logo" aria-hidden />
              Tideline
            </div>
            {loading || !variant ? (
              <div className="product-loading">
                <span className="spinner" /> {IS_LIVE ? 'Asking Flagsmith which path this visitor takes…' : 'Assigning a path…'}
              </div>
            ) : completed ? (
              <div className="product-done">
                <div className="product-check">✓</div>
                <h3>You're in.</h3>
                <p>
                  <code>signup_completed</code> was recorded for <code>{identity}</code> on path {variant.letter}
                  {IS_LIVE ? ' and saved as a trait on the Flagsmith identity.' : '.'}
                </p>
                <button className="btn btn--ink" onClick={reroll}>
                  Next visitor →
                </button>
              </div>
            ) : (
              <>
                <h3 className="product-title">Start your free trial</h3>
                <p className="product-sub">Ship release notes your users actually read.</p>
                <SignupForm
                  key={`${identity}-${variant.id}`}
                  variant={variant.id}
                  onStart={() => track('signup_started')}
                  onFieldDone={(f) => track('field_completed', f)}
                  onError={() => {
                    // Occurrence metric: count each visitor's first failed submit only.
                    if (eventStore.has((e) => e.visitor === identity && e.name === 'signup_error')) return;
                    track('signup_error');
                    visitor?.guardrail();
                  }}
                  onComplete={() => {
                    track('signup_completed');
                    setCompleted(true);
                    void visitor?.convert();
                  }}
                />
              </>
            )}
          </div>
        </div>
      </div>

      <aside className="inspector">
        <div className="panel">
          <div className="panel-head">
            <span>Flag inspector</span>
            <span className={`mode ${IS_LIVE ? 'mode--live' : 'mode--demo'}`}>{IS_LIVE ? 'Flagsmith live' : 'Demo mode'}</span>
          </div>
          <dl className="kv">
            <dt>Identity</dt>
            <dd className="mono">{identity}</dd>
            <dt>Flag</dt>
            <dd className="mono">{FLAG_KEY}</dd>
            <dt>Enabled</dt>
            <dd className="mono">{a ? (a.enabled === null ? '—' : String(a.enabled)) : '…'}</dd>
            <dt>Value</dt>
            <dd className="mono">{a ? (a.raw ?? '—') : '…'}</dd>
            <dt>Renders</dt>
            <dd>{variant ? `Path ${variant.letter} · ${variant.fields.length} fields` : '…'}</dd>
            {a && a.source === 'flagsmith' && (
              <>
                <dt>Latency</dt>
                <dd className="mono">{a.latencyMs} ms</dd>
              </>
            )}
            {a?.experiment && (
              <>
                <dt>Experiment</dt>
                <dd>
                  {a.experiment.name} · {a.experiment.inExperiment ? 'enrolled' : 'not enrolled'}
                </dd>
              </>
            )}
          </dl>
          {a && <p className={`reason ${a.reason === 'flag-value' ? 'reason--ok' : 'reason--warn'}`}>{REASON_TEXT[a.reason]}{a.error ? `: ${a.error}` : '.'}</p>}
          <button className="btn btn--ghost btn--block" onClick={reroll}>
            ↻ New visitor identity
          </button>
          <p className="hint">
            {IS_LIVE
              ? 'A new identity is bucketed again by Flagsmith using the flag’s percentage split. The same identity always gets the same path.'
              : 'Demo mode uses a local 50/50 hash. Add a Flagsmith environment key to let Flagsmith decide.'}
          </p>
        </div>

        <div className="panel">
          <div className="panel-head">
            <span>Live event stream</span>
            <span className="muted mono">{events.filter((e) => e.source === 'live').length} total</span>
          </div>
          {feed.length === 0 ? (
            <p className="hint">Focus a field to fire your first event.</p>
          ) : (
            <ul className="feed">
              {feed.map((e) => (
                <li key={e.id}>
                  <span className={`dot dot--${VARIANTS[e.variant].letter.toLowerCase()}`} />
                  <span className="mono">{EVENT_LABEL[e.name]}</span>
                  {e.field && <span className="muted mono">.{e.field}</span>}
                  <span className="muted mono feed-t">{new Date(e.t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}
