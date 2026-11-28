<p align="center">
  <img src="docs/logo.svg" width="88" height="88" alt="ForkCast logo" />
</p>

<h1 align="center">ForkCast</h1>

<p align="center"><b>Every product decision is a fork. Test the path before you ship it.</b></p>

<p align="center">
Forecast how much traffic an A/B test needs, rehearse it through a real Flagsmith flag and Experimentation pipeline, catch the wiring mistakes that quietly ruin experiments, and read the result without fooling yourself.
</p>

<p align="center">
  <a href="https://forkcast-kappa-ten.vercel.app"><b>Open the live app →</b></a>
  &nbsp;·&nbsp; <a href="#how-flagsmith-is-used">How Flagsmith is used</a>
  &nbsp;·&nbsp; <a href="#the-experiment">The experiment</a>
  &nbsp;·&nbsp; <a href="#reading-the-result-honestly">Reading the result</a>
  &nbsp;·&nbsp; <a href="SUBMISSION.md">Submission</a>
</p>

<p align="center">
  <img alt="Flagsmith Experimentation" src="https://img.shields.io/badge/Flagsmith-Experimentation-5EE0C1?style=flat-square" />
  <img alt="Toggle Wars Track 01" src="https://img.shields.io/badge/Toggle%20Wars-Track%2001-8EA6FF?style=flat-square" />
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" />
  <img alt="Vite" src="https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white" />
  <img alt="TypeScript strict" src="https://img.shields.io/badge/TypeScript-strict-3178C6?style=flat-square&logo=typescript&logoColor=white" />
  <img alt="Tests" src="https://img.shields.io/badge/tests-17%20passing-5EE0C1?style=flat-square" />
  <img alt="Deployed on Vercel" src="https://img.shields.io/badge/deployed-Vercel-000000?style=flat-square&logo=vercel&logoColor=white" />
  <img alt="License MIT" src="https://img.shields.io/badge/license-MIT-F2B35B?style=flat-square" />
</p>

<p align="center">
  <img src="docs/screenshots/01-hero.png" alt="ForkCast home page: one stream of visitors forking into path A (six fields) and path B (three fields)" width="100%" />
</p>

## The problem

Every product team argues about forks like "should signup ask for six things or three?" An A/B test is how you settle it. In practice, A/B tests fail quietly, not loudly:

- **Not enough traffic.** A two-point lift on a 10% conversion rate needs about 3,800 visitors per variation. Teams find this out after two weeks of inconclusive data, or they stop the moment the number looks good.
- **Broken wiring.** A fresh identifier on every request, the flag read in one place and rendered from another, a metric event that never fires. Each of these still produces a healthy-looking dashboard, with meaningless numbers underneath.
- **Overselling.** "84% chance to win" with an interval from −14% to +44% is not a win, but it often gets shipped as one.

## What ForkCast does

ForkCast puts one real experiment behind one Flagsmith multivariate flag, and wraps it in the tooling you need to run it properly.

