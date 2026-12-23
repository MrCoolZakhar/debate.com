'use client';

// ── Team (owner, 14 Nov 2026) ──────────────────────────────────────────────
//
// Chairs, secretariat and staff are the people who RUN the conference, so they
// have their own place, never Applications (which is for delegates, head
// delegates, faculty advisors and observers). Three tabs, kept in ?tab= and picked
// from the left menu's TEAM section (24 Nov 2026: the top tab cards are gone):
//   applications  Team Applications: decide chairs, secretariat and staff. It is the
//                 Applications page itself (applications/ApplicationsView.tsx with scope
//                 'team', owner 23 Nov 2026), its decisions in team/useTeamDecisions.tsx
//   jobs          the Job Board (jobs/JobBoardPanel.tsx, moved here)
//   members       Team Members: the organizing team (moved from Settings)
// With no ?tab= it is Your Team (TeamHome.tsx, Peter, 22 Dec 2026, Round 4): the
// secretariat by access level, the chairs per committee, who applied and the open
// roles on one screen; the three tabs above open from it.

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { useManage } from '@/app/manage/[slug]/layout';
import JobBoardPanel from '../jobs/JobBoardPanel';
import ApplicationsView from '../applications/ApplicationsView';
import TeamMembers from './TeamMembers';
import TeamHome from './TeamHome';

type TeamTab = 'applications' | 'jobs' | 'members';

/** The tab from the URL, null for Your Team; the old Settings links (team, organizers, highlight) open Team Members. */
function tabFrom(sp: URLSearchParams): TeamTab | null {
  const all = sp.getAll('tab');
  if (all.includes('jobs')) return 'jobs';
  if (all.some(t => t === 'members' || t === 'team' || t === 'organizers') || sp.get('highlight')) return 'members';
  // An old link to one application, without its tab.
  return all.includes('applications') || sp.get('app') ? 'applications' : null;
}

const HEADS: Record<TeamTab, string> = { applications: 'Team Applications', jobs: 'Job Board', members: 'Team Members' };

export default function TeamPage() {
  const { conference } = useManage();
  const searchParams = useSearchParams();
  // The left menu's Team links (layout.tsx) drive the tab through ?tab=; read on every render,
  // so a menu click, back and forward all switch it (24 Nov 2026).
  const tab = tabFrom(new URLSearchParams(searchParams.toString()));

  if (!conference) return null;
  if (!tab) return <TeamHome conference={conference} />;

  const title = (
    <div className="flex items-center min-w-0" style={{ gap: 12 }}>
      <Link href={`/manage/${conference.slug}/team`} aria-label="Back to Your Team" className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#1C1410] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F]" style={{ boxShadow: '0 1px 2px rgba(60,44,20,.10), 0 6px 16px -8px rgba(60,44,20,.3)' }}><ArrowLeft size={20} strokeWidth={2.2} aria-hidden /></Link>
      <h1>{HEADS[tab]}</h1>
    </div>
  );

  return (
    // Team Applications fills the page like Applications does (no reading-width cap); the other tabs keep 1500.
    <div className="gv-page" style={{ maxWidth: tab === 'applications' ? undefined : 1500 }}>
      {tab !== 'applications' && <div className="gv-title">{title}</div>}
      {tab === 'applications' && (
        <ApplicationsView scope="team" title={title} />
      )}
      {tab === 'jobs' && <JobBoardPanel />}
      {tab === 'members' && <TeamMembers />}
    </div>
  );
}
