'use client';

// The advent calendar's button beside the credits in the top bar (owner, 1 Dec 2026):
// anyone signed in can open the calendar any time from 1 to 24 December 2026. It only
// asks AdventGate to open (openAdventCalendar); the gate reads the doors and draws it.
// `variant="sheet"` is the phone menu's full-width row.

import { Gift } from 'lucide-react';
import { HoverHint } from '@/components/HoverHint';
import { adventIsOver, openAdventCalendar, todayDoor } from '@/lib/advent';

export default function AdventNavButton({ variant = 'chip', onOpen }: { variant?: 'chip' | 'sheet'; onOpen?: () => void }) {
  if (todayDoor() === null) return null;
  const open = () => { onOpen?.(); openAdventCalendar(); };

  if (variant === 'sheet') {
    return (
      <button
        type="button"
        onClick={open}
        className="flex w-full items-center gap-2 rounded-[10px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] focus-visible:ring-offset-2"
        style={{ margin: '0 0 4px', padding: '12px 16px', minHeight: 44, backgroundColor: 'rgba(158, 42, 43, 0.08)', border: 'none', cursor: 'pointer', textAlign: 'start' }}
      >
        <Gift size={17} strokeWidth={1.5} color="#9E2A2B" aria-hidden />
        <span style={{ fontSize: '14px', fontWeight: 700, color: '#1C1410', fontFamily: 'var(--font-brand), sans-serif' }}>
          Advent calendar
        </span>
      </button>
    );
  }

  return (
    <HoverHint text={adventIsOver() ? 'Advent calendar' : "Advent calendar: open today's gift"} side="bottom">
      <button
        type="button"
        aria-label="Open the advent calendar"
        onClick={open}
        className="relative flex items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] focus-visible:ring-offset-2 [@media(pointer:coarse)]:before:absolute [@media(pointer:coarse)]:before:-inset-[7px] [@media(pointer:coarse)]:before:content-['']"
        style={{
          width: 32,
          height: 32,
          backgroundColor: '#9E2A2B',
          color: '#FBF7EC',
          border: 'none',
          cursor: 'pointer',
          boxShadow: 'inset 0 0 0 2px #EED98A',
          transition: 'background-color 150ms ease',
        }}
        onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = '#B3262B'; }}
        onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = '#9E2A2B'; }}
      >
        <Gift size={16} strokeWidth={1.75} aria-hidden />
      </button>
    </HoverHint>
  );
}
