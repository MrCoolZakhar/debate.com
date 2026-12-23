'use client';

/**
 * /auth/onboarding — post-signup questionnaire, one question per screen.
 * Built on the shared wizard kit (WizardShell / TwoTabPick / CardSelect).
 *
 * Questions 1 to 3 (where, which countries, how experienced) are required:
 * Continue stays disabled until each is answered (owner, 23 Sep 2026). Only
 * step 4, the MUN CV, can be skipped ("Skip & finish"). Answers
 * persist to profiles (education_level, mun_countries jsonb, and — for the
 * self-reported starting point — mun_experience_level).
 */

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { createAuthClient } from '@/lib/supabase-auth';
import { WizardShell, TwoTabPick, CardSelect, type WizardOption } from '@/components/wizard';
import ConferencePickStep from '@/components/auth/ConferencePickStep';
import { countryNamesFromCodes } from '@/lib/conferencePicks';
import { NEU, OUTFIT, EASE } from '@/components/neu';
import { FlagImg } from '@/components/FlagImg';
import { UN_COUNTRIES, getCountryByName } from '@/lib/countries';
import { CountryField } from '@/components/CountryField';
import { DatePicker } from '@/components/DatePicker';
import { ageAt } from '@/lib/age';
import { GeoGuessNote, useNationalityPrefill } from '@/components/GeoCountryGuess';
import { clearPendingBasics, pendingBasicsFor, readPendingBasicsCookie } from '@/lib/pendingBasics';

const TOTAL_STEPS = 4;

const EDUCATION_OPTIONS: WizardOption[] = [
  {
    key: 'high_school',
    label: 'High School',
    sub: 'MUN clubs, school delegations, and student conferences.',
    image: '/onboarding/classroom-01.webp',
  },
  {
    key: 'university',
    label: 'University',
    sub: 'Collegiate circuits, societies, and international conferences.',
    image: '/onboarding/campus-01.webp',
  },
  {
    key: 'both',
    label: 'Both',
    sub: 'School and university conferences alike.',
    image: '/onboarding/hall-01.webp',
  },
];

const LEVEL_OPTIONS: WizardOption[] = [
  { key: 'beginner', label: 'Beginner', sub: '0–1 conferences', icon: '🌱' },
  { key: 'intermediate', label: 'Intermediate', sub: '2–4 conferences', icon: '📘' },
  { key: 'advanced', label: 'Advanced', sub: '5–8 conferences', icon: '🏅' },
  { key: 'expert', label: 'Expert', sub: '9+ conferences', icon: '🏆' },
];

