'use client';
// Gavelling Crisis, set-up step 1: the crisis name and the in-world date and time. Saved when you leave the step
// (Continue, Back, a click on the stepper, or "Save and finish later"), through patchCrisis.

import { useCallback, useEffect, useState } from 'react';
import { CalendarClock } from 'lucide-react';
import { DatePicker } from '@/components/DatePicker';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { crisisError, patchCrisis } from '@/lib/crisis/api';
import { Avatar, CK, FieldLabel, fieldStyle, scenarioLabel } from '../../crisisKit';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import { Panel, StepHeading } from './setupFlowKit';
import type { SaveRegistrar } from './SetupFlow';

const NAME_MAX = 120;
const KEY = 'crisis-setup';

export default function StepName({ registerSave }: { registerSave: SaveRegistrar }) {
  const { ref, core, conference, reloadCore } = useCrisis();
  const crisis = core.crisis;
  const savedAt = (crisis.scenario_at ?? '').slice(0, 16);
  const [name, setName] = useState(crisis.name);
  const [at, setAt] = useState(savedAt);
  const [hint, setHint] = useState<string | null>(null);

  const save = useCallback(async (): Promise<boolean> => {
    const n = name.trim();
    if (!n) { setHint('Give your crisis a name.'); return false; }
    if (!at) { setHint('Pick the day and time your story starts.'); return false; }
    const patch: { name?: string; scenario_at?: string } = {};
    if (n !== crisis.name) patch.name = n;
    if (at !== savedAt) patch.scenario_at = at;
    if (Object.keys(patch).length === 0) return true;
    try {
      await patchCrisis(ref, patch);
      await reloadCore();
      notifyOk('Saved', KEY);
      return true;
    } catch (e) {
      notifyErr(crisisError(e, 'Could not save that. Try again.'), KEY);
      return false;
    }
  }, [name, at, crisis.name, savedAt, ref, reloadCore]);

  useEffect(() => {
    registerSave(save);
    return () => registerSave(null);
  }, [save, registerSave]);

  return (
    <div>
      <StepHeading title="Name and Date" line="Pick what your crisis is called and when your story begins." />
      <div className="grid" style={{ gap: 18, gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', alignItems: 'start' }}>
        <Panel>
          <div style={{ marginBottom: 16 }}>
            <FieldLabel htmlFor="setup-name">Crisis name</FieldLabel>
            <input
              id="setup-name"
              value={name}
              onChange={(e) => { setName(e.target.value); setHint(null); }}
              maxLength={NAME_MAX}
              placeholder="For example: The Cuban Missile Crisis"
              style={{ ...fieldStyle, fontSize: 17, fontWeight: 700, padding: '12px 14px' }}
              autoFocus
            />
          </div>
          <div>
            <FieldLabel htmlFor="setup-date" hint="the day and time in your story">Starts on</FieldLabel>
            <DatePicker id="setup-date" value={at} onChange={(v) => { setAt(v); setHint(null); }} withTime anyYear yearsBack={500} placeholder="Pick a date and time" />
          </div>
          {hint && <p role="alert" style={{ margin: '12px 0 0', fontSize: 13.5, fontWeight: 700, color: CK.red }}>{hint}</p>}
        </Panel>

        <Panel style={{ background: CK.redWash, display: 'flex', alignItems: 'center', gap: 16, minHeight: 150 }}>
          <Avatar name={name || conference.acronym} src={conference.logo_url} size={64} color={CK.red} />
          <div style={{ minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: 12, fontWeight: 700, color: CK.red }}>{conference.acronym}</p>
            <p style={{ margin: '2px 0 6px', fontSize: 22, fontWeight: 800, lineHeight: 1.2, color: CK.ink, overflowWrap: 'anywhere' }}>{name.trim() || 'Your crisis'}</p>
            <p className="flex items-center" style={{ margin: 0, gap: 6, fontSize: 14, fontWeight: 600, color: CK.inkSoft }}>
              <CalendarClock size={16} strokeWidth={1.5} aria-hidden />
              {scenarioLabel(at || null)}
            </p>
          </div>
        </Panel>
      </div>
    </div>
  );
}
