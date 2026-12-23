'use client';

// ── Your Invites: who this conference invited from Find people ─────────────
//
// job_conference_invites (newest first). Since prompt 76 (26 Nov 2026) a
// compact card in the right column, under Applicant Emails: how many were
// sent, how many applied and how many are waiting, and "Check invite status",
// which opens every invite in InvitesPopup. No invites: one line and Find
// people. A failed read draws nothing (the card is a record, not a step).

import { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import type { JobRole } from '@/lib/jobBoard';
import { CARD_ACCENT, BoardCard, JobCount } from './jobKit';
import InvitesPopup from './InvitesPopup';
import { conferenceInvites, type SentInvite } from './jobsApi';
import PersonFace from '@/components/PersonFace';

const FONT = "var(--font-brand), sans-serif";
const INK_SOFT = '#5C5140';


export function PersonAvatar({ name, url, size = 40 }: { name: string | null; url: string | null; size?: number }) {
  return <PersonFace name={name} url={url} size={size} />;
}

export default function SentInvitesCard({ confId, refreshKey, listings, onFindPeople }: {
  confId: string;
  refreshKey: number;
  listings: { id: string; title: string; role: JobRole }[];
  onFindPeople: () => void;
}) {
  const [invites, setInvites] = useState<SentInvite[] | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void conferenceInvites(confId).then((r) => {
      if (cancelled || !r.ok) return;
      setInvites([...r.invites].sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0)));
    });
    return () => { cancelled = true; };
  }, [confId, refreshKey]);

  if (!invites) return null;
  const applied = invites.filter((i) => i.status === 'applied').length;
  const waiting = invites.filter((i) => i.status === 'sent' || i.status === 'queued' || (i.status as string) === 'opened').length;

  return (
    <BoardCard
      title="Your Invites"
      hint="People you invited from Find people to apply to one of your listings. An invite reaches them by email and on Gavelling"
      icon={Send}
      accent={CARD_ACCENT.blue}
    >
      <style>{INVITES_CSS}</style>
      {invites.length === 0 ? (
        <div className="gv-si-empty">
          <p className="gv-si-line">No invites yet. Use Find people to invite someone</p>
          <button type="button" className="gv-st-btn gv-st-outline" onClick={onFindPeople}>Find people</button>
        </div>
      ) : (
        <div className="gv-si-empty">
          <JobCount n={invites.length} word={invites.length === 1 ? 'invite' : 'invites'} icon={Send} />
          <p className="gv-si-line">{applied.toLocaleString('en-US')} applied, {waiting.toLocaleString('en-US')} waiting</p>
          <button type="button" className="gv-st-btn gv-st-outline" onClick={() => setOpen(true)}>Check invite status</button>
        </div>
      )}
      {open && (
        <InvitesPopup
          invites={invites}
          listings={listings}
          onClose={() => setOpen(false)}
          onFindPeople={() => { setOpen(false); onFindPeople(); }}
        />
      )}
    </BoardCard>
  );
}

const INVITES_CSS = `
.gv-si-empty{display:flex;flex-direction:column;align-items:flex-start;gap:10px}
.gv-si-line{margin:0;font-family:${FONT};font-size:14.5px;line-height:1.45;color:${INK_SOFT}}
`;
