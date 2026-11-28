import { useSyncExternalStore } from 'react';
import { DEFAULT_SIM, type SimConfig } from './simulator';

/** The experiment plan: behaviour assumptions and expected daily traffic. Shared by the forecast and the verdict. */
export interface Plan {
  cfg: SimConfig;
  daily: number;
}

let plan: Plan = { cfg: DEFAULT_SIM, daily: 300 };
const listeners = new Set<() => void>();

export const planStore = {
  get: () => plan,
  set(next: Partial<Plan>) {
    plan = { ...plan, ...next };
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

export function usePlan(): Plan {
  return useSyncExternalStore(planStore.subscribe, planStore.get, planStore.get);
}
