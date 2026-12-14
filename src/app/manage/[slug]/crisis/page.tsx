'use client';

// Manage, Crisis (14 Dec 2026): one card per crisis committee of the conference. A committee with no crisis yet offers
// "Set up the crisis" (crisis_enable on the button press only, never on load, always the full package), then goes to the
// step-by-step flow. A committee that has one shows how far its set-up is (the same five steps the flow uses,
// src/app/crisis/components/setup/setupSteps.ts) with "Continue setting up" and "Open Crisis Command".

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, ShieldAlert } from 'lucide-react';
import { GoldWord } from '@/components/BrandHeading';
import { NEU, NeuCard, OUTFIT } from '@/components/neu';
import { notifyErr } from '@/lib/appNotify';
import { crisisPriceLines, useCrisisPrice } from '@/lib/crisis/price';
import PriceNote from '@/app/crisis/components/PriceNote';
import { crisisCanCreate, crisisError, enableCrisis, setCrisisArchived } from '@/lib/crisis/api';
import { getCrisisClient } from '@/lib/crisis/client';
import { SETUP_STEPS, computeSetup, setupHref, type SetupProgress } from '@/app/crisis/components/setup/setupSteps';
import { useManage } from '../layout';

interface Row {
  id: string;
  name: string;
  roles: number;
  crisis: { id: string; slug: string; name: string; archived: boolean; progress: SetupProgress | null } | null;
}

interface CabinetJoin { conference_committee_id: string; crisis_id: string; crises: { id: string; slug: string; name: string; scenario_at: string | null; settings: Record<string, unknown>; archived_at: string | null } | null }

const FOREST = '#1B3828';
const CSS = `
.gv-crisis-grid { display: grid; gap: 18px; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); margin-top: 22px; }
.gv-crisis-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 40px; padding: 0 18px; border-radius: 12px; border: 0; font-family: ${OUTFIT}; font-size: 14px; font-weight: 800; cursor: pointer; text-decoration: none; white-space: nowrap; }
.gv-crisis-btn:focus { outline: none; }
.gv-crisis-btn:focus-visible { box-shadow: 0 0 0 3px rgba(27,56,40,0.35); }
.gv-crisis-btn[disabled] { opacity: 0.55; cursor: default; }
.gv-crisis-primary { background: linear-gradient(180deg, #2C5440, ${FOREST}); color: #FFFFFF; }
.gv-crisis-outline { background: transparent; color: ${FOREST}; box-shadow: inset 0 0 0 1.5px rgba(27,56,40,0.35); }
`;

