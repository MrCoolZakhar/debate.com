'use client';
// Gavelling Crisis: the main panel of an opened directive (the left side of DirectivePopup).
// Top, fixed: a red band with the kind and the TITLE (the biggest text, wraps, never cut)
// under the cabinet-name badge that overlaps the pop-up's top edge (the number is part of the title, "13: Title"), then ONE white band: on the left the character
// (a portrait overhanging the red band, the name in two rows, their title and cabinet), on the right, in the
// space beside them, the FACTS in a tidy grid (DirectiveFacts: wait, last heard back, words, to, themes, goals,
// and who is responsible with a picker to hand it over). Middle, scrolls: the directive text at a normal reading
// size, then the conversation (DirectiveThread: notes, internal notes marked "Only staff", the answer). Bottom,
// fixed: the composer (answer status, the text box, Send reply). Internal notes are added from the side panel.
// Nothing but internal notes, the hand-over and the "being written" mark is written before Send reply.
// Staff only: it shows the author's secret goals. A CABINET directive wears design B (cabinetStamp.tsx): the cabinet's seal and the number
// overlapping the pop-up's top border with the small CABINET stamp; NO emphasis on who submitted it (owner, 1 Nov 2026): the white band
// (faintly washed in the cabinet's colour) is ONE tight row, the cabinet's name, then "From" (a 20px portrait and the
// name) beside "Waiting since", the length, the themes and who is responsible; the text follows straight after it at 15px.

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Clock, Package, SlidersHorizontal, Target, X, Zap } from 'lucide-react';
import { listNotes } from '@/lib/crisis/api';
import { KIND_LABEL, type Directive, type DirectiveNote } from '@/lib/crisis/types';
import { Avatar, Btn, CK } from '../../crisisKit';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import { CharacterLink, CharacterName } from '../character/CharacterProfileHost';
import { CabinetBadge, CabinetLogo, NameStack } from './directiveParts';
import { CabinetCrest, SEAL_POP, cabinetWash, isCabinetDirective } from './cabinetStamp';
import { KIND_ICON, authorName, buildNames, listDirectiveCoauthors, titleWithNo } from './directiveKit';
import DirectiveComposer from './DirectiveComposer';
import DirectiveFacts, { SecretGoalsChip, useSecretGoals } from './DirectiveFacts';
import DirectiveThread from './DirectiveThread';
import { DirectiveBody } from './attachedImage';
import type { DirectiveReply } from './useDirectiveReply';

const PORTRAIT = 72;
// The portrait hangs this far over the red band; the band keeps that much room under the title, so a picture never covers it.
const OVERHANG = Math.round(PORTRAIT / 3);
const SEAL = SEAL_POP;

/** A small tile with an icon, a label and a value (only for the old fields a row still carries). */
function Tile({ icon, label, value }: { icon: ReactNode; label: string; value: ReactNode }) {
  return (
    <div className="flex items-start" style={{ gap: 8, background: CK.card, borderRadius: 14, padding: '9px 11px', boxShadow: `inset 0 0 0 1px ${CK.hair}`, minWidth: 0 }}>
      <span aria-hidden style={{ color: CK.red, lineHeight: 0, marginTop: 2, flex: 'none' }}>{icon}</span>
      <span style={{ minWidth: 0, flex: 1 }}>
        <span style={{ display: 'block', fontSize: 11, fontWeight: 700, color: CK.muted }}>{label}</span>
        <b style={{ display: 'block', fontSize: 13, marginTop: 1, overflowWrap: 'break-word', color: CK.ink }}>{value}</b>
      </span>
    </div>
  );
}

