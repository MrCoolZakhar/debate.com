'use client';

/**
 * One role's set-up, for drawing Settings' role sheet INLINE outside Settings
 * (the dashboard's launch step, owner 17 Dec 2026: "delegates set up right
 * inside the step ... the SAME set-up as Settings → Applications").
 *
 * Returns the props RoleSheet (roleSetup.tsx) takes, with `inline: true`. The
 * writes follow settings/page.tsx exactly, and every rule they apply is the
 * shared code in roleSetupShared.tsx (the timeline plan, back-to-back prices,
 * Copy from another role, the question refusal, the final-message clamps):
 *   - a role write is optimistic, then VERIFIED (rows counted, the stored
 *     window and switch read back, rolled back and explained on a refusal);
 *   - a window or price write goes through planTimeline first, and a refusal
 *     shows its sentence under the field and sends nothing;
 *   - questions save debounced (400 ms) on one serial chain per page, and are
 *     flushed when the role changes and on unmount;
 *   - the final message saves debounced (800 ms), clamped like the CHECKs.
 * Nothing here touches the URL.
 *
 * A save updates this hook's own state; the caller's `onSaved` (the launch
 * data reload, so the done state and the phone follow) runs debounced, 3 s
 * after the LAST save, and once more when the step is left, never after every
 * keystroke. A role with no row yet is created by ensureRole (Settings'
 * ensureRoleConfigs defaults, verified insert).
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Conference } from '@/app/manage/[slug]/layout';
import { useConfirmModal } from '@/components/ConfirmModal';
import type { FeeDeleteAsk } from '@/components/QuestionBuilder';
import { notifyErr, notifyOk, clearErr } from '@/lib/appNotify';
import { type FormBlock, normalizeBlocks } from '@/lib/customQuestions';
import type { FeePhase } from '@/lib/finance';
import { friendlyError } from '@/lib/friendlyError';
import { notifySettingsFlagsChanged } from '@/lib/roleSetupProblems';
import type { TimelineInput } from '@/lib/roleTimeline';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { useNow } from '@/lib/useNow';
import { closedByDate, shortDate, type RoleSetupConfig } from './panelKit';
import { ROLE_ORDER } from './applicationsUi';
import { rolePossessive } from './roleCopy';
import type { RoleSheetProps } from './roleSetup';
import {
  planTimeline, linkPhases, copySourcesFor, copyConfirmText, copiedQuestionBlocks,
  blocksRefusal, clampSubmission, RoleQuestionsSlot, RoleAfterFields,
} from './roleSetupShared';
import { useConferenceTimezone } from './timelineUi';

export interface RoleSetupRow extends RoleSetupConfig {
  id: string;
  conference_id: string;
}

type SaveState = 'idle' | 'saving' | 'saved';

/** Which part a write belongs to, for the header's Saving / Saved (the same
 *  table as the settings page's STEP_OF_FIELD). */
const STEP_OF_FIELD: Record<string, number> = {
  applications_open_at: 1, applications_close_at: 1, max_accepted: 1,
  auto_accept: 1, payment_timing: 1, allow_resubmission: 1, hide_dashboard_until_paid: 1,
  fee_amount: 2, fee_currency: 2, fee_phases: 2,
  custom_questions: 3,
  submission_message: 4, submission_link_label: 4, submission_link_url: 4,
};
function stepForUpdates(updates: Record<string, unknown>): number | null {
  for (const key of Object.keys(updates)) {
    const step = STEP_OF_FIELD[key];
    if (step) return step;
  }
  return null;
}

const NOOP = () => {};

