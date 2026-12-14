'use client';
// Gavelling Crisis: Settings (Crisis Director). Grouped switches and choices. Every change is one
// key-level patch (patchSettings) with a "Saved" pill; the name goes through patchCrisis.
// Settings that do not apply to this crisis (map powers on the Basic package, other cabinets in a
// single-cabinet crisis) are hidden.

import { useState } from 'react';
import { Download, Award, Hexagon, Map as MapIcon, Shield, Newspaper, Presentation, ScrollText, ShieldCheck, Siren, UsersRound } from 'lucide-react';
import GSelect from '@/components/GSelect';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { crisisError, patchCrisis, patchSettings } from '@/lib/crisis/api';
import { DEFAULT_POINTS, readPoints, type PointsConfig } from '@/lib/crisis/points';
import { readSettings, type CrisisSettings } from '@/lib/crisis/types';
import { Btn, Card, CardTitle, CK, fieldStyle, Segmented } from '../../crisisKit';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import { ChoiceRow, DirectorOnlyCard, Hint, PageHeading, ToggleRow } from './setupKit';
import ExportButtons from '../export/ExportButtons';
import ZoneTypesEditor from '../map/ZoneTypesEditor';
import CustomTroopsEditor from './CustomTroopsEditor';

const COOLDOWNS = [
  { value: '0', label: 'Off' }, { value: '60', label: '1 minute' }, { value: '120', label: '2 minutes' },
  { value: '180', label: '3 minutes' }, { value: '300', label: '5 minutes' }, { value: '600', label: '10 minutes' },
];
const WORD_LIMITS = [
  { value: '0', label: 'No limit' }, { value: '100', label: '100 words' }, { value: '200', label: '200 words' },
  { value: '300', label: '300 words' }, { value: '500', label: '500 words' },
];

type Powers = CrisisSettings['backroomPowers'] & { characters?: boolean };

export default function SettingsPage() {
  const v = useCrisis();
  if (!v.director) return <DirectorOnlyCard title="Settings" />;
  return <SettingsBody />;
}