export default function OnboardingPage() {
  const router = useRouter();
  const supabase = useMemo(() => createAuthClient(), []);

  const [userId, setUserId] = useState<string | null>(null);
  const [step, setStep] = useState(1);
  // ── Mandatory basics gate ────────────────────────────────────────────────
  // The e-mail sign-up form asks for nationality and date of birth and will not
  // submit without them. Google sign-up never passes through that form, so
  // those accounts land here with both blank — and a delegate with no
  // nationality and no age silently fails allocation and every age check a
  // conference runs. This screen is the only unskippable thing in onboarding,
  // and it only ever appears for a profile that is actually missing them.
  const [basicsNeeded, setBasicsNeeded] = useState<boolean | null>(null);
  const [basicsNationality, setBasicsNationality] = useState('');
  const [basicsDob, setBasicsDob] = useState('');
  const [basicsError, setBasicsError] = useState('');
  const [basicsSaving, setBasicsSaving] = useState(false);
  // Prefill an EMPTY nationality from /api/geo, only once the basics screen is
  // showing (so the loaded value is already in place), and label it a guess.
  // Nothing is written until the person presses Continue.
  const basicsGuess = useNationalityPrefill(basicsNationality, setBasicsNationality, basicsNeeded === true);
  const [education, setEducation] = useState<string | null>(null);
  const [countries, setCountries] = useState<string[]>([]);
  const [level, setLevel] = useState<string | null>(null);

  // Resolve the signed-in user once. Never block: without a session we just
  // send the visitor home rather than gating them behind auth.
  useEffect(() => {
    let cancelled = false;
    supabase.auth.getUser().then(async ({ data }) => {
      if (cancelled) return;
      if (!data.user) { router.replace('/'); return; }
      setUserId(data.user.id);

      // A row we could not read is NOT a row with blanks in it. Raising the
      // gate on a transient fetch error, an RLS refusal, or a profiles row the
      // signup trigger has not committed yet would show an unskippable screen
      // whose save has nothing to update — the user would fill it in, be let
      // through, and still have no nationality. Falling through is the safe
      // failure, and it stays the safe failure.
      //
      // But falling through on the FIRST miss was letting real people past.
      // The common case here is a Google account arriving microseconds ahead
      // of its own signup trigger, which resolves on its own in well under a
      // second: of 419 accounts created this month, 27 still have no
      // nationality and every one of them came in through OAuth. So give the
      // row a moment to appear before giving up. Three tries over ~900ms is
      // invisible to someone who just clicked through Google, and it turns
      // most of that 27 into people who get asked.
      type BasicsRow = { nationality: string | null; date_of_birth: string | null };
      let profile: BasicsRow | null = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        const res = await supabase
          .from('profiles')
          .select('nationality, date_of_birth')
          .eq('id', data.user.id)
          .maybeSingle();
        if (cancelled) return;
        if (!res.error && res.data) { profile = res.data as BasicsRow; break; }
        if (attempt < 2) await new Promise(r => setTimeout(r, 300 * (attempt + 1)));
      }
      if (cancelled) return;
      if (!profile) { setBasicsNeeded(false); return; }
      const row = profile;

      // Answers given on /auth/signup before "Sign up with Google" normally
      // land in /auth/callback. If that write did not, the cookie is still
      // here: fill only the empty columns from it, then drop it either way.
      const rawPending = readPendingBasicsCookie();
      let prefill: { nationality: string; dateOfBirth: string } | null = null;
      if (rawPending) {
        const pending = (!row.nationality || !row.date_of_birth)
          ? pendingBasicsFor(rawPending, data.user.created_at)
          : null;
        if (pending) {
          const patch: Record<string, string> = {};
          if (!row.nationality) patch.nationality = pending.nationality;
          if (!row.date_of_birth) patch.date_of_birth = pending.dateOfBirth;
          const res = await supabase.from('profiles').update(patch).eq('id', data.user.id).select('id');
          if (cancelled) return;
          if (!res.error && res.data && res.data.length > 0) {
            row.nationality = row.nationality || pending.nationality;
            row.date_of_birth = row.date_of_birth || pending.dateOfBirth;
          } else {
            // Not saved: show their own answers on the basics screen, so one
            // press of Continue finishes it.
            prefill = pending;
          }
        }
        clearPendingBasics();
      }
      setBasicsNationality(row.nationality || prefill?.nationality || '');
      setBasicsDob(row.date_of_birth || prefill?.dateOfBirth || '');
      setBasicsNeeded(!row.nationality || !row.date_of_birth);
    });
    return () => { cancelled = true; };
  }, [supabase, router]);

  async function saveBasics() {
    if (!userId || basicsSaving) return;
    setBasicsError('');
    const country = getCountryByName(basicsNationality);
    if (!country) { setBasicsError('Please choose your nationality from the list.'); return; }
    if (!basicsDob) { setBasicsError('Please enter your date of birth.'); return; }
    const age = ageAt(basicsDob);
    if (age === null || age < 0 || age > 120) { setBasicsError('That date of birth doesn’t look right.'); return; }
    if (age < 13) { setBasicsError('You need to be at least 13 to use Gavelling.'); return; }
    setBasicsSaving(true);
    // `.select('id')` is load-bearing: an update that matches zero rows comes
    // back with error === null, so without it a save that changed nothing
    // would let the user through with the fields still blank — exactly the
    // state this screen exists to prevent.
    const { data, error } = await supabase
      .from('profiles')
      .update({ nationality: country.name, date_of_birth: basicsDob })
      .eq('id', userId)
      .select('id');
    setBasicsSaving(false);
    if (error || !data || data.length === 0) {
      setBasicsError('Could not save that. Please refresh and try again.');
      return;
    }
    setBasicsNeeded(false);
  }

  const countryOptions = useMemo<WizardOption[]>(
    () =>
      UN_COUNTRIES.map((c) => ({
        key: c.code,
        label: c.name,
        icon: <FlagImg code={c.code} size={30} />,
      })),
    [],
  );

  function toggleCountry(code: string) {
    setCountries((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  }

  /**
   * Persist the questionnaire answers (education / countries / level). The
   * conference picks are NOT written here: ConferencePickStep saves them itself
   * before it calls finish(). Fire-and-forget safe.
   */
  async function persist() {
    if (!userId) return;
    const patch: Record<string, unknown> = {};
    if (education) patch.education_level = education;
    if (countries.length > 0) patch.mun_countries = countries;
    if (level) patch.mun_experience_level = level;
    if (Object.keys(patch).length > 0) {
      await supabase.from('profiles').update(patch).eq('id', userId);
    }
  }

  const countryNames = useMemo(() => countryNamesFromCodes(countries), [countries]);

  // Where to send the user after onboarding. Honor a `?next=` param (the OAuth
  // callback forwards Google signups here with their intended destination — e.g.
  // an in-progress conference application to continue), but only same-origin
  // relative paths, and never back into onboarding (no loop). With no `next`,
  // a fresh delegate lands on the home page, where CreditsWelcomeGate greets them.
  function postOnboardingDest(): string {
    if (typeof window === 'undefined') return '/';
    const next = new URLSearchParams(window.location.search).get('next');
    if (next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/auth/onboarding')) {
      return next;
    }
    return '/';
  }

  async function finish() {
    try {
      await persist();
    } finally {
      router.push(postOnboardingDest());
    }
  }

  function pickEducation(key: string) {
    setEducation(key);
    // Binary pick — advance automatically after the check animates in.
    setTimeout(() => setStep(2), 320);
  }

  function pickLevel(key: string) {
    setLevel(key);
  }

  // ── The one screen with no way past it ──────────────────────────────────
  // Rendered instead of the questionnaire, never alongside it, and only for a
  // profile actually missing these. `null` = still checking; showing the
  // questionnaire first and yanking it away would be worse than a beat of
  // nothing.
  if (basicsNeeded !== false) {
    return (
      <div className="min-h-[100dvh] w-full flex flex-col" style={{ backgroundColor: NEU.base ?? '#EDE7D8' }}>
        <div className="flex items-center" style={{ padding: '18px 22px' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/gavel-mark.png" alt="Gavelling" className="h-9 w-9 object-contain" />
        </div>
        {basicsNeeded === null ? (
          <div className="flex-1" />
        ) : (
          <div className="flex-1 flex items-start justify-center px-5 pb-16">
            <div className="w-full" style={{ maxWidth: 460 }}>
              <h1 style={{ fontFamily: OUTFIT, fontWeight: 900, fontSize: 'clamp(26px, 4vw, 34px)', color: NEU.ink, margin: '18px 0 8px', lineHeight: 1.1 }}>
                Two things before you start
              </h1>
              <p style={{ fontFamily: OUTFIT, fontSize: 14.5, lineHeight: 1.6, color: NEU.inkSoft, margin: '0 0 26px' }}>
                Conferences allocate people by delegation and several set an age range for their
                delegates. Without these two, an application of yours can be rejected at allocation
                rather than at the point you filled it in.
              </p>

              <label className="block text-sm font-semibold mb-1.5" style={{ color: NEU.ink, fontFamily: OUTFIT }}>
                Nationality
              </label>
              <CountryField
                value={basicsNationality}
                onChange={(v) => { setBasicsNationality(v); setBasicsError(''); }}
                placeholder="Start typing a country..."
                inputStyle={{
                  backgroundColor: '#FAF8F3', border: '1.5px solid #DDD4C0', borderRadius: 12,
                  // 16px is the iOS no-zoom floor. At 14 this field zoomed the
                  // whole unskippable gate sideways the moment it was tapped,
                  // which is the worst possible screen for that to happen on.
                  // CompleteBasicsGate (the modal twin of this screen) already
                  // used 16; these two must not disagree.
                  color: NEU.ink, fontFamily: OUTFIT, fontSize: 16, paddingTop: 12, paddingBottom: 12,
                }}
              />
              {basicsGuess && <GeoGuessNote countryName={basicsGuess} />}

              <label className="block text-sm font-semibold mb-1.5 mt-5" style={{ color: NEU.ink, fontFamily: OUTFIT }}>
                Date of birth
              </label>
              <DatePicker
                value={basicsDob}
                onChange={(iso) => { setBasicsDob(iso); setBasicsError(''); }}
                max={new Date().toISOString().slice(0, 10)}
                pickAll
                placeholder="Select your date of birth"
              />
              <p className="text-xs mt-1.5" style={{ color: NEU.inkSoft, fontFamily: OUTFIT }}>
                You must be at least 13. Only your age is ever shown to a conference, never the date.
              </p>

              {basicsError && (
                <p role="alert" className="text-sm mt-4" style={{ color: '#8B2020', fontFamily: OUTFIT }}>
                  {basicsError}
                </p>
              )}

              <button
                type="button"
                onClick={() => void saveBasics()}
                disabled={basicsSaving}
                className="w-full mt-6 rounded-xl focus:outline-none"
                style={{
                  padding: '14px 20px', backgroundColor: NEU.forest, color: NEU.gold,
                  fontFamily: OUTFIT, fontSize: 13, fontWeight: 800, letterSpacing: '0.08em',
                  border: 'none', cursor: basicsSaving ? 'wait' : 'pointer',
                  opacity: basicsSaving ? 0.7 : 1,
                  boxShadow: '0 8px 22px rgba(27,56,40,0.22)',
                  transition: `background-color 160ms ${EASE}`,
                }}
              >
                {basicsSaving ? 'SAVING…' : 'CONTINUE'}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] w-full" style={{ backgroundColor: NEU.base ?? '#EDE7D8' }}>
      {/* Top bar: the mark. There is no "I'll do this later" any more (owner,
          23 Sep 2026): questions 1 to 3 are required and only the MUN CV step
          can be skipped. */}
      <div className="flex items-center" style={{ padding: '18px 22px' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/gavel-mark.png" alt="Gavelling" className="h-9 w-9 object-contain" />
      </div>

      <div style={{ padding: '12px 20px 40px' }}>
        {step === 1 && (
          <WizardShell
            step={1}
            total={TOTAL_STEPS}
            title="Where do you do MUN?"
            sub="This helps us show you the right conferences first."
          >
            <TwoTabPick options={EDUCATION_OPTIONS} value={education} onChange={pickEducation} />
            <StepFooter
              onNext={() => { if (education) setStep(2); }}
              nextLabel="Continue"
              primary={!!education}
              disabled={!education}
            />
          </WizardShell>
        )}

        {step === 2 && (
          <WizardShell
            step={2}
            total={TOTAL_STEPS}
            title="Which countries do you usually do MUN in?"
            sub="Search and pick at least one, and we'll surface conferences in your region."
            onBack={() => setStep(1)}
          >
            {/* `minColumnWidth` so the grid DROPS to two columns on a phone
                instead of squeezing three 100px cards into 375px, where every
                country name truncated to "Unit…". (18 Sep 2026 phone audit.) */}
            <CardSelect
              options={countryOptions}
              value={countries}
              onChange={toggleCountry}
              multiple
              searchable
              columns={3}
              minColumnWidth={128}
              wrapText
            />
            <StepFooter
              onNext={() => { if (countries.length > 0) setStep(3); }}
              nextLabel="Continue"
              primary={countries.length > 0}
              disabled={countries.length === 0}
            />
          </WizardShell>
        )}

        {step === 3 && (
          <WizardShell
            step={3}
            total={TOTAL_STEPS}
            title="How experienced a delegate are you?"
            sub="A rough starting point. Your level updates automatically as your MUN CV grows."
            onBack={() => setStep(2)}
          >
            {/* At 375px these cards are 148px wide and every label was cut to
                one ellipsised line: "Begin…", "Interm…", "Advan…", "0-1
                confer…". A delegate could not read the level they were
                picking. `wrapText` lets two or three words use two lines;
                `minColumnWidth` keeps the pair side by side wherever they
                actually fit. (18 Sep 2026 phone audit.) */}
            <CardSelect
              options={LEVEL_OPTIONS}
              value={level}
              onChange={pickLevel}
              columns={2}
              size="lg"
              wrapText
              minColumnWidth={158}
            />
            <StepFooter
              onNext={() => { if (level) setStep(4); }}
              nextLabel="Continue"
              primary={!!level}
              disabled={!level}
            />
          </WizardShell>
        )}

        {step === 4 && (
          <WizardShell
            step={4}
            total={TOTAL_STEPS}
            maxWidth={1080}
            title="Pick 3 or more conferences"
            sub="Ones you want to go to, and ones you have been to."
            onBack={() => setStep(3)}
          >
            {/* The same step as the sign-up pop-up (Peter, 19 Dec 2026): it saves the
                picks itself, then the three answers are saved and the person lands. */}
            <div className="flex flex-col gap-3" style={{ padding: '18px 18px 16px', borderRadius: 22, backgroundColor: '#FFFFFF', boxShadow: NEU.outSm }}>
              <ConferencePickStep countryNames={countryNames} onDone={finish} ownStyles />
            </div>
          </WizardShell>
        )}
      </div>
    </div>
  );
}

function StepFooter({
  onNext,
  nextLabel,
  primary,
  disabled,
}: {
  onNext: () => void;
  nextLabel: string;
  primary: boolean;
  disabled?: boolean;
}) {
  const [hover, setHover] = useState(false);
  return (
    <div className="flex justify-center" style={{ marginTop: 26 }}>
      <button
        type="button"
        onClick={onNext}
        disabled={disabled}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        className="inline-flex items-center gap-2 focus:outline-none"
        style={{
          fontFamily: OUTFIT,
          fontWeight: 800,
          fontSize: 14,
          letterSpacing: '0.06em',
          padding: '14px 34px',
          borderRadius: 999,
          border: 'none',
          cursor: disabled ? 'default' : 'pointer',
          // Matches WizardFooter in the conference apply flow: the skip link
          // is real copy, so it takes inkSoft (6.44:1) rather than muted.
          color: primary ? NEU.gold : NEU.inkSoft,
          background: primary ? NEU.forest : 'transparent',
          boxShadow: primary ? (hover ? NEU.outSmHover : NEU.outSm) : 'none',
          textDecoration: primary ? 'none' : 'underline',
          textUnderlineOffset: 4,
          opacity: disabled ? 0.6 : 1,
          transform: primary && hover && !disabled ? 'translateY(-1px)' : 'translateY(0)',
          transition: `all 220ms ${EASE}`,
        }}
      >
        {nextLabel}
        <ArrowRight size={16} strokeWidth={2.6} />
      </button>
    </div>
  );
}