export function useRoleSetup(conference: Conference, role: string, onSaved?: () => void): {
  /** Every role row of the conference, as last read or saved. */
  configs: RoleSetupRow[];
  loaded: boolean;
  /** RoleSheet's props for this role, inline. */
  sheet: RoleSheetProps;
  /** The Copy from another role confirm (Settings' own confirm). */
  confirmModal: ReactNode;
  /** Creates a role's row when it has none (Settings' defaults), verified. Resolves true when the row exists. */
  ensureRole: (target: string) => Promise<boolean>;
} {
  const confId = conference.id;
  const nowMs = useNow();
  const tz = useConferenceTimezone(confId);
  const timelineCtx = {
    timeZone: tz,
    conferenceEnd: conference.dates_tbd ? null : (conference.end_date ?? null),
  };
  const { confirm, modal: confirmModal } = useConfirmModal();

  const [configs, setConfigs] = useState<RoleSetupRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [configVersion, setConfigVersion] = useState(0);
  const [timelineMsg, setTimelineMsg] = useState<{ role: string; where: 'window' | 'phases'; kind: 'info' | 'error'; text: string } | null>(null);
  const [stepSaveState, setStepSaveState] = useState<Record<number, SaveState>>({});
  const savedTimersRef = useRef<Record<number, ReturnType<typeof setTimeout> | null>>({});
  const [appliedCount, setAppliedCount] = useState<number | null>(null);
  const [closedAsk, setClosedAsk] = useState<string | null>(null);
  const [copyBusy, setCopyBusy] = useState(false);
  const onSavedRef = useRef(onSaved);
  useEffect(() => { onSavedRef.current = onSaved; });
  // The caller's reload, debounced: one call 3 s after the last save, and one
  // when the step is left if a save is still waiting on it.
  const reloadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const goneRef = useRef(false);
  useEffect(() => {
    goneRef.current = false;
    return () => {
      goneRef.current = true;
      if (reloadTimerRef.current) {
        clearTimeout(reloadTimerRef.current);
        reloadTimerRef.current = null;
        onSavedRef.current?.();
      }
    };
  }, []);

  // ── Read ─────────────────────────────────────────────────────────────────
  const readSeq = useRef(0);
  const loadConfigs = useCallback(async () => {
    const mine = ++readSeq.current;
    const client = await getFreshAuthedClient();
    if (!client || mine !== readSeq.current) return;
    const { data, error } = await client
      .from('application_role_configs')
      .select('*')
      .eq('conference_id', confId);
    if (mine !== readSeq.current) return;
    // A failed read keeps what we had.
    if (!error && data) {
      setConfigs(data as RoleSetupRow[]);
      setConfigVersion(v => v + 1);
    }
    setLoaded(true);
  }, [confId]);
  useEffect(() => { void loadConfigs(); }, [loadConfigs]);

  // How many applied for this role (submitted or further), as Settings counts:
  // the header's "N applied" and the builder's caution on rewording.
  const countSeq = useRef(0);
  useEffect(() => {
    const mine = ++countSeq.current;
    void (async () => {
      const client = await getFreshAuthedClient();
      if (!client || mine !== countSeq.current) return;
      const { count, error } = await client
        .from('applications')
        .select('id', { count: 'exact', head: true })
        .eq('conference_id', confId)
        .eq('role', role)
        .in('status', ['submitted', 'accepted', 'assigned', 'checked-in']);
      if (mine !== countSeq.current) return;
      setAppliedCount(error ? null : count ?? 0);
    })();
  }, [confId, role]);

  const config = configs.find(rc => rc.role === role);

  // ── Saving state ────────────────────────────────────────────────────────
  const markStep = useCallback((step: number | null, state: SaveState) => {
    if (!step) return;
    const t = savedTimersRef.current[step];
    if (t) { clearTimeout(t); savedTimersRef.current[step] = null; }
    setStepSaveState(prev => ({ ...prev, [step]: state }));
    if (state === 'saved') {
      savedTimersRef.current[step] = setTimeout(() => {
        setStepSaveState(prev => ({ ...prev, [step]: 'idle' }));
        savedTimersRef.current[step] = null;
      }, 2000);
    }
  }, []);
  useEffect(() => {
    const timers = savedTimersRef.current;
    return () => { for (const t of Object.values(timers)) if (t) clearTimeout(t); };
  }, []);

  function saved() {
    notifySettingsFlagsChanged();
    // A save that lands after the step was left (a question write still in
    // flight) reloads once, straight away.
    if (goneRef.current) { onSavedRef.current?.(); return; }
    if (reloadTimerRef.current) clearTimeout(reloadTimerRef.current);
    reloadTimerRef.current = setTimeout(() => {
      reloadTimerRef.current = null;
      onSavedRef.current?.();
    }, 3000);
  }

  /** A role the conference has no row for yet: the same defaults as Settings'
   *  ensureRoleConfigs, one verified insert (rows counted, the stored row kept). */
  const creatingRef = useRef<Map<string, Promise<boolean>>>(new Map());
  function ensureRole(target: string): Promise<boolean> {
    if (configs.some(rc => rc.role === target)) return Promise.resolve(true);
    if (!(ROLE_ORDER as readonly string[]).includes(target)) return Promise.resolve(false);
    const running = creatingRef.current.get(target);
    if (running) return running;
    const p = createRoleRow(target).finally(() => { creatingRef.current.delete(target); });
    creatingRef.current.set(target, p);
    return p;
  }
  async function createRoleRow(target: string): Promise<boolean> {
    {
      const supabase = await getFreshAuthedClient();
      if (!supabase) {
        notifyErr('Your session has expired, please refresh and sign in again.', 'settings-applications');
        return false;
      }
      const { data, error } = await supabase
        .from('application_role_configs')
        .insert({
          conference_id: confId,
          role: target,
          // Applications never wait for payments (owner, 12 Oct 2026), as in Settings.
          is_enabled: target === 'delegate' || target === 'chair',
          fee_amount: 0,
          fee_currency: conference.fee_currency,
          auto_accept: false,
          payment_timing: 'anytime',
          hide_dashboard_until_paid: false,
          custom_questions: [],
        })
        .select('*');
      if (error || !data || data.length === 0) {
        // Another tab may have made it meanwhile: read what is there before giving up.
        await loadConfigs();
        if (error) notifyErr(friendlyError(error, "Couldn't set this role up. Please try again."), 'settings-applications');
        return false;
      }
      const row = data[0] as RoleSetupRow;
      setConfigs(prev => (prev.some(rc => rc.role === target) ? prev : [...prev, row]));
      setConfigVersion(v => v + 1);
      saved();
      return true;
    }
  }

  /** Resolves true only when the row was really written (rows counted). */
  async function saveRoleConfig(target: string, updates: Partial<RoleSetupRow>, localOnly: Partial<RoleSetupRow> = {}): Promise<boolean> {
    const step = stepForUpdates(updates as Record<string, unknown>);
    const previous = configs;
    setConfigs(prev => prev.map(rc => (rc.role === target ? { ...rc, ...updates, ...localOnly } : rc)));
    clearErr('settings-applications');
    markStep(step, 'saving');

    const supabase = await getFreshAuthedClient();
    if (!supabase) {
      setConfigs(previous);
      notifyErr('Your session has expired, please refresh and sign in again.', 'settings-applications');
      markStep(step, 'idle');
      return false;
    }
    const { data, error } = await supabase
      .from('application_role_configs')
      .update(updates)
      .eq('conference_id', confId)
      .eq('role', target)
      .select('id, applications_open_at, applications_close_at, fee_phases, is_enabled');
    if (error || !data || data.length === 0) {
      setConfigs(previous);
      notifyErr(error ? friendlyError(error, "Couldn't save this role. Please try again.") : "Couldn't save, that role config wasn't found.", 'settings-applications');
      markStep(step, 'idle');
      return false;
    }
    // Show what the database stored (the timeline trigger may move a date, and
    // a closing date already past switches the role off in the same write).
    const row = data[0] as Pick<RoleSetupRow, 'applications_open_at' | 'applications_close_at' | 'fee_phases' | 'is_enabled'>;
    setConfigs(prev => prev.map(rc => (rc.role === target
      ? {
          ...rc,
          applications_open_at: row.applications_open_at,
          applications_close_at: row.applications_close_at,
          fee_phases: row.fee_phases,
          ...(typeof row.is_enabled === 'boolean' ? { is_enabled: row.is_enabled } : {}),
        }
      : rc)));
    markStep(step, 'saved');
    saved();
    return true;
  }

  function saveTimeline(target: string, change: Partial<TimelineInput>, where: 'window' | 'phases'): boolean {
    const current = configs.find(rc => rc.role === target);
    if (!current) return false;
    const plan = planTimeline(current, change, timelineCtx);
    if (!plan.ok) {
      setTimelineMsg({ role: target, where, kind: 'error', text: plan.text });
      // The uncontrolled fields remount on what is stored, not the refused value.
      setConfigVersion(v => v + 1);
      return false;
    }
    setTimelineMsg(plan.note ? { role: target, where, kind: 'info', text: plan.note } : null);
    void saveRoleConfig(target, plan.updates, plan.localOnly);
    return true;
  }

  /** The switch ON after the closing date passed does not flip it (the hourly
   *  job would switch it off again): Dates asks for a new closing date first. */
  function handleRoleToggle(target: string, next: boolean) {
    const cfg = configs.find(rc => rc.role === target);
    if (next && closedByDate(cfg, Date.now())) {
      setClosedAsk(target);
      document.getElementById('step-when')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    void saveRoleConfig(target, { is_enabled: next });
  }

  async function copyPhasesInto(target: string, sourceRole: string) {
    const source = configs.find(rc => rc.role === sourceRole);
    if (!source || copyBusy) return;
    setCopyBusy(true);
    clearErr('settings-applications');
    const patch = { fee_phases: source.fee_phases ?? [], fee_amount: source.fee_amount, fee_currency: source.fee_currency };
    const previous = configs;
    setConfigs(prev => prev.map(rc => (rc.role === target ? { ...rc, ...patch } : rc)));
    const supabase = await getFreshAuthedClient();
    if (!supabase) {
      setConfigs(previous);
      setCopyBusy(false);
      notifyErr('Your session has expired, please refresh and sign in again.', 'settings-applications');
      return;
    }
    const { data, error } = await supabase
      .from('application_role_configs')
      .update(patch)
      .eq('conference_id', confId)
      .in('role', [target])
      .select('role, applications_open_at, applications_close_at, fee_phases');
    setCopyBusy(false);
    if (error || !data || data.length === 0) {
      setConfigs(previous);
      notifyErr(error ? friendlyError(error, "Couldn't copy those phases across.") : "Couldn't copy those phases across.", 'settings-applications');
      return;
    }
    const stored = new Map((data as Pick<RoleSetupRow, 'role' | 'applications_open_at' | 'applications_close_at' | 'fee_phases'>[]).map(r => [r.role, r]));
    setConfigs(prev => prev.map(rc => {
      const r = stored.get(rc.role);
      return r ? { ...rc, applications_open_at: r.applications_open_at, applications_close_at: r.applications_close_at, fee_phases: r.fee_phases } : rc;
    }));
    setConfigVersion(v => v + 1);
    saved();
    notifyOk(`Copied ${rolePossessive(sourceRole)} prices`, 'settings-copy');
  }

  // ── Questions ───────────────────────────────────────────────────────────
  const [blocksBlocked, setBlocksBlocked] = useState('');
  const [formVersion, setFormVersion] = useState(0);
  const blocksPendingRef = useRef<Map<string, FormBlock[]>>(new Map());
  const blocksTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blocksChainRef = useRef<Promise<void>>(Promise.resolve());
  const flushRef = useRef<(r?: string) => void>(NOOP);

  // Special fees built on this role's questions: the builder warns before a
  // Delete removes the fee. A failed read (or no Financials access) is {}.
  const [feeQuestions, setFeeQuestions] = useState<Record<string, string[]>>({});
  const [feeDeleteAsk, setFeeDeleteAsk] = useState<FeeDeleteAsk | null>(null);
  const [feeReadTick, setFeeReadTick] = useState(0);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const map: Record<string, string[]> = {};
      try {
        const c = await getFreshAuthedClient();
        const { data, error } = c ? await c.rpc('special_fees_list', { p_conference_id: confId }) : { data: null, error: true };
        type Fee = { name: string; role?: string; roles?: string[]; targets?: { kind: string; question_id?: string }[] };
        const d = (data ?? {}) as { ok?: boolean; fees?: Fee[] };
        if (!error && d.ok === true) {
          for (const f of d.fees ?? []) {
            if (f.role !== role && !(Array.isArray(f.roles) && f.roles.includes(role))) continue;
            for (const t of f.targets ?? []) {
              if (t.kind !== 'answer' || !t.question_id) continue;
              const names = (map[t.question_id] ??= []);
              if (!names.includes(f.name)) names.push(f.name);
            }
          }
        }
      } catch { /* {}: no warning; the database still removes the fee */ }
      if (!cancelled) setFeeQuestions(map);
    })();
    return () => { cancelled = true; };
  }, [confId, role, feeReadTick]);

  function persistBlocks(target: string) {
    const pending = blocksPendingRef.current.get(target);
    if (!pending) return;
    blocksPendingRef.current.delete(target);
    blocksChainRef.current = blocksChainRef.current.then(async () => {
      const supabase = await getFreshAuthedClient();
      if (!supabase) {
        markStep(3, 'idle');
        notifyErr('Your session has expired, please refresh and sign in again.', 'settings-applications');
        return;
      }
      const { data, error } = await supabase
        .from('application_role_configs')
        .update({ custom_questions: pending })
        .eq('conference_id', confId)
        .eq('role', target)
        .select('id');
      if (error || !data || data.length === 0) {
        markStep(3, 'idle');
        notifyErr('Could not save your questions. Reloading the latest saved version.', 'settings-applications');
        void loadConfigs();
        return;
      }
      markStep(3, 'saved');
      setFeeReadTick(n => n + 1);
      saved();
    });
  }

  function flushBlocks(target: string = role) {
    if (blocksTimerRef.current) {
      clearTimeout(blocksTimerRef.current);
      blocksTimerRef.current = null;
    }
    persistBlocks(target);
  }
  useEffect(() => { flushRef.current = flushBlocks; });

  // Role changed or unmounting: write the role that was being edited.
  useEffect(() => {
    const r = role;
    return () => { flushRef.current(r); };
  }, [role]);
  // The refusal names a question on the role being edited.
  useEffect(() => { setBlocksBlocked(''); setFeeDeleteAsk(null); }, [role]);

  function handleBlocksChange(next: FormBlock[]) {
    const target = role;
    setConfigs(prev => prev.map(rc => (rc.role === target ? { ...rc, custom_questions: next } : rc)));
    clearErr('settings-applications');
    const refusal = blocksRefusal(next);
    if (refusal) {
      setBlocksBlocked(refusal);
      markStep(3, 'idle');
      return;
    }
    setBlocksBlocked('');
    blocksPendingRef.current.set(target, next);
    markStep(3, 'saving');
    if (blocksTimerRef.current) clearTimeout(blocksTimerRef.current);
    blocksTimerRef.current = setTimeout(() => {
      blocksTimerRef.current = null;
      persistBlocks(target);
    }, 400);
  }

  function copyQuestionsInto(target: string, sourceRole: string) {
    const next = copiedQuestionBlocks(
      configs.find(rc => rc.role === sourceRole)?.custom_questions,
      configs.find(rc => rc.role === target)?.custom_questions,
    );
    if (target === role && blocksTimerRef.current) {
      clearTimeout(blocksTimerRef.current);
      blocksTimerRef.current = null;
    }
    setBlocksBlocked('');
    setConfigs(prev => prev.map(rc => (rc.role === target ? { ...rc, custom_questions: next } : rc)));
    blocksPendingRef.current.set(target, next);
    markStep(3, 'saving');
    persistBlocks(target);
    setFormVersion(v => v + 1);
  }

  async function handleCopyFrom(what: 'price' | 'questions' | 'window', sourceRole: string) {
    const target = role;
    if (target === sourceRole) return;
    const targetCfg = configs.find(rc => rc.role === target);
    const sourceCfg = configs.find(rc => rc.role === sourceRole);
    if (!targetCfg || !sourceCfg) return;
    const { confirmed } = await confirm(copyConfirmText(what, target, sourceRole, sourceCfg));
    if (!confirmed) return;
    if (what === 'price') {
      await copyPhasesInto(target, sourceRole);
    } else if (what === 'questions') {
      copyQuestionsInto(target, sourceRole);
      notifyOk(`Copied ${rolePossessive(sourceRole)} questions`, 'settings-copy');
    } else {
      saveTimeline(target, {
        applications_open_at: sourceCfg.applications_open_at,
        applications_close_at: sourceCfg.applications_close_at,
      }, 'window');
      setConfigVersion(v => v + 1);
    }
  }

  // ── Final message ───────────────────────────────────────────────────────
  const [msgInput, setMsgInput] = useState('');
  const [labelInput, setLabelInput] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [linkError, setLinkError] = useState('');
  const syncedRoleRef = useRef<string | null>(null);
  const msgRef = useRef('');
  const labelRef = useRef('');
  const urlRef = useRef('');
  const afterTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const afterFlushRef = useRef<(() => void) | null>(null);

  // Resync from the stored row only when the role changes, never while typing;
  // a pending save is written for the role it belongs to first.
  useEffect(() => {
    if (syncedRoleRef.current === role) return;
    if (afterTimerRef.current) {
      clearTimeout(afterTimerRef.current);
      afterTimerRef.current = null;
      afterFlushRef.current?.();
    }
    if (!config) return;
    syncedRoleRef.current = role;
    const message = config.submission_message ?? '';
    const label = config.submission_link_label ?? '';
    const url = config.submission_link_url ?? '';
    setMsgInput(message); setLabelInput(label); setUrlInput(url);
    msgRef.current = message; labelRef.current = label; urlRef.current = url;
    setLinkError('');
  }, [role, config]);

  // Leaving the step writes a message still waiting on its debounce.
  useEffect(() => () => {
    if (afterTimerRef.current) {
      clearTimeout(afterTimerRef.current);
      afterTimerRef.current = null;
      afterFlushRef.current?.();
    }
  }, []);

  function scheduleAfterSave() {
    if (afterTimerRef.current) clearTimeout(afterTimerRef.current);
    const target = role;
    const run = () => {
      afterTimerRef.current = null;
      afterFlushRef.current = null;
      const clamped = clampSubmission(msgRef.current, labelRef.current, urlRef.current);
      if ('error' in clamped) {
        setLinkError(clamped.error);
        return;
      }
      setLinkError('');
      void saveRoleConfig(target, clamped.updates);
    };
    afterFlushRef.current = run;
    afterTimerRef.current = setTimeout(run, 800);
  }

  // ── The sheet's props ───────────────────────────────────────────────────
  const states = Object.values(stepSaveState);
  const copy = copySourcesFor(configs, role, conference.fee_currency ?? '', nowMs);
  const sheet: RoleSheetProps = {
    inline: true,
    conference,
    role,
    config,
    now: nowMs,
    appliedCount,
    configVersion,
    saveState: states.includes('saving') ? 'saving' : states.includes('saved') ? 'saved' : 'idle',
    timelineCtx,
    timelineMsg: timelineMsg?.role === role ? timelineMsg : null,
    initialStep: null,
    closedNotice: closedAsk === role && config && closedByDate(config, nowMs)
      ? `This role closed on ${shortDate(config.applications_close_at, nowMs)}. Move the closing date, then switch it on`
      : null,
    onClose: NOOP,
    onRemove: NOOP,
    onSave: (updates) => {
      if ((updates as Partial<RoleSetupRow>).is_enabled === true && Object.keys(updates).length === 1) { handleRoleToggle(role, true); return; }
      void saveRoleConfig(role, updates as Partial<RoleSetupRow>);
    },
    onSaveTimeline: (change, where) => { saveTimeline(role, change, where); },
    onUpdatePhase: (phases: FeePhase[], idx: number, patch: Partial<FeePhase>) => { saveTimeline(role, { fee_phases: linkPhases(phases, idx, patch) }, 'phases'); },
    copySources: { price: copy.price, window: copy.window, questions: copy.questions },
    onCopyFrom: (what, from) => { void handleCopyFrom(what, from); },
    feeDeleteAsk,
    formSlot: (
      <RoleQuestionsSlot
        refusal={blocksBlocked}
        builderKey={`${role}-${formVersion}`}
        blocks={normalizeBlocks(config?.custom_questions ?? [])}
        onChange={handleBlocksChange}
        hasApplications={(appliedCount ?? 0) > 0}
        conferenceId={confId}
        feeQuestions={feeQuestions}
        onFeeDeleteAsk={setFeeDeleteAsk}
      />
    ),
    afterSlot: (
      <RoleAfterFields
        message={msgInput}
        label={labelInput}
        url={urlInput}
        error={linkError}
        onMessage={(v) => { msgRef.current = v; setMsgInput(v); scheduleAfterSave(); }}
        onLabel={(v) => { labelRef.current = v; setLabelInput(v); scheduleAfterSave(); }}
        onUrl={(v) => { urlRef.current = v; setUrlInput(v); scheduleAfterSave(); }}
      />
    ),
  };

  return { configs, loaded, sheet, confirmModal, ensureRole };
}
