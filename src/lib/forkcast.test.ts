import { describe, expect, it } from 'vitest';
import type { ExperimentEvent } from './events';
import { demoAssign, hashBucket } from './flagsmith';
import { journeyEvents, rng, simulateJourney } from './simulator';
import { chanceToBeat, compare, normalCdf, summarize, verdict, wilson, wiringChecks } from './stats';
import { forecast, sampleSizePerArm } from './forecast';
import { parseVariant, resolveVariant } from './variants';

describe('variant resolution from Flagsmith flag state', () => {
  it('renders the served value when the flag is on', () => {
    expect(resolveVariant(true, true, 'three_field')).toEqual({ variant: 'three_field', reason: 'flag-value' });
    expect(resolveVariant(true, true, 'six_field')).toEqual({ variant: 'six_field', reason: 'flag-value' });
  });
  it('falls back to the control as a kill switch, for missing flags and for unknown values', () => {
    expect(resolveVariant(true, false, 'three_field').variant).toBe('six_field');
    expect(resolveVariant(false, false, undefined).reason).toBe('flag-missing');
    expect(resolveVariant(true, true, 'purple').reason).toBe('unknown-value');
  });
  it('parses tolerant values', () => {
    expect(parseVariant(' Three_Field ')).toBe('three_field');
    expect(parseVariant(null)).toBeNull();
  });
});

describe('demo assignment', () => {
  it('is sticky per identity and roughly 50/50', () => {
    expect(demoAssign('visitor_x').variant).toBe(demoAssign('visitor_x').variant);
    let b = 0;
    for (let i = 0; i < 4000; i++) if (hashBucket(`sim_${i}`) >= 50) b++;
    expect(b / 4000).toBeGreaterThan(0.45);
    expect(b / 4000).toBeLessThan(0.55);
  });
});

describe('statistics', () => {
  it('normal CDF and Wilson interval behave', () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 6);
    expect(normalCdf(1.96)).toBeCloseTo(0.975, 3);
    const [lo, hi] = wilson(50, 100);
    expect(lo).toBeCloseTo(0.404, 2);
    expect(hi).toBeCloseTo(0.596, 2);
  });

  const ev = (visitor: string, variant: 'six_field' | 'three_field', name: ExperimentEvent['name']): ExperimentEvent => ({
    id: `${visitor}-${name}`,
    t: 0,
    name,
    visitor,
    variant,
    source: 'simulated',
    assignment: 'demo',
  });

  it('counts unique visitors and only conversions of exposed visitors', () => {
    const events = [ev('a1', 'six_field', 'exposure'), ev('a1', 'six_field', 'exposure'), ev('a1', 'six_field', 'signup_completed'), ev('ghost', 'six_field', 'signup_completed')];
    const s = summarize(events);
    expect(s.six_field.exposed).toBe(1);
    expect(s.six_field.completed).toBe(1);
    expect(s.six_field.rate).toBe(1);
  });

  it('calls a clear winner and waits on small samples', () => {
    const mk = (variant: 'six_field' | 'three_field', n: number, k: number) => {
      const out: ExperimentEvent[] = [];
      for (let i = 0; i < n; i++) {
        out.push(ev(`${variant}${i}`, variant, 'exposure'));
        if (i < k) out.push(ev(`${variant}${i}`, variant, 'signup_completed'));
      }
      return out;
    };
    const big = summarize([...mk('six_field', 400, 160), ...mk('three_field', 400, 240)]);
    const cmp = compare(big.six_field, big.three_field);
    expect(cmp.p).toBeLessThan(0.001);
    expect(verdict(big.six_field, big.three_field, cmp, 800).kind).toBe('ship-b');
    expect(verdict(big.six_field, big.three_field, cmp, 800).body).toMatch(/simulated/);

    expect(cmp.chance).toBeGreaterThan(0.999);
    expect(chanceToBeat(big.three_field, big.six_field)).toBeLessThan(0.001);

    const small = summarize([...mk('six_field', 20, 5), ...mk('three_field', 20, 15)]);
    expect(verdict(small.six_field, small.three_field, compare(small.six_field, small.three_field), 0).kind).toBe('collecting');

    const same = summarize([...mk('six_field', 300, 150), ...mk('three_field', 300, 152)]);
    expect(verdict(same.six_field, same.three_field, compare(same.six_field, same.three_field), 0).kind).toBe('no-difference');
  });
});

describe('simulator behaviour model', () => {
  it('produces no difference when abandonment is zero', () => {
    const r = rng(1);
    const cfg = { visitors: 0, abandonPerField: 0, bounce: 0, errorPerField: 0 };
    expect(simulateJourney('six_field', cfg, r).completed).toBe(true);
    expect(simulateJourney('three_field', cfg, r).completed).toBe(true);
  });
  it('emits ordered, labelled events for a journey', () => {
    const a = demoAssign('sim_1');
    const events = journeyEvents(a, { started: true, completedFields: ['name'], errored: false, completed: false }, 'run1', 1000);
    expect(events.map((e) => e.name)).toEqual(['exposure', 'signup_started', 'field_completed']);
    expect(events.every((e) => e.source === 'simulated' && e.run === 'run1')).toBe(true);
  });
});

