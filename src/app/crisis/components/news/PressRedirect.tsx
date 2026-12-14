'use client';
// Gavelling Crisis: a press member has no pages of their own inside the crisis. Crisis press is the conference's own Press Desk
// (/conferences/<slug>/press, which acts for every committee and sends through send_press_release), so a press member who opens the
// crisis is sent there (owner, 14 Dec 2026).

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { CK, Skeleton } from '../../crisisKit';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';

export default function PressRedirect() {
  const { conference } = useCrisis();
  const router = useRouter();
  const slug = conference.slug;
  useEffect(() => { router.replace(`/conferences/${slug}/press`); }, [router, slug]);
  return (
    <div style={{ paddingTop: 12 }} aria-busy="true" aria-label="Opening the Press Desk">
      <Skeleton h={28} w={240} />
      <p style={{ margin: '10px 0 0', fontSize: 14, color: CK.inkSoft }}>Opening the conference Press Desk</p>
    </div>
  );
}
