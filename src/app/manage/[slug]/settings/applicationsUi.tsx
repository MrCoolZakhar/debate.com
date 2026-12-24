'use client';

/**
 * The role order and blurbs for the Applications settings, and the InfoHint
 * that screens across the organiser pages share.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Info, 
} from 'lucide-react';
import Portal from '@/components/Portal';
import { NEU } from '@/components/neu';
import { TYPE_PX } from './panelKit';

const OUTFIT = "var(--font-brand), sans-serif";

// ── Roles ──────────────────────────────────────────────────────────────────
// Order is deliberate and matches how a conference is actually staffed: the
// delegations come first (head delegates bring the delegates), then the adults
// who travel with them, then the people watching, then the team you recruit
// separately. Chair, secretariat and staff sit at the end together because all
// three are people the organiser recruits directly rather than applicants who
// attend, with chair first among them since chair applications run on their
// own timeline and are never the first thing an organiser sets up.

export const ROLE_ORDER = ['head-delegate', 'delegate', 'faculty-advisor', 'observer', 'chair', 'secretariat', 'staff'] as const;
export type RoleKey = (typeof ROLE_ORDER)[number];

export const ROLE_BLURB: Record<string, string> = {
  'head-delegate':
    'The student who leads a delegation. They register their school or society, invite their own delegates, hold the delegation’s allocations, and are usually the person you invoice. Open this first, because a head delegate with nowhere to apply cannot bring anyone with them.',
  'delegate':
    'The individual applying to represent a country in a committee. This is the role most of your applicants use, and the one whose form, fee and preference questions do the most work.',
  'faculty-advisor':
    'The teacher or staff member accompanying a school delegation. They do not debate; they supervise, and they normally need a different fee and a much shorter form than the students they travel with.',
  'observer':
    'Someone attending without a place in a committee: press, a visiting academic, a guest from a partner conference. They see the schedule and the venue, but never appear in an allocation.',
  'chair':
    'The people you recruit to run committees. Chair applications usually open on their own timeline, close earlier than delegate applications, and ask completely different questions, which is why the role has its own everything.',
  'secretariat':
    'The team that runs the conference with you. Accepting a secretariat application makes that person an organiser straight away and opens their permissions so you can choose what they see. Use this instead of inviting your team one address at a time.',
  'staff':
    'Volunteers and helpers: runners, tech, registration desk, press. They do not sit in a committee and they do not express preferences, so their form is the shortest one here. Open it when you need hands rather than delegates.',
};

// ── InfoHint ───────────────────────────────────────────────────────────────

/**
 * Hover-revealed explainer. AGENTS.md UI RULE: informational "i" affordances
 * open on HOVER, never on click — click-to-toggle is reserved for menus and
 * actions. Focus reveals it too, so it is keyboard reachable.
 *
 * Portaled at fixed viewport coordinates measured from the trigger and
 * edge-flipped, per the anti-clipping rule: this sits inside a scrollable panel
 * and would otherwise be cut off by an ancestor's overflow.
 */
export function InfoHint({ label, text, size = 16 }: { label: string; text: string; size?: number }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number; width: number; above: boolean } | null>(null);

  const place = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const width = Math.min(300, window.innerWidth - 20);
    const left = Math.max(10, Math.min(r.left + r.width / 2 - width / 2, window.innerWidth - width - 10));
    // ABOVE the icon by default, so it never covers the buttons and options
    // under it (25 Sep 2026); below only when there is no room above.
    const above = r.top > 160;
    setPos({ top: above ? r.top - 8 : r.bottom + 8, left, width, above });
  }, []);

  useEffect(() => {
    if (!pos) return;
    const onMove = () => place();
    window.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);
    return () => {
      window.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onMove);
    };
  }, [pos, place]);

  return (
    <>
      <span
        ref={ref}
        tabIndex={0}
        role="img"
        // One tooltip only: no native `title`, which drew the same text a
        // second time. Screen readers get the text through the label.
        aria-label={`${label}: ${text}`}
        onMouseEnter={() => place()}
        onMouseLeave={() => setPos(null)}
        onFocus={() => place()}
        onBlur={() => setPos(null)}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => { e.stopPropagation(); e.preventDefault(); }}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); e.preventDefault(); } }}
        className="inline-flex items-center justify-center rounded-full flex-shrink-0 align-middle"
        style={{
          width: size, height: size, backgroundColor: NEU.surface, boxShadow: NEU.inSm,
          color: NEU.inkSoft, cursor: 'help',
        }}
      >
        <Info size={size * 0.62} strokeWidth={2.8} />
      </span>
      {pos && (
        <Portal>
          <div
            role="tooltip"
            className="fixed"
            style={{
              zIndex: 9500,
              top: pos.top, left: pos.left, width: pos.width,
              transform: pos.above ? 'translateY(-100%)' : undefined,
              padding: '12px 14px', borderRadius: 14,
              backgroundColor: NEU.surface, boxShadow: NEU.out,
              fontFamily: OUTFIT, fontSize: TYPE_PX.hint, fontWeight: 500, lineHeight: 1.55,
              color: NEU.inkSoft, pointerEvents: 'none',
            }}
          >
            {text}
          </div>
        </Portal>
      )}
    </>
  );
}
