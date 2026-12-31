'use client';

// "Pick 3 or more conferences", whole: the picker (two tabs, Want to go and
// Been to), the button that counts down ("Pick 2 more"), the save and the one
// way past a network problem. Used by the sign-up pop-up (AuthQuestionnaire)
// and the localhost try-it page, so the two can never drift apart (owner: Peter, 19 to 20 Dec 2026). The rules live in
// src/lib/conferencePicks.ts.

import { useCallback, useEffect, useState } from 'react';
import { supabaseAuthClient } from '@/lib/supabase-auth';
import {
  MIN_CONFERENCE_PICKS, chosenFromMyPicks, fetchMyPicks, saveMyPicks, type ChosenPick,
} from '@/lib/conferencePicks';
import ConferencePicker from './ConferencePicker';
import { ErrorLine, GreenButton, KIT_CSS, TextButton } from './authModalKit';

export default function ConferencePickStep({
  countryNames, onDone, ownStyles = false, preview = false,
}: {
  /** The countries the person does MUN in, as conferences store them. */
  countryNames: string[];
  /** The picks are saved (or the step was skipped after a failure). */
  onDone: (picks: ChosenPick[]) => void | Promise<void>;
  /** Outside the sign-up pop-up: bring the pop-up's own styles along. */
  ownStyles?: boolean;
  /** The try-it page: nothing is read from or written to the person's picks. */
  preview?: boolean;
}) {
  const [chosen, setChosen] = useState<ChosenPick[]>([]);
  const [unavailable, setUnavailable] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  // Someone who picked before sees their picks again.
  useEffect(() => {
    if (preview) return;
    let cancelled = false;
    void fetchMyPicks(supabaseAuthClient).then((rows) => {
      if (cancelled || !rows || rows.length === 0) return;
      setChosen((prev) => (prev.length > 0 ? prev : chosenFromMyPicks(rows)));
    });
    return () => { cancelled = true; };
  }, [preview]);

  const change = useCallback((next: ChosenPick[]) => { setSaveFailed(false); setChosen(next); }, []);

  /** `skip` is only reachable when the conferences could not be loaded or saved. One or two picked are still kept, if they save. */
  async function finish(skip = false) {
    setSaving(true);
    try {
      if (!preview && (!skip || chosen.length > 0)) {
        const ok = await saveMyPicks(supabaseAuthClient, chosen);
        if (!ok && !skip) { setSaveFailed(true); return; }
      }
      await onDone(skip ? [] : chosen);
    } finally {
      setSaving(false);
    }
  }

  const missing = Math.max(0, MIN_CONFERENCE_PICKS - chosen.length);

  return (
    <>
      {ownStyles && <style>{KIT_CSS}</style>}
      <ConferencePicker countryNames={countryNames} chosen={chosen} onChange={change} onLoadFailed={setUnavailable} />
      {saveFailed && <ErrorLine>We could not save your picks. Check your connection and try again.</ErrorLine>}
      <div className="gv-end" style={{ gridTemplateColumns: 'minmax(0,1fr)' }}>
        <GreenButton type="button" busy={saving} busyText="Saving…" disabled={missing > 0} onClick={() => void finish()}>
          {missing > 0 ? `Pick ${missing} more` : 'Finish'}
        </GreenButton>
        {(unavailable || saveFailed) && <TextButton quiet onClick={() => void finish(true)}>Skip for now</TextButton>}
      </div>
    </>
  );
}
