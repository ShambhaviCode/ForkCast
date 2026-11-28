import type { VariantId } from './variants';

export type EventName = 'exposure' | 'signup_started' | 'field_completed' | 'signup_error' | 'signup_completed';
export type EventSource = 'live' | 'simulated';
export type AssignmentSource = 'flagsmith' | 'demo';

export interface ExperimentEvent {
  id: string;
  t: number;
  name: EventName;
  visitor: string;
  variant: VariantId;
  source: EventSource;
  assignment: AssignmentSource;
  field?: string;
  run?: string;
}

const KEY = 'forkcast.events.v1';
const MAX = 40000;

let events: ExperimentEvent[] = load();
const listeners = new Set<() => void>();
let seq = 0;

function load(): ExperimentEvent[] {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function persist() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      localStorage.setItem(KEY, JSON.stringify(events));
    } catch {
      /* storage unavailable: keep in memory only */
    }
  }, 250);
}

function emit() {
  persist();
  listeners.forEach((l) => l());
}

export function makeEvent(e: Omit<ExperimentEvent, 'id' | 't'> & { t?: number }): ExperimentEvent {
  seq += 1;
  return { ...e, t: e.t ?? Date.now(), id: `${Date.now().toString(36)}-${seq}` };
}

export const eventStore = {
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  getSnapshot(): ExperimentEvent[] {
    return events;
  },
  add(e: Omit<ExperimentEvent, 'id' | 't'>) {
    eventStore.addMany([makeEvent(e)]);
  },
  addMany(batch: ExperimentEvent[]) {
    if (!batch.length) return;
    events = [...events, ...batch];
    if (events.length > MAX) events = events.slice(events.length - MAX);
    emit();
  },
  has(pred: (e: ExperimentEvent) => boolean) {
    return events.some(pred);
  },
  clear(source?: EventSource) {
    events = source ? events.filter((e) => e.source !== source) : [];
    emit();
  },
};