export default function DirectiveMain({ directive: d, reply, notesVersion = 0, onChanged, onClose, effectsButton, nav }: {
  directive: Directive;
  reply: DirectiveReply;
  notesVersion?: number;
  onChanged?: (what: 'claimed' | 'assigned' | 'answered') => void;
  onClose: () => void;
  /** On a narrow screen: the button that goes to the second step (the changes panel). */
  effectsButton?: ReactNode;
  /** The previous / next controls of the one-by-one reader (shown in the top band). */
  nav?: ReactNode;
}) {
  const { ref, core } = useCrisis();
  const names = useMemo(() => buildNames(core.cabinets, core.characters, core.members), [core]);
  const who = authorName(d, names);
  const cabinet = d.cabinet_id ? names.cabinets.get(d.cabinet_id) : undefined;
  const character = d.author_character_id ? names.characters.get(d.author_character_id) : undefined;

  const [notes, setNotes] = useState<DirectiveNote[] | null>(null);
  // Bumped when this pop-up sends a message, so the thread shows it at once.
  const [sentTick, setSentTick] = useState(0);
  const [coIds, setCoIds] = useState<string[]>([]);
  const goals = useSecretGoals(d);

  useEffect(() => {
    let cancelled = false;
    listNotes(ref, d.id).then((rows) => { if (!cancelled) setNotes(rows); }).catch(() => { if (!cancelled) setNotes((prev) => prev ?? []); });
    return () => { cancelled = true; };
  }, [ref, d.id, notesVersion, d.updated_at, sentTick]);

  useEffect(() => {
    let cancelled = false;
    if (d.kind !== 'joint') return;
    listDirectiveCoauthors(ref, d.id).then((ids) => { if (!cancelled) setCoIds(ids); }).catch(() => { if (!cancelled) setCoIds([]); });
    return () => { cancelled = true; };
  }, [ref, d.id, d.kind]);

  const KindIcon = KIND_ICON[d.kind];
  const isCab = isCabinetDirective(d);
  const accent = cabinet?.color ?? CK.red;
  const coChars = (d.kind === 'joint' ? coIds : []).map((id) => names.characters.get(id)).filter((c): c is NonNullable<typeof c> => !!c);
  const hasLegacy = !!(d.resources_used || d.goal || d.affects);
  const closeStyle = {
    height: 44, gap: 7, padding: '0 18px 0 13px', borderRadius: 22, border: 0, background: '#FFF4E6', color: CK.redDeep, flex: 'none', cursor: 'pointer',
    fontFamily: CK.font, fontSize: 15, fontWeight: 800, boxShadow: '0 3px 10px rgba(58,14,15,0.28)',
  } as const;

  return (
    <>
      {/* Top, fixed: the title, the character, then the facts and who is responsible */}
      <div style={{ flex: 'none', position: 'relative' }}>
        {isCab
          ? <CabinetCrest cabinet={cabinet} sealSize={SEAL} left={22} sealTop="var(--dp-seal-top)" stamp="pop" stampTop="calc(var(--dp-badge-top) + 9px)" />
          : <div style={{ position: 'absolute', zIndex: 3, top: 'calc(var(--dp-badge-top) - 1px)', left: 22 }}><CabinetBadge cabinet={cabinet} /></div>}
        <div style={{ background: CK.redGrad, color: '#FFF4E6', padding: isCab ? 'calc(var(--dp-pt) + var(--dp-crest-extra)) 18px 16px 22px' : `var(--dp-pt) 18px ${OVERHANG + 9}px 22px`, borderRadius: 'var(--dp-r) var(--dp-r) 0 0' }}>
          <div className="flex items-center justify-between" style={{ gap: 10 }}>
            <p className="inline-flex items-center flex-wrap" style={{ margin: 0, gap: '2px 12px', fontSize: 12.5, fontWeight: 700, color: 'rgba(255,232,214,0.88)' }}>
              <span className="inline-flex items-center" style={{ gap: 6 }}><KindIcon size={15} strokeWidth={1.5} aria-hidden />{KIND_LABEL[d.kind]}</span>
              {d.status === 'clarify' && <span className="inline-flex items-center" style={{ gap: 5 }}><Clock size={13} strokeWidth={1.6} aria-hidden />{d.kind === 'committee' ? 'Waiting for the cabinet' : 'Waiting for the delegate'}</span>}
            </p>
            <span className="inline-flex items-center" style={{ gap: 8 }}>
              {nav}
              {/* A big Close: a cream pill with the word, so it cannot be missed (HultMUN's director, 23 Nov 2026). */}
              <button type="button" onClick={onClose} aria-label="Close" className="inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-[0.97] transition-transform" style={closeStyle}>
                <X size={22} strokeWidth={2} aria-hidden />Close
              </button>
            </span>
          </div>
          <h2 style={{ margin: '4px 0 0', fontSize: 24, lineHeight: 1.18, fontWeight: 800, overflowWrap: 'anywhere' }}>{titleWithNo(d)}</h2>
        </div>
        {/* One white band: the character on the left, the facts and who is responsible in the space beside them */}
        <div className="flex flex-wrap" style={{ gap: isCab ? '10px 18px' : '8px 20px', alignItems: isCab ? 'center' : undefined, padding: isCab ? '12px 22px' : '0 22px 12px', background: isCab ? cabinetWash(accent) : CK.card, boxShadow: `0 1px 0 ${CK.hair}` }}>
          {isCab ? (
            <div className="flex items-center flex-wrap" style={{ gap: '4px 10px', minWidth: 0 }}>
              {/* A cabinet directive has no author's secret goals to show: the cabinet name opens the row. */}
              <b style={{ fontSize: 16, lineHeight: 1.25, color: accent, overflowWrap: 'break-word', wordBreak: 'normal' }}>{cabinet?.name ?? 'Cabinet'}</b>
            </div>
          ) : (
          <div className="flex" style={{ gap: 14, flex: '0 1 270px', minWidth: 0 }}>
            <span style={{ flex: 'none', marginTop: -OVERHANG, lineHeight: 0 }}>
              <CharacterLink id={character?.id} style={{ borderRadius: '50%', lineHeight: 0 }}>
                <Avatar name={who} src={character?.picture_url} size={PORTRAIT} color={accent} style={{ boxShadow: '0 4px 12px rgba(27,56,40,0.25)' }} />
              </CharacterLink>
            </span>
            <div className="flex flex-col" style={{ paddingTop: 8, minWidth: 0, flex: 1, gap: 4 }}>
              <span className="flex items-start flex-wrap" style={{ gap: '4px 10px' }}>
                <NameStack name={who} align="left" big={19} small={12.5} width={170} characterId={character?.id} />
                {goals && <SecretGoalsChip goals={goals} />}
              </span>
              {character?.title && <p style={{ margin: 0, fontSize: 13, fontWeight: 600, lineHeight: 1.3, color: CK.inkSoft, overflowWrap: 'anywhere' }}>{character.title}</p>}
              <p className="flex items-center" style={{ margin: 0, gap: 7 }}>
                <CabinetLogo cabinet={cabinet} size={24} />
                <span style={{ fontSize: 13.5, fontWeight: 800, color: accent, overflowWrap: 'anywhere', minWidth: 0 }}>{cabinet?.name ?? 'No cabinet'}</span>
              </p>
            </div>
          </div>
          )}
          <DirectiveFacts d={d} names={names} editing={reply.editing} onChanged={onChanged} compact={isCab} />
        </div>
      </div>

      {/* Middle, scrolls: the directive itself (the focus, 15px), then the conversation */}
      <div className="flex flex-col dp-scroll" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '12px 22px 16px', gap: 10 }}>
        <article aria-label="The directive" style={{ background: CK.card, borderRadius: 18, padding: '12px 18px 14px', boxShadow: `inset 5px 0 0 ${accent}, ${CK.shadowSm}` }}>
          <DirectiveBody body={d.body} style={{ margin: 0, fontSize: 15, lineHeight: 1.6, fontWeight: 500, color: CK.ink, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }} />
          {d.kind === 'joint' && coChars.length > 0 && (
            <div className="flex items-center flex-wrap" style={{ gap: '6px 12px', marginTop: 14 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: CK.inkSoft }}>With</span>
              {coChars.map((c) => {
                const cc = c.cabinet_id ? names.cabinets.get(c.cabinet_id) : undefined;
                return (
                  <span key={c.id} className="inline-flex items-center" style={{ gap: 6, fontSize: 12.5, fontWeight: 700, color: CK.ink }}>
                    <CharacterLink id={c.id} style={{ borderRadius: '50%', lineHeight: 0 }}><Avatar name={c.name} src={c.picture_url} size={28} color={cc?.color ?? CK.red} /></CharacterLink>
                    <span style={{ overflowWrap: 'break-word' }}><CharacterName id={c.id}>{c.name}</CharacterName></span>
                  </span>
                );
              })}
            </div>
          )}
          {hasLegacy && (
            <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', marginTop: 14 }}>
              {d.resources_used && <Tile icon={<Package size={16} strokeWidth={1.5} />} label="Resources used" value={d.resources_used} />}
              {d.affects && <Tile icon={<Zap size={16} strokeWidth={1.5} />} label="Affects" value={d.affects} />}
              {d.goal && <Tile icon={<Target size={16} strokeWidth={1.5} />} label="Goal" value={d.goal} />}
            </div>
          )}
        </article>

        {/* The conversation (notes, clarifications, the answer) */}
        <DirectiveThread d={d} notes={notes} names={names} who={who} character={character} accent={accent} skipDirective />
      </div>

      {/* Bottom, fixed: the composer */}
      <DirectiveComposer d={d} reply={reply} who={d.kind === 'committee' && cabinet ? (cabinet.short_name || cabinet.name) : who} effectsButton={effectsButton} onNoteAdded={() => setSentTick((v) => v + 1)} />
    </>
  );
}

/** The button that opens the side panel on a narrow screen. */
export function EffectsStepButton({ count, onClick, label }: { count: number; onClick: () => void; label?: string }) {
  return (
    <Btn tone="ghost" icon={<SlidersHorizontal size={15} strokeWidth={1.5} />} onClick={onClick}>
      {label ?? (count > 0 ? `Changes (${count})` : 'Changes')}
    </Btn>
  );
}
