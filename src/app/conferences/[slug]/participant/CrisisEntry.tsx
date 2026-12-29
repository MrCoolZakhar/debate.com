'use client';

// "Open your crisis" on the conference page's You tab (14 Dec 2026): shown only to a person who is a member of a crisis of THIS
// conference that is not archived (a delegate, chair or crisis staff; organisers and visitors see nothing). One card, one button to
// /crisis/<conference>/<crisis>. One small read of the signed-in person's crises (crisis_my_list), keyed on the user id; a failed
// read draws nothing.

import { useEffect, useState } from 'react';
import Link from '@/app/conferences/IntentLink';
import { ArrowRight, Landmark } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { OUTFIT } from '@/components/neu';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { listMyCrises, type MyCrisis } from '@/lib/crisis/api';
import { INK, INK_SOFT, Pane } from './dashboardKit';
import { BTN_CLASS, cardStyle, secondaryBtn, STROKE } from './delegation/leaderKit';

const MEMBER_ROLES = new Set(['director', 'assistant_director', 'backroomer', 'chair', 'delegate']);

export default function CrisisEntry({ conferenceSlug, show }: {
  conferenceSlug: string;
  /** The section this pane belongs to is the one shown (desktop sub-nav). */
  show: boolean;
}) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [crises, setCrises] = useState<MyCrisis[]>([]);

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    // No session at this moment (it ended while the page was open): nothing to ask for, and asking signed out is
    // refused and emailed to the team as an error (23 Dec 2026).
    void getFreshAuthedClient().then((client) => (client ? listMyCrises() : [])).then(
      (all) => { if (alive) setCrises(all.filter((c) => c.conference_slug === conferenceSlug && MEMBER_ROLES.has(c.role))); },
      () => { /* nothing is drawn */ },
    );
    return () => { alive = false; };
  }, [userId, conferenceSlug]);

  if (crises.length === 0) return null;

  return (
    <Pane show={show} title="Your Crisis" icon={Landmark} anchor="your-crisis">
      {crises.map((c) => (
        <section key={c.crisis_id} aria-label="Your crisis" className="flex items-center gap-4 flex-wrap p-[18px] sm:px-6 sm:py-[20px]" style={cardStyle}>
          <Landmark size={30} strokeWidth={STROKE} aria-hidden style={{ color: INK, flexShrink: 0 }} />
          <div className="min-w-0 flex-1" style={{ minWidth: 200 }}>
            <h3 className="[overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontSize: 19, fontWeight: 600, color: INK, margin: 0, lineHeight: 1.25 }}>{c.crisis_name}</h3>
            <p style={{ fontFamily: OUTFIT, fontSize: 14, color: INK_SOFT, margin: '4px 0 0 0', lineHeight: 1.5 }}>
              Your crisis is ready
            </p>
          </div>
          <Link href={`/crisis/${c.conference_slug}/${c.crisis_slug}`} className={BTN_CLASS} style={secondaryBtn}>
            Open your crisis <ArrowRight size={16} strokeWidth={STROKE} aria-hidden />
          </Link>
        </section>
      ))}
    </Pane>
  );
}
