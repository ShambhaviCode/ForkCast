import type { ExperimentEvent, EventSource } from './events';
import { sampleSizePerArm } from './forecast';
import { VARIANTS, type VariantId } from './variants';

export interface ArmSummary {
  variant: VariantId;
  exposed: number;
  started: number;
  completed: number;
  /** Exposed visitors who hit at least one validation error (the guardrail metric). */
  errored: number;
  rate: number;
  errorRate: number;
  ci: [number, number];
  /** Visitors who completed each field, keyed by field id. */
  fieldReach: Record<string, number>;
}

export interface Comparison {
  diff: number;
  relUplift: number | null;
  z: number;
  p: number;
  diffCi: [number, number];
  /** Bayesian chance that B's true completion rate is higher than A's. Null until both paths have visitors. */
  chance: number | null;
  /** 95% credible interval on the relative lift of B over A, like Flagsmith's results table. */
  liftCi: [number, number] | null;
  /** Chance that B's error rate is higher than A's (guardrail). */
  errorChance: number | null;
}

export type VerdictKind = 'empty' | 'collecting' | 'interim' | 'ship-b' | 'keep-a' | 'no-difference';
export interface Verdict {
  kind: VerdictKind;
  title: string;
  body: string;
  guardrail?: string;
}

/** Flagsmith Experimentation leaves "Collecting data" at 50 identities and 5 conversions per variation, and recommends at 95%. */
export const MIN_PER_ARM = 50;
export const MIN_CONVERSIONS = 5;
export const WIN_THRESHOLD = 0.95;

export function filterEvents(events: ExperimentEvent[], source: EventSource | 'all') {
  return source === 'all' ? events : events.filter((e) => e.source === source);
}

/** Abramowitz & Stegun 7.1.26 approximation of erf. */
function erf(x: number) {
  const s = Math.sign(x);
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return s * y;
}

export function normalCdf(z: number) {
  return 0.5 * (1 + erf(z / Math.SQRT2));
}

