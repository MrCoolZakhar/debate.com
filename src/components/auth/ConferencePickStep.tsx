'use client';

// "Pick 3 or more conferences", whole: the picker, the button that counts down
// ("Pick 2 more"), the save and the one way past a network problem. Used by the
// sign-up pop-up (AuthQuestionnaire), the /auth/onboarding page and the
// localhost try-it page, so the three can never drift apart (owner: Peter,
// 19 Dec 2026). The rules live in src/lib/conferencePicks.ts.

import { useCallback, useEffect, useState } from 'react';
import { supabaseAuthClient } from '@/lib/supabase-auth';
import {
  MIN_CONFERENCE_PICKS, fetchMyPicks, saveMyPicks, type PickConference,
} from '@/lib/conferencePicks';
import ConferencePicker from './ConferencePicker';
import { ErrorLine, GreenButton, Hint, KIT_CSS, TextButton } from './authModalKit';

export default function ConferencePickStep({
  countryNames, onDone, ownStyles = false, preview = false,
}: {
  /** The countries the person does MUN in, as conferences store them. */
  countryNames: string[];
  /** The picks are saved (or the step was skipped after a failure). `picks` is what was chosen. */
  onDone: (picks: PickConference[]) => void | Promise<void>;
  /** Outside the sign-up pop-up: bring the pop-up's own styles along. */
  ownStyles?: boolean;
  /** The try-it page: nothing is read from or written to the person's picks. */
  preview?: boolean;
}) {
  const [picks, setPicks] = useState<PickConference[]>([]);
  const [unavailable, setUnavailable] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  // Someone who picked before sees their picks again.
  useEffect(() => {
    if (preview) return;
    let cancelled = false;
    void fetchMyPicks(supabaseAuthClient).then((rows) => {
      if (cancelled || !rows || rows.length === 0) return;
      setPicks((prev) => (prev.length > 0 ? prev : rows));
    });
    return () => { cancelled = true; };
  }, [preview]);

  const toggle = useCallback((c: PickConference) => {
    setSaveFailed(false);
    setPicks((prev) => (prev.some((p) => p.id === c.id) ? prev.filter((p) => p.id !== c.id) : [...prev, c]));
  }, []);

  /** `skip` is only reachable when the conferences could not be loaded or saved. */
  async function finish(skip = false) {
    setSaving(true);
    try {
      if (!skip && !preview) {
        const ok = await saveMyPicks(supabaseAuthClient, picks.map((p) => p.id));
        if (!ok) { setSaveFailed(true); return; }
      }
      await onDone(skip ? [] : picks);
    } finally {
      setSaving(false);
    }
  }

  const missing = Math.max(0, MIN_CONFERENCE_PICKS - picks.length);

  return (
    <>
      {ownStyles && <style>{KIT_CSS}</style>}
      <ConferencePicker countryNames={countryNames} chosen={picks} onToggle={toggle} onLoadFailed={setUnavailable} />
      {saveFailed && <ErrorLine>We could not save your picks. Check your connection and try again.</ErrorLine>}
      <GreenButton type="button" busy={saving} busyText="Saving…" disabled={missing > 0} onClick={() => void finish()}>
        {missing > 0 ? `Pick ${missing} more` : 'Finish'}
      </GreenButton>
      {(unavailable || saveFailed) ? (
        <TextButton quiet onClick={() => void finish(true)}>Skip for now</TextButton>
      ) : (
        <Hint>A conference you have been to starts your MUN CV. Add your committee and awards there any time.</Hint>
      )}
    </>
  );
}
