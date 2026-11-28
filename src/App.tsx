import { Dashboard } from './components/Dashboard';
import { ForkGraphic } from './components/ForkGraphic';
import { Playground } from './components/Playground';
import { Simulator } from './components/Simulator';
import { CONVERSION_EVENT, ENVIRONMENT_ID, EXPERIMENTS_ENABLED, FLAG_KEY, GUARDRAIL_EVENT, IS_LIVE, maskKey } from './lib/config';
import { VARIANTS } from './lib/variants';

function Logo() {
  return (
    <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden>
      <path d="M16 28V18M16 18C16 13 9 12 9 5M16 18C16 13 23 12 23 5" stroke="currentColor" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <circle cx="9" cy="5" r="3" fill="var(--a)" />
      <circle cx="23" cy="5" r="3" fill="var(--b)" />
    </svg>
  );
}

function ModePill() {
  return IS_LIVE ? (
    <span className="pill pill--live">
      <i /> Flagsmith live · env {maskKey(ENVIRONMENT_ID)}
    </span>
  ) : (
    <a className="pill pill--demo" href="#setup">
      <i /> Demo mode · connect Flagsmith
    </a>
  );
}

const CODE = `import { createFlagsmithInstance } from '@flagsmith/flagsmith';

const flagsmith = createFlagsmithInstance();
await flagsmith.init({
  environmentID: import.meta.env.VITE_FLAGSMITH_ENVIRONMENT_ID,
  identity: visitorId,   // the split is per identity
  traits: { source: 'playground' },
  enableEvents: true,    // Flagsmith Experimentation
});

// Reading the flag this way records the exposure
const flag = flagsmith.getExperimentFlag('${FLAG_KEY}');
const variant = flag?.enabled ? flag.value : 'six_field';

render(variant === 'three_field' ? <ThreeFieldSignup/> : <SixFieldSignup/>);

// The primary metric, when the form is submitted
flagsmith.trackEvent('${CONVERSION_EVENT}');
await flagsmith.flushEvents();`;

