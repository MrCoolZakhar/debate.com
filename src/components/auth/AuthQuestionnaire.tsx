'use client';

// The /auth/onboarding questionnaire, as the last steps of the sign-up pop-up
// (owner, 18 Sep 2026: "I would still like the questionnaire to pop up when
// they are signing up"). Same four questions and the same writes as the page:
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
// Since 19 Dec 2026 question 4 is required too (at least MIN_CONFERENCE_PICKS).
// The one way past it without picks is when the conferences could not be
// loaded or saved, so a network problem never traps a new account.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, X } from 'lucide-react';
import { supabaseAuthClient } from '@/lib/supabase-auth';
import { FlagImg } from '@/components/FlagImg';
import { UN_COUNTRIES } from '@/lib/countries';
import {
  MIN_CONFERENCE_PICKS, countryNamesFromCodes, fetchMyPicks, saveMyPicks, type PickConference,
} from '@/lib/conferencePicks';
import ConferencePicker from './ConferencePicker';
import { ErrorLine, FloatInput, GreenButton, Hint, OptionRow, TextButton } from './authModalKit';

export const QUESTION_COUNT = 4;
/** The first question that may be skipped. Every question is required since
 *  19 Dec 2026 (the conference picks), so this is past the last one. */
export const CV_QUESTION = QUESTION_COUNT;

const EDUCATION = [
  { key: 'high_school', label: 'High School', sub: 'MUN clubs, school delegations, and student conferences.', image: '/onboarding/classroom-01.webp' },
  { key: 'university', label: 'University', sub: 'Collegiate circuits, societies, and international conferences.', image: '/onboarding/campus-01.webp' },
  { key: 'both', label: 'Both', sub: 'School and university conferences alike.', image: '/onboarding/hall-01.webp' },
];

const LEVELS = [
  { key: 'beginner', label: 'Beginner', sub: '0 to 1 conferences', icon: '🌱' },
  { key: 'intermediate', label: 'Intermediate', sub: '2 to 4 conferences', icon: '📘' },
  { key: 'advanced', label: 'Advanced', sub: '5 to 8 conferences', icon: '🏅' },
  { key: 'expert', label: 'Expert', sub: '9 or more conferences', icon: '🏆' },
];

export const QUESTION_TITLES = [
  'Where do you do MUN?',
  'Where do you usually compete?',
  'How experienced are you?',
  'Pick 3 or more conferences',
];

