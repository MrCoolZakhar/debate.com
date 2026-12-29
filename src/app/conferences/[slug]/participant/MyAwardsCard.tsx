'use client';

// The delegate's own honours, shown on their conference page ONLY once the
// secretariat has published the awards (conferences.awards_published_at set
// and the rows flipped to 'published', which is also all the RLS exposes).
// Matching is by the delegate's allocation: committee id + country code,
// which is how a double delegation's two seat-holders both see the honour;
// a row stamped with this user's id is accepted too as a belt-and-braces
// match. No award, or not yet published: renders nothing. There is no
// consolation card on purpose.

import { useState, useEffect, useMemo } from 'react';
import { Share2, Link2, Check, Trophy } from 'lucide-react';
import Link from '@/app/conferences/IntentLink';
import { useAuth } from '@/components/AuthProvider';
import { getAuthedClient } from '@/lib/supabase-auth';
import { AwardChip } from '@/app/account/accountUi';
import { ShareAchievementModal } from '@/components/ShareAchievementModal';
import { cvShareUrl } from '@/lib/cvLink';
import type { CVEntry } from '@/components/CVEntryModal';
import { loadPublishedAwards } from '@/lib/awardsService';
import type { ConferenceAwardRow } from '@/lib/awards';
import { conferenceAcronymLabel } from '@/lib/conferenceLabels';
import { notifyErr } from '@/lib/appNotify';
import { SectionCard, OUTFIT } from './shared';
import { GOLD_DEEP } from './dashboardKit';
import type { ParticipantAllocation } from './types';

interface ConferenceBits {
  full_name: string;
  acronym: string | null;
  logo_url: string | null;
  awards_published_at: string | null;
  start_date: string | null;
  end_date: string | null;
}