describe('forecast', () => {
  it('matches the textbook sample size for 10% vs 12%', () => {
    // Standard result: about 3,841 per arm for p1 = 0.10, p2 = 0.12, alpha 0.05, power 0.8.
    const n = sampleSizePerArm(0.1, 0.12)!;
    expect(n).toBeGreaterThan(3800);
    expect(n).toBeLessThan(3900);
  });
  it('has nothing to detect when the rates are equal, and converts traffic into days', () => {
    expect(sampleSizePerArm(0.5, 0.5)).toBeNull();
    expect(forecast({ abandonPerField: 0, bounce: 0.2 }, 100).perArm).toBeNull();
    const f = forecast({ abandonPerField: 0.07, bounce: 0.18 }, 100);
    expect(f.b).toBeGreaterThan(f.a);
    expect(f.days).toBe(Math.ceil(f.total! / 100));
  });
});

describe('reading results without overselling them', () => {
  const ev = (visitor: string, variant: 'six_field' | 'three_field', name: ExperimentEvent['name']): ExperimentEvent => ({
    id: `${visitor}-${name}-${Math.random()}`,
    t: 0,
    name,
    visitor,
    variant,
    source: 'live',
    assignment: 'flagsmith',
  });
  const mk = (variant: 'six_field' | 'three_field', n: number, k: number, errors = 0) => {
    const out: ExperimentEvent[] = [];
    for (let i = 0; i < n; i++) {
      out.push(ev(`${variant}${i}`, variant, 'exposure'));
      if (i < k) out.push(ev(`${variant}${i}`, variant, 'signup_completed'));
      if (i < errors) out.push(ev(`${variant}${i}`, variant, 'signup_error'));
    }
    return out;
  };

  it('reports a credible interval that crosses zero for a noisy 84%-style lead, and refuses to call it', () => {
    // Roughly the blog example: 30.4% vs 34.9% on ~250 visitors each.
    const s = summarize([...mk('six_field', 247, 75), ...mk('three_field', 255, 89)]);
    const cmp = compare(s.six_field, s.three_field);
    expect(cmp.chance!).toBeGreaterThan(0.8);
    expect(cmp.chance!).toBeLessThan(0.9);
    expect(cmp.liftCi![0]).toBeLessThan(0);
    expect(cmp.liftCi![1]).toBeGreaterThan(0.3);
    const v = verdict(s.six_field, s.three_field, cmp, 0);
    expect(v.kind).toBe('no-difference');
    expect(v.body).toMatch(/crosses zero/);
    expect(v.body).toMatch(/more visitors per path/);
  });

  it('gives an interim read before the planned sample, even when the lead is strong', () => {
    const s = summarize([...mk('six_field', 120, 50), ...mk('three_field', 120, 85)]);
    const cmp = compare(s.six_field, s.three_field);
    expect(verdict(s.six_field, s.three_field, cmp, 0, 222).kind).toBe('interim');
    expect(verdict(s.six_field, s.three_field, cmp, 0, 100).kind).toBe('ship-b');
  });

  it('flags a breached guardrail', () => {
    const s = summarize([...mk('six_field', 300, 120, 10), ...mk('three_field', 300, 200, 60)]);
    const v = verdict(s.six_field, s.three_field, compare(s.six_field, s.three_field), 0);
    expect(v.guardrail).toMatch(/breached/);
  });
});

describe('wiring checks', () => {
  const base = { source: 'live' as const, assignment: 'flagsmith' as const, t: 0 };
  it('passes a clean experiment', () => {
    const events: ExperimentEvent[] = [];
    for (let i = 0; i < 40; i++) {
      const variant = i % 2 ? 'three_field' : 'six_field';
      events.push({ ...base, id: `e${i}`, name: 'exposure', visitor: `v${i}`, variant });
      if (i % 3 === 0) events.push({ ...base, id: `c${i}`, name: 'signup_completed', visitor: `v${i}`, variant });
    }
    expect(wiringChecks(events).every((c) => c.status === 'ok')).toBe(true);
  });
  it('catches an unstable identity, a missing side, flat conversions and orphan conversions', () => {
    const events: ExperimentEvent[] = [];
    for (let i = 0; i < 30; i++) events.push({ ...base, id: `e${i}`, name: 'exposure', visitor: `v${i}`, variant: 'six_field' });
    events.push({ ...base, id: 'x', name: 'exposure', visitor: 'v0', variant: 'three_field' });
    const checks = Object.fromEntries(wiringChecks(events).map((c) => [c.id, c.status]));
    expect(checks.identity).toBe('fail');
    expect(checks.split).toBe('fail');
    expect(checks.conversions).toBe('fail');
    events.push({ ...base, id: 'o', name: 'signup_completed', visitor: 'ghost', variant: 'three_field' });
    expect(wiringChecks(events).find((c) => c.id === 'join')!.status).toBe('fail');
  });
});

describe('A/A rehearsal', () => {
  it('uses identical behaviour on both paths', () => {
    const cfg = { abandonPerField: 0.07, bounce: 0.18, errorPerField: 0 };
    let a = 0;
    let b = 0;
    const r1 = rng(7);
    const r2 = rng(7);
    for (let i = 0; i < 500; i++) {
      if (simulateJourney('six_field', cfg, r1).completed) a++;
      if (simulateJourney('six_field', cfg, r2).completed) b++;
    }
    expect(a).toBe(b);
  });
});