export default function AuthQuestionnaire({
  q, setQ, onDone, registerSave,
}: {
  q: number;
  setQ: (n: number) => void;
  onDone: () => void;
  registerSave: (fn: () => Promise<void>) => void;
  /** Kept for the pop-up's contract; this flow opens no dialog of its own any more. */
  onNestedOpen?: (open: boolean) => void;
}) {
  const [userId, setUserId] = useState<string | null>(null);
  const [education, setEducation] = useState<string | null>(null);
  const [countries, setCountries] = useState<string[]>([]);
  const [level, setLevel] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [picks, setPicks] = useState<PickConference[]>([]);
  const [picksUnavailable, setPicksUnavailable] = useState(false);
  const [picksSaveFailed, setPicksSaveFailed] = useState(false);

  useEffect(() => {
    supabaseAuthClient.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
  }, []);

  // Someone who picked before (the questions reopened after a deferred sign-up)
  // sees their picks again.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void fetchMyPicks(supabaseAuthClient).then((rows) => {
      if (cancelled || !rows || rows.length === 0) return;
      setPicks((prev) => (prev.length > 0 ? prev : rows));
    });
    return () => { cancelled = true; };
  }, [userId]);

  /** The same patch /auth/onboarding writes. Only what was answered. */
  const persist = useCallback(async () => {
    if (!userId) return;
    const patch: Record<string, unknown> = {};
    if (education) patch.education_level = education;
    if (countries.length > 0) patch.mun_countries = countries;
    if (level) patch.mun_experience_level = level;
    if (Object.keys(patch).length > 0) {
      await supabaseAuthClient.from('profiles').update(patch).eq('id', userId);
    }
  }, [userId, education, countries, level]);

  useEffect(() => { registerSave(persist); }, [persist, registerSave]);

  const countryNames = useMemo(() => countryNamesFromCodes(countries), [countries]);

  const togglePick = useCallback((c: PickConference) => {
    setPicksSaveFailed(false);
    setPicks((prev) => (prev.some((p) => p.id === c.id) ? prev.filter((p) => p.id !== c.id) : [...prev, c]));
  }, []);

  const shownCountries = useMemo(() => {
    const t = query.trim().toLowerCase();
    const list = t ? UN_COUNTRIES.filter((c) => c.name.toLowerCase().includes(t)) : UN_COUNTRIES;
    return list.slice(0, 200);
  }, [query]);

  /** Saves the picks, then the three answers, then lands. `skipPicks` is only
   *  reachable when the conferences could not be loaded or saved. */
  async function finish(skipPicks = false) {
    setSaving(true);
    let landed = true;
    try {
      if (!skipPicks) {
        const ok = await saveMyPicks(supabaseAuthClient, picks.map((p) => p.id));
        if (!ok) { landed = false; setPicksSaveFailed(true); }
      }
      if (landed) await persist();
    } finally {
      setSaving(false);
      if (landed) onDone();
    }
  }

  const picksMissing = Math.max(0, MIN_CONFERENCE_PICKS - picks.length);

  return (
    <div className="gv-auth-screen">
      <p className="gv-auth-count">{q + 1} of {QUESTION_COUNT}</p>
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
                <img src={o.image} alt="" width={64} height={64} style={{ width: 64, height: 64, borderRadius: 10, objectFit: 'cover', flexShrink: 0 }} />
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
          <p className="gv-auth-sub" style={{ margin: '0 0 6px' }}>Pick at least one, and we will surface conferences in your region.</p>
          <FloatInput id="gv-q-country" label="Search countries" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
          {countries.length > 0 && (
            <div className="gv-pills" aria-label="Chosen countries">
              {countries.map((code) => {
                const c = UN_COUNTRIES.find((x) => x.code === code);
                return (
                  <button
                    key={code}
                    type="button"
                    className="gv-pill"
                    onClick={() => setCountries((p) => p.filter((x) => x !== code))}
                    aria-label={`Remove ${c?.name ?? code}`}
                  >
                    <FlagImg code={code} size={18} />
                    {c?.name ?? code}
                    <X size={13} strokeWidth={2.4} aria-hidden />
                  </button>
                );
              })}
            </div>
          )}
          <div className="gv-list" role="group" aria-label={QUESTION_TITLES[1]}>
            {shownCountries.map((c) => {
              const on = countries.includes(c.code);
              return (
                <button
                  key={c.code}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  className="gv-list-row"
                  onClick={() => setCountries((p) => (on ? p.filter((x) => x !== c.code) : [...p, c.code]))}
                >
                  <FlagImg code={c.code} size={24} />
                  <span>{c.name}</span>
                  <span className={`gv-check${on ? ' gv-check-on' : ''}`} aria-hidden>{on ? <Check size={14} strokeWidth={3} /> : null}</span>
                </button>
              );
            })}
            {shownCountries.length === 0 && <p className="gv-hint" style={{ padding: 14 }}>No country matches that.</p>}
          </div>
          <GreenButton type="button" disabled={countries.length === 0} onClick={() => { if (countries.length > 0) setQ(2); }}>Continue</GreenButton>
        </>
      )}

      {q === 2 && (
        <>
          <p className="gv-auth-sub" style={{ margin: '0 0 6px' }}>A rough starting point. It updates as your MUN CV grows.</p>
          <div role="radiogroup" aria-label={QUESTION_TITLES[2]} className="gv-auth-screen" style={{ gap: 10 }}>
            {LEVELS.map((o) => (
              <OptionRow key={o.key} selected={level === o.key} onClick={() => setLevel(o.key)}>
                <span style={{ fontSize: 26, lineHeight: 1, width: 32, textAlign: 'center' }} aria-hidden>{o.icon}</span>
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
          <p className="gv-auth-sub" style={{ margin: '0 0 6px' }}>Ones you have been to or would love to go to.</p>
          <ConferencePicker
            countryNames={countryNames}
            chosen={picks}
            onToggle={togglePick}
            onLoadFailed={setPicksUnavailable}
          />
          {picksSaveFailed && <ErrorLine>We could not save your picks. Check your connection and try again.</ErrorLine>}
          <GreenButton
            type="button"
            busy={saving}
            busyText="Saving…"
            disabled={picksMissing > 0}
            onClick={() => void finish()}
          >
            {picksMissing > 0 ? `Pick ${picksMissing} more` : 'Finish'}
          </GreenButton>
          {(picksUnavailable || picksSaveFailed) ? (
            <TextButton quiet onClick={() => void finish(true)}>Skip for now</TextButton>
          ) : (
            <Hint>A conference you have been to starts your MUN CV. Add your committee and awards there any time.</Hint>
          )}
        </>
      )}
    </div>
  );
}