function SettingsBody() {
  const { ref, core, reloadCore } = useCrisis();
  // What we just saved shows at once; the live read takes over as soon as it brings a newer copy.
  const [local, setLocal] = useState<{ base: unknown; blob: Record<string, unknown> } | null>(null);
  const raw = (local && local.base === core.crisis.settings ? local.blob : core.crisis.settings) as Record<string, unknown>;
  const s = readSettings(raw);
  const full = core.crisis.package === 'full';
  const joint = core.crisis.kind === 'joint';

  const save = async (key: string, value: unknown) => {
    const before = local;
    const next = { ...raw, [key]: value };
    setLocal({ base: core.crisis.settings, blob: next });
    try {
      const blob = await patchSettings(ref, { [key]: value });
      setLocal({ base: core.crisis.settings, blob });
      notifyOk('Saved', 'crisis-settings');
      void reloadCore();
    } catch (e) {
      setLocal(before);
      notifyErr(crisisError(e, 'Could not save that setting.'), 'crisis-settings');
    }
  };
  const saveMany = async (patch: Record<string, unknown>) => {
    const before = local;
    setLocal({ base: core.crisis.settings, blob: { ...raw, ...patch } });
    try {
      const blob = await patchSettings(ref, patch);
      setLocal({ base: core.crisis.settings, blob });
      notifyOk('Saved', 'crisis-settings');
      void reloadCore();
    } catch (e) {
      setLocal(before);
      notifyErr(crisisError(e, 'Could not save that setting.'), 'crisis-settings');
    }
  };
  const powers = s.backroomPowers as Powers;
  const setPower = (k: keyof Powers, on: boolean) => save('backroomPowers', { ...s.backroomPowers, [k]: on });
  const points = readPoints(raw);

  return (
    <div style={{ fontFamily: CK.font }}>
      <PageHeading eyebrow="SET UP" title="Settings" />
      {/* The rule sits OUTSIDE the column box: inside it, `.crisis-settings-cols>*{display:block}` turned the <style> element itself
          into a visible block and its CSS showed up as text on the page. */}
      <style>{`.crisis-settings-cols{column-width:420px;column-gap:14px}.crisis-settings-cols>*{break-inside:avoid;margin-bottom:14px;display:block}`}</style>
      <div className="crisis-settings-cols">
        <Card>
          <CardTitle icon={<ScrollText size={16} strokeWidth={1.5} />}>Directives</CardTitle>
          <ChoiceRow title="Time between directives" hint="How long a delegate waits before sending another directive.">
            <GSelect value={String(s.cooldownSeconds)} onChange={(x) => save('cooldownSeconds', Number(x))} options={COOLDOWNS} aria-label="Time between directives" style={{ minWidth: 170 }} />
          </ChoiceRow>
          <ChoiceRow title="Word limit" hint="The longest a directive's action text may be.">
            <GSelect value={String(s.wordLimit)} onChange={(x) => save('wordLimit', Number(x))} options={WORD_LIMITS} aria-label="Word limit" style={{ minWidth: 170 }} />
          </ChoiceRow>
          <ToggleRow title="Cabinet directives go to the chair first" checked={s.chairApprovesCabinetDirectives} onChange={(on) => save('chairApprovesCabinetDirectives', on)} hint="The chair of the cabinet approves them before the backroom sees them. A cabinet with nobody in its chair seat skips this step." />
          {s.chairApprovesCabinetDirectives && (
            <ChoiceRow title="How the room decides cabinet directives" hint="Chair decides: the chair approves, rejects or introduces each one to the room. Committee votes: the chair introduces it and every delegation votes one by one; it goes to the backroom when more vote for than against.">
              <Segmented
                ariaLabel="How the room decides cabinet directives"
                value={s.directiveVoting}
                onChange={(x) => save('directiveVoting', x)}
                options={[{ value: 'decide', label: 'Chair decides' }, { value: 'vote', label: 'Committee votes' }]}
              />
            </ChoiceRow>
          )}
          <ToggleRow title="Cabinet directives go to the Crisis Director first" checked={s.cabinetDirectivesToDirector !== false} onChange={(on) => save('cabinetDirectivesToDirector', on)} hint="New cabinet directives land with you. You review them or hand them to a backroomer. Off: they go to the backroomer who owns the writer's character." />
          <ToggleRow title="Co-authors accept joint directives" checked={s.coauthorsMustAccept} onChange={(on) => save('coauthorsMustAccept', on)} hint="On: everyone named on a joint directive is asked to accept it, and it reaches the backroom once they all have. The writer can send it on without the ones who have not answered." />
          <ToggleRow title="Public and private directives" checked={s.publicPrivateDirectives} onChange={(on) => save('publicPrivateDirectives', on)} hint="On: delegates mark every directive Public or Private when they send it, and the crisis team sees the mark on it." />
          <ChoiceRow title="Queue order" hint="Fair: the longest wait first, then whoever heard back least recently. Oldest and newest go by when the directive was sent.">
            <Segmented
              ariaLabel="Queue order"
              value={s.queueOrder}
              onChange={(x) => save('queueOrder', x)}
              options={[{ value: 'fair', label: 'Fair' }, { value: 'oldest', label: 'Oldest first' }, { value: 'newest', label: 'Newest first' }]}
            />
          </ChoiceRow>
        </Card>

        <Card>
          <CardTitle icon={<ShieldCheck size={16} strokeWidth={1.5} />}>Backroom Powers</CardTitle>
          <p style={{ margin: '-4px 0 6px', fontSize: 13, color: CK.inkSoft }}>One set of powers for every backroomer.</p>
          {full && <ToggleRow title="Edit the map" checked={s.backroomPowers.map} onChange={(on) => setPower('map', on)} hint="Move borders and draw shapes on the map." />}
          {full && <ToggleRow title="Change resources" checked={s.backroomPowers.resources} onChange={(on) => setPower('resources', on)} hint="Add or take away resources, with a reason." />}
          {full && <ToggleRow title="Units" checked={s.backroomPowers.units} onChange={(on) => setPower('units', on)} hint="Place and move units on the map." />}
          <ToggleRow title="Edit characters" checked={!!powers.characters} onChange={(on) => setPower('characters', on)} hint="Change a character's bio, picture, powers, status and guide. Off means a backroomer can only read them." />
          <ToggleRow title="Backroomers see every directive" checked={s.backroomPowers.seeAll} onChange={(on) => setPower('seeAll', on)} hint="Off: a backroomer sees only the directives assigned to them and unassigned ones." />
        </Card>

        <Card>
          <CardTitle icon={<MapIcon size={16} strokeWidth={1.5} />}>Map</CardTitle>
          {full && (
            <ToggleRow
              title="Map changes wait until you send them" checked={s.mapChangesWait} onChange={(on) => save('mapChangesWait', on)}
              hint="On: moves, borders and territory stay in one draft the crisis team shares, until someone presses Send to delegates. Delegates keep seeing the sent map. Off: every change reaches delegates at once."
            />
          )}
          <ChoiceRow title="Size of units and characters" hint="For everyone on the map. They also grow a little as you zoom in, and units of one side standing close together show as one with a number.">
            <Segmented
              ariaLabel="Size of units and characters"
              value={s.mapMarkerSize}
              onChange={(x) => save('mapMarkerSize', x)}
              options={[{ value: 'small', label: 'Small' }, { value: 'normal', label: 'Normal' }, { value: 'large', label: 'Large' }]}
            />
          </ChoiceRow>
        </Card>

        {full && (
          <Card>
            <CardTitle icon={<Hexagon size={16} strokeWidth={1.5} />}>Zone Types</CardTitle>
            <p style={{ margin: '-4px 0 6px', fontSize: 13, color: CK.inkSoft }}>
              Zones are areas on the map that are not territory, such as a blockade line or a no-fly zone. Each type has a colour, a name and a description. Up to 20.
            </p>
            <ZoneTypesEditor types={s.zoneTypes} onSave={(next) => save('zoneTypes', next)} />
          </Card>
        )}

        {full && (
          <Card>
            <CardTitle icon={<Shield size={16} strokeWidth={1.5} />}>Custom Troops</CardTitle>
            <p style={{ margin: '-4px 0 6px', fontSize: 13, color: CK.inkSoft }}>
              Troops of your own, such as partisans or a fleet with its own picture. They appear next to Army and Navy when you add a unit. Up to 30.
            </p>
            <CustomTroopsEditor types={s.customUnitTypes} onSave={(next) => save('customUnitTypes', next)} />
          </Card>
        )}

        <Card>
          <CardTitle icon={<Award size={16} strokeWidth={1.5} />}>Points</CardTitle>
          <p style={{ margin: '-4px 0 6px', fontSize: 13, color: CK.inkSoft }}>What each action is worth outside the room. A character&apos;s total adds these to the points from the committee room, set by the chairs in the room&apos;s own scoring.</p>
          <PointsFields points={points} onSave={(next) => save('points', next)} />
        </Card>

        <Card>
          <CardTitle icon={<Newspaper size={16} strokeWidth={1.5} />}>News</CardTitle>
          {/* One switch (audit, 30 Oct 2026): it sets both the approval rule and the backroom's publish power, which
              used to be two switches that only worked together. */}
          <ToggleRow title="News needs the Crisis Director's approval" checked={s.newsNeedsApproval} onChange={(on) => { void saveMany({ newsNeedsApproval: on, backroomPowers: { ...s.backroomPowers, news: !on } }); }} hint="On: a backroomer's news waits for the Crisis Director. Off: backroomers publish news at once." />
        </Card>

        {joint && (
          <Card>
            <CardTitle icon={<UsersRound size={16} strokeWidth={1.5} />}>Other Cabinets</CardTitle>
            <ChoiceRow title="What delegates see of the other cabinets" hint="Nothing: delegates see only their own cabinet. Names and pictures: who the other characters are. Full profiles: their bio and location as well. Delegates never see another character's directives or performance.">
              <Segmented
                ariaLabel="What delegates see of the other cabinets"
                value={s.otherCabinets}
                onChange={(x) => save('otherCabinets', x)}
                options={[{ value: 'hidden', label: 'Nothing' }, { value: 'names', label: 'Names and pictures' }, { value: 'profiles', label: 'Full profiles' }]}
              />
            </ChoiceRow>
            {full && (
              <ToggleRow
                title="Delegates see other cabinets' characters on the map" checked={s.delegatesSeeOtherCharacters} onChange={(on) => save('delegatesSeeOtherCharacters', on)}
                hint="Off: delegates see where their own cabinet's characters stand on the map, and no one else's."
              />
            )}
            <ToggleRow
              title="Delegates can ask other cabinets to meetings" checked={s.crossCabinetMeetings} onChange={(on) => save('crossCabinetMeetings', on)}
              hint="On: a delegate can invite characters from any cabinet to a meeting, by name and picture, even when they see nothing else of the other cabinets. Off: only their own cabinet."
            />
            <ToggleRow
              title="Chairs see the other cabinet's delegates" checked={s.chairsSeeAllCabinets} onChange={(on) => save('chairsSeeAllCabinets', on)}
              hint="On (the default): each chair also sees the other cabinet's characters. Never its directives or meetings, so a projected chair screen shows only its own cabinet. Off: chairs see only their own cabinet's characters."
            />
            {full && (
              <ToggleRow
                title="Delegates see where their own cabinet stands" checked={!s.hideCabinetLocations} onChange={(on) => save('hideCabinetLocations', !on)}
                hint="On: delegates see the other characters of their own cabinet on the map. Off: they see only their own character. Their own character always shows."
              />
            )}
          </Card>
        )}

        <Card>
          <CardTitle icon={<Presentation size={16} strokeWidth={1.5} />}>Committee Room</CardTitle>
          <ToggleRow title="Chairs see every directive of their cabinet" checked={s.chairReadsPersonal} onChange={(on) => save('chairReadsPersonal', on)} hint="On: the chair's Directives page shows every directive of their cabinet, personal and joint ones too, like the backroom. Off: only cabinet directives." />
        </Card>

        <Card>
          <CardTitle icon={<Download size={16} strokeWidth={1.5} />}>Export</CardTitle>
          <ChoiceRow title="Directives and crisis updates" hint="One Excel file with every directive and every published crisis update. Download for delegates leaves out covert and private directives, unanswered ones and all internal notes.">
            <ExportButtons />
          </ChoiceRow>
        </Card>

        <Card>
          <CardTitle icon={<Siren size={16} strokeWidth={1.5} />}>The Crisis</CardTitle>
          <CrisisName key={core.crisis.name} name={core.crisis.name} />
        </Card>
      </div>
    </div>
  );
}