| | |
|---|---|
| 🍴 **A real fork, decided by Flagsmith** | A six-field and a three-field signup sit behind the multivariate flag `signup_form_variant`. Flagsmith assigns each visitor to a path and the form renders from that value. A live flag inspector shows the identity, value, latency and experiment enrolment. |
| 🔮 **Forecast before you spend traffic** | Set what you believe about your visitors and ForkCast predicts each path's completion rate, the visitors per path you need (80% power) and how many days of traffic that is. That becomes the planned sample. |
| 🧪 **Rehearse through the real pipeline** | Simulated visitors are real Flagsmith identities. Flagsmith picks the path and records the exposure, and their signups and errors are real Experimentation events. A local-only **A/A rehearsal** shows what pure noise looks like. |
| 🔌 **Wiring checks** | Stable identity, exposures on both paths with no sample ratio mismatch, conversions firing, the same identity on exposure and conversion. These are the mistakes that quietly invalidate a result. |
| 📏 **Results you can explain** | Chance to beat control, lift with its **95% credible interval**, a **guardrail** metric, a running-rate chart and a field-by-field drop-off funnel. No winner while the interval crosses zero or before the planned sample. |
| 🏷️ **Honest by design** | Every simulated event is labelled and can be filtered out. Every verdict says how much of its data is simulated. If a Flagsmith request fails, that visitor is skipped, never made up. |

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/03-playground.png" alt="Live playground with flag inspector" /></td>
    <td width="50%"><img src="docs/screenshots/04-simulator.png" alt="Simulator with forecast and visitor matrix" /></td>
  </tr>
  <tr>
    <td><b>Playground:</b> Flagsmith served this identity a path, the form renders from the flag value, and every event streams in.</td>
    <td><b>Forecast and simulator:</b> the forecast sets the sample, then each simulated visitor runs through real Flagsmith.</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/05-results.png" alt="Results with chance to win, credible interval and verdict" /></td>
    <td><img src="docs/screenshots/06-checks.png" alt="Wiring checks and guardrail" /></td>
  </tr>
  <tr>
    <td><b>Results:</b> 99.9% chance B beats A, with an interval of +8.4% to +49.4%, and still only an <i>interim read</i>, because the smaller path hadn't reached the planned 222 visitors.</td>
    <td><b>Wiring checks and guardrail:</b> the four mistakes that ruin experiments, plus <code>signup_error</code>, which should not increase.</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/07-charts.png" alt="Completion chart, running rate and drop-off funnel" /></td>
    <td><img src="docs/screenshots/08-aa.png" alt="A/A rehearsal showing what noise looks like" /></td>
  </tr>
  <tr>
    <td><b>Charts:</b> completion with confidence whiskers, the paths separating as traffic grows, and where path A loses people.</td>
    <td><b>A/A rehearsal:</b> both paths behave the same, and one still "wins" sometimes. This is noise, and it stays local so it never touches the experiment.</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/02-experiment.png" alt="The experiment: hypothesis, metrics and the two variants" /></td>
    <td><img src="docs/screenshots/09-flagsmith.png" alt="How Flagsmith controls the experiment" /></td>
  </tr>
  <tr>
    <td><b>The experiment:</b> one question, a hypothesis, a primary metric, a guardrail and the decision rule, written down before looking.</td>
    <td><b>How Flagsmith controls it:</b> identify, assign, render and measure, with the actual SDK calls.</td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/10-mobile.png" alt="ForkCast on a phone" width="280" /><br/>
  <sub><b>Mobile:</b> responsive down to phone widths.</sub>
</p>

## Try it in 60 seconds (for judges)

