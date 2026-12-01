'use client';

// ── Who goes first among the root-layout gates ────────────────────────────────
//
// CompleteBasicsGate (nationality + date of birth) is blocking and takes
// precedence over CreditsWelcomeGate and SetupReminderGate. It publishes its
// status here; the other two read `useBasicsGateBlocking()` and render nothing
// while it is true, then open as normal once it clears. Their own state is
// untouched, so a new Google user still gets the credits welcome, just after
// the basics are saved rather than stacked on top of them.
//
// Blocking = 'checking' | 'needed'. 'idle' (signed out, or not checked yet on
// an excluded route) and 'ok' never block, and a failed profile read resolves
// to 'ok', so this can never hold the other gates shut indefinitely.

import { useSyncExternalStore } from 'react';
import { useAuthModalOpen } from '@/lib/authModal';

export type BasicsGateStatus = 'idle' | 'checking' | 'needed' | 'ok';

let status: BasicsGateStatus = 'idle';
const listeners = new Set<() => void>();

export function setBasicsGateStatus(next: BasicsGateStatus): void {
  if (next === status) return;
  status = next;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

function getSnapshot(): BasicsGateStatus {
  return status;
}

function getServerSnapshot(): BasicsGateStatus {
  return 'idle';
}

export function useBasicsGateStatus(): BasicsGateStatus {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

// ── The name gate ("What's Your Name?", src/components/NameGate.tsx) ─────────
//
// Second in line: it waits for the basics gate to say 'ok' and for the auth
// modal to close, then publishes its own status here with the same meaning.
// While it is 'checking' or 'needed' the gates after it (credits welcome,
// set-up reminder, "Your room is live") stay closed, exactly as they do for
// the basics gate. A failed read resolves to 'ok', so it can never hold them.

let nameStatus: BasicsGateStatus = 'idle';
const nameListeners = new Set<() => void>();

export function setNameGateStatus(next: BasicsGateStatus): void {
  if (next === nameStatus) return;
  nameStatus = next;
  nameListeners.forEach((l) => l());
}

function subscribeName(l: () => void): () => void {
  nameListeners.add(l);
  return () => { nameListeners.delete(l); };
}

export function useNameGateStatus(): BasicsGateStatus {
  return useSyncExternalStore(subscribeName, () => nameStatus, getServerSnapshot);
}

/** True while the basics gate or the name gate is deciding or open, or while
 *  the "Log in or sign up" modal is open (it has its own "Finish signing up"
 *  step). Other gates must stay closed. */
export function useBasicsGateBlocking(): boolean {
  const s = useBasicsGateStatus();
  const n = useNameGateStatus();
  const authOpen = useAuthModalOpen();
  return authOpen || s === 'checking' || s === 'needed' || n === 'checking' || n === 'needed';
}

// ── The advent calendar (src/components/advent/AdventGate.tsx, Dec 2026) ─────
//
// Owner, 1 Dec 2026: the day's first visit shows the calendar and NOTHING else
// pops up. It waits for the sign-up gates above (useBasicsGateBlocking), then
// publishes 'checking' while it decides and 'took' once it has opened. 'took'
// lasts for the rest of the page visit (until a full reload), so the gates after
// it (credits welcome, set-up reminder, "Your room is live", the crisis gift,
// the sale, the allocation reveal, the review ask) stay closed even after the
// calendar is closed. 'idle' (signed out, an excluded page, outside December,
// already shown today, a failed read) never blocks. Pop-up gates read
// usePopupGatesBlocking(); the creation wizard and MUNillion keep reading
// useBasicsGateBlocking(), so the calendar never holds a create or a save.

export type AdventGateStatus = 'idle' | 'checking' | 'took';

let adventStatus: AdventGateStatus = 'idle';
const adventListeners = new Set<() => void>();

export function setAdventGateStatus(next: AdventGateStatus): void {
  if (next === adventStatus) return;
  // Once it has taken the visit it keeps it until the page reloads.
  if (adventStatus === 'took') return;
  adventStatus = next;
  adventListeners.forEach((l) => l());
}

function subscribeAdvent(l: () => void): () => void {
  adventListeners.add(l);
  return () => { adventListeners.delete(l); };
}

export function useAdventGateStatus(): AdventGateStatus {
  return useSyncExternalStore(subscribeAdvent, () => adventStatus, () => 'idle' as AdventGateStatus);
}

/** useBasicsGateBlocking(), plus the advent calendar deciding or having taken this visit.
 *  Every pop-up gate after the calendar reads this one. */
export function usePopupGatesBlocking(): boolean {
  const basics = useBasicsGateBlocking();
  const advent = useAdventGateStatus();
  return basics || advent !== 'idle';
}