function CrisisName({ name }: { name: string }) {
  const { ref, reloadCore } = useCrisis();
  const [draft, setDraft] = useState(name);
  const [busy, setBusy] = useState(false);
  const changed = draft.trim() !== name && draft.trim().length > 0;
  const commit = async () => {
    if (!changed || busy) return;
    setBusy(true);
    try {
      await patchCrisis(ref, { name: draft.trim() });
      notifyOk('Saved', 'crisis-settings');
      await reloadCore();
    } catch (e) { notifyErr(crisisError(e, 'Could not save the name.'), 'crisis-settings'); setDraft(name); }
    finally { setBusy(false); }
  };
  return (
    <div style={{ padding: '10px 0', borderTop: `1px solid ${CK.hair}` }}>
      <label htmlFor="crisis-name" style={{ display: 'block', margin: '0 0 5px', fontSize: 14, fontWeight: 600, color: CK.ink }}>Name</label>
      <input
        id="crisis-name"
        value={draft}
        maxLength={120}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
        style={fieldStyle}
      />
    </div>
  );
}

// ─────────── Points ───────────

const POINT_ROWS: Array<{ key: keyof PointsConfig; title: string; hint?: string }> = [
  { key: 'directiveSent', title: 'Directive sent', hint: 'Every personal, joint or cabinet directive a character sends.' },
  { key: 'approved', title: 'Approved', hint: 'Extra when the backroom approves a directive.' },
  { key: 'partial', title: 'Partly works', hint: 'Extra when a directive partly works.' },
  { key: 'denied', title: 'Denied', hint: 'Extra when a directive is denied. Zero or negative.' },
  { key: 'cabinetDirective', title: 'Cabinet directive', hint: 'Extra for a directive sent in the name of the cabinet.' },
  { key: 'jointDirective', title: 'Joint directive co-written', hint: 'Each co-author of a joint directive.' },
  { key: 'meetingHeld', title: 'Meeting held', hint: 'Each meeting the character took part in that was held.' },
  // 'manual' (Staff adjustment) is reserved for a later release and not counted yet: no row until it is.
];

