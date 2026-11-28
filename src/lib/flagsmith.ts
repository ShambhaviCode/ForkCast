import { createFlagsmithInstance, type IFlagsmith, type IFlagsmithFeature, type IInitConfig } from '@flagsmith/flagsmith';
import { API_URL, CONVERSION_EVENT, ENVIRONMENT_ID, EXPERIMENTS_ENABLED, FLAG_KEY, GUARDRAIL_EVENT, IS_LIVE } from './config';
import { CONTROL, resolveVariant, type ResolveReason, type VariantId } from './variants';

export type Traits = Record<string, string | number | boolean>;

export interface Assignment {
  identity: string;
  variant: VariantId;
  reason: ResolveReason;
  source: 'flagsmith' | 'demo';
  enabled: boolean | null;
  raw: string | null;
  latencyMs: number;
  /** Present when the flag is attached to a running Flagsmith Experiment. */
  experiment?: { name: string; inExperiment: boolean };
  error?: string;
}

export interface AssignedVisitor {
  assignment: Assignment;
  /** Record the conversion against this identity in Flagsmith (no-op in demo mode). */
  convert: () => Promise<void>;
  /** Record the guardrail event (a failed submit) against this identity in Flagsmith Experimentation. */
  guardrail: () => void;
  /** Send any buffered Experimentation events and stop this SDK instance. */
  dispose: () => Promise<void>;
}

const noop = async () => {};
const noopSync = () => {};

/** FNV-1a. Used only in demo mode so the same identity always lands on the same path. */
export function hashBucket(identity: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < identity.length; i++) {
    h ^= identity.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) % 100;
}

export function demoAssign(identity: string): Assignment {
  return {
    identity,
    variant: hashBucket(identity) < 50 ? 'six_field' : 'three_field',
    reason: 'demo-hash',
    source: 'demo',
    enabled: null,
    raw: null,
    latencyMs: 0,
  };
}

function readFlag(inst: IFlagsmith): IFlagsmithFeature | undefined {
  const flag = inst.getAllFlags()[FLAG_KEY];
  if (!flag) return undefined;
  // Flagsmith Experimentation: getExperimentFlag records a $flag_exposure event for enrolled identities.
  if (EXPERIMENTS_ENABLED) return inst.getExperimentFlag(FLAG_KEY) ?? flag;
  return flag;
}

/**
 * Identify a visitor with Flagsmith and read the multivariate flag.
 * Flagsmith buckets the identity by the percentage weights set on the flag,
 * so the same identity always gets the same variant.
 */
export async function assignVisitor(identity: string, traits: Traits, opts: { analytics?: boolean } = {}): Promise<AssignedVisitor> {
  if (!IS_LIVE) return { assignment: demoAssign(identity), convert: noop, guardrail: noopSync, dispose: noop };

  const inst = createFlagsmithInstance();
  const started = performance.now();
  const config: IInitConfig = {
    environmentID: ENVIRONMENT_ID,
    identity,
    traits,
    cacheFlags: false,
    // Flag Analytics: lets the Flagsmith dashboard count evaluations of the flag.
    enableAnalytics: !!opts.analytics,
  };
  if (API_URL) config.api = API_URL;
  if (EXPERIMENTS_ENABLED) config.enableEvents = true;

  try {
    await inst.init(config);
    const flag = readFlag(inst);
    const { variant, reason } = resolveVariant(!!flag, !!flag?.enabled, flag?.value);
    if (opts.analytics) inst.hasFeature(FLAG_KEY); // counts one evaluation for Flag Analytics
    if (EXPERIMENTS_ENABLED) inst.flushEvents().catch(() => {});
    return {
      assignment: {
        identity,
        variant,
        reason,
        source: 'flagsmith',
        enabled: flag ? flag.enabled : null,
        raw: flag?.value === undefined || flag?.value === null ? null : String(flag.value),
        latencyMs: Math.round(performance.now() - started),
        experiment: flag?.experiment ? { name: flag.experiment.name, inExperiment: flag.experiment.inExperiment } : undefined,
      },
      convert: () => recordConversion(inst),
      guardrail: () => sendEvent(inst, GUARDRAIL_EVENT),
      dispose: () => (EXPERIMENTS_ENABLED ? inst.close(5000) : Promise.resolve()),
    };
  } catch (err) {
    return {
      assignment: {
        identity,
        variant: CONTROL,
        reason: 'error',
        source: 'flagsmith',
        enabled: null,
        raw: null,
        latencyMs: Math.round(performance.now() - started),
        error: err instanceof Error ? err.message : String(err),
      },
      convert: noop,
      guardrail: noopSync,
      dispose: noop,
    };
  }
}

/** Store the conversion on the Flagsmith identity as a trait, and as an Experimentation event when enabled. */
/** Send a metric event to Flagsmith Experimentation under the instance's identity, and flush it straight away. */
function sendEvent(inst: IFlagsmith, name: string) {
  if (!EXPERIMENTS_ENABLED) return;
  inst.trackEvent(name);
  inst.flushEvents().catch(() => {});
}

async function recordConversion(inst: IFlagsmith) {
  sendEvent(inst, CONVERSION_EVENT);
  try {
    await inst.setTrait(CONVERSION_EVENT, true);
  } catch {
    /* the local event is still recorded; the trait write is best effort */
  }
}

export function newIdentity(prefix: string) {
  const rand = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${rand}`;
}