1. Open **[forkcast-kappa-ten.vercel.app](https://forkcast-kappa-ten.vercel.app)**. The header pill reads **Flagsmith live**.
2. In the **Playground**, look at the flag inspector: the identity, `signup_form_variant`, the value Flagsmith served, and the form rendered from it. Click **New visitor identity** a few times and you'll land on both paths.
3. Submit with an empty field (that sends `signup_error`), then fill it in and submit (`signup_completed`). In the network tab, Flagsmith's events API answers **202**.
4. In the **Simulator**, read the forecast, click **forecast**, then **Run**. Watch hundreds of real Flagsmith identities split down both paths.
5. In **Results**, check that the wiring checks are green, then read the chance to win, the credible interval, the guardrail and the verdict.
6. Switch to **A/A rehearsal** and run 500 visitors to see what noise looks like.

## How Flagsmith is used

Flagsmith isn't a wrapper around the app, it's the mechanism. Remove it and the experiment has no paths, no exposures and no result.

| Capability | Flagsmith feature | Where in ForkCast |
|---|---|---|
| Decide which signup form renders | Multivariate flag `signup_form_variant` (`six_field` control, `three_field` variation, 50/50) | Playground, simulator |
| Keep every visitor on one path | Identities. Stable `visitor_…` ids in localStorage, `sim_<run>_<n>` per simulated visitor | `src/lib/flagsmith.ts` |
| Record exposures where the value is read | `getExperimentFlag('signup_form_variant')`, which serves the value and logs `$flag_exposure` in one call | `assignVisitor()` |
| Measure the primary metric | `trackEvent('signup_completed')`, an Occurrence metric expected to **increase** | Signup submit |
| Guard against a hidden cost | `trackEvent('signup_error')`, an Occurrence metric that **should not increase** | Failed submit |
| Make sure events arrive | `enableEvents: true`, then `flushEvents()` and `close()` after each simulated visitor | Simulator |
| Work out the winner | Flagsmith Experimentation's Bayesian engine: chance to be best, lift, credible interval | Flagsmith → Experiments |
| Roll out the winner | End the experiment and serve the winning value with the same flag. No deploy. | Flagsmith |
| Extras | Identity traits (`signup_completed`, `simulated`, `forkcast_run`), Flag Analytics, kill switch (disabled flag → control) | Throughout |

```ts
const flagsmith = createFlagsmithInstance();
await flagsmith.init({ environmentID, identity: visitorId, enableEvents: true });

const flag = flagsmith.getExperimentFlag('signup_form_variant'); // value + exposure
render(flag?.value === 'three_field' ? <ThreeFieldSignup /> : <SixFieldSignup />);

flagsmith.trackEvent('signup_completed');                         // primary metric
await flagsmith.flushEvents();
```

## The experiment

| | |
|---|---|
| **Question** | Does cutting signup from six fields to three get more visitors to finish signing up? |
| **Hypothesis** | Reducing signup friction increases signup completion. |
| **Path A, control** | `six_field`: full name, work email, password, company, role, team size |
| **Path B, treatment** | `three_field`: full name, work email, password |
| **Split** | 100% of identities, 50 / 50, sticky per identity |
| **Primary metric** | `signup_completed` (Occurrence, increase) |
| **Guardrail** | `signup_error` (Occurrence, should not increase) |
| **Planned sample** | Set by the forecast before running: 222 visitors per path with the default assumptions |
| **Decision rule** | Reach the planned sample. Ship B only if its chance to beat A is at least 95% **and** the 95% credible interval on the lift sits entirely above zero. Check that the guardrail didn't get worse. |

## Reading the result honestly

- **Flagsmith's Experiments page is the source of truth.** ForkCast's results panel is an instant read of the events sent from your browser, using Beta posteriors, the same kind of model Flagsmith uses. On the 502-visitor example in the WeMakeDevs walkthrough, ForkCast gives 86%, +14.7% [−10.7%, +47.4%] and Flagsmith gives 84%, +14.9% [−14.1%, +44.0%]. The numbers are close and the conclusion is the same: the interval crosses zero, so you can't call it.
- **Verdict states:** *Collecting data* (under 50 visitors or 5 signups per path) → *Interim read* (under the planned sample) → *Ship B* / *Keep A* (chance ≥ 95% **and** the interval clears zero) or *Not enough evidence* (with how many more visitors per path it would take).
- **What's simulated:** with Flagsmith connected, each simulated visitor is a real identity, Flagsmith assigns its path, and its events are real. What it *does* comes from a behaviour model you control: a bounce rate, a chance to give up at each field (scaled by that field's friction), and a 3% chance of a validation error per field. So a simulated result shows the setup works and the effect size *under that model*. It does not show how real people behave, and every verdict says so.

## Architecture

```
Browser (React 19 + Vite)
 ├─ Playground ──┐
 ├─ Simulator ───┼─► assignVisitor(identity) ──► Flagsmith Edge API ── flag value + experiment enrolment
 │               │        getExperimentFlag ───► Flagsmith events API ─ $flag_exposure
 │               │        trackEvent ──────────► Flagsmith events API ─ signup_completed / signup_error
 │               └─► in-app event log (localStorage) ─► stats: chance, credible interval, verdict, wiring checks
 └─ Forecast ───────► planned sample per path ───────────────────────────────▲
Flagsmith Experimentation (managed warehouse + Bayesian engine) ─► Experiments results page
```

