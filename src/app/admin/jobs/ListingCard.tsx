'use client';

// One listing on the staff Job Board: a white card with the conference logo
// hanging over its left edge, the title and organisation, the role and place
// as icon + word, status in colour, the facts as icon + number, and the
// actions on the right. Hide and Close are confirmed in place.

import { useState } from 'react';
import {
  Calendar, CalendarClock, Coins, ExternalLink, Eye, EyeOff, Globe, Lock, Mail, MapPin, Pencil, Star, Users,
  Link2, Gem, Gavel,
  type LucideIcon,
} from 'lucide-react';
import { NEU, OUTFIT } from '@/components/neu';
import { LogoDisc } from '@/components/LogoDisc';
import { CircleFlag, flagMonogram } from '@/components/CircleFlag';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { JOB_ROLE_LABEL } from '@/lib/jobBoard';
import { NUM, RED, WHITE_CARD, fmtDate, int } from '../staffBits';
import {
  GOLD_DEEP, INPUT, Label, MainButton, SoftButton, isOnline, rpc, statusLook, writeError, ROLE_ICON, type AdminListing,
} from './shared';
import ApplicantsPanel from './ApplicantsPanel';
import { premiumPayloadFromListing } from './PremiumEditor';

const KIND_LOOK: Record<string, { Icon: LucideIcon; word: string }> = {
  gavelling: { Icon: Gavel, word: 'Applies on Gavelling' },
  outside: { Icon: Link2, word: 'Outside link' },
  premium: { Icon: Gem, word: 'Premium' },
};

function Fact({ icon: Icon, value, word }: { icon: LucideIcon; value: string; word: string }) {
  return (
    <div className="flex items-center gap-2" style={{ minWidth: 0 }}>
      <Icon size={16} strokeWidth={1.5} style={{ color: NEU.inkSoft, flexShrink: 0 }} aria-hidden />
      <span style={{ fontFamily: OUTFIT, fontSize: 15, fontWeight: 800, color: NEU.ink, ...NUM }}>{value}</span>
      {word && <span style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft }}>{word}</span>}
    </div>
  );
}

