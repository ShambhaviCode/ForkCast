import type { SimConfig } from './simulator';
import { VARIANTS, type VariantId } from './variants';

/** Completion rate the behaviour model predicts for a path. */
export function expectedRate(v: VariantId, cfg: Pick<SimConfig, 'abandonPerField' | 'bounce'>) {
  return VARIANTS[v].fields.reduce((p, f) => p * (1 - Math.min(0.95, cfg.abandonPerField * f.friction)), 1 - cfg.bounce);
}

/**
 * Visitors needed on EACH path to detect the difference between p1 and p2
 * with a two-sided test at alpha = 0.05 and 80% power.
 * Returns null when the rates are equal (no difference to detect).
 */
export function sampleSizePerArm(p1: number, p2: number): number | null {
  const d = Math.abs(p2 - p1);
  if (d < 1e-6) return null;
  const zA = 1.959964; // alpha = 0.05, two-sided
  const zB = 0.841621; // power = 0.8
  const pBar = (p1 + p2) / 2;
  const n = (zA * Math.sqrt(2 * pBar * (1 - pBar)) + zB * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2))) ** 2 / (d * d);
  return Math.ceil(n);
}

export interface Forecast {
  a: number;
  b: number;
  perArm: number | null;
  total: number | null;
  days: number | null;
}

export function forecast(cfg: Pick<SimConfig, 'abandonPerField' | 'bounce'>, dailyVisitors: number): Forecast {
  const a = expectedRate('six_field', cfg);
  const b = expectedRate('three_field', cfg);
  const perArm = sampleSizePerArm(a, b);
  const total = perArm === null ? null : perArm * 2;
  return { a, b, perArm, total, days: total === null || dailyVisitors <= 0 ? null : Math.max(1, Math.ceil(total / dailyVisitors)) };
}
