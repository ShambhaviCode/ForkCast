# ForkCast: Toggle Wars submission

**Track 01: Test Something Real**
Live: https://forkcast-kappa-ten.vercel.app

> Before submitting, replace every `[from Flagsmith]` with the numbers on your experiment's results page (click **Refresh results** first). Report the credible interval as well as the chance to win.

## Project description

Every product decision is a fork. ForkCast (fork + forecast) lets you test the path before you ship it.

ForkCast **forecasts** how much traffic an A/B test needs and how many days that is. It **rehearses** the test with simulated visitors who go through your real Flagsmith flag and Experimentation pipeline. It **checks the wiring** mistakes that quietly invalidate experiments. Then it **reads** the result the honest way: chance to win, the credible interval on the lift, a guardrail, and no verdict before the planned sample.

The experiment it runs is real and live in Flagsmith Experimentation. The question: does a three-field signup get more people to finish signing up than a six-field one?

## How we used Flagsmith

Remove Flagsmith and ForkCast stops working. The flag is what decides which form each visitor sees.

- **Multivariate flag decides the UI.** `signup_form_variant` (`six_field` control, `three_field` variation), multivariate from day one. The rendered form is whichever value Flagsmith returns.
- **Flagsmith Experimentation runs the test:**
  - a managed warehouse;
  - a primary metric `signup_completed` (Occurrence, increase);
  - a guardrail metric `signup_error` (Occurrence, should not increase);
  - an experiment on the flag with 100% rollout and a 50/50 split.
- **Two calls do the work**, via JS SDK 12.6 with `enableEvents: true`:
  - `getExperimentFlag('signup_form_variant')` returns the value we render *and* records the exposure;
  - `trackEvent('signup_completed')` / `trackEvent('signup_error')` send the metrics under the same identity;
  - `flushEvents()` and `close()` make sure every simulated visitor's events are delivered.
- **Stable identities.** Playground visitors keep one id in localStorage across reloads. Every simulated visitor is its own Flagsmith identity, tagged with `simulated = true` and a run id.
- **The result comes from Flagsmith's Bayesian engine,** and ForkCast's instant read uses the same thresholds: 50 visitors and 5 conversions per variation, 95% to win.
- **The winner rolls out with the same flag** once the experiment ends.
- Also used: identity traits, Flag Analytics, and the kill switch (a disabled flag falls back to the control).

## The experiment

| | |
|---|---|
| Question | Does cutting signup from six fields to three get more visitors to finish signing up? |
| Hypothesis | Reducing signup friction increases signup completion. |
| Versions behind a flag | A = six-field signup (control), B = three-field signup |
| Metric from real events | `signup_completed`, sent with `trackEvent` the moment a valid form is submitted. Exposure is recorded by `getExperimentFlag` when the form renders. |
| Guardrail | `signup_error`, sent on a visitor's first failed submit. It should not increase. |
| Split | 100% of identities, 50/50, sticky per identity |
| Planned sample | Fixed before running: 222 visitors per path (the forecast at 80% power for the expected 52.6% vs 65.7%) |
| Traffic | Simulated visitors, which the rules allow. Each is a real Flagsmith identity with real exposure and metric events. Plus real people signing up on the live site. |
| Wiring checks | Stable identity ✓ · exposures on both paths, no sample ratio mismatch ✓ · conversions firing ✓ · same id on exposure and conversion ✓ (confirm on the results panel before submitting) |
| Result | Users enrolled **[from Flagsmith]** · chance B is best **[from Flagsmith]** · lift **[from Flagsmith]** · 95% credible interval **[from Flagsmith]** · guardrail **[from Flagsmith]** |
| Decision | **[Ship B / keep running]**. B ships only if the chance is at least 95% **and** the credible interval sits entirely above zero. Otherwise we report how much more traffic it would take. |

**How to read the result honestly.** Most of the traffic is simulated, and the simulated visitors follow a model where every extra field is another chance to give up. So the experiment shows two things:

- the whole chain works: flag → exposure → metric → Bayesian result → rollout;
- how big the effect is *under that model*.

It does not show how real people respond to shorter forms, and ForkCast says so next to every verdict. If the credible interval still crosses zero, the honest conclusion is "not enough traffic to call it", and ForkCast states how many more visitors per path would settle it. Real signups from the live site go through the same pipeline and count in Flagsmith's results.

## Impact

ForkCast is for anyone about to run an A/B test. It targets the three ways experiments quietly fail:

1. **Underpowered tests**, and stopping the first time the number looks good. The forecast fixes the sample size up front, and the verdict gives only an interim read until that sample is reached.
2. **Broken wiring**: unstable identifiers, exposures on one side only, a metric that never fires, conversions that don't match exposures. A rehearsal through the real flag, plus automatic wiring checks, catches all of these before real users arrive.
3. **Overselling.** The credible interval sits next to the chance to win, a guardrail is checked, and an A/A rehearsal shows what pure noise looks like.

## Creativity

The signup test is a classic. What's new is the **forecast → rehearse → check → read** loop wrapped around a real Flagsmith experiment:

- simulated visitors who are real Flagsmith identities;
- a local-only A/A mode that never pollutes the experiment;
- wiring checks taken straight from how experiments actually break;
- a verdict that refuses to declare a winner while the credible interval still crosses zero.

## Feedback for Flagsmith

- Multivariate flags plus identities made the experiment easy to wire up. `getExperimentFlag` returning the value *and* recording the exposure in one call removes a whole class of "read here, render there" bugs.
- `getExperimentFlag`, `trackEvent` and `flushEvents` are marked `@experimental @internal` in the 12.x typings and aren't in the main JS SDK reference yet. A JS/React page with a full end-to-end example would help.
- The OpenAPI spec lists `GET …/experiments/{id}/results/` but describes its response as the experiment object. Documenting the real results payload would let teams put results in their own dashboards.
- Events whose names match no metric are dropped silently. A notice like "events received with no matching metric" would save debugging time.
- A few older doc URLs (`/advanced-use/ab-testing`, `/clients/javascript/react`) return 404s. Redirects would help.