export default function MyAwardsCard({ conferenceId, conferenceSlug, myAllocation }: {
  conferenceId: string;
  conferenceSlug: string;
  myAllocation: ParticipantAllocation | null;
}) {
  const { user, session, profile } = useAuth();
  const [conference, setConference] = useState<ConferenceBits | null>(null);
  const [rows, setRows] = useState<ConferenceAwardRow[]>([]);
  const [shareOpen, setShareOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  useEffect(() => {
    if (!session || !myAllocation) return;
    let cancelled = false;
    (async () => {
      const supabase = getAuthedClient(session.access_token);
      const { data } = await supabase
        .from('conferences')
        .select('full_name, acronym, logo_url, awards_published_at, start_date, end_date')
        .eq('id', conferenceId)
        .maybeSingle();
      if (cancelled) return;
      const conf = (data ?? null) as ConferenceBits | null;
      setConference(conf);
      if (!conf?.awards_published_at) return;
      const published = await loadPublishedAwards(supabase, conferenceId);
      if (cancelled) return;
      setRows(published ?? []);
    })();
    return () => { cancelled = true; };
  }, [session, conferenceId, myAllocation]);

  const mine = useMemo(() => {
    if (!myAllocation) return [];
    return rows.filter(r =>
      r.conference_committee_id === myAllocation.conference_committee_id
      && (r.country_code === myAllocation.country_code || (!!user && r.user_id === user.id)),
    );
  }, [rows, myAllocation, user]);

  if (!myAllocation || !conference?.awards_published_at || mine.length === 0) return null;

  const committeeName = myAllocation.conference_committees?.name ?? 'your committee';
  const honourRollPath = `/conferences/${conferenceSlug}/awards`;
  const honourRollUrl = typeof window !== 'undefined' ? `${window.location.origin}${honourRollPath}` : honourRollPath;

  // A CV-entry-shaped object for the share card. The real verified entry
  // was minted by publish_conference_awards(); this only feeds the card's
  // text, so a synthetic id is fine and nothing is written.
  const shareEntry: CVEntry = {
    id: `award-${mine[0].id}`,
    entry_type: 'delegate',
    conference_name: conference.full_name || conference.acronym || 'Conference',
    committee: committeeName,
    allocation: myAllocation.country_name,
    expertise_level: null,
    award: mine[0].award_label,
    awards: mine.map(r => r.award_label),
    photos: [],
    description: null,
    logo_url: conference.logo_url,
    conference_id: conferenceId,
    event_date: conference.end_date,
    source: 'gavelling_verified',
    created_at: mine[0].published_at ?? mine[0].created_at,
  };

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(honourRollUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Show the address so it can still be copied by hand.
      setCopyFailed(true);
      notifyErr("Couldn't copy the link. Copy it from the card.", 'awards');
    }
  }

  return (
    <>
      <SectionCard className="relative overflow-hidden">
        <div
          aria-hidden
          className="absolute inset-0 pointer-events-none"
          style={{ background: 'radial-gradient(120% 80% at 100% 0%, color-mix(in srgb, var(--gv-accent-light) 35%, transparent), color-mix(in srgb, var(--gv-accent-light) 0%, transparent) 60%)' }}
        />
        <div className="relative">
          <div className="flex items-center gap-2 mb-3">
            <Trophy size={13} style={{ color: 'var(--gv-accent)' }} />
            <p style={{ fontFamily: OUTFIT, fontWeight: 700, fontSize: 12, color: GOLD_DEEP, margin: 0 }}>
              Your awards
            </p>
          </div>
          <h3 className="font-black text-[22px] leading-tight" style={{ color: '#1C1410', fontFamily: OUTFIT, margin: 0 }}>
            Congratulations
          </h3>
          <p className="text-[13px] mt-1.5" style={{ color: '#6B5F52', fontFamily: OUTFIT, margin: '6px 0 0 0', lineHeight: 1.55 }}>
            The {conferenceAcronymLabel(conference) || conference.full_name} secretariat has announced the awards for {committeeName}.
          </p>

          <div className="flex flex-wrap gap-2 mt-4">
            {mine.map(r => (
              <AwardChip key={r.id} name={r.award_label} />
            ))}
          </div>

          <p className="text-[12.5px] mt-4" style={{ color: '#2E2820', fontFamily: OUTFIT, margin: '16px 0 0 0', lineHeight: 1.6 }}>
            This is now a verified entry on your MUN CV.{' '}
            <Link href="/account/cv" style={{ color: 'var(--gv-main-mid)', fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 3 }}>Open your CV</Link>
            {' '}or see the{' '}
            <Link href={honourRollPath} style={{ color: 'var(--gv-main-mid)', fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 3 }}>public honour roll</Link>.
          </p>

          <div className="flex flex-wrap gap-2 mt-4">
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 focus:outline-none transition-colors"
              style={{ backgroundColor: 'var(--gv-main)', color: 'var(--gv-on-main)', fontFamily: OUTFIT, fontWeight: 800, fontSize: 12, border: 'none', cursor: 'pointer' }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.backgroundColor = 'var(--gv-main-mid)'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.backgroundColor = 'var(--gv-main)'; }}
            >
              <Share2 size={13} /> Share
            </button>
            <button
              type="button"
              onClick={copyLink}
              className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 focus:outline-none"
              style={{ backgroundColor: 'transparent', color: '#1C1410', fontFamily: OUTFIT, fontWeight: 700, fontSize: 12, border: '1px solid #DDD4C0', cursor: 'pointer' }}
            >
              {copied ? <Check size={13} style={{ color: 'var(--gv-main-light)' }} /> : <Link2 size={13} />} {copied ? 'Copied' : 'Copy honour roll link'}
            </button>
          </div>
          {copyFailed && (
            <p className="select-all [overflow-wrap:anywhere]" style={{ color: '#2E2820', fontFamily: OUTFIT, fontSize: 12.5, margin: '10px 0 0 0' }}>
              {honourRollUrl}
            </p>
          )}
        </div>
      </SectionCard>

      <ShareAchievementModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        entry={shareEntry}
        profileName={profile?.display_name ?? ''}
        cvShareUrl={cvShareUrl(user?.id, profile?.display_name)}
      />
    </>
  );
}
