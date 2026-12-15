'use client';

// ── The sign-up questionnaire, asked after the game (owner, 15 Dec 2026) ─────
//
// On competitive MUNillion days a new account answers the three required
// questions AFTER playing, on the end screen, instead of between sign-up and
// question 1 (game 8, 4 Dec 2026: 707 of the 876 people who made an account and
// never played had stopped at the questionnaire). Name, nationality and date of
// birth are still asked at sign-up.
//
// The competitive sign-up pop-up's buttons call `deferQuestionnaire()`. While
// the mark is fresh, the auth pop-up lands instead of opening its questionnaire
// step; the end screen then opens it with `openAuth({ step: 'questions' })`.
// The mark lives in localStorage so it survives the Google redirect.

import { supabaseAuthClient } from '@/lib/supabase-auth';

const KEY = 'gv-defer-questionnaire';
const LIFETIME_MS = 3 * 60 * 60 * 1000;

export function deferQuestionnaire(): void {
  try { localStorage.setItem(KEY, String(Date.now())); } catch { /* storage blocked: asked at sign-up as before */ }
}

export function questionnaireDeferred(): boolean {
  try {
    const at = Number(localStorage.getItem(KEY));
    return Number.isFinite(at) && at > 0 && Date.now() - at < LIFETIME_MS;
  } catch {
    return false;
  }
}

export function clearDeferredQuestionnaire(): void {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

/** True when the signed-in account has not answered the questionnaire. A failed read is false (ask nothing). */
export async function questionnaireUnanswered(): Promise<boolean> {
  const { data: { user } } = await supabaseAuthClient.auth.getUser();
  if (!user) return false;
  const res = await supabaseAuthClient.from('profiles').select('education_level').eq('id', user.id).maybeSingle();
  if (res.error || !res.data) return false;
  return (res.data as { education_level: string | null }).education_level == null;
}
