// Gavelling Crisis: reads shared between the components of one page. No imports on purpose: live.ts uses it too.
import type { CrisisRef } from './api';

// Several components on one page read the same list on the same ping (a delegate's page read crisis_directives 8 times per ping).
// sharedRead runs a read once: a caller with the same key gets the read in flight, or its result if it finished under
// SHARED_READ_KEEP_MS ago. A failed read is never kept. Every write to directives, co-authors, notes or notifications calls
// forgetSharedReads before and after it, so a page that writes and re-reads never sees a result from before its own write.
const SHARED_READ_KEEP_MS = 1_500;
interface SharedReadEntry { refId: string; promise: Promise<unknown>; doneAt: number | null }
const sharedReads = new Map<string, SharedReadEntry>();
// Each Supabase client gets its own number, so an account user and a personal-code user in one tab never share a result.
const clientIds = new WeakMap<object, number>();
let nextClientId = 1;
/** A stable id for the client a read uses (part of every shared-read key). */
export function crisisClientKey(client: object): number {
  let id = clientIds.get(client);
  if (id === undefined) { id = nextClientId++; clientIds.set(client, id); }
  return id;
}
/** The shared-read key: the function name, the crisis, the conference and crisis slugs, and the client used. */
export function sharedReadKey(name: string, ref: CrisisRef, client: object): string {
  return `${name}|${ref.id}|${ref.conf}|${ref.crisis}|${crisisClientKey(client)}`;
}
export function sharedRead<T>(key: string, refId: string, run: () => Promise<T>): Promise<T> {
  const hit = sharedReads.get(key);
  if (hit && (hit.doneAt === null || Date.now() - hit.doneAt < SHARED_READ_KEEP_MS)) return hit.promise as Promise<T>;
  const entry: SharedReadEntry = { refId, promise: Promise.resolve(), doneAt: null };
  const promise = run().then(
    (v) => { if (sharedReads.get(key) === entry) entry.doneAt = Date.now(); return v; },
    (e) => { if (sharedReads.get(key) === entry) sharedReads.delete(key); throw e; },
  );
  entry.promise = promise;
  sharedReads.set(key, entry);
  return promise;
}
/** Drop every kept or in-flight shared read of this crisis (callers already holding a promise keep it). */
export function forgetSharedReads(refId: string): void {
  for (const [k, e] of sharedReads) if (e.refId === refId) sharedReads.delete(k);
}

// The heavier lists are read by several components in the same moment (one ping, one tab return, one page load: the news list
// was asked for by three of them). tickRead shares a read only with callers that arrive within TICK_MS of its start, so no
// caller ever gets an answer it could not have got itself: a page that writes and then reads is at least one round trip later.
const TICK_MS = 20;
const tickReads = new Map<string, { at: number; promise: Promise<unknown> }>();
export async function tickRead<T>(name: string, ref: CrisisRef, client: object, run: () => Promise<T>): Promise<T> {
  const key = sharedReadKey(name, ref, client);
  let entry = tickReads.get(key);
  if (!entry || Date.now() - entry.at > TICK_MS) {
    const made = { at: Date.now(), promise: run() as Promise<unknown> };
    tickReads.set(key, made);
    const drop = () => { if (tickReads.get(key) === made) tickReads.delete(key); };
    made.promise.then(drop, drop);
    entry = made;
  }
  const value = (await entry.promise) as T;
  return (Array.isArray(value) ? value.slice() : value) as T;
}
