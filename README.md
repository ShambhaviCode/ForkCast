# ForkCast

**Every product decision is a fork. Test the path before you ship it.**

ForkCast (fork + forecast) is an experiment simulator for Flagsmith:

1. It **forecasts** how many visitors an A/B test needs, and how many days of traffic that is, before you start.
2. It **rehearses** the test with simulated visitors who go through your real Flagsmith flag and Experimentation event pipeline. An A/A run first shows what noise looks like.
3. It **checks the wiring**: stable identities, exposures on both paths, conversions firing, the same identity on exposure and conversion.
4. It **reads the result without overselling it**: chance to win, the credible interval on the lift, a guardrail, and no verdict before the planned sample is reached.

The experiment it ships with, built for Track 01 of the WeMakeDevs × Flagsmith hackathon (Toggle Wars), asks whether a three-field signup beats a six-field one on a fictional product, Tideline.

Live: https://forkcast-kappa-ten.vercel.app

## The experiment

| | |
|---|---|
| **Question** | Does cutting the signup form from six fields to three get more visitors to finish signing up? |
| **Hypothesis** | Reducing signup friction increases signup completion. |
| **Flag** | `signup_form_variant` (multivariate from the start) |
| **Path A, control** | `six_field`: full name, work email, password, company, role, team size |
| **Path B, treatment** | `three_field`: full name, work email, password |
| **Split** | 100% of identities, 50 / 50, assigned by Flagsmith per stable identity |
| **Primary metric** | `signup_completed`, measured as Occurrence, expected to **increase** |
| **Guardrail metric** | `signup_error` (a submit that failed validation), measured as Occurrence, **should not increase** |
| **Exposure** | recorded by `getExperimentFlag('signup_form_variant')` at the moment the form renders |
| **Planned sample** | set by the forecast before running: 222 visitors per path with the default assumptions |
| **Decision rule** | Reach the planned sample. Ship B only if its chance to beat A is at least 95% **and** the 95% credible interval on the lift sits entirely above zero. Check that the guardrail didn't get worse. |
| **Rollout** | end the experiment, then serve the winning value to everyone with the same flag |

## Why ForkCast exists

A/B tests usually fail quietly, not loudly:

- **Not enough traffic.** A 2-point lift on a 10% conversion rate needs about 3,800 visitors per variation. Teams find this out after two weeks of inconclusive data, or they stop the first time the number looks good. ForkCast's forecast fixes the sample before you start, and the verdict won't call a winner before you reach it.
- **Broken wiring.** A fresh identifier on every request reassigns visitors constantly. Reading the flag in one place and rendering from another leaves one side with no exposures. A metric event that never fires leaves conversions flat. Any of these still produces a healthy-looking dashboard. ForkCast's rehearsal pushes traffic through the real flag and events, and its wiring checks flag each of these mistakes.
- **Overselling the result.** "84% chance to win" with an interval from −14% to +44% is not a win. ForkCast shows the interval next to the chance, and says how much more traffic it would take to resolve the question.

## How Flagsmith runs the experiment

1. Every visitor gets a stable identity: `visitor_…` in the playground (saved in localStorage and reused across reloads), or `sim_<run>_<n>` in the simulator.
2. ForkCast starts the official JavaScript SDK (`@flagsmith/flagsmith` 12.6) for that identity: `createFlagsmithInstance().init({ environmentID, identity, traits, enableEvents: true })`.
3. Flagsmith assigns the identity to a path and returns `six_field` or `three_field`, and the same identity always gets the same value.
4. `getExperimentFlag('signup_form_variant')` reads that value and records the `$flag_exposure` event. React renders the form named by that same value, so we never read the flag in one place and render from another. If the flag is disabled, missing or unrecognised, the control is shown and the flag inspector says why.
5. `trackEvent('signup_completed')` fires when a valid form is submitted, and `trackEvent('signup_error')` fires on a visitor's first failed submit. Both use the same identity that was exposed. `flushEvents()` and `close()` make sure buffered events are actually sent.
6. Flagsmith's Bayesian engine computes each path's chance to be best, the lift and credible intervals on the Experiments page. **That page is the source of truth.**
7. Also used: the conversion is written as the identity trait `signup_completed = true`, simulated identities carry `simulated = true` and `forkcast_run`, Flag Analytics is on for the playground visitor, and a disabled flag acts as a kill switch.

## Reading the result

The results section is ForkCast's instant read of the events sent from *your* browser. It uses Beta posteriors, the same kind of model as Flagsmith's engine.