/** Wilson score interval for a binomial proportion. */
export function wilson(k: number, n: number, z = 1.96): [number, number] {
  if (n === 0) return [0, 0];
  const p = k / n;
  const denom = 1 + (z * z) / n;
  const centre = (p + (z * z) / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denom;
  return [Math.max(0, centre - half), Math.min(1, centre + half)];
}

export function summarize(events: ExperimentEvent[]): Record<VariantId, ArmSummary> {
  const blank = () => ({ exposed: new Set<string>(), started: new Set<string>(), completed: new Set<string>(), errored: new Set<string>(), fields: {} as Record<string, Set<string>> });
  const sets = { six_field: blank(), three_field: blank() };
  for (const e of events) {
    const s = sets[e.variant];
    if (!s) continue;
    if (e.name === 'exposure') s.exposed.add(e.visitor);
    else if (e.name === 'signup_started') s.started.add(e.visitor);
    else if (e.name === 'signup_completed') s.completed.add(e.visitor);
    else if (e.name === 'signup_error') s.errored.add(e.visitor);
    else if (e.name === 'field_completed' && e.field) (s.fields[e.field] ??= new Set()).add(e.visitor);
  }
  const out = {} as Record<VariantId, ArmSummary>;
  for (const id of Object.keys(sets) as VariantId[]) {
    const s = sets[id];
    // Only count outcomes of visitors we saw exposed, the way Flagsmith joins events to exposures.
    const completed = [...s.completed].filter((v) => s.exposed.has(v)).length;
    const errored = [...s.errored].filter((v) => s.exposed.has(v)).length;
    const exposed = s.exposed.size;
    const fieldReach: Record<string, number> = {};
    for (const f of VARIANTS[id].fields) fieldReach[f.id] = s.fields[f.id]?.size ?? 0;
    out[id] = {
      variant: id,
      exposed,
      started: s.started.size,
      completed,
      errored,
      rate: exposed ? completed / exposed : 0,
      errorRate: exposed ? errored / exposed : 0,
      ci: wilson(completed, exposed),
      fieldReach,
    };
  }
  return out;
}

/** Beta(1 + k, 1 + n - k) posterior mean and variance. */
function posterior(k: number, n: number) {
  const al = 1 + k;
  const be = 1 + n - k;
  const s = al + be;
  return { m: al / s, v: (al * be) / (s * s * (s + 1)) };
}

/** P(rate B > rate A) under independent Beta posteriors, normal approximation of the difference. */
export function chanceHigher(kA: number, nA: number, kB: number, nB: number): number | null {
  if (!nA || !nB) return null;
  const A = posterior(kA, nA);
  const B = posterior(kB, nB);
  return normalCdf((B.m - A.m) / Math.sqrt(A.v + B.v));
}

/**
 * Bayesian chance that B beats A on completion. This is the same kind of number
 * Flagsmith Experimentation reports as "Chance to be best".
 */
export function chanceToBeat(a: ArmSummary, b: ArmSummary): number | null {
  return chanceHigher(a.completed, a.exposed, b.completed, b.exposed);
}

/** 95% credible interval on the relative lift B/A − 1 (delta method on the log ratio of posterior means). */
export function liftInterval(a: ArmSummary, b: ArmSummary): [number, number] | null {
  if (!a.exposed || !b.exposed) return null;
  const A = posterior(a.completed, a.exposed);
  const B = posterior(b.completed, b.exposed);
  const ln = Math.log(B.m / A.m);
  const sd = Math.sqrt(B.v / (B.m * B.m) + A.v / (A.m * A.m));
  return [Math.exp(ln - 1.96 * sd) - 1, Math.exp(ln + 1.96 * sd) - 1];
}

/** Frequentist cross-check: two-proportion z-test of B against A. */
export function compare(a: ArmSummary, b: ArmSummary): Comparison {
  const n1 = a.exposed;
  const n2 = b.exposed;
  if (!n1 || !n2) return { diff: 0, relUplift: null, z: 0, p: 1, diffCi: [0, 0], chance: null, liftCi: null, errorChance: null };
  const p1 = a.completed / n1;
  const p2 = b.completed / n2;
  const pooled = (a.completed + b.completed) / (n1 + n2);
  const sePooled = Math.sqrt(pooled * (1 - pooled) * (1 / n1 + 1 / n2));
  const z = sePooled > 0 ? (p2 - p1) / sePooled : 0;
  const p = sePooled > 0 ? 2 * (1 - normalCdf(Math.abs(z))) : 1;
  const se = Math.sqrt((p1 * (1 - p1)) / n1 + (p2 * (1 - p2)) / n2);
  const diff = p2 - p1;
  return {
    diff,
    relUplift: p1 > 0 ? diff / p1 : null,
    z,
    p,
    diffCi: [diff - 1.96 * se, diff + 1.96 * se],
    chance: chanceToBeat(a, b),
    liftCi: liftInterval(a, b),
    errorChance: chanceHigher(a.errored, a.exposed, b.errored, b.exposed),
  };
}

export const fmtChance = (c: number) => (c > 0.999 ? '> 99.9%' : c < 0.001 ? '< 0.1%' : `${(c * 100).toFixed(1)}%`);
export const fmtLift = (x: number) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`;
export const fmtInterval = (ci: [number, number]) => `${fmtLift(ci[0])} to ${fmtLift(ci[1])}`;

/** Visitors per path still needed to resolve the observed difference (80% power), or null if the paths look identical. */
export function moreNeeded(a: ArmSummary, b: ArmSummary): number | null {
  const need = sampleSizePerArm(a.rate, b.rate);
  if (need === null) return null;
  return Math.max(0, need - Math.min(a.exposed, b.exposed));
}

/**
 * The decision rule, written to avoid the usual ways of fooling yourself:
 * wait for Flagsmith's minimums, don't stop before the planned sample, and only call a winner when the
 * chance clears 95% AND the credible interval on the lift no longer crosses zero.
 */
export function verdict(a: ArmSummary, b: ArmSummary, cmp: Comparison, simulated: number, plannedPerArm: number | null = null): Verdict {
  const total = a.exposed + b.exposed;
  const caveat =
    simulated > 0
      ? ` ${simulated === total ? 'All' : `${simulated} of ${total}`} visitors here are simulated, so read this as a test of the method, not a finding about real users.`
      : '';
  const guardrail =
    cmp.errorChance !== null && a.exposed >= MIN_PER_ARM && b.exposed >= MIN_PER_ARM
      ? cmp.errorChance >= WIN_THRESHOLD
        ? `Guardrail breached: B raises validation errors (${(b.errorRate * 100).toFixed(1)}% vs ${(a.errorRate * 100).toFixed(1)}%). Investigate before shipping.`
        : `Guardrail holds: validation errors did not increase (A ${(a.errorRate * 100).toFixed(1)}%, B ${(b.errorRate * 100).toFixed(1)}%).`
      : undefined;

  if (total === 0) {
    return { kind: 'empty', title: 'No visitors yet', body: 'Sign up in the playground or run the simulator to send visitors down both paths.' };
  }
  if (a.exposed < MIN_PER_ARM || b.exposed < MIN_PER_ARM || a.completed < MIN_CONVERSIONS || b.completed < MIN_CONVERSIONS) {
    const need = Math.max(0, MIN_PER_ARM - a.exposed) + Math.max(0, MIN_PER_ARM - b.exposed);
    return {
      kind: 'collecting',
      title: 'Collecting data',
      body: `Each path needs at least ${MIN_PER_ARM} visitors and ${MIN_CONVERSIONS} signups before there is anything to read${need ? `. About ${need} more visitors to go` : ''}.${caveat}`,
    };
  }

  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
  const chance = cmp.chance ?? 0.5;
  const ci = cmp.liftCi ?? [0, 0];
  const reading = `A ${pct(a.rate)} vs B ${pct(b.rate)}. Chance B is better: ${fmtChance(chance)}. Lift ${cmp.relUplift === null ? '—' : fmtLift(cmp.relUplift)}, 95% credible interval ${fmtInterval(ci)}.`;
  const minArm = Math.min(a.exposed, b.exposed);

  if (plannedPerArm !== null && minArm < plannedPerArm) {
    return {
      kind: 'interim',
      title: 'Interim read: keep it running',
      body: `${reading} The forecast planned ${plannedPerArm} visitors per path and the smaller path has ${minArm}. Checking early and stopping on a good-looking number is how noise becomes a conclusion.${caveat}`,
      guardrail,
    };
  }
  if (chance >= WIN_THRESHOLD && ci[0] > 0) {
    return {
      kind: 'ship-b',
      title: 'Ship path B: the three-field signup',
      body: `${reading} The interval sits entirely above zero, so the direction and a minimum size are both clear. The hypothesis holds. End the experiment and roll three_field out to everyone with the same flag.${caveat}`,
      guardrail,
    };
  }
  if (chance <= 1 - WIN_THRESHOLD && ci[1] < 0) {
    return {
      kind: 'keep-a',
      title: 'Keep path A: the six-field signup',
      body: `${reading} The interval sits entirely below zero, so the shorter form is worse. The hypothesis is rejected. End the experiment and keep six_field for everyone.${caveat}`,
      guardrail,
    };
  }
  const more = moreNeeded(a, b);
  return {
    kind: 'no-difference',
    title: 'Not enough evidence to call it',
    body: `${reading} The interval still crosses zero, so the data is consistent with B being worse as well as better.${
      more === null ? ' The paths look the same, and field count may not be the bottleneck.' : more > 0 ? ` To resolve a gap this size you'd need about ${more} more visitors per path.` : ' Keep it running a little longer.'
    }${caveat}`,
    guardrail,
  };
}

/** Running conversion rate per arm as visitors arrive, for the convergence chart. */
export function cumulative(events: ExperimentEvent[], points = 60) {
  const exposures = events.filter((e) => e.name === 'exposure');
  const completedBy = new Set(events.filter((e) => e.name === 'signup_completed').map((e) => `${e.variant}:${e.visitor}`));
  const series: Record<VariantId, { n: number; rate: number }[]> = { six_field: [], three_field: [] };
  const n: Record<VariantId, number> = { six_field: 0, three_field: 0 };
  const k: Record<VariantId, number> = { six_field: 0, three_field: 0 };
  const seen = new Set<string>();
  const step = Math.max(1, Math.floor(exposures.length / points));
  exposures.forEach((e, i) => {
    const key = `${e.variant}:${e.visitor}`;
    if (seen.has(key)) return;
    seen.add(key);
    n[e.variant] += 1;
    if (completedBy.has(key)) k[e.variant] += 1;
    if (i % step === 0 || i === exposures.length - 1) {
      for (const v of ['six_field', 'three_field'] as VariantId[]) {
        if (n[v] > 0) series[v].push({ n: n.six_field + n.three_field, rate: k[v] / n[v] });
      }
    }
  });
  return series;
}

export type CheckStatus = 'ok' | 'warn' | 'fail' | 'pending';
export interface WiringCheck {
  id: string;
  title: string;
  status: CheckStatus;
  detail: string;
}

/**
 * The four wiring mistakes that make an experiment's numbers meaningless while the dashboard looks healthy,
 * checked against the events this app sent.
 */
export function wiringChecks(events: ExperimentEvent[]): WiringCheck[] {
  const exposures = events.filter((e) => e.name === 'exposure');
  const byVisitor = new Map<string, Set<VariantId>>();
  for (const e of exposures) (byVisitor.get(e.visitor) ?? byVisitor.set(e.visitor, new Set()).get(e.visitor)!).add(e.variant);
  const visitors = byVisitor.size;
  const switched = [...byVisitor.values()].filter((s) => s.size > 1).length;
  const nA = [...byVisitor.entries()].filter(([, s]) => s.has('six_field')).length;
  const nB = [...byVisitor.entries()].filter(([, s]) => s.has('three_field')).length;
  const n = nA + nB;
  const srmZ = n ? Math.abs(nA - n / 2) / Math.sqrt(n / 4) : 0;
  const exposedKeys = new Set(exposures.map((e) => `${e.variant}:${e.visitor}`));
  const conversions = events.filter((e) => e.name === 'signup_completed');
  const orphans = conversions.filter((e) => !exposedKeys.has(`${e.variant}:${e.visitor}`)).length;
  const demo = exposures.filter((e) => e.assignment === 'demo').length;

  return [
    {
      id: 'identity',
      title: 'Stable identity',
      status: visitors === 0 ? 'pending' : switched === 0 ? 'ok' : 'fail',
      detail: visitors === 0 ? 'No visitors yet.' : switched === 0 ? `${visitors} visitors, and every one stayed on a single path.` : `${switched} visitors were seen on both paths: the identifier is not stable.`,
    },
    {
      id: 'split',
      title: 'Exposures on both paths, in line with 50/50',
      status: n < 20 ? 'pending' : nA === 0 || nB === 0 || srmZ > 3 ? 'fail' : 'ok',
      detail:
        n < 20
          ? `Waiting for 20 visitors (${n} so far).`
          : nA === 0 || nB === 0
            ? `One path has no exposures (A ${nA}, B ${nB}). The flag is read in one place and rendered from another.`
            : `A ${nA} · B ${nB} (${((nA / n) * 100).toFixed(1)}% / ${((nB / n) * 100).toFixed(1)}%)${srmZ > 3 ? ': sample ratio mismatch, so don’t trust the results.' : '. No sample ratio mismatch.'}`,
    },
    {
      id: 'conversions',
      title: 'Conversions fire alongside exposures',
      status: n < 20 ? 'pending' : conversions.length === 0 ? 'fail' : 'ok',
      detail: n < 20 ? 'Waiting for traffic.' : conversions.length === 0 ? `${n} exposures and no signup_completed: the metric event is not firing.` : `${conversions.length} signup_completed events for ${n} exposed visitors.`,
    },
    {
      id: 'join',
      title: 'Same identifier for exposure and conversion',
      status: conversions.length === 0 ? 'pending' : orphans === 0 ? 'ok' : 'fail',
      detail: conversions.length === 0 ? 'No conversions yet.' : orphans === 0 ? 'Every conversion belongs to a visitor who was exposed on that path.' : `${orphans} conversions have no matching exposure.`,
    },
    {
      id: 'source',
      title: 'Paths assigned by Flagsmith',
      status: n === 0 ? 'pending' : demo === 0 ? 'ok' : 'warn',
      detail: n === 0 ? 'No visitors yet.' : demo === 0 ? 'Every path came from the multivariate flag.' : `${demo} exposure${demo === 1 ? " was" : "s were"} assigned in demo mode, not by Flagsmith.`,
    },
  ];
}
