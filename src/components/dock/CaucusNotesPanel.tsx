'use client';

// ─────────────────────────────────────────────────────────────────────────────
// src/components/dock/CaucusNotesPanel.tsx
//
// NOTES ON DELEGATIONS DURING AN UNMODERATED CAUCUS (Dec 2026, owner: "when an unmod is going
// on add a field where chairs can still type and add comments, will appear in history too" and
// "during an unmod a commenter can choose delegates and write comments on them").
//
// An unmoderated caucus has no speaker, so the dock's speech cards have nothing to hang a note
// on. While one runs (never a Consultation of the Whole, which keeps its floor-holder cards)
// the dock shows this panel: choose a delegation, write, save; as many as you like. Each note
// is a `feedback` row with `level = 'caucus'` (src/lib/feedbackEdit.ts `insertCaucusNote`), so
// nothing that reads speech notes or ratings ever sees it, and History files it inside the
// unmoderated segment (`attachCaucusNotes`). A note carries no points and no ratings.
//
// POINTS FROM HERE (3 Dec 2026, owner: "in unmods when writing a comment add the option of adding
// or removing points directly from there"). Under the note row a small minus / plus and an Apply
// points button write ONE `manual-award` / `manual-deduct` ledger row for the chosen delegation,
// exactly what the scoreboard's ManualAdjust writes (`logEvent`, absolute `value`, the chair in
// `by`, parkable with a client uuid through `insertLogRows`). Its note is the comment being
// written, or the unmoderated caucus's name when the box is empty. Saving a note and applying
// points are independent: either works alone, and neither clears the other. The result is
// confirmed with the session's glass pill; the row itself shows on the scoreboard and in History.
// The panel only mounts while the session has not ended or been suspended (FeedbackLogPanel).
//
// WRITES. A save is optimistic: the note appears at once, then the insert is sent with a
// client-chosen id (23505 = it already landed), retried twice with backoff, and a note that
// still did not land says so and offers Try again; what was typed is never lost. Only the
// author edits a note (`updateFeedbackContent` is conditional on `chair_name`, row-counted),
// in place, Enter or blur saves, Escape cancels, an EMPTY box is a cancel and never a write.
// Nothing here touches the committee or the settings (RULE 5 / 12).
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Minus, Plus, Users } from 'lucide-react';
import { SeatCircleFlag } from '@/components/CircleFlag';
import SeatName from '@/components/SeatName';
import DelegationPicker from '@/components/dock/DelegationPicker';
import { getCountryDisplayName } from '@/lib/countries';
import { useLanguage, useT } from '@/contexts/LanguageContext';
import { insertCaucusNote, updateFeedbackContent } from '@/lib/feedbackEdit';
import { logEvent } from '@/lib/committeeService';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { newRowId } from '@/lib/offlineResilience';
import { serverNowIso } from '@/lib/serverClock';
import type { FeedbackEntry } from '@/lib/committeeService';

type Status = 'pending' | 'failed' | 'saved';
interface LocalNote { id: string; country: string; content: string; spokenAt: string; status: Status }

const RETRIES = 2;
/** The same step limit and reason length as the scoreboard's Adjust points. */
const POINTS_LIMIT = 99;
const REASON_MAX = 120;
const when = (iso: string | null | undefined) => (iso ? Date.parse(iso) : NaN);

