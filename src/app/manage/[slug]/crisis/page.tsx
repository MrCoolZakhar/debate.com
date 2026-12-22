'use client';

// Manage, Crisis (14 Dec 2026): one card per crisis of the conference, listing its committees (a joint crisis has several), and one
// card per crisis committee with no crisis yet. That one offers "Set up the crisis" (crisis_enable on the button press only, never
// on load, always the full package), then goes to the step-by-step flow. A crisis shows how far its set-up is (the same five steps
// the flow uses, src/app/crisis/components/setup/setupSteps.ts) with "Continue setting up" and "Open Crisis Command". Crises are
// read by conference, so one whose committee was deleted still shows. Two crises can be joined into one (crisis_merge).

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, ShieldAlert } from 'lucide-react';
import { GoldWord } from '@/components/BrandHeading';
import { NEU, NeuCard, OUTFIT } from '@/components/neu';
import GSelect from '@/components/GSelect';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { crisisPriceLines, useCrisisPrice } from '@/lib/crisis/price';
import PriceNote from '@/app/crisis/components/PriceNote';
import { crisisCanCreate, crisisError, enableCrisis, mergeCrises, setCrisisArchived, type MergeCrisesResult } from '@/lib/crisis/api';
import { getCrisisClient } from '@/lib/crisis/client';
import { SETUP_STEPS, computeSetup, setupHref, type SetupProgress } from '@/app/crisis/components/setup/setupSteps';
import { useManage } from '../layout';

interface Committee { id: string; name: string; roles: number }

interface CrisisInfo { id: string; slug: string; name: string; archived: boolean; progress: SetupProgress | null }

interface Card {
  key: string;
  committees: Committee[];
  crisis: CrisisInfo | null;
  /** With no committee left: true when a cabinet remains (its committee was deleted), false when the crisis is empty. */
  hasCabinet: boolean;
}

interface CrisisRow { id: string; slug: string; name: string; scenario_at: string | null; settings: Record<string, unknown>; archived_at: string | null }

const JOIN_REFUSED: Record<Extract<MergeCrisesResult, { ok: false }>['reason'], string> = {
  same: 'Pick a different crisis to join.',
  other_conference: 'Only crises of the same conference can be joined.',
  archived: 'One of these crises is archived. Restore it first.',
  draft: 'One of these crises has unsent map changes. Send or undo them first.',
  demo: 'The shared demo keeps its people, characters and committees. You can change them in your own crisis.',
};

const rolesText = (n: number) => (n === 0 ? 'No roles yet' : `${n} ${n === 1 ? 'role' : 'roles'}`);
/** One committee: its name, as in Committees. Several or none: the crisis's own name. */
const cardTitle = (c: Card) => (c.committees.length === 1 || !c.crisis ? c.committees[0]?.name ?? '' : c.crisis.name);
const noCommitteeText = (c: Card) => (c.hasCabinet ? 'Its committee was deleted' : 'Empty, with no cabinet');

const FOREST = '#1B3828';
const CSS = `
.gv-crisis-grid { display: grid; gap: 18px; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); margin-top: 22px; }
.gv-crisis-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 40px; padding: 0 18px; border-radius: 12px; border: 0; font-family: ${OUTFIT}; font-size: 14px; font-weight: 800; cursor: pointer; text-decoration: none; white-space: nowrap; }
.gv-crisis-btn:focus { outline: none; }
.gv-crisis-btn:focus-visible { box-shadow: 0 0 0 3px rgba(27,56,40,0.35); }
.gv-crisis-btn[disabled] { opacity: 0.55; cursor: default; }
.gv-crisis-primary { background: linear-gradient(180deg, #2C5440, ${FOREST}); color: #FFFFFF; }
.gv-crisis-outline { background: transparent; color: ${FOREST}; box-shadow: inset 0 0 0 1.5px rgba(27,56,40,0.35); }
.gv-crisis-link { background: none; border: 0; padding: 0; cursor: pointer; font-family: ${OUTFIT}; font-size: 14px; font-weight: 700; color: ${FOREST}; text-decoration: underline; }
.gv-crisis-link:focus { outline: none; }
.gv-crisis-link:focus-visible { outline: 2px solid ${FOREST}; outline-offset: 2px; }
`;