export default function App() {
  return (
    <>
      <header className="nav">
        <div className="wrap nav-inner">
          <a href="#top" className="brand">
            <Logo /> ForkCast
          </a>
          <nav className="nav-links">
            <a href="#experiment">Experiment</a>
            <a href="#playground">Playground</a>
            <a href="#simulate">Simulator</a>
            <a href="#results">Results</a>
            <a href="#flagsmith">How it works</a>
          </nav>
          <ModePill />
        </div>
      </header>

      <main id="top">
        <section className="hero">
          <div className="wrap hero-inner">
            <div className="hero-copy">
              <p className="eyebrow">Fork + forecast · an experiment simulator for Flagsmith</p>
              <h1>
                Every product decision is a <em>fork.</em>
              </h1>
              <p className="lede">Test the path before you ship it. ForkCast forecasts how much traffic your experiment needs, rehearses it with simulated visitors through your real Flagsmith flag and Experimentation pipeline, and tells you which path to keep.</p>
              <div className="cta">
                <a className="btn btn--primary btn--lg" href="#playground">
                  Walk a path yourself
                </a>
                <a className="btn btn--ghost btn--lg" href="#simulate">
                  Run the simulator
                </a>
              </div>
              <dl className="hero-facts">
                <div>
                  <dt>Flag</dt>
                  <dd className="mono">{FLAG_KEY}</dd>
                </div>
                <div>
                  <dt>Split</dt>
                  <dd className="mono">50 / 50 by identity</dd>
                </div>
                <div>
                  <dt>Metric</dt>
                  <dd className="mono">{CONVERSION_EVENT}</dd>
                </div>
              </dl>
            </div>
            <div className="hero-art">
              <ForkGraphic />
            </div>
          </div>
        </section>

        <section id="experiment" className="section">
          <div className="wrap">
            <header className="section-head">
              <p className="eyebrow">01 · The fork</p>
              <h2>Does a shorter signup form get more people through it?</h2>
            </header>
            <div className="exp-grid">
              <article className="card card--hyp">
                <span className="card-k">Hypothesis</span>
                <p className="hyp">Reducing signup friction increases signup completion.</p>
                <dl className="exp-meta">
                  <div>
                    <dt>Primary metric</dt>
                    <dd>
                      <code>{CONVERSION_EVENT}</code> ÷ visitors who saw the form
                    </dd>
                  </div>
                  <div>
                    <dt>Guardrail</dt>
                    <dd>
                      <code>{GUARDRAIL_EVENT}</code>, a failed submit, which should not increase
                    </dd>
                  </div>
                  <div>
                    <dt>Assignment</dt>
                    <dd>Flagsmith multivariate flag, bucketed per stable identity</dd>
                  </div>
                  <div>
                    <dt>Decision</dt>
                    <dd>Run to the forecast's planned sample. Ship B only if its chance to beat A reaches 95% and the credible interval on the lift clears zero.</dd>
                  </div>
                </dl>
              </article>
              {(['six_field', 'three_field'] as const).map((id) => {
                const v = VARIANTS[id];
                return (
                  <article key={id} className={`card card--variant card--${v.letter.toLowerCase()}`}>
                    <div className="card-top">
                      <span className="letter">{v.letter}</span>
                      <span className="muted small">{v.role === 'control' ? 'Control' : 'Treatment'}</span>
                    </div>
                    <h3>{v.name}</h3>
                    <p className="mono small muted">value: "{v.id}"</p>
                    <ul className="fieldlist">
                      {v.fields.map((f) => (
                        <li key={f.id}>
                          <span className="ghost-input" /> {f.label}
                        </li>
                      ))}
                    </ul>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section id="playground" className="section section--tint">
          <div className="wrap">
            <header className="section-head">
              <p className="eyebrow">02 · Live playground</p>
              <h2>This form is whatever Flagsmith says it is.</h2>
              <p className="section-sub">You are a visitor. Flagsmith assigned your identity a path, and the signup below renders from that flag value. Fill it in and watch the events arrive. Re-roll your identity to land on the other path.</p>
            </header>
            <Playground />
          </div>
        </section>

        <section id="simulate" className="section">
          <div className="wrap">
            <header className="section-head">
              <p className="eyebrow">03 · Simulator</p>
              <h2>Forecast it. Then send the traffic.</h2>
              <p className="section-sub">Set what you believe about your visitors, and ForkCast forecasts how many you need and how many days of real traffic that is. Then rehearse it: simulated visitors go through the same assignment code{IS_LIVE ? ', bucketed by Flagsmith' : ' (a local hash in demo mode)'}, so you find a broken metric or a lopsided split before real users do. Every simulated event is tagged and can be filtered out.</p>
            </header>
            <Simulator />
          </div>
        </section>

        <section id="results" className="section section--tint">
          <div className="wrap">
            <header className="section-head">
              <p className="eyebrow">04 · Results</p>
              <h2>Which path wins?</h2>
            </header>
            <Dashboard />
          </div>
        </section>

        <section id="flagsmith" className="section">
          <div className="wrap">
            <header className="section-head">
              <p className="eyebrow">05 · How Flagsmith controls it</p>
              <h2>One flag decides the fork.</h2>
              <p className="section-sub">ForkCast never chooses a variant itself when Flagsmith is connected. Change the weighting or switch the flag off in Flagsmith and the next visitor sees the change, with no deploy.</p>
            </header>
            <ol className="flow">
              <li>
                <span className="flow-n">1</span>
                <h4>Identify</h4>
                <p>
                  Each visitor gets a stable identity (<code>visitor_…</code> or <code>sim_…</code>) sent to Flagsmith with traits.
                </p>
              </li>
              <li>
                <span className="flow-n">2</span>
                <h4>Bucket</h4>
                <p>
                  Flagsmith evaluates the multivariate flag <code>{FLAG_KEY}</code>: control <code>six_field</code> 50%, variation <code>three_field</code> 50%.
                </p>
              </li>
              <li>
                <span className="flow-n">3</span>
                <h4>Render</h4>
                <p>The SDK returns the value. React renders the six-field or three-field form. A disabled flag is a kill switch to the control.</p>
              </li>
              <li>
                <span className="flow-n">4</span>
                <h4>Measure</h4>
                <p>
                  {EXPERIMENTS_ENABLED ? (
                    <>
                      <code>getExperimentFlag</code> records the exposure. <code>trackEvent('{CONVERSION_EVENT}')</code> sends the signup and <code>trackEvent('{GUARDRAIL_EVENT}')</code> sends the guardrail, both under the same identity. Flagsmith's Bayesian engine reports each path's chance to be best, the lift and its credible interval.
                    </>
                  ) : (
                    <>
                      ForkCast logs exposure, field and completion events. Conversions are written back to the identity as the <code>{CONVERSION_EVENT}</code> trait.
                    </>
                  )}
                </p>
              </li>
            </ol>
            <div className="how-grid">
              <pre className="code">
                <code>{CODE}</code>
              </pre>
              <div className="panel">
                <div className="panel-head">
                  <span>Who does what</span>
                </div>
                <table className="duty">
                  <tbody>
                    <tr>
                      <th>Flagsmith</th>
                      <td>Assigns each identity to a path, keeps it sticky, holds the 50/50 weighting, kill switch, identity traits, flag analytics{EXPERIMENTS_ENABLED ? ', experiment exposures and conversions' : ''}.</td>
                    </tr>
                    <tr>
                      <th>ForkCast</th>
                      <td>Forecasts the sample size, renders the path, records events, simulates traffic, and gives a quick in-app read using the same Bayesian chance-to-win Flagsmith uses.</td>
                    </tr>
                    <tr>
                      <th>Labelled as simulated</th>
                      <td>Everything visitors do after assignment in the simulator. Toggle "Live" on the results to see only real interactions.</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {!IS_LIVE && (
            <div id="setup" className="setup panel">
              <div className="panel-head">
                <span>Connect your Flagsmith project</span>
                <span className="mode mode--demo">Not connected</span>
              </div>
              <ol className="steps">
                <li>
                  In Flagsmith, create a feature <code>{FLAG_KEY}</code>. Set its value to <code>six_field</code> (the control) and enable it.
                </li>
                <li>
                  Add a multivariate option <code>three_field</code> and give it a 50% weighting. The control keeps the other 50%.
                </li>
                <li>
                  Copy the environment's client-side key from <b>SDK Keys</b>.
                </li>
                <li>
                  Set <code>VITE_FLAGSMITH_ENVIRONMENT_ID</code> in <code>.env.local</code> or in Vercel's environment variables, then rebuild.
                </li>
              </ol>
            </div>
            )}
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="wrap footer-inner">
          <span className="brand brand--sm">
            <Logo /> ForkCast
          </span>
        </div>
      </footer>
    </>
  );
}