function PointsFields({ points, onSave }: { points: PointsConfig; onSave: (next: PointsConfig) => void }) {
  const [draft, setDraft] = useState<Partial<Record<keyof PointsConfig, string>>>({});
  const changed = POINT_ROWS.some((r) => points[r.key] !== DEFAULT_POINTS[r.key]);

  const commit = (key: keyof PointsConfig) => {
    const raw = draft[key];
    setDraft((d) => { const n = { ...d }; delete n[key]; return n; });
    if (raw === undefined) return;
    const n = Math.round(Number(raw));
    if (raw.trim() === '' || !Number.isFinite(n)) return;
    const value = Math.max(-100, Math.min(100, n));
    if (value !== points[key]) onSave({ ...points, [key]: value });
  };

  return (
    <>
      {POINT_ROWS.map((r) => (
        <div key={r.key} className="flex items-center justify-between gap-3" style={{ padding: '8px 0', borderTop: `1px solid ${CK.hair}` }}>
          <span className="inline-flex items-center gap-2" style={{ fontSize: 14, fontWeight: 600, color: CK.ink, minWidth: 0 }}>
            <span style={{ overflowWrap: 'anywhere' }}>{r.title}</span>
            {r.hint && <Hint text={r.hint} />}
          </span>
          <span className="inline-flex items-center gap-2" style={{ flex: 'none' }}>
            <span style={{ fontSize: 12, color: CK.muted }}>Default {DEFAULT_POINTS[r.key]}</span>
            <input
              type="number"
              inputMode="numeric"
              min={-100}
              max={100}
              step={1}
              aria-label={`${r.title} points`}
              value={draft[r.key] ?? String(points[r.key])}
              onChange={(e) => setDraft((d) => ({ ...d, [r.key]: e.target.value }))}
              onBlur={() => commit(r.key)}
              onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
              style={{ ...fieldStyle, width: 76, padding: '6px 8px', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}
            />
          </span>
        </div>
      ))}
      {changed && (
        <div style={{ paddingTop: 10 }}>
          <Btn size="sm" tone="ghost" onClick={() => onSave({ ...DEFAULT_POINTS })}>Back to the defaults</Btn>
        </div>
      )}
    </>
  );
}
