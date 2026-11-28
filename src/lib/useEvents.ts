import { useSyncExternalStore } from 'react';
import { eventStore } from './events';

export function useEvents() {
  return useSyncExternalStore(eventStore.subscribe, eventStore.getSnapshot, eventStore.getSnapshot);
}
