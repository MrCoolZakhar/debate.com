'use client';

// Financial aid FORM editor, organizer side — the enable toggle, intro copy
// and question set that the payment-panel aid form (individual + delegation)
// reads. Aid itself is a separate application (financial_aid_requests table),
// this only edits the conference-level config columns. Review of submitted
// requests lives alongside this in AidRequestsSection, same tab.

import { useState, useRef, useEffect } from 'react';
import { Eye, PencilLine } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { useManage } from '@/app/manage/[slug]/manageContext';
import { getAuthedClient, getFreshAuthedClient } from '@/lib/supabase-auth';
import { PillToggle } from '@/app/account/accountUi';
import AidRequestModal from '@/app/conferences/[slug]/participant/AidRequestModal';
import AidFormSheet from './AidFormSheet';
import { type FormBlock, normalizeBlocks, unpublishableQuestions } from '@/lib/customQuestions';
import { NEU, OUTFIT, NeuCard } from '@/components/neu';
import { friendlyError } from '@/lib/friendlyError';
import { notifyErr, clearErr } from '@/lib/appNotify';

// Standard failure copy for a verified-write save: a write that returns an
// error OR affects zero rows (RLS silently filtered it, or the row vanished)
// is treated identically, never a silent false success.
function saveFailMessage(error?: unknown): string {
  return error ? friendlyError(error, "Couldn't save, please refresh and try again.") : "Couldn't save, please refresh and try again.";
}

export interface AidFormEditorProps {
  conferenceId: string;
  initialEnabled: boolean;
  initialIntro: string | null;
  initialBlocks: unknown[];
}

