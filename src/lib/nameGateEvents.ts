// Opens "What's Your Name?" (src/components/NameGate.tsx) on demand, before an
// application or a publish (Peter, 22 Dec 2026). Forced: no "Remind me later".
// A small store rather than a window event, so a request made before the gate's
// chunk has mounted is not lost.

import { useSyncExternalStore } from 'react';

export type NameGateReason = 'apply' | 'publish';

export interface NameGateRequest {
  id: number;
  reason: NameGateReason;
  /** The name the account shows now. */
  current: string;
  /** Runs after the new name is saved. */
  onSaved?: () => void;
}

let request: NameGateRequest | null = null;
let lastId = 0;
const listeners = new Set<() => void>();

function set(next: NameGateRequest | null): void {
  request = next;
  listeners.forEach((l) => l());
}

export function openNameGate(reason: NameGateReason, opts: { current?: string; onSaved?: () => void } = {}): void {
  set({ id: ++lastId, reason, current: opts.current ?? '', onSaved: opts.onSaved });
}

export function clearNameGateRequest(): void {
  if (request) set(null);
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

export function useNameGateRequest(): NameGateRequest | null {
  return useSyncExternalStore(subscribe, () => request, () => null);
}
