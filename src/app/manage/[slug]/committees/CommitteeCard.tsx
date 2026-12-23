import type { ReactNode } from 'react';
import { CircleFlag } from '@/components/CircleFlag';
import { committeeLanguageFlag } from '@/lib/committeeLanguage';
import { Copy, Check, Trash2, Languages } from 'lucide-react';
import { DifficultyTile } from '@/components/DifficultyTile';
import { NEU, OUTFIT, NeuInset } from '@/components/neu';
import { ChairCodeChip } from './ChairCodeChip';
import CrisisEnableButton from '@/app/crisis/components/manage/CrisisEnableButton';
import { MonogramMedallion, medallionTone } from '@/components/CommitteeEditorModal';
import { EASE, ROMAN, type Committee } from './committeeTypes';

/**
 * The committee card of the Committees tab (cards view), shared with the
 * organiser dashboard's committee step so the two look exactly the same
 * (owner, 17 Dec 2026: "if we have a flow for something already, then have
 * that flow for the same thing"). Markup moved out of committees/page.tsx
 * unchanged.
 *
 * The page-only parts come in as props: the dais row (needs the page's chair
 * invites and handlers) as `daisSlot`, and Delete as `onDelete`; both are left
 * out where they do not apply and then are not drawn.
 */
export function CommitteeCard({ c, conferenceSlug, copiedCode, chairCode, onCopyCode, onEdit, onDelete, daisSlot }: {
  c: Committee;
  conferenceSlug: string;
  /** The code last copied (the page's own copy feedback). */
  copiedCode: string | null;
  /** The chair password, or null when the dais is gated or there is no room. */
  chairCode: string | null;
  onCopyCode: (code: string) => void;
  onEdit: (c: Committee) => void;
  onDelete?: (c: Committee) => void;
  daisSlot?: ReactNode;
}) {
  const isCrisis = c.committee_type === 'crisis';
  const isCustom = c.committee_type === 'custom';
  const topics = c.topics ?? [];
  const seats = c.slotCount || c.total_slots;
  const copied = copiedCode === c.session_code && !!c.session_code;
  return (
    <article
      className="flex flex-col"
      style={{
        backgroundColor: NEU.surface,
        borderRadius: 22,
        boxShadow: NEU.out,
        transition: `transform 300ms ${EASE}, box-shadow 300ms ${EASE}`,
      }}
      onMouseEnter={e => { const el = e.currentTarget as HTMLElement; el.style.transform = 'translateY(-2px)'; el.style.boxShadow = NEU.outHover; }}
      onMouseLeave={e => { const el = e.currentTarget as HTMLElement; el.style.transform = 'translateY(0)'; el.style.boxShadow = NEU.out; }}
    >
      <div className="flex flex-col items-center px-3.5 pt-2 flex-1">
        {/* DIFFICULTY, TOP-RIGHT. It used to sit in the meta row
            under the name, competing with the seat count for the
            eye; up here it is the card's corner stamp and the meta
            row is left to say one thing.

            A right-aligned strip rather than an absolutely
            positioned corner on purpose: at the five-across size
            the card is 242px, its content box 214px, and the 60px
            emblem is centred — which leaves 77px each side, while
            the stacked tile needs ~75 for its widest label
            ("Intermediate", under a 30px disc). That now very
            nearly fits beside the emblem, but overlaying it would
            still put a rank marker on top of the artwork at
            exactly the width this grid is tuned for, so it keeps
            its own strip.

            HEIGHT BUDGET, HONESTLY: the old horizontal tile was
            26px tall and its strip was paid for by dropping the
            card's top padding (pt-4 → pt-2) and by the meta row
            losing its tallest element, so the card did not grow.
            The stacked tile is 47px (30 disc + 4 gap + 13 label),
            so the strip is 21px taller and NOTHING pays for it —
            the card is 21px taller than it was, deliberately. That
            is safe: every card in a row grows by the same 21px and
            the grid is items-stretch, so nothing misaligns, and
            the column count is set by the grid classes (five at
            ≥1400px), not by card height, so no card wraps to a new
            row. If this ever has to be clawed back, the topics
            block and the session well are where the room is. */}
        <div className="w-full flex justify-end" style={{ minHeight: 47 }}>
          <DifficultyTile level={c.difficulty} size="sm" />
        </div>

        {/* Emblem — 84px → 60px → 72px. The public card's emblem is the
            largest thing on it because that card is a poster; this
            one is a control panel, so the emblem identifies and
            then gets out of the way.

            72px since 9 Oct 2026 (owner: "make the logo of the
            committee 20% bigger, do not change size of
            rectangle"). The extra 12px are taken back by a -12px
            top margin, so the emblem rises into the empty middle
            of the difficulty strip above it and the card keeps its
            height. Horizontally that is clear even at the 242px
            five-across card: the emblem spans 71..143 of the 214px
            content box, the right-aligned tile ("Intermediate",
            the widest label, ~66px) starts at ~148. The monogram
            follows: 56 → 67, -11px. */}
        {c.logo_url ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={c.logo_url}
            alt={c.abbreviation ?? c.name}
            style={{
              width: '72px', height: '72px', marginTop: -12, objectFit: 'contain', flexShrink: 0,
              filter: 'drop-shadow(0 6px 12px rgba(27,56,40,0.24))',
            }}
          />
        ) : (
          <span style={{ display: 'inline-flex', flexShrink: 0, marginTop: -11 }}>
            <MonogramMedallion text={c.abbreviation || c.name} tone={medallionTone(c.committee_type)} size={67} />
          </span>
        )}

        {/* Abbreviation eyebrow (when art carries the emblem, the
            monogram moves up here).

            `#7A5A10`, not the `#B6871F` this card used to carry.
            Measured on the card surface #F0EBDD, #B6871F is 2.72:1
            — below AA for something a reader is meant to read, and
            this is a 9.5px all-caps label where it matters most.
            #7A5A10 is 5.35:1, is already the manage layout's own
            gold ink, and is the same hue two steps down. Applied to
            the roman numerals and the dais heading for the same
            reason. */}
        {c.abbreviation && (
          <p style={{ margin: '9px 0 0 0', fontFamily: "var(--font-brand), sans-serif", fontSize: '9.5px', fontWeight: 700, letterSpacing: '0.18em', color: '#7A5A10', fontVariantNumeric: 'tabular-nums' }}>
            {c.abbreviation.toUpperCase()}
          </p>
        )}

        {/* Name — `balance` so a two-line committee name breaks into
            two even lines rather than one full line and one orphan. */}
        <h3
          className="text-center font-bold text-[13px] leading-snug"
          style={{ color: '#1C1410', fontFamily: "var(--font-brand), sans-serif", margin: c.abbreviation ? '3px 0 0 0' : '10px 0 0 0', minHeight: '2.4em', textWrap: 'balance' }}
        >
          {c.name}
        </h3>

        {/* Meta row — seats (the rank insignia moved to the corner) */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 mt-1">
          <span className="text-[11px] font-semibold" style={{ color: '#6B5F52', fontFamily: "var(--font-brand), sans-serif", fontVariantNumeric: 'tabular-nums' }}>
            {c.slotCount === 0
              ? (isCrisis ? 'No roles yet' : isCustom ? 'No members yet' : 'No countries yet')
              : !isCrisis && c.delegation_size >= 2
              ? (isCustom ? `${seats} members × ${c.delegation_size} places` : `${seats} × ${c.delegation_size} places`)
              : `${seats} ${isCrisis ? (seats === 1 ? 'role' : 'roles') : isCustom ? (seats === 1 ? 'member' : 'members') : (seats === 1 ? 'place' : 'places')}`}
          </span>
          {isCrisis && (
            <>
              <span aria-hidden style={{ color: 'rgba(182,135,31,0.55)', fontSize: '7px' }}>◆</span>
              <span className="text-[9.5px] font-bold" style={{ color: '#8B2020', fontFamily: "var(--font-brand), sans-serif", letterSpacing: '0.12em' }}>
                CRISIS
              </span>
            </>
          )}
          {isCustom && (
            <>
              <span aria-hidden style={{ color: 'rgba(182,135,31,0.55)', fontSize: '7px' }}>◆</span>
              <span className="text-[9.5px] font-bold" style={{ color: '#7A5416', fontFamily: "var(--font-brand), sans-serif", letterSpacing: '0.12em' }}>
                CUSTOM
              </span>
            </>
          )}
          {c.working_language && (
            <>
              <span aria-hidden style={{ color: 'rgba(182,135,31,0.55)', fontSize: '7px' }}>◆</span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold" title="Working language" style={{ color: '#6B5F52', fontFamily: "var(--font-brand), sans-serif" }}>
                {committeeLanguageFlag(c.working_language)
                  ? <CircleFlag code={committeeLanguageFlag(c.working_language)!} size={13} decorative />
                  : <Languages size={11} aria-hidden style={{ color: '#7A5A10' }} />}
                {c.working_language}
              </span>
            </>
          )}
        </div>

        {/* Topics, roman numerals — the public card's own treatment,
            one step tighter. */}
        {topics.length > 0 && (
          <div className="w-full mt-3 pt-3" style={{ borderTop: '1px solid rgba(221,212,192,0.55)' }}>
            {topics.map((topic, ti) => (
              <div key={topic} className="flex items-start gap-2" style={{ padding: '1.5px 0' }}>
                <span
                  className="flex-shrink-0 text-right"
                  style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 600, fontVariantNumeric: 'tabular-nums', fontSize: '10px', color: '#7A5A10', width: '15px', lineHeight: '17px' }}
                >
                  {ROMAN[ti] ?? String(ti + 1)}.
                </span>
                <span className="text-[11.5px] font-medium" style={{ color: '#2E2820', fontFamily: "var(--font-brand), sans-serif", lineHeight: 1.45, textWrap: 'pretty' }}>
                  {topic}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Dais + session well, pinned to the card bottom */}
        <div className="w-full mt-auto">
          {/* THE DAIS, AS A ROW OF FACES. Chairs side by side with
              their names beneath, pending invitees among them, and
              a "+" to add another — see `DaisRow` for what this
              replaced and why. */}
          {daisSlot && (
            <div className="w-full mt-2 pt-2" style={{ borderTop: '1px solid rgba(221,212,192,0.55)' }}>
              {daisSlot}
            </div>
          )}

          {/* THE SESSION WELL: the code and the chair password
              side by side, two equal tiles on one row (owner,
              23 Oct 2026: "instead of vertical just make it
              horizontal"). Each tile is its own copy target. With
              no chair password (a gated dais) the code fills the
              row alone; with neither, the well is not drawn. */}
          {(c.session_code || chairCode) && (
            <div className="w-full mt-2">
              <NeuInset small style={{ padding: 9 }}>
                <div className="flex items-stretch gap-2">
                  {c.session_code && (
                    <button
                      type="button"
                      onClick={() => onCopyCode(c.session_code!)}
                      title={`Copy session code ${c.session_code}`}
                      aria-label={`Copy session code ${c.session_code}`}
                      className="flex-1 basis-0 min-w-0 flex flex-col items-start justify-center gap-1 rounded-[10px] px-2 py-2 text-start focus:outline-none active:scale-[0.96]"
                      style={{
                        minHeight: 48,
                        border: 'none',
                        backgroundColor: copied ? 'rgba(61,122,82,0.12)' : NEU.surface,
                        boxShadow: copied ? 'none' : NEU.outSm,
                        cursor: 'pointer',
                        transitionProperty: 'background-color, scale',
                        transitionDuration: '300ms', transitionTimingFunction: EASE,
                      }}
                    >
                      <span style={{ fontFamily: OUTFIT, fontSize: 8.5, fontWeight: 700, letterSpacing: '0.14em', color: '#6B5F52' }}>
                        CODE
                      </span>
                      {copied ? (
                        <span className="inline-flex items-center gap-1.5">
                          <Check size={12} style={{ color: NEU.green }} />
                          <span style={{ fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 800, color: '#2F6644' }}>Copied</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <span style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, letterSpacing: '0.12em', color: NEU.forest, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>
                            {c.session_code}
                          </span>
                          <Copy size={11} style={{ color: 'rgba(27,56,40,0.55)', flexShrink: 0 }} />
                        </span>
                      )}
                    </button>
                  )}
                  <ChairCodeChip layout="tile" code={chairCode} copiedCode={copiedCode} onCopy={onCopyCode} />
                </div>

                {/* No release send on this card: there is no
                    organiser release date any more (owner, 23 Oct
                    2026). */}

                {/* The position-paper deadline used to print a third
                    band here ("Papers due 4 Mar"). Removed: it is a
                    date the organiser sets in the editor and reads on
                    the Documents page, never something they act on
                    from this grid, and it was costing the card the
                    room the dais now uses. Still on the list row,
                    where it is free. */}
              </NeuInset>
            </div>
          )}
        </div>
      </div>

      {isCrisis && <CrisisEnableButton layout="tile" conferenceSlug={conferenceSlug} conferenceCommitteeId={c.id} committeeName={c.name} />}
      {/* Actions */}
      <div className="px-3.5 pb-3.5 pt-3 flex gap-2">
        <button
          onClick={() => onEdit(c)}
          className="gv-lift flex-1 rounded-xl text-[12px] font-bold focus:outline-none"
          style={{
            minHeight: 40,
            backgroundColor: 'transparent', color: '#1B3828',
            border: '1.5px solid rgba(27,56,40,0.35)',
            fontFamily: "var(--font-brand), sans-serif", cursor: 'pointer',
          }}
          onMouseEnter={e => { const el = e.currentTarget as HTMLElement; el.style.backgroundColor = '#1B3828'; el.style.color = '#EED98A'; }}
          onMouseLeave={e => { const el = e.currentTarget as HTMLElement; el.style.backgroundColor = 'transparent'; el.style.color = '#1B3828'; }}
        >
          Edit
        </button>
        {onDelete && (
          <button
            onClick={() => onDelete(c)}
            title={`Delete ${c.name}`}
            aria-label={`Delete ${c.name}`}
            className="gv-lift flex items-center justify-center rounded-xl focus:outline-none"
            style={{
              minWidth: 44, minHeight: 40,
              border: '1.5px solid rgba(139,32,32,0.32)', color: '#8B2020', backgroundColor: 'transparent',
              cursor: 'pointer',
            }}
            onMouseEnter={e => { const el = e.currentTarget as HTMLElement; el.style.backgroundColor = '#8B2020'; el.style.color = '#FFFFFF'; }}
            onMouseLeave={e => { const el = e.currentTarget as HTMLElement; el.style.backgroundColor = 'transparent'; el.style.color = '#8B2020'; }}
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>
    </article>
  );
}