- **No backend.** A static Vite build on Vercel. Flagsmith is the only service.
- **Pure logic, tested:** `src/lib/stats.ts` (chance, credible interval, verdict, wiring checks), `src/lib/forecast.ts` (sample size), `src/lib/simulator.ts` (behaviour model, A/B and A/A).
- **Runs with zero configuration:** with no key, a labelled demo mode replaces Flagsmith with a local 50/50 hash.
- **Safe keys:** only the client-side environment key, which is public by design. `.env.local` is gitignored, and no server-side key is ever used.
- **Accessible:** semantic sections, keyboard-friendly controls, `prefers-reduced-motion` respected.

## Run it locally

```bash
git clone https://github.com/ShambhaviCode/ForkCast.git
cd ForkCast
npm install
npm run dev          # http://localhost:5173, works with no keys (demo mode)
```

Add these to `.env.local` to connect Flagsmith (see `.env.example`):

| Variable | Turns on |
|---|---|
| `VITE_FLAGSMITH_ENVIRONMENT_ID` | Live flag evaluation and identities (the client-side key from **SDK Keys**) |
| `VITE_FLAGSMITH_EXPERIMENTS` | `true` to send exposures and metric events to Flagsmith Experimentation |
| `VITE_FLAGSMITH_API_URL` | Optional, for self-hosted Flagsmith |
| `VITE_FLAGSMITH_FLAG_KEY` | Optional, to use a different flag name |

### Set up Flagsmith (about 5 minutes)

1. **Features → Create Feature** `signup_form_variant`: enabled, value `six_field`. Add a variation `three_field` at 50%.
2. **Environment Settings → Warehouse**: select **Flagsmith** and click **Enable**.
3. **Metrics → Create Metric**: `signup_completed` (Occurrence, higher is better) and `signup_error` (Occurrence, lower is better).
4. **Experiments → Create Experiment** on `signup_form_variant`: rollout 100%, **Split evenly**. Primary metric `signup_completed` → **Increase**. Add `signup_error` → **Should not increase**.

### What you should see when it works

- The header reads **Flagsmith live · env …xxxx**, and the flag inspector says "Value served by Flagsmith for this identity" and **Experiment · enrolled**.
- Submitting the form gets a **202** from `events.api.flagsmith.com/v1/events`.
- After a simulator run, every wiring check is green.
- A few minutes later, **Refresh results** in Flagsmith → Experiments shows enrolled users, exposures and conversions for both variations.

## Deploy

```bash
vercel env add VITE_FLAGSMITH_ENVIRONMENT_ID production
vercel env add VITE_FLAGSMITH_EXPERIMENTS production    # true
vercel deploy --prod
```

`VITE_` variables are built into the bundle, so redeploy after changing them.

## Quality

```bash
npm run typecheck    # strict TypeScript
npm test             # 17 unit tests: variant resolution, assignment, statistics, credible interval
                     # (reproduces the WeMakeDevs example), interim/guardrail/verdict rules,
                     # wiring checks, forecast, A/A
npm run build        # typecheck + production build
```

## Project layout

```
src/lib/config.ts      environment variables, live vs demo mode, metric names
src/lib/flagsmith.ts   Flagsmith SDK: identify, getExperimentFlag, trackEvent, traits, flush and close
src/lib/variants.ts    the two signup variants and how a flag value maps to a variant
src/lib/forecast.ts    expected rates, sample size per path, days of traffic
src/lib/plan.ts        the shared plan behind the forecast and the verdict
src/lib/simulator.ts   behaviour model, A/B and A/A runs
src/lib/stats.ts       chance to win, credible interval, z-test cross-check, verdict, wiring checks
src/lib/events.ts      in-app event log (localStorage)
src/components/        Playground, SignupForm, Simulator, Dashboard, Charts, ForkGraphic
```

<p align="center">
  <sub>Tideline, the product in the playground, is fictional. The signup form never stores or sends what you type.</sub><br/>
  <sub>Built by Shambhavi for Toggle Wars · <a href="https://github.com/ShambhaviCode">GitHub</a> · <a href="LICENSE">MIT License</a></sub>
</p>
