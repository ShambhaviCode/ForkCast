import { makeEvent, type ExperimentEvent } from './events';
import { assignVisitor, demoAssign, newIdentity, type Assignment, type AssignedVisitor } from './flagsmith';
import { VARIANTS, type VariantId } from './variants';

export interface SimConfig {
  visitors: number;
  /** Probability that a visitor abandons at an average field. */
  abandonPerField: number;
  /** Probability that a visitor leaves without touching the form. */
  bounce: number;
  /** Probability of a validation error per field filled (feeds the guardrail metric). */
  errorPerField: number;
}

export const DEFAULT_SIM: SimConfig = { visitors: 200, abandonPerField: 0.07, bounce: 0.18, errorPerField: 0.03 };

/**
 * 'ab'  = the real experiment: Flagsmith assigns the path and receives the events.
 * 'aa'  = A/A rehearsal: both paths behave identically, run locally only, never sent to Flagsmith,
 *         so you can see what noise looks like without polluting the experiment.
 */
export type SimMode = 'ab' | 'aa';

/** Seeded PRNG (mulberry32) so a run is reproducible in tests. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Journey {
  started: boolean;
  completedFields: string[];
  errored: boolean;
  completed: boolean;
}

/** Behaviour model: a visitor may bounce, then each field is a chance to abandon and a chance to make a fixable error. */
export function simulateJourney(behaveAs: VariantId, cfg: Pick<SimConfig, 'abandonPerField' | 'bounce' | 'errorPerField'>, rand: () => number): Journey {
  if (rand() < cfg.bounce) return { started: false, completedFields: [], errored: false, completed: false };
  const done: string[] = [];
  let errored = false;
  for (const f of VARIANTS[behaveAs].fields) {
    if (rand() < Math.min(0.95, cfg.abandonPerField * f.friction)) return { started: true, completedFields: done, errored, completed: false };
    if (rand() < cfg.errorPerField) errored = true;
    done.push(f.id);
  }
  return { started: true, completedFields: done, errored, completed: true };
}

export function journeyEvents(a: Assignment, j: Journey, run: string, t: number): ExperimentEvent[] {
  const base = { visitor: a.identity, variant: a.variant, source: 'simulated' as const, assignment: a.source, run };
  const out = [makeEvent({ ...base, name: 'exposure', t })];
  if (j.started) out.push(makeEvent({ ...base, name: 'signup_started', t: t + 1 }));
  j.completedFields.forEach((field, i) => out.push(makeEvent({ ...base, name: 'field_completed', field, t: t + 2 + i })));
  if (j.errored) out.push(makeEvent({ ...base, name: 'signup_error', t: t + 15 }));
  if (j.completed) out.push(makeEvent({ ...base, name: 'signup_completed', t: t + 20 }));
  return out;
}

export interface SimProgress {
  done: number;
  total: number;
  failed: number;
  byVariant: Record<VariantId, number>;
  lastError?: string;
}

export async function runSimulation(
  cfg: SimConfig,
  hooks: { onEvents: (e: ExperimentEvent[]) => void; onProgress: (p: SimProgress) => void; signal: AbortSignal },
  mode: SimMode = 'ab',
) {
  const run = `${mode === 'aa' ? 'aa' : ''}${newIdentity('run').slice(4)}`;
  const rand = rng(Date.now() & 0xffffffff);
  const progress: SimProgress = { done: 0, total: cfg.visitors, failed: 0, byVariant: { six_field: 0, three_field: 0 } };
  let next = 0;
  const CONCURRENCY = 6;

  async function worker() {
    while (next < cfg.visitors && !hooks.signal.aborted) {
      const i = next++;
      const identity = `sim_${run}_${String(i).padStart(4, '0')}`;
      const visitor: AssignedVisitor =
        mode === 'aa'
          ? { assignment: demoAssign(identity), convert: async () => {}, guardrail: () => {}, dispose: async () => {} }
          : await assignVisitor(identity, { simulated: true, forkcast_run: run });
      const { assignment } = visitor;
      if (assignment.reason === 'error') {
        progress.failed += 1;
        progress.lastError = assignment.error;
      } else {
        // In A/A mode both paths behave like path A, so any gap between them is noise.
        const journey = simulateJourney(mode === 'aa' ? 'six_field' : assignment.variant, cfg, rand);
        hooks.onEvents(journeyEvents(assignment, journey, run, Date.now()));
        progress.byVariant[assignment.variant] += 1;
        if (journey.errored) visitor.guardrail();
        // Converters send signup_completed first; every simulated visitor then flushes and stops its SDK instance.
        void (journey.completed ? visitor.convert() : Promise.resolve()).finally(() => visitor.dispose().catch(() => {}));
      }
      progress.done += 1;
      hooks.onProgress({ ...progress, byVariant: { ...progress.byVariant } });
      if (assignment.source === 'demo') await new Promise((r) => setTimeout(r, 6));
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return progress;
}