- **Chance B beats A** and the **lift with its 95% credible interval**. On the 502-visitor example from the WeMakeDevs walkthrough (247 at 30.4% vs 255 at 34.9%), ForkCast gives 86% and +14.7% [−10.7%, +47.4%]. Flagsmith reports 84% and +14.9% [−14.1%, +44.0%]. The numbers are close and the conclusion is the same: the interval crosses zero, so you can't call it yet.
- **Verdict states:** *Collecting data* (under 50 visitors or 5 signups per path) → *Interim read* (under the planned sample) → *Ship B* / *Keep A* (chance ≥ 95% **and** the interval clears zero) or *Not enough evidence* (with the extra visitors per path it would take).
- **Guardrail:** the validation-error rate on each path, and whether B made it worse.
- **Wiring checks:** each identity stays on one path; both paths get exposures with no sample ratio mismatch; conversions fire; every conversion matches an exposure; paths come from Flagsmith, not demo mode.
- **Live / Simulated filter:** see real interactions on their own at any time. Any verdict that includes simulated visitors says so.

## The simulator, and what is real

With Flagsmith connected, every **A/B** simulated visitor is a real Flagsmith identity, Flagsmith picks its path, and its exposure and metric events are real events in Flagsmith Experimentation. What the visitor *does* comes from a behaviour model you control:

- a chance to bounce before touching the form;
- at each field, a chance to give up, scaled by that field's friction;
- at each field, a 3% chance of a validation error that the visitor fixes.

The forecast shows the completion rates this model predicts before anything runs, so it's clear that a simulated result follows from those assumptions. The **A/A rehearsal** gives both paths identical behaviour, runs only in the browser, and never touches Flagsmith, so it shows you what noise looks like without polluting the real experiment. If a Flagsmith request fails, that visitor is skipped, never made up.

## Setup

```bash
npm install
cp .env.example .env.local      # then fill in the values below
npm run dev                     # http://localhost:5173
```

Without a key, the app runs in a labelled **demo mode**: a local 50/50 hash stands in for Flagsmith, so every screen still works.

### Configure Flagsmith

1. Create a project in [app.flagsmith.com](https://app.flagsmith.com).
2. **Features → Create Feature** `signup_form_variant`: enabled, value `six_field`. Add a variation `three_field` at 50%.
3. **Environment Settings → Warehouse**: select **Flagsmith** and click **Enable**.
4. **Metrics → Create Metric** (twice):
   - `signup_completed`: Occurrence, higher is better;
   - `signup_error`: Occurrence, lower is better.
5. **Experiments → Create Experiment**: flag `signup_form_variant`, rollout 100%, **Split evenly**. Primary metric `signup_completed` with direction **Increase**; add `signup_error` with **Should not increase**.
6. Copy the environment's **client-side** key from **SDK Keys** into `.env.local`:
   ```
   VITE_FLAGSMITH_ENVIRONMENT_ID=<client-side key>
   VITE_FLAGSMITH_EXPERIMENTS=true
   ```
   The client-side key is designed to be public. Never put a server-side key (`ser.…`) here, and never commit `.env.local`.

Optional: `VITE_FLAGSMITH_API_URL` (self-hosted), `VITE_FLAGSMITH_FLAG_KEY` (another flag name).

### What you should see when it works

- The header pill reads **Flagsmith live · env …xxxx**.
- In the playground, the flag inspector shows the identity, `Enabled true`, the value Flagsmith served, a latency, **Experiment · enrolled**, and "Value served by Flagsmith for this identity". Clicking **New visitor identity** a few times lands on both paths.
- Submitting the form sends `signup_completed`. In the browser's network tab, a `POST https://events.api.flagsmith.com/v1/events` returns **202**.
- After a simulator run, all the wiring checks on the results turn green.
- After a few minutes, click **Refresh results** in Flagsmith → Experiments: enrolled users, exposures and conversions appear for both variations.

The flag is locked while the experiment runs. To roll out the winner, end the experiment (this can't be undone), then serve the winning value to everyone.

## Deployment (Vercel)

```bash
vercel env add VITE_FLAGSMITH_ENVIRONMENT_ID production
vercel env add VITE_FLAGSMITH_EXPERIMENTS production   # true
vercel deploy --prod
```

Vite builds `VITE_` variables into the bundle, so redeploy after changing them.

## Scripts

| | |
|---|---|
| `npm run dev` | local dev server |
| `npm test` | unit tests (17): variant resolution, demo assignment, statistics, chance to win, the credible-interval reproduction of the blog example, interim, guardrail and verdict rules, wiring checks, forecast, A/A |
| `npm run build` | typecheck and production build |

## Code map

```
src/lib/config.ts      environment variables, live vs demo mode, metric names
src/lib/flagsmith.ts   Flagsmith SDK: identify, getExperimentFlag, trackEvent, traits, flush and close
src/lib/variants.ts    the two signup variants and how a flag value maps to a variant
src/lib/forecast.ts    expected rates, sample size per path, days of traffic
src/lib/plan.ts        the shared plan (assumptions and traffic) behind the forecast and the verdict
src/lib/simulator.ts   behaviour model, A/B and A/A simulation runner
src/lib/stats.ts       chance to win, credible interval, z-test cross-check, verdict, wiring checks
src/lib/events.ts      in-app event log (localStorage)
src/components/        Playground, SignupForm, Simulator, Dashboard, Charts, ForkGraphic
```