export default function ManageCrisisPage() {
  const { conference } = useManage();
  const router = useRouter();
  const conferenceId = conference?.id;
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [canCreate, setCanCreate] = useState<boolean | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  // Archive is asked in place on the card (never a modal): the id of the card whose question is open.
  const [askArchiveId, setAskArchiveId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!conferenceId) return;
    try {
      const client = await getCrisisClient('', '');
      const cc = await client.from('conference_committees').select('id, name').eq('conference_id', conferenceId).eq('committee_type', 'crisis').order('name');
      if (cc.error) throw cc.error;
      const committees = (cc.data ?? []) as Array<{ id: string; name: string }>;
      const ids = committees.map((c) => c.id);
      if (ids.length === 0) { setRows([]); return; }
      const [slots, cabs] = await Promise.all([
        client.from('committee_country_slots').select('conference_committee_id').in('conference_committee_id', ids),
        client.from('crisis_cabinets').select('conference_committee_id, crisis_id, crises(id, slug, name, scenario_at, settings, archived_at)').in('conference_committee_id', ids),
      ]);
      const roleCount = new Map<string, number>();
      for (const s of (slots.data ?? []) as Array<{ conference_committee_id: string }>) roleCount.set(s.conference_committee_id, (roleCount.get(s.conference_committee_id) ?? 0) + 1);
      const joins = ((cabs.data ?? []) as unknown as CabinetJoin[]).filter((j) => j.crises);
      const crisisIds = joins.map((j) => j.crisis_id);
      const [chars, types, dirs] = crisisIds.length
        ? await Promise.all([
          client.from('crisis_characters').select('crisis_id, status').in('crisis_id', crisisIds),
          client.from('crisis_resource_types').select('crisis_id').in('crisis_id', crisisIds),
          client.from('crisis_members').select('crisis_id, role').in('crisis_id', crisisIds).eq('role', 'director'),
        ])
        : [null, null, null];
      const readOk = !!chars && !chars.error && !!types && !types.error && !!dirs && !dirs.error;
      const out: Row[] = committees.map((c) => {
        const j = joins.find((x) => x.conference_committee_id === c.id);
        let crisis: Row['crisis'] = null;
        if (j?.crises) {
          const cr = j.crises;
          const progress = readOk
            ? computeSetup({
              crisis: { name: cr.name, scenario_at: cr.scenario_at, settings: cr.settings },
              characters: ((chars?.data ?? []) as Array<{ crisis_id: string; status: string }>).filter((x) => x.crisis_id === cr.id) as Array<{ status: 'active' }>,
              resourceTypes: ((types?.data ?? []) as Array<{ crisis_id: string }>).filter((x) => x.crisis_id === cr.id).length,
              members: ((dirs?.data ?? []) as Array<{ crisis_id: string; role: string }>).filter((x) => x.crisis_id === cr.id) as Array<{ role: 'director' }>,
            })
            : null;
          crisis = { id: cr.id, slug: cr.slug, name: cr.name, archived: !!cr.archived_at, progress };
        }
        return { id: c.id, name: c.name, roles: roleCount.get(c.id) ?? 0, crisis };
      });
      setRows(out);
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
  const setUp = async (row: Row) => {
    if (busyId || !conference) return;
    setBusyId(row.id);
    try {
      const r = await enableCrisis(row.id, 'full', row.name);
      router.push(setupHref(conference.slug, r.slug));
    } catch (e) {
      notifyErr(crisisError(e, 'Could not set up the crisis.'), 'crisis-enable');
      setBusyId(null);
    }
  };

  // Archive or restore: a crisis is only put away, never deleted (docs/crisis/sql/061).
  const archive = async (row: Row, archived: boolean) => {
    if (busyId || !row.crisis) return;
    setBusyId(row.id);
    try {
      await setCrisisArchived(row.crisis.id, archived);
      setAskArchiveId(null);
      await load();
    } catch (e) {
      notifyErr(crisisError(e, archived ? 'Could not archive the crisis.' : 'Could not restore the crisis.'), 'crisis-archive');
    } finally {
      setBusyId(null);
    }
  };

  const price = useCrisisPrice();
  const priceLines = price ? crisisPriceLines(price) : null;
  if (!conference) return null;
  const slug = conference.slug;

  return (
    <div className="px-6 md:px-10 py-8">
      <style>{CSS}</style>
      <header>
        <h1 style={{ fontFamily: OUTFIT, fontWeight: 900, fontSize: 'clamp(32px, 3.4vw, 42px)', letterSpacing: '-0.025em', lineHeight: 1.05, color: '#1C1410', margin: 0 }}>
          Crisis <GoldWord>Set-Up</GoldWord>
        </h1>
        <p style={{ fontFamily: OUTFIT, fontSize: 15, color: NEU.inkSoft, margin: '8px 0 0' }}>Get each crisis committee ready, one step at a time.</p>
      </header>

      {rows === null && !failed && (
        <div className="flex justify-center py-16"><div className="w-6 h-6 rounded-full border-2 animate-spin" style={{ borderColor: FOREST, borderTopColor: 'transparent' }} /></div>
      )}
      {failed && <p role="alert" style={{ fontFamily: OUTFIT, fontSize: 14.5, fontWeight: 700, color: '#A3412F', marginTop: 22 }}>Could not load your crisis committees. Refresh the page to try again.</p>}
      {rows !== null && rows.length === 0 && (
        <p style={{ fontFamily: OUTFIT, fontSize: 15, color: NEU.ink, marginTop: 22 }}>
          You have no crisis committee yet. Add one in{' '}
          <Link href={`/manage/${slug}/committees`} style={{ fontWeight: 700, color: FOREST, textDecoration: 'underline' }}>Committees</Link>.
        </p>
      )}

      {rows !== null && rows.some((r) => !r.crisis?.archived) && (
        <div className="gv-crisis-grid">
          {rows.filter((r) => !r.crisis?.archived).map((row) => {
            const p = row.crisis?.progress ?? null;
            return (
              <NeuCard key={row.id} style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14, fontFamily: OUTFIT }}>
                <div className="flex items-start" style={{ gap: 12 }}>
                  <ShieldAlert size={24} strokeWidth={1.5} aria-hidden style={{ color: FOREST, flex: 'none', marginTop: 2 }} />
                  <div style={{ minWidth: 0 }}>
                    <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: '#1C1410', overflowWrap: 'anywhere' }}>{row.name}</h2>
                    <p style={{ margin: '3px 0 0', fontSize: 14, color: NEU.inkSoft }}>
                      {row.roles === 0 ? 'No roles yet' : `${row.roles} ${row.roles === 1 ? 'role' : 'roles'}`}
                    </p>
                  </div>
                </div>

                {row.crisis ? (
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
                      <Link href={setupHref(slug, row.crisis.slug, p ? p.next : undefined)} className="gv-crisis-btn gv-crisis-primary">
                        {p?.complete ? 'Review the set-up' : 'Continue setting up'}
                      </Link>
                      <Link href={`/crisis/${slug}/${row.crisis.slug}`} className="gv-crisis-btn gv-crisis-outline">Open Crisis Command</Link>
                    </div>
                    {askArchiveId === row.id ? (
                      <div role="group" aria-label="Archive this crisis" style={{ borderTop: '1px solid rgba(27,56,40,0.12)', paddingTop: 12 }}>
                        <p style={{ margin: '0 0 10px', fontSize: 14, color: NEU.ink }}>Archive this crisis? It leaves every list and its delegates can no longer open it. Nothing is deleted and you can restore it.</p>
                        <div className="flex flex-wrap" style={{ gap: 8 }}>
                          <button type="button" className="gv-crisis-btn gv-crisis-primary" disabled={busyId !== null} onClick={() => { void archive(row, true); }}>{busyId === row.id ? 'Archiving' : 'Yes, archive it'}</button>
                          <button type="button" className="gv-crisis-btn gv-crisis-outline" disabled={busyId !== null} onClick={() => setAskArchiveId(null)}>Keep it</button>
                        </div>
                      </div>
                    ) : (
                      <button type="button" onClick={() => setAskArchiveId(row.id)} style={{ alignSelf: 'flex-start', background: 'none', border: 0, padding: 0, cursor: 'pointer', fontFamily: OUTFIT, fontSize: 14, fontWeight: 700, color: FOREST, textDecoration: 'underline' }} className="focus:outline-none">
                        Archive this crisis
                      </button>
                    )}
                  </>
                ) : canCreate === false ? (
                  <p style={{ margin: 0, fontSize: 14.5, color: NEU.inkSoft }}>Gavelling Crisis is not open for new crises yet. We will let you know when it is.</p>
                ) : (
                  <div style={{ marginTop: 'auto' }}>
                    <p style={{ margin: '0 0 12px', fontSize: 14.5, color: NEU.inkSoft }}>Set up the characters, the map, the resources and your team in a few short steps.</p>
                    {priceLines && <div style={{ margin: '0 0 12px' }}><PriceNote was={priceLines.was} now={priceLines.now} /></div>}
                    <button type="button" className="gv-crisis-btn gv-crisis-primary" disabled={canCreate === null || busyId !== null} onClick={() => { void setUp(row); }}>
                      {busyId === row.id ? 'Getting ready' : 'Set up the crisis'}
                    </button>
                  </div>
                )}
              </NeuCard>
            );
          })}
        </div>
      )}

      {rows !== null && rows.some((r) => r.crisis?.archived) && (
        <section style={{ marginTop: 40 }}>
          <h2 style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 20, color: '#1C1410', margin: 0 }}>Archived</h2>
          <p style={{ fontFamily: OUTFIT, fontSize: 14.5, color: NEU.inkSoft, margin: '6px 0 0' }}>Put away crises. They are hidden from everyone but you.</p>
          <div className="gv-crisis-grid">
            {rows.filter((r) => r.crisis?.archived).map((row) => (
              <NeuCard key={row.id} style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14, fontFamily: OUTFIT }}>
                <div className="flex items-start" style={{ gap: 12 }}>
                  <ShieldAlert size={24} strokeWidth={1.5} aria-hidden style={{ color: NEU.inkSoft, flex: 'none', marginTop: 2 }} />
                  <div style={{ minWidth: 0 }}>
                    <h3 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: '#1C1410', overflowWrap: 'anywhere' }}>{row.crisis?.name ?? row.name}</h3>
                    <p style={{ margin: '3px 0 0', fontSize: 14, color: NEU.inkSoft }}>{row.name}</p>
                  </div>
                </div>
                <div className="flex flex-wrap" style={{ gap: 8, marginTop: 'auto' }}>
                  <button type="button" className="gv-crisis-btn gv-crisis-primary" disabled={busyId !== null} onClick={() => { void archive(row, false); }}>
                    {busyId === row.id ? 'Restoring' : 'Restore'}
                  </button>
                  {row.crisis && <Link href={`/crisis/${slug}/${row.crisis.slug}`} className="gv-crisis-btn gv-crisis-outline">Open it</Link>}
                </div>
              </NeuCard>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