export default function CaucusNotesPanel({ committeeId, code, chairSuffix, chairName, topic, delegations, since, serverRows }: {
  committeeId: string;
  code: string;
  chairSuffix?: string;
  chairName: string;
  /** The caucus purpose, kept on each note for the scoreboard's metadata line. */
  topic: string;
  /** Every delegation of the room (stored names). */
  delegations: string[];
  /** When this caucus began (ISO), so notes of an earlier one are not listed. '' = no cut-off. */
  since: string;
  /** Every `level = 'caucus'` row the dock last read, every chair's. */
  serverRows: FeedbackEntry[];
}) {
  const t = useT();
  const { language } = useLanguage();
  const [country, setCountry] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [delta, setDelta] = useState(0);
  const [picking, setPicking] = useState(false);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  // Notes written on this device and not yet confirmed by a read, plus edits made in place.
  const [local, setLocal] = useState<Record<string, LocalNote>>({});
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [editFailed, setEditFailed] = useState<string | null>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const accessRef = useRef({ code, chairSuffix, chairName, committeeId, topic });
  useEffect(() => { accessRef.current = { code, chairSuffix, chairName, committeeId, topic }; });

  const sinceMs = when(since);
  const rows = useMemo(() => {
    const byId = new Map<string, { id: string; country: string; chairName: string; content: string; at: number; status: Status }>();
    for (const r of serverRows) {
      const at = when(r.spokenAt) || when(r.createdAt);
      if (Number.isFinite(sinceMs) && Number.isFinite(at) && at < sinceMs) continue;
      if (!r.content.trim()) continue;
      byId.set(r.id, { id: r.id, country: r.country, chairName: r.chairName, content: r.content, at, status: 'saved' });
    }
    for (const n of Object.values(local)) {
      if (n.status === 'saved' && byId.has(n.id)) continue;
      // A note still unconfirmed (or failed) wins over a read that has not seen it yet.
      byId.set(n.id, { id: n.id, country: n.country, chairName, content: n.content, at: when(n.spokenAt), status: n.status });
    }
    return [...byId.values()]
      .map((r) => (edits[r.id] !== undefined && r.chairName === chairName ? { ...r, content: edits[r.id] } : r))
      .sort((a, b) => (b.at || 0) - (a.at || 0));
  }, [serverRows, local, edits, sinceMs, chairName]);

  const setStatus = (id: string, status: Status) => {
    if (!mounted.current) return;
    setLocal((prev) => (prev[id] ? { ...prev, [id]: { ...prev[id], status } } : prev));
  };

  const send = async (n: LocalNote, attempt = 0): Promise<void> => {
    const a = accessRef.current;
    const r = await insertCaucusNote({
      id: n.id, committeeId: a.committeeId, country: n.country, chairName: a.chairName,
      content: n.content, topic: a.topic || null, spokenAt: n.spokenAt,
    }, a.code, a.chairSuffix);
    if (r !== 'error') { setStatus(n.id, 'saved'); return; }
    if (attempt < RETRIES) {
      await new Promise((res) => setTimeout(res, 1500 * 2 ** attempt));
      return send(n, attempt + 1);
    }
    setStatus(n.id, 'failed');
  };

  const save = () => {
    const body = text.trim();
    // An empty box (or no delegation chosen) is never a write.
    if (!country || !body) return;
    const n: LocalNote = { id: newRowId(), country, content: body, spokenAt: serverNowIso(), status: 'pending' };
    setLocal((prev) => ({ ...prev, [n.id]: n }));
    setText('');
    void send(n);
  };

  const retry = (id: string) => {
    const n = local[id];
    if (!n) return;
    const next = { ...n, status: 'pending' as Status };
    setLocal((prev) => ({ ...prev, [id]: next }));
    void send(next);
  };

  // One commit per edit: Enter and the blur that follows it must not both write.
  const editDone = useRef(true);
  const startEdit = (id: string, content: string) => {
    setDraft(content);
    setEditFailed(null);
    editDone.current = false;
    setEditing(id);
  };
  const cancelEdit = () => { editDone.current = true; setEditing(null); setEditFailed(null); };
  const commitEdit = async (id: string, current: string) => {
    if (editDone.current) return;
    const next = draft.trim();
    if (!next || next === current.trim()) { cancelEdit(); return; }
    const a = accessRef.current;
    setEdits((prev) => ({ ...prev, [id]: next }));
    cancelEdit();
    const ok = await updateFeedbackContent(id, a.chairName, next, a.code, a.chairSuffix).catch(() => false);
    if (ok || !mounted.current) return;
    setEdits((prev) => { const n = { ...prev }; delete n[id]; return n; });
    setEditFailed(id);
  };

  const bump = (by: number) => setDelta((d) => Math.max(-POINTS_LIMIT, Math.min(POINTS_LIMIT, d + by)));
  const applyPoints = async () => {
    if (!country || delta === 0) return;
    const a = accessRef.current;
    const change = delta;
    const who = country;
    const by = a.chairName.trim();
    // The comment being written is the reason; with an empty box the caucus's name stands in.
    const note = (text.trim() || t('sb_hist_seg_unmoderated')).slice(0, REASON_MAX);
    const event = {
      country: who,
      type: (change < 0 ? 'manual-deduct' : 'manual-award') as 'manual-deduct' | 'manual-award',
      value: Math.abs(change), note,
      ...(by ? { by } : {}),
    };
    setDelta(0);
    const ok = await logEvent(a.committeeId, event, a.code, a.chairSuffix).catch(() => false);
    if (ok) {
      notifyOk(t('fb_cn_points_done', { points: change > 0 ? `+${change}` : String(change), country: getCountryDisplayName(who, language) }), 'caucus-points');
    } else {
      notifyErr(t('fb_cn_points_failed'), 'caucus-points');
    }
  };

  const label = country ? getCountryDisplayName(country, language) : '';

  return (
    <div
      className="mx-6 mt-2 shrink-0 rounded-[18px] bg-white px-4 py-3"
      style={{ border: '1px solid rgba(221,212,192,0.85)', boxShadow: '0 3px 12px rgba(28,20,16,0.07)' }}
    >
      <div className="flex items-center gap-2" style={{ color: '#1B3828' }}>
        <Users size={14} strokeWidth={2.4} aria-hidden className="shrink-0" />
        <span className="text-[11px] font-black uppercase tracking-wider">{t('fb_cn_title')}</span>
      </div>

      <div className="mt-2 flex items-start gap-2">
        <button
          ref={setAnchor}
          type="button"
          onClick={() => setPicking((v) => !v)}
          aria-haspopup="dialog"
          aria-expanded={picking}
          className="flex w-[168px] shrink-0 items-center gap-2 rounded-lg px-2.5 py-2 text-start focus:outline-none"
          style={{ backgroundColor: '#FAF8F3', border: '1px solid #EDE7D8', cursor: 'pointer' }}
        >
          {country ? (
            <>
              <SeatCircleFlag country={country} size={20} decorative className="shrink-0" />
              <SeatName name={label} max={14} className="min-w-0 flex-1 text-[13px] font-semibold leading-tight" style={{ color: '#1C1410' }} />
            </>
          ) : (
            <span className="min-w-0 flex-1 text-[13px] font-semibold leading-tight" style={{ color: '#6A5A4A' }}>{t('fb_cn_choose')}</span>
          )}
          <ChevronDown size={13} aria-hidden className="shrink-0" style={{ color: '#6A5A4A' }} />
        </button>
        <textarea
          value={text}
          rows={2}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save(); } }}
          placeholder={t('fb_cn_placeholder')}
          aria-label={t('fb_cn_placeholder')}
          className="min-w-0 flex-1 resize-none rounded-lg px-3 py-2 text-sm outline-none"
          style={{ color: '#1C1410', backgroundColor: '#FAF8F3', border: '1px solid #EDE7D8', minHeight: 54 }}
        />
        <button
          type="button"
          onClick={save}
          disabled={!country || !text.trim()}
          className="shrink-0 rounded-lg px-3 py-2 text-[13px] font-bold focus:outline-none disabled:opacity-40"
          style={{ backgroundColor: '#1B3828', color: '#FAF8F3', cursor: !country || !text.trim() ? 'default' : 'pointer' }}
        >
          {t('fb_cn_save')}
        </button>
      </div>
      {/* Points for the chosen delegation: independent of the note above. */}
      <div className="mt-2 flex items-center gap-2" style={{ opacity: country ? 1 : 0.55 }}>
        <span className="text-[12px] font-bold" style={{ color: '#1B3828' }}>{t('sb_adjust_label')}</span>
        <button
          type="button"
          onClick={() => bump(-1)}
          disabled={!country}
          aria-label={t('sb_adjust_less')}
          title={t('sb_adjust_less')}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.96]"
          style={{ border: 'none', cursor: country ? 'pointer' : 'default', backgroundColor: 'rgba(139,32,32,0.09)', color: '#8B2020' }}
        >
          <Minus size={14} strokeWidth={2.6} aria-hidden />
        </button>
        <span
          aria-live="polite"
          className="min-w-[34px] text-center text-[14px] font-extrabold"
          style={{ fontVariantNumeric: 'tabular-nums', color: delta > 0 ? '#1B3828' : delta < 0 ? '#8B2020' : '#6A5A4A' }}
        >
          {delta > 0 ? `+${delta}` : delta}
        </span>
        <button
          type="button"
          onClick={() => bump(1)}
          disabled={!country}
          aria-label={t('sb_adjust_more')}
          title={t('sb_adjust_more')}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.96]"
          style={{ border: 'none', cursor: country ? 'pointer' : 'default', backgroundColor: '#1B3828', color: '#EED98A' }}
        >
          <Plus size={14} strokeWidth={2.6} aria-hidden />
        </button>
        {delta !== 0 && country && (
          <button
            type="button"
            onClick={() => { void applyPoints(); }}
            className="shrink-0 rounded-full px-3.5 py-1.5 text-[12px] font-extrabold focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.96]"
            style={{ border: 'none', cursor: 'pointer', backgroundColor: '#EED98A', color: '#1B3828' }}
          >
            {t('fb_cn_points_apply')}
          </button>
        )}
      </div>
      {picking && (
        <DelegationPicker
          anchor={anchor}
          options={delegations}
          onPick={(c) => { if (c !== country) setDelta(0); setCountry(c); setPicking(false); }}
          onClose={() => setPicking(false)}
          placeholder={t('fb_cn_choose')}
        />
      )}

      {rows.length > 0 && (
        <ul className="m-0 mt-2.5 max-h-[168px] list-none overflow-y-auto p-0" style={{ borderTop: '1px solid rgba(27,56,40,0.1)' }}>
          {rows.map((r) => {
            const mine = r.chairName === chairName;
            const isEditing = editing === r.id;
            return (
              <li key={r.id} className="flex items-start gap-2.5 py-1.5" style={{ borderBottom: '1px solid rgba(27,56,40,0.06)' }}>
                <SeatCircleFlag country={r.country} size={20} decorative className="mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <SeatName name={getCountryDisplayName(r.country, language)} max={22} className="text-[12px] font-bold leading-tight" style={{ color: '#1C1410' }} />
                  {isEditing ? (
                    <textarea
                      autoFocus
                      value={draft}
                      rows={2}
                      aria-label={t('sb_note_edit_label')}
                      onChange={(e) => setDraft(e.target.value)}
                      onBlur={() => { void commitEdit(r.id, r.content); }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void commitEdit(r.id, r.content); }
                        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelEdit(); }
                      }}
                      className="mt-0.5 w-full resize-none rounded-md px-2 py-1 text-[12.5px] outline-none"
                      style={{ color: '#1C1410', backgroundColor: '#FAF8F3', border: '1px solid #EDE7D8' }}
                    />
                  ) : (
                    <p
                      role={mine && r.status === 'saved' ? 'button' : undefined}
                      tabIndex={mine && r.status === 'saved' ? 0 : undefined}
                      title={mine && r.status === 'saved' ? t('sb_note_edit_hint') : undefined}
                      onClick={mine && r.status === 'saved' ? () => startEdit(r.id, r.content) : undefined}
                      onKeyDown={mine && r.status === 'saved' ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); startEdit(r.id, r.content); } } : undefined}
                      className="m-0 text-[12.5px] leading-snug focus:outline-none"
                      style={{ color: '#1C1410', cursor: mine && r.status === 'saved' ? 'text' : 'default', overflowWrap: 'anywhere' }}
                    >
                      {r.content}
                      {!mine && r.chairName ? <span style={{ color: '#6A5A4A', fontSize: 11 }}>{` · ${r.chairName}`}</span> : null}
                    </p>
                  )}
                  {r.status === 'failed' && (
                    <p role="status" className="m-0 mt-0.5 text-[11px]" style={{ color: '#8B2020' }}>
                      {t('fb_cn_failed')}{' '}
                      <button type="button" onClick={() => retry(r.id)} className="font-bold underline focus:outline-none" style={{ color: '#8B2020', cursor: 'pointer' }}>
                        {t('fb_cn_retry')}
                      </button>
                    </p>
                  )}
                  {editFailed === r.id && <p role="status" className="m-0 mt-0.5 text-[11px]" style={{ color: '#8B2020' }}>{t('sb_note_save_failed')}</p>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
