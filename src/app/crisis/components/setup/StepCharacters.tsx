'use client';
// Gavelling Crisis, set-up step 3: the characters. The roles already added as committee roles are brought in on the first
// visit (crisis_sync_roster, only when a committee has a role not brought in yet). Each character is a card that opens the
// existing character pop-up (picture, title, bio, powers, secret goals, staff notes); "Add a character" is the existing dialog.
// The cabinets shown are exactly the crisis's cabinets, each one a committee of the conference (crisis_cabinets.conference_committee_id);
// a crisis has one cabinet or several. "Add a committee" makes a new crisis committee as a cabinet, or adds one the conference already
// has (AddCommitteeDialog). Every edit saves in those pop-ups, so nothing here needs saving.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, Plus, UserRoundPlus } from 'lucide-react';
import { notifyErr } from '@/lib/appNotify';
import { crisisError, loadSecrets, syncRoster } from '@/lib/crisis/api';
import { getCrisisClient } from '@/lib/crisis/client';
import type { CharacterSecret } from '@/lib/crisis/types';
import { Avatar, Btn, CK, Skeleton } from '../../crisisKit';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import CharacterModal from '../character/CharacterModal';
import NewCharacterDialog from '../character/NewCharacterDialog';
import { isGoneStatus } from '../character/SpareOffer';
import AddCommitteeDialog, { loadFreeCrisisCommittees, type ConferenceCrisisCommittee } from './AddCommitteeDialog';
import { FactLine, NudgeChip, StepHeading } from './setupFlowKit';

const KEY = 'crisis-setup';

type Open = { kind: 'char'; id: string } | { kind: 'new'; cabinetId: string } | { kind: 'committee' } | null;