export default function ManageCrisisPage() {
  const { conference } = useManage();
  const router = useRouter();
  const conferenceId = conference?.id;
  const [cards, setCards] = useState<Card[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [canCreate, setCanCreate] = useState<boolean | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  // Archive and Join are asked in place on the card (never a modal): which card's question is open.
  const [ask, setAsk] = useState<{ key: string; kind: 'archive' | 'join' } | null>(null);
  const [joinFrom, setJoinFrom] = useState('');

  const load = useCallback(async () => {
    if (!conferenceId) return;
    try {
      const client = await getCrisisClient('', '');
      const [cc, cr] = await Promise.all([
        client.from('conference_committees').select('id, name, committee_type').eq('conference_id', conferenceId).order('name'),
        client.from('crises').select('id, slug, name, scenario_at, settings, archived_at').eq('conference_id', conferenceId),
      ]);
      if (cc.error) throw cc.error;
      if (cr.error) throw cr.error;
      const committees = (cc.data ?? []) as Array<{ id: string; name: string; committee_type: string | null }>;
      const crises = (cr.data ?? []) as unknown as CrisisRow[];
      const crisisIds = crises.map((c) => c.id);
      const cabs = crisisIds.length
        ? await client.from('crisis_cabinets').select('crisis_id, conference_committee_id').in('crisis_id', crisisIds)
        : null;
      if (cabs?.error) throw cabs.error;
      const cabinets = (cabs?.data ?? []) as Array<{ crisis_id: string; conference_committee_id: string | null }>;
      const linked = new Set(cabinets.map((c) => c.conference_committee_id).filter(Boolean));
      const shown = committees.filter((c) => c.committee_type === 'crisis' || linked.has(c.id));
      const roleCount = new Map<string, number>();
      if (shown.length) {
        const slots = await client.from('committee_country_slots').select('conference_committee_id').in('conference_committee_id', shown.map((c) => c.id));
        for (const s of (slots.data ?? []) as Array<{ conference_committee_id: string }>) roleCount.set(s.conference_committee_id, (roleCount.get(s.conference_committee_id) ?? 0) + 1);
      }
      const [chars, types, dirs] = crisisIds.length
        ? await Promise.all([
          client.from('crisis_characters').select('crisis_id, status').in('crisis_id', crisisIds),
          client.from('crisis_resource_types').select('crisis_id').in('crisis_id', crisisIds),
          client.from('crisis_members').select('crisis_id, role').in('crisis_id', crisisIds).eq('role', 'director'),
        ])
        : [null, null, null];
      const readOk = !!chars && !chars.error && !!types && !types.error && !!dirs && !dirs.error;
      const toCommittee = (c: { id: string; name: string }): Committee => ({ id: c.id, name: c.name, roles: roleCount.get(c.id) ?? 0 });
      const out: Card[] = crises.map((crisis) => {
        const own = cabinets.filter((x) => x.crisis_id === crisis.id);
        const ownIds = new Set(own.map((x) => x.conference_committee_id));
        const progress = readOk
          ? computeSetup({
            crisis: { name: crisis.name, scenario_at: crisis.scenario_at, settings: crisis.settings },
            characters: ((chars?.data ?? []) as Array<{ crisis_id: string; status: string }>).filter((x) => x.crisis_id === crisis.id) as Array<{ status: 'active' }>,
            resourceTypes: ((types?.data ?? []) as Array<{ crisis_id: string }>).filter((x) => x.crisis_id === crisis.id).length,
            members: ((dirs?.data ?? []) as Array<{ crisis_id: string; role: string }>).filter((x) => x.crisis_id === crisis.id) as Array<{ role: 'director' }>,
          })
          : null;
        return {
          key: crisis.id,
          committees: shown.filter((c) => ownIds.has(c.id)).map(toCommittee),
          crisis: { id: crisis.id, slug: crisis.slug, name: crisis.name, archived: !!crisis.archived_at, progress },
          hasCabinet: own.length > 0,
        };
      });
      for (const c of shown) {
        if (!linked.has(c.id)) out.push({ key: c.id, committees: [toCommittee(c)], crisis: null, hasCabinet: false });
      }
      out.sort((a, b) => cardTitle(a).localeCompare(cardTitle(b)));
      setCards(out);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [conferenceId]);

  useEffect(() => {
    const t = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(t);
  }, [load]);
  useEffect(() => {
    let cancelled = false;
    crisisCanCreate().then((ok) => { if (!cancelled) setCanCreate(ok); });
    return () => { cancelled = true; };
  }, []);

  // Pressed, never automatic: switches the crisis on (always the full package), then opens the flow.
  const setUp = async (committee: Committee) => {
    if (busyId || !conference) return;
    setBusyId(committee.id);
    try {
      const r = await enableCrisis(committee.id, 'full', committee.name);
      router.push(setupHref(conference.slug, r.slug));
    } catch (e) {
      notifyErr(crisisError(e, 'Could not set up the crisis.'), 'crisis-enable');
      setBusyId(null);
    }
  };

  // Archive or restore: a crisis is only put away, never deleted (docs/crisis/sql/061).
  const archive = async (crisisId: string, archived: boolean) => {
    if (busyId) return;
    setBusyId(crisisId);
    try {
      await setCrisisArchived(crisisId, archived);
      setAsk(null);
      await load();
    } catch (e) {
      notifyErr(crisisError(e, archived ? 'Could not archive the crisis.' : 'Could not restore the crisis.'), 'crisis-archive');
    } finally {
      setBusyId(null);
    }
  };

  // Everything of `fromId` moves into `intoId`; the emptied crisis is archived. Cannot be undone, so it is asked first.
  const join = async (intoId: string, fromId: string) => {
    if (busyId) return;
    setBusyId(intoId);
    try {
      const r = await mergeCrises(intoId, fromId);
      if (r.ok) {
        notifyOk('Crises joined', 'crisis-join');
        setAsk(null);
      } else {
        notifyErr(JOIN_REFUSED[r.reason], 'crisis-join');
      }
      await load();
    } catch (e) {
      notifyErr(crisisError(e, 'Could not join the crises.'), 'crisis-join');
    } finally {
      setBusyId(null);
    }
  };

  const price = useCrisisPrice();
  const priceLines = price ? crisisPriceLines(price) : null;
  if (!conference) return null;
  const slug = conference.slug;
  const active = (cards ?? []).filter((c) => !c.crisis?.archived);
  const archived = (cards ?? []).filter((c) => c.crisis?.archived);
  const joinable = active.flatMap((c) => (c.crisis ? [{ id: c.crisis.id, name: c.crisis.name, committees: c.committees.map((x) => x.name).join(', ') }] : []));

  return (
    <div className="px-6 md:px-10 py-8">
      <style>{CSS}</style>
      <header>
        <h1 style={{ fontFamily: OUTFIT, fontWeight: 900, fontSize: 'clamp(32px, 3.4vw, 42px)', letterSpacing: '-0.025em', lineHeight: 1.05, color: '#1C1410', margin: 0 }}>
          Crisis <GoldWord>Set-Up</GoldWord>
        </h1>
        <p style={{ fontFamily: OUTFIT, fontSize: 15, color: NEU.inkSoft, margin: '8px 0 0' }}>Get each crisis committee ready, one step at a time.</p>
      </header>

      {cards === null && !failed && (
        <div className="flex justify-center py-16"><div className="w-6 h-6 rounded-full border-2 animate-spin" style={{ borderColor: FOREST, borderTopColor: 'transparent' }} /></div>
      )}
      {failed && <p role="alert" style={{ fontFamily: OUTFIT, fontSize: 14.5, fontWeight: 700, color: '#A3412F', marginTop: 22 }}>Could not load your crisis committees. Refresh the page to try again.</p>}
      {cards !== null && cards.length === 0 && (
        <p style={{ fontFamily: OUTFIT, fontSize: 15, color: NEU.ink, marginTop: 22 }}>
          You have no crisis committee yet. Add one in{' '}
          <Link href={`/manage/${slug}/committees`} style={{ fontWeight: 700, color: FOREST, textDecoration: 'underline' }}>Committees</Link>.
        </p>
      )}

      {active.length > 0 && (
        <div className="gv-crisis-grid">
          {active.map((card) => {
            const crisis = card.crisis;
            const linked = card.committees.length > 0;
            const p = linked ? crisis?.progress ?? null : null;
            const total = card.committees.reduce((n, c) => n + c.roles, 0);
            const others = crisis ? joinable.filter((o) => o.id !== crisis.id) : [];
            const from = others.find((o) => o.id === joinFrom) ?? null;
            const asking = ask?.key === card.key ? ask.kind : null;
            return (
              <NeuCard key={card.key} style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14, fontFamily: OUTFIT }}>
                <div className="flex items-start" style={{ gap: 12 }}>
                  <ShieldAlert size={24} strokeWidth={1.5} aria-hidden style={{ color: FOREST, flex: 'none', marginTop: 2 }} />
                  <div style={{ minWidth: 0 }}>
                    <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: '#1C1410', overflowWrap: 'anywhere' }}>{cardTitle(card)}</h2>
                    <p style={{ margin: '3px 0 0', fontSize: 14, color: NEU.inkSoft }}>
                      {!linked ? noCommitteeText(card) : card.committees.length === 1 ? rolesText(total) : `${rolesText(total)} in ${card.committees.length} committees`}
                    </p>
                  </div>
                </div>

                {card.committees.length > 1 && (
                  <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 4 }}>
                    {card.committees.map((c) => (
                      <li key={c.id} className="flex items-baseline justify-between" style={{ gap: 10, fontSize: 14 }}>
                        <span style={{ fontWeight: 700, color: '#1C1410', minWidth: 0, overflowWrap: 'anywhere' }}>{c.name}</span>
                        <span style={{ fontWeight: 600, color: NEU.inkSoft, flex: 'none' }}>{rolesText(c.roles)}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {crisis ? (
                  <>
                    {p && (
                      <div>
                        <div className="flex items-baseline" style={{ gap: 8 }}>
                          <b style={{ fontSize: 30, fontWeight: 800, lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: '#1C1410' }}>{p.doneCount}</b>
                          <span style={{ fontSize: 14, fontWeight: 600, color: NEU.inkSoft }}>of {p.total} steps done</span>
                        </div>
                        <div aria-hidden style={{ height: 8, borderRadius: 8, background: 'rgba(27,56,40,0.1)', margin: '10px 0 12px', overflow: 'hidden' }}>
                          <div style={{ width: `${(p.doneCount / p.total) * 100}%`, height: '100%', background: FOREST, borderRadius: 8 }} />
                        </div>
                        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 4 }}>
                          {SETUP_STEPS.map((s) => (
                            <li key={s.key} className="flex items-center" style={{ gap: 8, fontSize: 14, fontWeight: 600, color: p.done[s.key] ? NEU.ink : NEU.inkSoft }}>
                              <span aria-hidden style={{ lineHeight: 0, color: p.done[s.key] ? '#2F6644' : 'rgba(27,56,40,0.3)' }}>
                                {p.done[s.key] ? <Check size={16} strokeWidth={2} /> : <span style={{ display: 'inline-block', width: 16, height: 16, borderRadius: '50%', boxShadow: 'inset 0 0 0 1.5px rgba(27,56,40,0.3)' }} />}
                              </span>
                              {s.label}
                              <span className="sr-only">{p.done[s.key] ? ', done' : ', not done yet'}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <div className="flex flex-wrap" style={{ gap: 8, marginTop: 'auto' }}>
                      {linked && (
                        <Link href={setupHref(slug, crisis.slug, p ? p.next : undefined)} className="gv-crisis-btn gv-crisis-primary">
                          {p?.complete ? 'Review the set-up' : 'Continue setting up'}
                        </Link>
                      )}
                      <Link href={`/crisis/${slug}/${crisis.slug}`} className={`gv-crisis-btn ${linked ? 'gv-crisis-outline' : 'gv-crisis-primary'}`}>Open Crisis Command</Link>
                    </div>
                    {asking === 'archive' ? (
                      <div role="group" aria-label="Archive this crisis" style={{ borderTop: '1px solid rgba(27,56,40,0.12)', paddingTop: 12 }}>
                        <p style={{ margin: '0 0 10px', fontSize: 14, color: NEU.ink }}>Archive this crisis? It leaves every list and its delegates can no longer open it. Nothing is deleted and you can restore it.</p>
                        <div className="flex flex-wrap" style={{ gap: 8 }}>
                          <button type="button" className="gv-crisis-btn gv-crisis-primary" disabled={busyId !== null} onClick={() => { void archive(crisis.id, true); }}>{busyId === crisis.id ? 'Archiving' : 'Yes, archive it'}</button>
                          <button type="button" className="gv-crisis-btn gv-crisis-outline" disabled={busyId !== null} onClick={() => setAsk(null)}>Keep it</button>
                        </div>
                      </div>
                    ) : asking === 'join' ? (
                      <div role="group" aria-label="Join with another crisis" style={{ borderTop: '1px solid rgba(27,56,40,0.12)', paddingTop: 12 }}>
                        <GSelect
                          aria-label="Crisis to join with this one"
                          placeholder="Choose a crisis"
                          value={from ? from.id : ''}
                          onChange={setJoinFrom}
                          options={others.map((o) => ({ value: o.id, label: o.name, hint: o.committees || undefined }))}
                          disabled={busyId !== null}
                        />
                        {from && (
                          <p style={{ margin: '10px 0 0', fontSize: 14, color: NEU.ink, overflowWrap: 'anywhere' }}>
                            Everything in {from.name} moves into this crisis: cabinets, characters, people, directives, map, news and resources. Its directives are renumbered after the ones here, and {from.name} is archived empty. This cannot be undone.
                          </p>
                        )}
                        <div className="flex flex-wrap" style={{ gap: 8, marginTop: 10 }}>
                          <button type="button" className="gv-crisis-btn gv-crisis-primary" disabled={!from || busyId !== null} onClick={() => { if (from) void join(crisis.id, from.id); }}>{busyId === crisis.id ? 'Joining' : 'Yes, join them'}</button>
                          <button type="button" className="gv-crisis-btn gv-crisis-outline" disabled={busyId !== null} onClick={() => setAsk(null)}>Keep them apart</button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap" style={{ gap: '8px 18px' }}>
                        {others.length > 0 && (
                          <button type="button" onClick={() => { setJoinFrom(''); setAsk({ key: card.key, kind: 'join' }); }} className="gv-crisis-link">Join with another crisis</button>
                        )}
                        <button type="button" onClick={() => setAsk({ key: card.key, kind: 'archive' })} className="gv-crisis-link">Archive this crisis</button>
                      </div>
                    )}
                  </>
                ) : canCreate === false ? (
                  <p style={{ margin: 0, fontSize: 14.5, color: NEU.inkSoft }}>Gavelling Crisis is not open for new crises yet. We will let you know when it is.</p>
                ) : (
                  <div style={{ marginTop: 'auto' }}>
                    <p style={{ margin: '0 0 12px', fontSize: 14.5, color: NEU.inkSoft }}>Set up the characters, the map, the resources and your team in a few short steps.</p>
                    {priceLines && <div style={{ margin: '0 0 12px' }}><PriceNote was={priceLines.was} now={priceLines.now} /></div>}
                    <button type="button" className="gv-crisis-btn gv-crisis-primary" disabled={canCreate === null || busyId !== null} onClick={() => { void setUp(card.committees[0]); }}>
                      {busyId === card.key ? 'Getting ready' : 'Set up the crisis'}
                    </button>
                  </div>
                )}
              </NeuCard>
            );
          })}
        </div>
      )}

      {archived.length > 0 && (
        <section style={{ marginTop: 40 }}>
          <h2 style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 20, color: '#1C1410', margin: 0 }}>Archived</h2>
          <p style={{ fontFamily: OUTFIT, fontSize: 14.5, color: NEU.inkSoft, margin: '6px 0 0' }}>Put away crises. They are hidden from everyone but you.</p>
          <div className="gv-crisis-grid">
            {archived.map((card) => {
              const crisis = card.crisis;
              if (!crisis) return null;
              return (
                <NeuCard key={card.key} style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14, fontFamily: OUTFIT }}>
                  <div className="flex items-start" style={{ gap: 12 }}>
                    <ShieldAlert size={24} strokeWidth={1.5} aria-hidden style={{ color: NEU.inkSoft, flex: 'none', marginTop: 2 }} />
                    <div style={{ minWidth: 0 }}>
                      <h3 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: '#1C1410', overflowWrap: 'anywhere' }}>{crisis.name}</h3>
                      <p style={{ margin: '3px 0 0', fontSize: 14, color: NEU.inkSoft, overflowWrap: 'anywhere' }}>
                        {card.committees.length > 0 ? card.committees.map((c) => c.name).join(', ') : noCommitteeText(card)}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap" style={{ gap: 8, marginTop: 'auto' }}>
                    <button type="button" className="gv-crisis-btn gv-crisis-primary" disabled={busyId !== null} onClick={() => { void archive(crisis.id, false); }}>
                      {busyId === crisis.id ? 'Restoring' : 'Restore'}
                    </button>
                    <Link href={`/crisis/${slug}/${crisis.slug}`} className="gv-crisis-btn gv-crisis-outline">Open Crisis Command</Link>
                  </div>
                </NeuCard>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