export default function AidFormEditor({ conferenceId, initialEnabled, initialIntro, initialBlocks }: AidFormEditorProps) {
  const { session } = useAuth();
  const { conference, refreshConferenceQuiet } = useManage();
  const [enabled, setEnabled] = useState(initialEnabled);
  const [intro, setIntro] = useState(initialIntro ?? '');
  const [blocks, setBlocks] = useState<FormBlock[]>(() => normalizeBlocks(initialBlocks));
  const [toggleSaving, setToggleSaving] = useState(false);
  const [introSaving, setIntroSaving] = useState(false);
  const [introSaved, setIntroSaved] = useState(false);
  // Decoupled from `enabled`: organizers can open the form to edit it
  // whether or not aid is currently switched on. Prompt 81: the editor is the
  // role questions' pop-up (AidFormSheet), the preview the applicant's own form.
  const [expanded, setExpanded] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  // Debounced, serialized write path for `blocks` — see handleBlocksChange /
  // persistBlocks below. Mirrors the pattern in settings.tsx's block editor,
  // minus the per-role Map since this editor only ever edits one form.
  const [blocksProblem, setBlocksProblem] = useState<string | null>(null);
  const blocksPendingRef = useRef<FormBlock[] | null>(null);
  const blocksTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blocksChainRef = useRef<Promise<void>>(Promise.resolve());
  const flushBlocksRef = useRef<() => void>(() => {});

  async function saveAidConfig(updates: Partial<{ financial_aid_enabled: boolean; aid_intro: string | null; aid_questions: FormBlock[] }>): Promise<boolean> {
    if (!session) {
      notifyErr('Your session has expired, please refresh and sign in again.', 'aid-form');
      return false;
    }
    const supabase = getAuthedClient(session.access_token);
    const { data, error: writeError } = await supabase
      .from('conferences')
      .update(updates)
      .eq('id', conferenceId)
      .select('id');
    if (writeError || !data || data.length !== 1) {
      notifyErr(saveFailMessage(writeError), 'aid-form');
      return false;
    }
    clearErr('aid-form');
    await refreshConferenceQuiet();
    return true;
  }

  function handleToggle(next: boolean) {
    if (toggleSaving) return;
    const previous = enabled;
    setEnabled(next);
    setToggleSaving(true);
    void saveAidConfig({ financial_aid_enabled: next })
      .then(ok => { if (!ok) setEnabled(previous); })
      .finally(() => setToggleSaving(false));
  }

  // The intro saves by itself (prompt 97): 800 ms after typing stops and on blur, through the same
  // verified write the Save button used. Saves run one after another; a value already saved is skipped.
  // On a failure saveAidConfig shows the pill and the text stays in the box.
  const introSavedRef = useRef<string | null>((initialIntro ?? '').trim() || null);
  const introTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const introChainRef = useRef<Promise<void>>(Promise.resolve());
  const introSavedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  function saveIntroNow(value: string) {
    if (introTimerRef.current) { clearTimeout(introTimerRef.current); introTimerRef.current = null; }
    const next = value.trim() || null;
    introChainRef.current = introChainRef.current.then(async () => {
      if (next === introSavedRef.current) return;
      setIntroSaving(true);
      setIntroSaved(false);
      const ok = await saveAidConfig({ aid_intro: next });
      setIntroSaving(false);
      if (!ok) return;
      introSavedRef.current = next;
      setIntroSaved(true);
      if (introSavedTimerRef.current) clearTimeout(introSavedTimerRef.current);
      introSavedTimerRef.current = setTimeout(() => setIntroSaved(false), 2500);
    });
  }
  function handleIntroChange(value: string) {
    setIntro(value);
    if (introTimerRef.current) clearTimeout(introTimerRef.current);
    introTimerRef.current = setTimeout(() => saveIntroNow(value), 800);
  }

  /** Patch local state at once so typing stays responsive, then debounce the
   *  write. Two async writes landing out of order would silently overwrite a
   *  later edit with older data, so writes are serialized in persistBlocks
   *  rather than fired independently here. */
  function handleBlocksChange(next: FormBlock[]) {
    setBlocks(next);
    // A required choice question with fewer than two real options can never be
    // answered, so publishing one makes the aid form permanently unsubmittable.
    // The applicant side is defended too (validateAnswers skips it and the
    // renderers filter blanks), but this stops it being written in the first
    // place. Local state still updates so typing stays responsive; only the
    // WRITE is refused, and the pending snapshot is left alone so an earlier
    // valid one can still land. Same rule as the applications form builder.
    const blocked = unpublishableQuestions(next);
    if (blocked.length > 0) {
      const q = blocked[0];
      setBlocksProblem(`"${q.label || 'This question'}" needs at least 2 options. Your aid form is not saved until you add them.`);
      if (blocksTimerRef.current) { clearTimeout(blocksTimerRef.current); blocksTimerRef.current = null; }
      return;
    }
    setBlocksProblem(null);
    blocksPendingRef.current = next;
    if (blocksTimerRef.current) clearTimeout(blocksTimerRef.current);
    blocksTimerRef.current = setTimeout(() => {
      blocksTimerRef.current = null;
      persistBlocks();
    }, 400);
  }

  /** Writes the pending blocks, appended to the serial chain so two writes
   *  can never be in flight at once. On failure we reload rather than roll
   *  back: local state has moved on by several keystrokes since the failed
   *  write was queued, so any snapshot we could restore is already stale. */
  function persistBlocks() {
    const pending = blocksPendingRef.current;
    if (!pending) return;
    blocksPendingRef.current = null;
    blocksChainRef.current = blocksChainRef.current.then(async () => {
      if (!session) {
        notifyErr('Your session has expired, please refresh and sign in again.', 'aid-form');
        return;
      }
      const supabase = await getFreshAuthedClient();
      if (!supabase) {
        notifyErr('Your session has expired, please refresh and sign in again.', 'aid-form');
        return;
      }
      const { data, error: writeError } = await supabase
        .from('conferences')
        .update({ aid_questions: pending })
        .eq('id', conferenceId)
        .select('id');
      if (writeError || !data || data.length !== 1) {
        notifyErr(saveFailMessage(writeError), 'aid-form');
        void (async () => {
          const fresh = await getFreshAuthedClient();
          if (!fresh) return;
          const { data: row } = await fresh
            .from('conferences')
            .select('aid_questions')
            .eq('id', conferenceId)
            .maybeSingle();
          if (row) setBlocks(normalizeBlocks((row as { aid_questions: unknown }).aid_questions ?? []));
        })();
        return;
      }
      clearErr('aid-form');
      await refreshConferenceQuiet();
    });
  }

  /** Cancel the debounce and write now. Called before anything can read
   *  stale data: collapsing the editor, unmounting. */
  function flushBlocks() {
    if (blocksTimerRef.current) {
      clearTimeout(blocksTimerRef.current);
      blocksTimerRef.current = null;
    }
    persistBlocks();
  }

  // Kept current after every render (never written during render).
  useEffect(() => { flushBlocksRef.current = flushBlocks; });

  useEffect(() => {
    return () => { flushBlocksRef.current(); };
  }, []);

  // Leaving the editor. Its panel is about to collapse, so write now.
  useEffect(() => {
    if (!expanded) flushBlocksRef.current();
  }, [expanded]);

  return (
    <NeuCard style={{ padding: 24, marginBottom: 20 }}>
      <div className="flex items-center justify-between gap-4 mb-1">
        <p className="font-semibold text-base" style={{ color: NEU.ink, fontFamily: OUTFIT }}>
          Aid application form
        </p>
        <PillToggle value={enabled} onChange={toggleSaving ? () => {} : handleToggle} size="md" />
      </div>
      <p className="text-sm mb-4" style={{ color: NEU.inkSoft, fontFamily: OUTFIT }}>
        Delegates can request financial aid from the payment panel once accepted. Review each request below and grant a discount. Approved aid comes off what they owe.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="inline-flex items-center gap-2 rounded-xl py-2 px-4 font-bold text-sm focus:outline-none focus-visible:ring-2"
          style={{ backgroundColor: NEU.forest, color: NEU.gold, fontFamily: OUTFIT, border: 'none', cursor: 'pointer' }}
        >
          <PencilLine size={16} strokeWidth={1.75} aria-hidden />
          Edit application
        </button>
        <button
          type="button"
          onClick={() => { flushBlocks(); setPreviewOpen(true); }}
          className="inline-flex items-center gap-2 rounded-xl py-2 px-4 font-bold text-sm focus:outline-none focus-visible:ring-2"
          style={{ backgroundColor: 'transparent', color: NEU.forest, border: '1.5px solid #DDD4C0', fontFamily: OUTFIT, cursor: 'pointer' }}
        >
          <Eye size={16} strokeWidth={1.75} aria-hidden />
          Preview
        </button>
      </div>

      {expanded && (
        <AidFormSheet
          onClose={() => setExpanded(false)}
          intro={intro}
          onIntroChange={handleIntroChange}
          onSaveIntro={() => saveIntroNow(intro)}
          introSaving={introSaving}
          introSaved={introSaved}
          blocks={blocks}
          onBlocksChange={handleBlocksChange}
          blocksProblem={blocksProblem}
        />
      )}

      {/* The applicant's own aid form, read only in effect: nothing uploads, Submit sends nothing. */}
      <AidRequestModal
        preview
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        onSubmitted={() => {}}
        applicationId=""
        conferenceId={conferenceId}
        aidBlocks={blocks}
        aidIntro={intro.trim() || null}
        currency={conference?.fee_currency || 'USD'}
      />
    </NeuCard>
  );
}
