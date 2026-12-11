'use client';

// One person, several applications (prompt 94, screens 44 and 47). A person may
// apply for several roles at one conference; the card says so under the name, and
// the Accept confirm names every other application still under review, which the
// database withdraws when this one is accepted.

import { NEU, OUTFIT } from '@/components/neu';

/** Live applications: they still count for the person. */
const LIVE = new Set(['submitted', 'payment_pending', 'accepted', 'assigned', 'checked-in']);
/** Still under review: accepting another role withdraws these. */
const UNDER_REVIEW = new Set(['submitted', 'payment_pending']);

const ROLE_WORD: Record<string, string> = {
  delegate: 'Delegate', chair: 'Chair', 'head-delegate': 'Head Delegate',
  'faculty-advisor': 'Faculty Advisor', observer: 'Observer', secretariat: 'Secretariat', staff: 'Staff',
};
const STATUS_WORD: Record<string, string> = {
  submitted: 'under review', payment_pending: 'not paid yet', accepted: 'accepted',
  assigned: 'allocated', 'checked-in': 'checked in',
};

export interface PersonApp {
  id: string;
  user_id: string | null;
  invited_email: string | null;
  role: string;
  status: string;
  profiles?: { email?: string | null } | null;
}

const roleWord = (r: string) => ROLE_WORD[r] ?? r;

/** The same person: the account, else the invited or profile email. */
function samePerson(a: PersonApp, b: PersonApp): boolean {
  if (a.user_id && b.user_id) return a.user_id === b.user_id;
  const ea = (a.profiles?.email || a.invited_email || '').trim().toLowerCase();
  const eb = (b.profiles?.email || b.invited_email || '').trim().toLowerCase();
  return !!ea && ea === eb;
}

/** This person's other live applications at this conference. */
export function otherLiveApplications<T extends PersonApp>(app: T, all: T[]): T[] {
  return all.filter(o => o.id !== app.id && LIVE.has(o.status) && samePerson(app, o));
}

/** The Accept confirm's lines: one per other application still under review. */
export function withdrawLines(app: PersonApp, all: PersonApp[], name: string): string[] {
  return otherLiveApplications(app, all)
    .filter(o => UNDER_REVIEW.has(o.status))
    .map(o => `Accepting this application withdraws ${name}'s ${roleWord(o.role)} application.`);
}

/** "Also applied as Delegate (under review), Observer (accepted)" under the name, or nothing. */
export function AlsoAppliedLine({ app, all }: { app: PersonApp; all: PersonApp[] }) {
  const others = otherLiveApplications(app, all);
  if (others.length === 0) return null;
  return (
    <p className="[overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 600, color: NEU.inkSoft, margin: '2px 0 0', lineHeight: 1.35 }}>
      Also applied as {others.map(o => `${roleWord(o.role)} (${STATUS_WORD[o.status] ?? o.status})`).join(', ')}
    </p>
  );
}
