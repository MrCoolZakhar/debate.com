'use client';

// Sign-up option C, "Stakes First" (owner, 4 Dec 2026; design canvas "Competitive MUNillion: Sign-Up Flow").
// On a competitive day a signed-out player sees the prizes and why an account is needed before anything is
// asked of them: the game opens it once per visit on the intro, and Start opens it again. Join with Google goes
// straight to Google (the same redirect the auth pop-up uses); Join with email and Log in close this pop-up and
// then open the auth pop-up, so two pop-ups never stack. Prizes mirror CompetitiveBanner (change both).

import { useEffect, useState } from 'react';
import { GoogleIcon } from '@/app/auth/authUi';
import { supabaseAuthClient } from '@/lib/supabase-auth';
import { clearPendingBasics } from '@/lib/pendingBasics';
import { deferQuestionnaire } from '@/lib/deferredQuestionnaire';

const SWITCH_HOUR_UTC = 6; // the game day, as in MunillionGame (database twin _munillion_game_day())

// A sign-up started from this pop-up comes back straight into question 1 (owner, 4 Dec 2026): the mark lives in
// localStorage so it survives the Google redirect, and is good for one hour.
const START_AFTER_AUTH = 'gv-munillion-comp-start-after-auth';
export function rememberCompStartAfterAuth() {
  try { localStorage.setItem(START_AFTER_AUTH, String(Date.now())); } catch { /* storage blocked: they press Start themselves */ }
}
/** True once when a sign-up or log-in began from the competitive pop-up in the last hour; clears the mark. */
export function takeCompStartAfterAuth(): boolean {
  try {
    const at = Number(localStorage.getItem(START_AFTER_AUTH));
    if (!at) return false;
    localStorage.removeItem(START_AFTER_AUTH);
    return Date.now() - at < 3600 * 1000;
  } catch { return false; }
}
export function hasCompStartAfterAuth(): boolean {
  try { return !!localStorage.getItem(START_AFTER_AUTH); } catch { return false; }
}

function closesIn(now: number): string {
  const d = new Date(now);
  let next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), SWITCH_HOUR_UTC);
  if (next <= now) next += 24 * 3600 * 1000;
  const s = Math.floor(Math.max(0, next - now) / 1000);
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, '0')).join(':');
}

const CSS = `
.mn-cs.mn-modal{padding:0;overflow:visible;text-align:center}
.mn-cs-head{background:#C21E2C;border-bottom:3px solid #EED98A;padding:18px 18px 14px}
.mn-cs-top{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin-bottom:12px}
.mn-cs-top .mn-px{margin:0;color:#FFF3D0;font-size:9px;letter-spacing:1px}
.mn-cs-top .mn-tx{margin:0;color:#FFF3D0;font-size:19px}
.mn-cs-head .mn-h2{color:#FFFFFF}
.mn-cs-podium{margin-top:14px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;align-items:end}
.mn-cs-step{display:flex;flex-direction:column;align-items:center;gap:4px}
.mn-cs-step .mn-tx{margin:0;color:#FFF3D0;font-size:17px;line-height:1}
.mn-cs-block{width:100%;border:3px solid #0B0E13;display:flex;align-items:center;justify-content:center;color:#1C1410;font-size:12px}
.mn-cs-rest{margin:10px 0 0;color:#FFF3D0;font-size:18px}
.mn-cs-body{padding:16px 18px 18px;display:flex;flex-direction:column;gap:12px}
.mn-cs-body .mn-p{margin:0}
.mn-cs-rules{margin:0;color:#7BC9A0;font-size:18px}
.mn-cs-google{height:54px;border:0;background:#FFFFFF;color:#1C1410;font-size:23px;display:flex;align-items:center;justify-content:center;gap:12px;box-shadow:0 4px 0 #8A7430;cursor:pointer}
.mn-cs-google:disabled{opacity:.7;cursor:default}
.mn-cs-login{background:none;border:0;padding:0;cursor:pointer;color:#EED98A;font-size:20px;font-weight:700;text-decoration:underline;text-underline-offset:3px}
`;

export default function CompetitiveSignupPopup({
  seconds,
  onEmail,
  onLogIn,
  onClose,
}: {
  seconds: number;
  /** Close this pop-up, then open the auth pop-up on its sign-up step. */
  onEmail: () => void;
  /** Close this pop-up, then open the auth pop-up to log in. */
  onLogIn: () => void;
  onClose: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const [googleBusy, setGoogleBusy] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { window.clearInterval(id); window.removeEventListener('keydown', onKey); };
  }, [onClose]);

  const joinWithGoogle = async () => {
    if (googleBusy) return;
    setGoogleBusy(true);
    // Answers another visitor left in a pending sign-up belong to them (as the auth pop-up does).
    clearPendingBasics();
    rememberCompStartAfterAuth();
    deferQuestionnaire();
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent('/munillion')}&via=modal`;
    const { error } = await supabaseAuthClient.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
    // On success the browser is already on its way to Google; on a failure the auth pop-up takes over.
    if (error) { setGoogleBusy(false); onEmail(); }
  };

  return (
    <div className="mn-modal-back" role="presentation" onClick={onClose}>
      <style>{CSS}</style>
      <div className="mn-panel mn-modal mn-cs" role="dialog" aria-modal="true" aria-labelledby="mn-cs-title" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="mn-modal-x mn-px focus:outline-none" aria-label="Close" onClick={onClose}>X</button>
        <div className="mn-cs-head">
          <div className="mn-cs-top">
            <p className="mn-px">TOP 10 WIN</p>
            <p className="mn-tx">Closes in {closesIn(now)}</p>
          </div>
          <h2 id="mn-cs-title" className="mn-h2 mn-px">Play for Real Prizes Today</h2>
          <div className="mn-cs-podium">
            <div className="mn-cs-step">
              <p className="mn-tx">1 year of Unlimited</p>
              <div className="mn-cs-block mn-px" style={{ height: 56, background: '#C9CED6' }}>2</div>
            </div>
            <div className="mn-cs-step">
              <p className="mn-tx">$30 conference voucher</p>
              <div className="mn-cs-block mn-px" style={{ height: 80, background: '#EED98A', fontSize: 14 }}>1</div>
            </div>
            <div className="mn-cs-step">
              <p className="mn-tx">6 months of Unlimited</p>
              <div className="mn-cs-block mn-px" style={{ height: 40, background: '#D8996A' }}>3</div>
            </div>
          </div>
          <p className="mn-cs-rest mn-tx">4th to 10th: 3 months of Unlimited</p>
        </div>
        <div className="mn-cs-body">
          <p className="mn-p mn-tx">Just for today, MUNillion is a contest. We need an account so we know who to send the prize to</p>
          <p className="mn-cs-rules mn-tx">{seconds} seconds a question · one play · answers stay hidden</p>
          <button type="button" className="mn-cs-google mn-tx focus:outline-none" disabled={googleBusy} onClick={() => void joinWithGoogle()}>
            <GoogleIcon />
            {googleBusy ? 'Opening Google' : 'Join with Google'}
          </button>
          <button type="button" className="mn-btn mn-px is-gold focus:outline-none" onClick={onEmail}>Join with email</button>
          <button type="button" className="mn-cs-login mn-tx focus:outline-none" onClick={onLogIn}>I already have an account</button>
          <p className="mn-cs-rules mn-tx" style={{ color: '#B9B09A' }}>Back to normal tomorrow, no account needed</p>
        </div>
      </div>
    </div>
  );
}
