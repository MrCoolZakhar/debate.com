'use client';
// Gavelling Crisis: the backroomer's dashboard, their home (owner, 3 Dec 2026). Crisis Command's pieces, in TWO columns:
// left, Waiting for a Reply with only what is assigned to this backroomer (their directives, meeting requests and dead characters); right, the Map with Cabinet Resources under it. No news
// approval, no front rooms, no Needs Attention. The status strip is read only. The full inbox stays at /directives.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Map as MapIcon } from 'lucide-react';
import { notifyErr } from '@/lib/appNotify';
import { crisisError, listDirectives, loadResources } from '@/lib/crisis/api';
import { useCrisisLive } from '@/lib/crisis/live';
import type { Directive, Resource, ResourceType } from '@/lib/crisis/types';
import { serverNow } from '@/lib/serverClock';
import { Card, CK, Skeleton } from '../../crisisKit';
import { crisisBase, useCrisis, usePresencePoll } from '../../[conference]/[crisis]/CrisisContext';
import { loadLastChanges } from './commandData';
import { CommandHeader, LinkBtn } from './commandParts';
import { ResourcesStrip } from './commandResources';
import { DirectiveDrawer, WaitingCard } from './commandQueue';
import { useInboxMeetings } from '../directives/inboxItems';

const WarMap = dynamic(() => import('../map/WarMap'), {
  ssr: false,
  loading: () => <Skeleton h={300} r={16} />,
});

// One screen from 1100px (the same height maths as Crisis Command); below it the two columns stack and the page scrolls.
const GRID_CSS = `
.cmd-page { display: flex; flex-direction: column; padding-top: 8px; }
.brh-grid { display: grid; gap: 12px; grid-template-columns: minmax(0, 1fr); }
.cmd-col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.cmd-mapcard { display: flex; flex-direction: column; padding: 7px 12px 12px; height: clamp(380px, 56vh, 560px); }
.cmd-mapbox { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; }
.cmd-mapbox .wm-root { flex: 1 1 0; height: auto; min-height: 0; }
.cmd-mapbox .wm-body { min-height: 0; }
.cmd-mapbox .wm-see > span:first-child { display: none; }
.cmd-mapbox .wm-see button, .cmd-mapbox .wm-see [role="tab"], .cmd-mapbox .wm-see [role="radio"] { white-space: nowrap; }
.cmd-mapbox .wm-root[data-compact] .wm-top { margin-top: -2px; margin-bottom: 5px; }
.brh-grid .cmd-wait .cmd-scroll { gap: 8px !important; }
@media (min-width: 1100px) {
  .cmd-page { height: calc(100dvh - 80px); min-height: 560px; }
  .brh-grid { flex: 1 1 0; min-height: 0; grid-template-columns: minmax(340px, 34%) minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); }
  .cmd-col { min-height: 0; }
  .cmd-wait { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; overflow: hidden !important; }
  .cmd-scroll { flex: 1 1 0; min-height: 0; overflow-y: auto; padding: 14px 3px 4px; margin: -8px -3px 0; }
  .cmd-mapcard { flex: 1 1 0; min-height: 0; height: auto; overflow: hidden; }
  .cmd-col > .cmd-res { flex: 0 1 auto; max-height: 44%; }
}
`;

export default function BackroomHome() {
  const v = useCrisis();
  const { ref, core, reloadCore, memberId } = v;
  const { meetings, reload: reloadMeetings } = useInboxMeetings(ref, true);
  const base = crisisBase(ref);
  usePresencePoll();

  const [directives, setDirectives] = useState<Directive[] | null>(null);
  const [res, setRes] = useState<{ types: ResourceType[]; resources: Resource[] } | null>(null);
  const [changes, setChanges] = useState<Map<string, number>>(new Map());
  const [open, setOpen] = useState<string | null>(null);
  const [now, setNow] = useState(() => serverNow());
  const seq = useRef({ d: 0, r: 0 });
  const failedOnce = useRef({ d: false, r: false });

  useEffect(() => { const t = window.setInterval(() => setNow(serverNow()), 30_000); return () => window.clearInterval(t); }, []);

  const failed = useCallback((part: 'd' | 'r', e: unknown) => {
    if (failedOnce.current[part]) return;
    failedOnce.current[part] = true;
    notifyErr(crisisError(e, 'Could not refresh this page.'), 'crisis-backroom-refresh');
  }, []);

  const readDirectives = useCallback(async () => {
    const mine = ++seq.current.d;
    try { const d = await listDirectives(ref); if (mine === seq.current.d) { setDirectives(d); failedOnce.current.d = false; } }
    catch (e) { if (mine === seq.current.d) failed('d', e); }
  }, [ref, failed]);
  const readResources = useCallback(async () => {
    const mine = ++seq.current.r;
    try {
      const [r, c] = await Promise.all([loadResources(ref), loadLastChanges(ref)]);
      if (mine === seq.current.r) { setRes(r); setChanges(c); failedOnce.current.r = false; }
    } catch (e) { if (mine === seq.current.r) failed('r', e); }
  }, [ref, failed]);

  useEffect(() => {
    const t = window.setTimeout(() => { void readDirectives(); void readResources(); }, 0);
    return () => window.clearTimeout(t);
  }, [readDirectives, readResources]);

  useCrisisLive(ref.id, ['crisis_directives', 'crisis_resources', 'crisis_members'], (changed) => {
    if (changed === null || changed.has('crisis_directives')) void readDirectives();
    if (changed === null || changed.has('crisis_resources')) void readResources();
    if (changed === null || changed.has('crisis_members')) void reloadCore();
  });

  const openDirective = useMemo(() => (open ? directives?.find((d) => d.id === open) ?? null : null), [open, directives]);
  const closeDrawer = useCallback(() => setOpen(null), []);

  return (
    <div className="cmd-page">
      <style>{GRID_CSS}</style>
      <CommandHeader
        backroom
        crisis={core.crisis}
        cref={ref}
        acronym={v.conference.acronym}
        logoUrl={v.conference.logo_url}
        members={core.members}
        cabinets={core.cabinets}
        now={now}
        onChanged={() => { void reloadCore(); }}
      />

      <div className="brh-grid">
        <section className="cmd-col">
          <WaitingCard big mine={memberId ?? '__none__'} meetings={meetings} directives={directives} base={base} now={now} onOpen={(d) => setOpen(d.id)} onChanged={() => { void readDirectives(); void reloadMeetings(); void reloadCore(); }} />
        </section>

        <section className="cmd-col">
          <Card className="cmd-mapcard">
            <div className="cmd-mapbox">
              <WarMap
                compact
                title={<span className="inline-flex items-center" style={{ gap: 7 }}><MapIcon size={17} strokeWidth={1.5} style={{ color: CK.red }} aria-hidden />Map</span>}
                actions={<LinkBtn href={`${base}/map`}>Open the full map</LinkBtn>}
              />
            </div>
          </Card>
          <ResourcesStrip cabinets={core.cabinets} types={res?.types ?? []} resources={res?.resources ?? []} changes={changes} loaded={res !== null} />
        </section>
      </div>

      {openDirective && <DirectiveDrawer directive={openDirective} directives={directives} onSelect={setOpen} onClose={closeDrawer} />}
    </div>
  );
}
