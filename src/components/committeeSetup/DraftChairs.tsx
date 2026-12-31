'use client';

/**
 * The chairs section of the committee pop-up in DRAFT MODE (owner, 22 Nov 2026:
 * "chairs can be invited while creating"). ChairsDock (CommitteeEditorModal.tsx)
 * needs a committee id, which does not exist while the conference wizard is
 * still collecting answers, so this is its draft-mode twin: the same step
 * heading, the same "invite by email" field and title chips, but it only
 * COLLECTS. Nothing here touches the database. The wizard sends each invite
 * with sendChairInvite once the conference and its committees exist
 * (src/app/conferences/new/page.tsx, handleCreate).
 *
 * No applicants list: a conference that is not created yet has none.
 */

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import CrispButton from '@/components/CrispButton';
import { OUTFIT } from '@/components/neu';
import { SetupHeading, SETUP_INPUT_CLS } from '@/components/committeeSetupKit';
import { ChairTitleChips, ChairTitleSelect } from '@/components/conferences/ChairTitlePicker';
import { isValidEmail } from '@/lib/languageRequests';
import type { ChairTitle } from '@/lib/chairTitles';
import PersonFace from '@/components/PersonFace';

/** One chair to invite once the conference exists. Display-only title. */
export interface DraftChairInvite {
  email: string;
  /** Full name, optional. Used until the invitee has an account of their own. */
  name?: string;
  title?: ChairTitle | null;
}

export function DraftChairsSection({ invites, onChange, onTyping }: {
  invites: DraftChairInvite[];
  onChange: (next: DraftChairInvite[]) => void;
  /** True while the email field holds text that was not added yet, so the
   *  pop-up can refuse to save over it. */
  onTyping?: (typing: boolean) => void;
}) {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [title, setTitle] = useState<ChairTitle | null>(null);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => { onTyping?.(email.trim().length > 0); }, [email, onTyping]);

  function clear() { setEmail(''); setName(''); setTitle(null); setErr(''); }

  function add() {
    const em = email.trim();
    if (!em) return;
    if (!isValidEmail(em)) { setErr('That email address does not look right.'); return; }
    if (invites.some((i) => i.email.toLowerCase() === em.toLowerCase())) {
      setErr(`${em} is already on this committee's list.`);
      return;
    }
    onChange([...invites, { email: em, name: name.trim() || undefined, title }]);
    clear(); setOpen(false);
  }

  return (
    <section aria-labelledby="ced-draft-chairs">
      <SetupHeading
        id="ced-draft-chairs"
        title="Chairs"
        hint="We email each invite as soon as your conference is created. A chair with no Gavelling account can make one from that email."
        aside={
          <CrispButton tone="line" size={34} onClick={() => { if (open) clear(); setOpen(!open); }} ariaLabel={open ? 'Close the add a chair box' : 'Add a chair'}>
            {open ? 'Close' : 'Add a chair'}
          </CrispButton>
        }
      />

      {open && (
        <div className="flex flex-col gap-2 pb-3">
          <div className="flex gap-2">
            <input
              type="email"
              autoFocus
              value={email}
              onChange={(e) => { setEmail(e.target.value); setErr(''); }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
              placeholder="chair@example.com"
              aria-label="Chair email"
              className={SETUP_INPUT_CLS}
              style={{ flex: 1, minWidth: 0 }}
            />
            <CrispButton tone="forest" size={44} onClick={add} disabled={!email.trim()} ariaLabel="Add this chair">Add</CrispButton>
          </div>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
            placeholder="Their name, if you want"
            aria-label="Chair name (optional)"
            className={SETUP_INPUT_CLS}
          />
          <ChairTitleChips value={title} onChange={setTitle} />
          {err && <p role="alert" style={{ margin: 0, fontSize: 13, color: '#8B2020', fontFamily: OUTFIT }}>{err}</p>}
        </div>
      )}

      <div className="flex flex-col gap-2">
        {invites.length === 0 ? (
          open ? null : <p style={{ margin: 0, fontSize: 13.5, color: '#5C5248', fontFamily: OUTFIT, lineHeight: 1.4 }}>No chairs yet</p>
        ) : (
          invites.map((inv) => {
            const label = inv.name || inv.email;
            return (
              <div key={inv.email.toLowerCase()} className="flex items-center gap-2">
                <span className="relative flex-shrink-0" style={{ lineHeight: 0 }}>
                  <PersonFace name={label} url={null} size={28} />
                  <span aria-hidden className="absolute inset-0 pointer-events-none" style={{ borderRadius: 9999, border: '1.5px dashed #B6871F' }} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="text-[13px] [overflow-wrap:anywhere]" style={{ display: 'block', color: '#1C1410', fontFamily: OUTFIT, fontWeight: 600 }}>{label}</span>
                  {inv.name && (
                    <span className="text-[12px] [overflow-wrap:anywhere]" style={{ display: 'block', color: '#6B5F52', fontFamily: OUTFIT }}>{inv.email}</span>
                  )}
                </span>
                <ChairTitleSelect
                  value={inv.title}
                  label={`Title for ${label}`}
                  onChange={(t) => onChange(invites.map((i) => (i.email === inv.email ? { ...i, title: t } : i)))}
                />
                <button
                  type="button"
                  onClick={() => onChange(invites.filter((i) => i.email !== inv.email))}
                  title={`Remove ${label}`}
                  aria-label={`Remove ${label}`}
                  className="flex h-9 w-8 flex-shrink-0 items-center justify-center rounded-lg text-[#6E5F4E] transition-colors hover:text-[#8B2020] focus:outline-none focus-visible:shadow-[0_0_0_2px_#1B3828]"
                >
                  <X size={15} strokeWidth={2.4} />
                </button>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