export default function ListingCard({ listing: l, onChanged, onEdit }: { listing: AdminListing; onChanged: () => void; onEdit: () => void }) {
  const [mode, setMode] = useState<null | 'hide' | 'close' | 'applicants'>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const isPremium = l.kind === 'premium';
  const closed = (l.status ?? '') === 'closed';

  const hide = async (on: boolean) => {
    if (busy) return;
    setBusy(true);
    const r = await rpc('admin_job_hide', { p_id: l.id, p_hide: on, p_note: on ? (note.trim() || null) : null });
    setBusy(false);
    const e = writeError(r);
    if (e) { notifyErr(e); return; }
    notifyOk(on ? 'Listing hidden' : 'Listing shown again');
    setMode(null); setNote('');
    onChanged();
  };

  const close = async () => {
    if (busy) return;
    setBusy(true);
    const r = await rpc('admin_job_premium_save', { p: { ...premiumPayloadFromListing(l), close: true } });
    setBusy(false);
    const e = writeError(r);
    if (e) { notifyErr(e); return; }
    notifyOk('Listing closed');
    setMode(null);
    onChanged();
  };

  const c = l.conference;
  const orgBig = c?.short || c?.name || (l.standalone ? 'Standalone listing' : 'No organisation');
  const orgSmall = c?.short && c?.name && c.short !== c.name ? c.name : null;
  const st = statusLook(l);
  const RoleIcon = l.role ? ROLE_ICON[l.role] : null;
  const kind = KIND_LOOK[l.kind] ?? null;
  const online = isOnline(l);
  const place = [c?.city, c?.country].filter(Boolean).join(', ');
  const due = l.deadline ?? l.closes_at;
  const nApplicants = Number(l.applicants ?? 0);

  return (
    <div className="relative" style={{ ...WHITE_CARD, borderRadius: 16, padding: '16px 20px 16px 54px', marginLeft: 24 }}>
      <LogoDisc
        src={c?.logo_url}
        alt=""
        size={60}
        fallbackText={flagMonogram(orgBig, 3)}
        style={{ position: 'absolute', left: -24, top: 16 }}
      />

      <div className="flex flex-wrap gap-x-8 gap-y-4 items-start">
        {/* Who and what */}
        <div className="flex flex-col gap-1.5" style={{ flex: '1 1 340px', minWidth: 0 }}>
          <div className="flex items-center gap-x-3 gap-y-1 flex-wrap">
            <p style={{ fontFamily: OUTFIT, fontSize: 17, fontWeight: 700, color: NEU.ink, overflowWrap: 'anywhere', lineHeight: 1.25 }}>{l.title}</p>
            <span className="inline-flex items-center gap-1.5" style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, color: st.color }}>
              <st.Icon size={15} strokeWidth={1.5} aria-hidden />{st.word}
            </span>
            {l.promoted && (
              <span className="inline-flex items-center gap-1" style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, color: GOLD_DEEP }}>
                <Star size={15} strokeWidth={1.5} fill="#EED98A" aria-hidden />Promoted
              </span>
            )}
          </div>
          <div>
            <p style={{ fontFamily: OUTFIT, fontSize: 15, fontWeight: 700, color: NEU.ink, overflowWrap: 'anywhere' }}>{orgBig}</p>
            {orgSmall && <p style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft, overflowWrap: 'anywhere' }}>{orgSmall}</p>}
          </div>
          <div className="flex items-center gap-x-5 gap-y-1.5 flex-wrap" style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.ink }}>
            <span className="inline-flex items-center gap-1.5">
              {RoleIcon ? <RoleIcon size={15} strokeWidth={1.5} aria-hidden /> : null}
              {l.role ? JOB_ROLE_LABEL[l.role] : 'No role'}
            </span>
            <span className="inline-flex items-center gap-1.5" style={{ overflowWrap: 'anywhere' }}>
              {online ? (
                <><Globe size={15} strokeWidth={1.5} aria-hidden />Online</>
              ) : c?.country ? (
                <><CircleFlag country={c.country} size={18} decorative />{place}</>
              ) : (
                <><MapPin size={15} strokeWidth={1.5} aria-hidden />{place || 'No place'}</>
              )}
            </span>
            {kind && (
              <span className="inline-flex items-center gap-1.5" style={{ color: NEU.inkSoft }}>
                <kind.Icon size={15} strokeWidth={1.5} aria-hidden />{l.standalone ? `${kind.word}, standalone` : kind.word}
              </span>
            )}
          </div>
          <p className="inline-flex items-center gap-1.5" style={{ fontFamily: OUTFIT, fontSize: 11.5, color: NEU.inkSoft, overflowWrap: 'anywhere' }}>
            <Mail size={12} strokeWidth={1.5} aria-hidden />{l.created_by_email ?? 'Unknown poster'}
          </p>
          {l.hidden_at && l.hidden_note && (
            <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: RED, overflowWrap: 'anywhere' }}>Hidden note: {l.hidden_note}</p>
          )}
        </div>

        {/* Facts */}
        <div className="grid gap-x-6 gap-y-2.5" style={{ flex: '1 1 260px', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
          <Fact icon={Users} value={int(nApplicants)} word={nApplicants === 1 ? 'applicant' : 'applicants'} />
          <Fact icon={Coins} value={int(l.charged_credits)} word="credits" />
          <Fact icon={CalendarClock} value={due ? fmtDate(due) : 'No deadline'} word={due ? 'deadline' : ''} />
          <Fact icon={Calendar} value={fmtDate(l.created_at)} word="created" />
        </div>

        {/* Actions */}
        <div className="flex gap-2 flex-wrap" style={{ flex: '0 1 auto', maxWidth: 330, justifyContent: 'flex-end' }}>
          <SoftButton icon={ExternalLink} href={`/explore/jobs?listing=${encodeURIComponent(l.id)}`}>View</SoftButton>
          {l.hidden_at
            ? <SoftButton icon={Eye} onClick={() => void hide(false)} busy={busy}>Unhide</SoftButton>
            : <SoftButton icon={EyeOff} onClick={() => setMode(mode === 'hide' ? null : 'hide')} danger>Hide</SoftButton>}
          {isPremium && <SoftButton icon={Pencil} onClick={onEdit}>Edit</SoftButton>}
          {isPremium && !closed && <SoftButton icon={Lock} onClick={() => setMode(mode === 'close' ? null : 'close')} danger>Close</SoftButton>}
          {isPremium && l.premium_apply === 'form' && (
            <SoftButton icon={Users} onClick={() => setMode(mode === 'applicants' ? null : 'applicants')}>
              {mode === 'applicants' ? 'Hide applicants' : 'Applicants'}
            </SoftButton>
          )}
        </div>
      </div>

      {mode === 'hide' && (
        <div className="mt-4 flex flex-col gap-2" style={{ maxWidth: 640 }}>
          <Label>Note to the poster (optional)</Label>
          <textarea value={note} onChange={e => setNote(e.target.value)} rows={2} className="focus:outline-none" style={{ ...INPUT, resize: 'vertical' }} />
          <p style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft }}>The poster is emailed that the listing was hidden, with this note.</p>
          <div className="flex gap-2">
            <MainButton icon={EyeOff} onClick={() => void hide(true)} busy={busy}>Hide listing</MainButton>
            <SoftButton onClick={() => { setMode(null); setNote(''); }} disabled={busy}>Cancel</SoftButton>
          </div>
        </div>
      )}

      {mode === 'close' && (
        <div className="mt-4 flex items-center gap-3 flex-wrap">
          <p style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.ink }}>Close this listing? People can no longer apply.</p>
          <MainButton icon={Lock} onClick={() => void close()} busy={busy}>Close listing</MainButton>
          <SoftButton onClick={() => setMode(null)} disabled={busy}>Cancel</SoftButton>
        </div>
      )}

      {mode === 'applicants' && <ApplicantsPanel listing={l} />}
    </div>
  );
}
