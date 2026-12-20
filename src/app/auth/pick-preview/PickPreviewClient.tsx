'use client';

// The try-it page's body: the same ConferencePickStep the sign-up pop-up and
// /auth/onboarding use, in a panel the pop-up's width, in preview mode (nothing
// saved). The country chips stand in for the "Where do you usually compete?"
// step, so the recommendations can be seen changing.

import { useMemo, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { openAuth } from '@/lib/authModal';
import { FlagImg } from '@/components/FlagImg';
import ConferencePickStep from '@/components/auth/ConferencePickStep';
import { KIT_CSS } from '@/components/auth/authModalKit';
import { countryNamesFromCodes, type ChosenPick } from '@/lib/conferencePicks';
import { NEU, OUTFIT } from '@/components/neu';

const SAMPLE = ['SK', 'DE', 'GB', 'US', 'IN', 'TR', 'NL', 'PH', 'BR', 'KE'];

export default function PickPreviewClient() {
  const { session, loading } = useAuth();
  const [codes, setCodes] = useState<string[]>(['SK']);
  const [done, setDone] = useState<ChosenPick[] | null>(null);
  const names = useMemo(() => countryNamesFromCodes(codes), [codes]);

  return (
    <main style={{ minHeight: '100dvh', background: NEU.base, fontFamily: OUTFIT, color: NEU.ink, padding: '32px 16px 64px' }}>
      <style>{KIT_CSS}</style>
      <div style={{ maxWidth: 1080, margin: '0 auto' }}>
        <p style={{ fontSize: 13, fontWeight: 700, color: NEU.inkSoft, margin: '0 0 10px' }}>
          Preview on localhost. Nothing here is saved.
        </p>
        <p style={{ fontSize: 13, color: NEU.inkSoft, margin: '0 0 8px' }}>Countries chosen in the step before</p>
        <div className="gv-pills" style={{ marginBottom: 20 }}>
          {SAMPLE.map((code) => {
            const on = codes.includes(code);
            return (
              <button
                key={code}
                type="button"
                aria-pressed={on}
                className="gv-pill focus:outline-none focus-visible:ring-2"
                style={on ? { borderColor: NEU.forest, boxShadow: `inset 0 0 0 1px ${NEU.forest}`, fontWeight: 700 } : undefined}
                onClick={() => { setDone(null); setCodes((p) => (on ? p.filter((x) => x !== code) : [...p, code])); }}
              >
                <FlagImg code={code} size={18} />
                {countryNamesFromCodes([code])[0] ?? code}
              </button>
            );
          })}
        </div>

        <div style={{ background: '#FFFFFF', borderRadius: 32, boxShadow: '0 8px 28px rgba(0,0,0,0.18)', padding: '28px 24px 24px' }}>
          {loading ? null : !session ? (
            <div className="gv-auth-screen">
              <h2 className="gv-auth-qtitle">Sign in to try it</h2>
              <p className="gv-auth-sub" style={{ margin: 0 }}>The recommendations are read for a signed-in account.</p>
              <button type="button" className="gv-green focus:outline-none" onClick={() => openAuth()}>Log in</button>
            </div>
          ) : (
            <div className="gv-auth-screen">
              <p className="gv-auth-count">4 of 4</p>
              <h2 className="gv-auth-qtitle">Pick 3 or more conferences</h2>
              <p className="gv-auth-sub" style={{ margin: '0 0 6px' }}>Ones you want to go to, and ones you have been to.</p>
              <ConferencePickStep key={codes.join(',')} countryNames={names} onDone={(p) => setDone(p)} preview />
            </div>
          )}
        </div>

        {done && (
          <div role="status" style={{ marginTop: 20, fontSize: 14, lineHeight: 1.6 }}>
            <p style={{ fontWeight: 800, margin: '0 0 6px' }}>What Finish would save</p>
            {done.length === 0 ? <p style={{ margin: 0 }}>Nothing (skipped).</p> : done.map((c) => (
              <p key={c.key} style={{ margin: 0, overflowWrap: 'anywhere' }}>
                <strong>{c.name}</strong>: {c.kind === 'attended'
                  ? 'been to (starts a MUN CV entry)'
                  : !c.conference ? 'want to go (typed in, we do not list it)'
                  : c.conference.open ? 'want to go (already taking applications, so no email later)'
                  : 'want to go (one email when applications open)'}
              </p>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