export default function StepCharacters() {
  const { ref, core, conference, reloadCore } = useCrisis();
  const [syncing, setSyncing] = useState(true);
  const [secrets, setSecrets] = useState<Map<string, CharacterSecret> | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const ran = useRef(false);
  const [free, setFree] = useState<ConferenceCrisisCommittee[] | null>(null);

  // The conference's crisis committees that are not in this crisis yet (re-read whenever the cabinets change).
  const cabinetKey = core.cabinets.map((c) => c.conference_committee_id ?? '').join(',');
  useEffect(() => {
    let cancelled = false;
    const taken = new Set(cabinetKey.split(',').filter(Boolean));
    loadFreeCrisisCommittees(ref.conf, ref.crisis, conference.id, taken)
      .then((rows) => { if (!cancelled) setFree(rows); })
      .catch(() => { if (!cancelled) setFree([]); });
    return () => { cancelled = true; };
  }, [ref.conf, ref.crisis, conference.id, cabinetKey]);

  // First visit: bring in the committee roles that are not characters yet. Idempotent in the database.
  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    (async () => {
      await Promise.resolve();
      try {
        const ids = core.cabinets.map((c) => c.conference_committee_id).filter((x): x is string => !!x);
        if (ids.length) {
          const client = await getCrisisClient(ref.conf, ref.crisis);
          const r = await client.from('committee_country_slots').select('id').in('conference_committee_id', ids);
          const have = new Set(core.characters.map((c) => c.slot_id).filter((x): x is string => !!x));
          const missing = !r.error && ((r.data ?? []) as Array<{ id: string }>).some((s) => !have.has(s.id));
          if (missing) { await syncRoster(ref); await reloadCore(); }
        }
      } catch (e) {
        notifyErr(crisisError(e, 'Could not bring in the roles from your committees.'), KEY);
      } finally { setSyncing(false); }
    })();
    // Runs once, on the first visit to this step.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const readSecrets = useCallback(() => {
    loadSecrets(ref)
      .then((rows) => setSecrets(new Map(rows.map((s) => [s.character_id, s]))))
      .catch(() => { /* the "Add secrets" nudge simply stays hidden */ });
  }, [ref]);
  useEffect(() => { readSecrets(); }, [readSecrets]);

  const shown = useMemo(() => core.characters.filter((c) => c.status !== 'spare'), [core.characters]);
  const noBio = shown.filter((c) => !c.bio?.trim()).length;
  const closeModal = () => { setOpen(null); readSecrets(); };

  return (
    <div>
      <StepHeading
        title="Characters"
        line="These are the people your delegates will play. Open a card to add a picture, a bio and secrets."
        right={<Btn tone="ghost" icon={<Plus size={15} strokeWidth={1.5} aria-hidden />} onClick={() => setOpen({ kind: 'committee' })}>Add a committee</Btn>}
      />

      {syncing && (
        <div className="grid" style={{ gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))' }} aria-busy="true">
          <Skeleton h={96} r={20} /><Skeleton h={96} r={20} /><Skeleton h={96} r={20} />
        </div>
      )}

      {!syncing && (
        <>
          <div style={{ margin: '0 0 14px' }}>
            <FactLine>
              {shown.length} {shown.length === 1 ? 'character' : 'characters'}
              {shown.length > 0 && noBio > 0 ? `, ${noBio} without a bio` : ''}
            </FactLine>
            {free && free.length > 0 && (
              <p style={{ margin: '4px 0 0', fontSize: 13, fontWeight: 600, color: CK.red }}>
                {free.length === 1 ? '1 crisis committee of your conference is' : `${free.length} crisis committees of your conference are`} not in this crisis yet.
              </p>
            )}
          </div>

          {core.cabinets.map((cab) => {
            const list = shown.filter((c) => c.cabinet_id === cab.id);
            return (
              <section key={cab.id} style={{ marginBottom: 22 }}>
                <div className="flex items-center justify-between flex-wrap" style={{ gap: 8, marginBottom: 10 }}>
                  <h2 className="flex items-center" style={{ gap: 9, margin: 0, fontSize: 17, fontWeight: 800, color: CK.ink, overflowWrap: 'anywhere' }}>
                    <Avatar name={cab.short_name || cab.name} src={cab.logo_url} size={30} color={cab.color} />
                    {cab.name}
                    <span style={{ fontSize: 13, fontWeight: 600, color: CK.inkSoft }}>{list.length}</span>
                  </h2>
                  <Btn size="sm" tone="ghost" icon={<UserRoundPlus size={14} strokeWidth={1.5} aria-hidden />} onClick={() => setOpen({ kind: 'new', cabinetId: cab.id })}>Add a character</Btn>
                </div>
                {list.length === 0 ? (
                  <div style={{ border: `1.5px dashed ${CK.hair}`, borderRadius: 20, padding: '18px 18px', color: CK.inkSoft, fontSize: 14 }}>
                    No characters in {cab.name} yet. Add a role in{' '}
                    <Link href={`/manage/${conference.slug}/committees`} style={{ fontWeight: 700, color: CK.forest, textDecoration: 'underline' }}>Manage, Committees</Link>
                    {' '}or add one here.
                  </div>
                ) : (
                  <div className="grid" style={{ gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
                    {list.map((c) => {
                      const goals = secrets?.get(c.id)?.goals?.trim();
                      const nudges: string[] = [];
                      if (!c.picture_url) nudges.push('Add a picture');
                      if (!c.bio?.trim()) nudges.push('Add a bio');
                      if (secrets && !goals) nudges.push('Add secrets');
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setOpen({ kind: 'char', id: c.id })}
                          className="cm-lift focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] text-left"
                          style={{ display: 'flex', gap: 12, alignItems: 'flex-start', border: 0, cursor: 'pointer', background: CK.card, borderRadius: 20, padding: 12, boxShadow: CK.shadow, fontFamily: CK.font, color: CK.ink, minWidth: 0 }}
                        >
                          <Avatar name={c.name} src={c.picture_url} size={56} color={cab.color} style={{ filter: isGoneStatus(c.status) ? 'grayscale(1)' : undefined }} />
                          <span style={{ minWidth: 0, flex: 1 }}>
                            <b style={{ display: 'block', fontSize: 15, fontWeight: 800, lineHeight: 1.25, overflowWrap: 'anywhere' }}>{c.name}</b>
                            {c.title && <span style={{ display: 'block', fontSize: 12.5, color: CK.inkSoft, overflowWrap: 'anywhere' }}>{c.title}</span>}
                            <span className="flex flex-wrap" style={{ gap: 5, marginTop: 7 }}>
                              {nudges.length === 0
                                ? <span className="inline-flex items-center" style={{ gap: 4, fontSize: 12, fontWeight: 700, color: CK.ok }}><Check size={13} strokeWidth={2} aria-hidden />Ready</span>
                                : nudges.map((n) => <NudgeChip key={n}>{n}</NudgeChip>)}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </>
      )}

      {open?.kind === 'char' && <CharacterModal characterId={open.id} onClose={closeModal} />}
      {open?.kind === 'new' && <NewCharacterDialog cabinetId={open.cabinetId} onClose={closeModal} />}
      {open?.kind === 'committee' && <AddCommitteeDialog free={free} onClose={closeModal} />}
    </div>
  );
}
