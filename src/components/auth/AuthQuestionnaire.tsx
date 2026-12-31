'use client';

// The sign-up questionnaire, the last steps of the sign-up pop-up and the only
// copy of these questions (Peter, 23 Dec 2026: one questionnaire, also for people
// who confirm by email):
//   1. Where do you do MUN?       → profiles.education_level
//   2. Which countries?           → profiles.mun_countries (ISO codes)
//   3. How experienced?           → profiles.mun_experience_level
//   4. Pick 3 or more conferences → conference_picks, through
//                                   set_my_conference_picks (owner: Peter,
//                                   19 Dec 2026, replacing the "past
//                                   conferences" MUN CV step). Ones they have
//                                   been to or would like to go to, as logo
//                                   circles (ConferencePicker). A conference
//                                   that is over starts a MUN CV entry in the
//                                   database; the rest is added in the MUN CV.
// Owner, 23 Sep 2026: questions 1 to 3 are REQUIRED (Continue stays disabled
// until each is answered, and the pop-up has no close, Escape or backdrop exit
// until then; Sign out in the header is the one way out, like the basics step).
// Question 4 is required too, at least MIN_CONFERENCE_PICKS (Peter, 19 Dec; Christian, 31 Dec 2026, who took
// the skip of 27 Dec out again before it went live). The one way past it is when the conferences could not be
// loaded or saved, so a network problem never traps a new account.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabaseAuthClient } from '@/lib/supabase-auth';
import { LevelInsignia } from '@/app/account/accountUi';
import { countryNamesFromCodes } from '@/lib/conferencePicks';
import ConferencePickStep from './ConferencePickStep';
import CountryCircles from './CountryCircles';
import { ErrorLine, GreenButton, OptionRow } from './authModalKit';

export const QUESTION_COUNT = 4;

const EDUCATION = [
  { key: 'high_school', label: 'High School', sub: 'MUN clubs, school delegations, and student conferences.', image: '/onboarding/classroom-01.webp' },
  { key: 'university', label: 'University', sub: 'Collegiate circuits, societies, and international conferences.', image: '/onboarding/campus-01.webp' },
  { key: 'both', label: 'Both', sub: 'School and university conferences alike.', image: '/onboarding/hall-01.webp' },
];

const LEVELS = [
  { key: 'beginner', label: 'Beginner', sub: '0 to 1 conferences' },
  { key: 'intermediate', label: 'Intermediate', sub: '2 to 4 conferences' },
  { key: 'advanced', label: 'Advanced', sub: '5 to 8 conferences' },
  { key: 'expert', label: 'Expert', sub: '9 or more conferences' },
];

export const QUESTION_TITLES = [
  'Where Do You Do MUN?',
  'Which Countries Do You Go To?',
  'How Experienced Are You?',
  'Pick 3 or More Conferences',
];

export default function AuthQuestionnaire({
  q, setQ, onDone,
}: {
  q: number;
  setQ: (n: number) => void;
  onDone: () => void;
}) {
  const [userId, setUserId] = useState<string | null>(null);
  const [education, setEducation] = useState<string | null>(null);
  const [countries, setCountries] = useState<string[]>([]);
  const [level, setLevel] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    supabaseAuthClient.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
  }, []);

  /** Only what was answered. False when it did not save. */
  const persist = useCallback(async () => {
    if (!userId) return true;
    const patch: Record<string, unknown> = {};
    if (education) patch.education_level = education;
    if (countries.length > 0) patch.mun_countries = countries;
    if (level) patch.mun_experience_level = level;
    if (Object.keys(patch).length > 0) {
      const { data, error } = await supabaseAuthClient.from('profiles').update(patch).eq('id', userId).select('id');
      if (error || !data?.length) return false;
    }
    return true;
  }, [userId, education, countries, level]);

  const countryNames = useMemo(() => countryNamesFromCodes(countries), [countries]);

  /** ConferencePickStep saved the picks; now the three answers, then land. */
  async function finish() {
    const ok = await persist().catch(() => false);
    // One retry on the step; a second failure lets them through, so it never traps a new account.
    if (!ok && !saveFailed) { setSaveFailed(true); return; }
    onDone();
  }

  return (
    <div className="gv-auth-screen">
      <div role="img" aria-label={`Question ${q + 1} of ${QUESTION_COUNT}`} className="gv-steps">
        {QUESTION_TITLES.map((t, i) => <span key={t} className={i <= q ? 'on' : undefined} />)}
      </div>
      <h2 id="gv-auth-title" className="gv-auth-qtitle">{QUESTION_TITLES[q]}</h2>

      {q === 0 && (
        <>
          <p className="gv-auth-sub" style={{ margin: '0 0 6px' }}>This helps us show you the right conferences first.</p>
          <div role="radiogroup" aria-label={QUESTION_TITLES[0]} className="gv-auth-screen" style={{ gap: 10 }}>
            {EDUCATION.map((o) => (
              <OptionRow
                key={o.key}
                selected={education === o.key}
                onClick={() => { setEducation(o.key); window.setTimeout(() => setQ(1), 260); }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={o.image} alt="" width={72} height={72} style={{ width: 72, height: 72, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                <span>
                  <span className="gv-opt-title">{o.label}</span>
                  <span className="gv-opt-sub">{o.sub}</span>
                </span>
              </OptionRow>
            ))}
          </div>
          <GreenButton type="button" disabled={!education} onClick={() => { if (education) setQ(1); }}>Continue</GreenButton>
        </>
      )}

      {q === 1 && (
        <>
          <CountryCircles chosen={countries} onChange={setCountries} label={QUESTION_TITLES[1]} />
          <GreenButton type="button" disabled={countries.length === 0} onClick={() => { if (countries.length > 0) setQ(2); }}>Continue</GreenButton>
        </>
      )}

      {q === 2 && (
        <>
          <p className="gv-auth-sub" style={{ margin: '0 0 6px' }}>A rough starting point. It updates as your MUN CV grows.</p>
          <div role="radiogroup" aria-label={QUESTION_TITLES[2]} className="gv-auth-screen" style={{ gap: 10 }}>
            {LEVELS.map((o) => (
              <OptionRow key={o.key} selected={level === o.key} onClick={() => setLevel(o.key)}>
                <span style={{ width: 32, display: 'flex', justifyContent: 'center', flexShrink: 0 }} aria-hidden><LevelInsignia level={o.key} size={28} /></span>
                <span>
                  <span className="gv-opt-title">{o.label}</span>
                  <span className="gv-opt-sub">{o.sub}</span>
                </span>
              </OptionRow>
            ))}
          </div>
          <GreenButton type="button" disabled={!level} onClick={() => { if (level) setQ(3); }}>Continue</GreenButton>
        </>
      )}

      {q === 3 && (
        <>
          {saveFailed && <ErrorLine>We could not save your answers. Press Finish to try again</ErrorLine>}
          <ConferencePickStep countryNames={countryNames} onDone={finish} />
        </>
      )}
    </div>
  );
}
