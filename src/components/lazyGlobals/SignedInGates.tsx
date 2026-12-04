'use client';

// The site-wide pop-ups that only ever open for a signed-in account, in the
// order the root layout always mounted them (Vercel cost, owner 4 Dec 2026).
// They load as ONE chunk, only once someone is signed in (LazyGlobals.tsx), so
// a signed-out visitor never downloads them. Kept together on purpose: each
// gate reads the state the ones before it publish (src/lib/basicsGateState.ts,
// the advent status), so they must arrive and mount at the same moment, in
// this order, exactly as before.

import CompleteBasicsGate from '@/components/CompleteBasicsGate';
import NameGate from '@/components/NameGate';
import AdventGate from '@/components/advent/AdventGate';
import CreditsWelcomeGate from '@/components/CreditsWelcomeGate';
import SetupReminderGate from '@/components/SetupReminderGate';
import LiveRoomsGate from '@/components/liveRooms/LiveRoomsGate';
import CrisisGiftGate from '@/components/CrisisGiftGate';
import GiftArrivalGate from '@/components/gifts/GiftArrivalGate';
import CompetitivePrizeGate from '@/components/munillion/CompetitivePrizeGate';
import AllocationRevealGate from '@/components/allocationReveal/AllocationRevealGate';

export default function SignedInGates() {
  return (
    <>
      {/* CompleteBasicsGate takes precedence: the gates after it stay closed while it is checking or open. */}
      <CompleteBasicsGate />
      <NameGate />
      {/* The advent calendar: the day's first visit, and every gate below waits on it. */}
      <AdventGate />
      <CreditsWelcomeGate />
      <SetupReminderGate />
      <LiveRoomsGate />
      <CrisisGiftGate />
      <GiftArrivalGate />
      <CompetitivePrizeGate />
      {/* Last in line, never over another gate or a live room. */}
      <AllocationRevealGate />
    </>
  );
}
