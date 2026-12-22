'use client';
// Gavelling Crisis: the small pieces of Crisis Command (header, status strip, approvals, resources, news).

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import { CalendarClock, ClipboardCheck, Newspaper, Pause, Pencil, Play, Users } from 'lucide-react';
import Portal from '@/components/Portal';
import { DatePicker } from '@/components/DatePicker';
import GSelect from '@/components/GSelect';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { crisisError, patchCrisis, publishNews, rejectPressRelease, setCabinetDirectivesOpen, type CrisisRef } from '@/lib/crisis/api';
import type { Cabinet, Crisis, Member, News } from '@/lib/crisis/types';
import { Btn, Card, CardTitle, CK, cabinetTint, fieldStyle, scenarioLabel, Segmented, Skeleton, agoLabel } from '../../crisisKit';
import NewsComposerDialog from './NewsComposerDialog';
import { TryAsButton } from './TryAsPanel';
import { HoverHint } from '@/components/HoverHint';

// ─────────── Shared bits ───────────

type LinkTone = 'ghost' | 'red' | 'green';

/** A link that looks like a crisis button (navigation is a link, not a button). */
export function LinkBtn({ href, tone = 'ghost', icon, children, newTab, style, title }: {
  href: string; tone?: LinkTone; icon?: ReactNode; children: ReactNode; newTab?: boolean; style?: CSSProperties; title?: string;
}) {
  const bg: Record<LinkTone, string> = { ghost: CK.card, red: CK.redBtn, green: CK.greenBtn };
  const color: Record<LinkTone, string> = { ghost: CK.forest, red: '#FFF4E6', green: '#FFFFFF' };
  const ring = tone === 'ghost' ? `inset 0 0 0 1px ${CK.hair}` : CK.shadowSm;
  return (
    <HoverHint text={title ?? ''}><Link
      href={href}
      {...(newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      className="inline-flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.97] transition-transform"
      style={{
        borderRadius: 9, padding: '5px 10px', fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', textDecoration: 'none',
        background: bg[tone], color: color[tone], boxShadow: ring, fontFamily: CK.font, ...style,
      }}
    >
      {icon}
      {children}
    </Link></HoverHint>
  );
}

export function EmptyLine({ children }: { children: ReactNode }) {
  return <p style={{ margin: '4px 0 0', fontSize: 13, color: CK.inkSoft }}>{children}</p>;
}

const ago = agoLabel;

// ─────────── Header and status strip ───────────
// One compact row. Editing the date or pausing directives opens a small pop-over, so the strip
// never changes shape while it is edited.

const STRIP_BTN: CSSProperties = {
  border: 0, borderRadius: 8, padding: '3px 8px', fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap',
  background: 'rgba(255,255,255,0.12)', color: '#FFF4E6', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.24)', fontFamily: CK.font,
  display: 'inline-flex', alignItems: 'center', gap: 4,
};

function StripCell({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="cmd-cell" style={{ padding: '6px 14px', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 1, minWidth: 0 }}>
      <span style={{ fontSize: 11, fontWeight: 700, color: 'rgba(255,232,214,0.78)', display: 'flex', alignItems: 'center', gap: 5 }}>{icon}{label}</span>
      {children}
    </div>
  );
}

const ACCENT_FONT = "'Playfair Display', Georgia, serif";

/** A small floating panel under a button, through Portal at fixed coordinates. Escape and a click outside close it. */
function Popover({ anchor, onClose, width = 320, label, children }: { anchor: DOMRect; onClose: () => void; width?: number; label: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('[data-gsel-popover]')) closeRef.current(); };
    const onDown = (e: MouseEvent) => {
      const t = e.target as Element | null;
      if (!t || box.current?.contains(t)) return;
      // The date picker's calendar and the dropdowns inside it portal their own panels.
      if (t.closest?.('[data-gsel-popover], [style*="z-index: 9999"]')) return;
      closeRef.current();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDown); };
  }, []);
  const vw = typeof window === 'undefined' ? 1280 : window.innerWidth;
  const w = Math.min(width, vw - 16);
  const left = Math.max(8, Math.min(anchor.left, vw - w - 8));
  return (
    <Portal>
      <div
        ref={box}
        role="dialog"
        aria-label={label}
        style={{
          position: 'fixed', left, top: anchor.bottom + 8, width: w, zIndex: 300, background: CK.card, borderRadius: 16, padding: 14, fontFamily: CK.font, color: CK.ink,
          boxShadow: '0 18px 44px rgba(58,14,15,0.28), 0 0 0 1px rgba(110,30,30,0.1)',
        }}
      >
        {children}
      </div>
    </Portal>
  );
}

export function CommandHeader({ crisis, cref, logoUrl, members, cabinets = [], now, onChanged, extra, backroom = false, openDateTick = 0 }: {
  crisis: Crisis; cref: CrisisRef; /** No longer drawn (no eyebrow line above the name); callers may still pass it. */ acronym?: string; logoUrl: string | null; members: Member[]; cabinets?: Cabinet[]; now: number; onChanged: () => void;
  /** The backroomer's dashboard: the same strip, read only (no date edit, no pause or open, no Try as). */
  backroom?: boolean;
  /** Buttons after the status strip (Statistics). */
  extra?: ReactNode;
  /** Command's set-up checklist: each time this number goes up the in-world date pop-over opens. */
  openDateTick?: number;
}) {
  const [pop, setPop] = useState<{ kind: 'date' | 'pause'; rect: DOMRect } | null>(null);
  const [draftAt, setDraftAt] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'date' | 'open' | null>(null);
  // Pausing: every cabinet (the default) or just one. The choice only exists when the crisis has more than one cabinet.
  const [scope, setScope] = useState<'all' | 'one'>('all');
  const [cabId, setCabId] = useState('');
  const many = cabinets.length > 1;
  const pausedCabs = cabinets.filter((c) => c.directives_open === false);
  const openCabs = cabinets.filter((c) => c.directives_open !== false);

  // Online counts only people who can sign in at all (an account or a personal code), so the total is not padded with empty seats.
  const { online, canSignIn } = useMemo(() => {
    const people = members.filter((m) => m.user_id || m.access_code);
    return { online: people.filter((m) => m.last_seen_at && now - new Date(m.last_seen_at).getTime() <= 3 * 60_000).length, canSignIn: people.length };
  }, [members, now]);

  // No year after the crisis name (owner, 14 Dec 2026): the in-world date beside it already says it.
  const shownName = crisis.name.replace(/[\s,;:\-\u2013(]*\b(?:1[0-9]{3}|20[0-9]{2})\)?\s*$/, '').trim() || crisis.name.trim();
  const words = shownName.split(/\s+/);
  const last = words.length > 1 ? words[words.length - 1] : '';
  const lead = words.length > 1 ? words.slice(0, -1).join(' ') : shownName;

  const dateBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!openDateTick) return;
    const t = window.setTimeout(() => {
      const el = dateBtn.current;
      if (el) { setDraftAt((crisis.scenario_at ?? '').slice(0, 16)); setPop({ kind: 'date', rect: el.getBoundingClientRect() }); }
    }, 0);
    return () => window.clearTimeout(t);
  }, [openDateTick]); // eslint-disable-line react-hooks/exhaustive-deps
  const openDate = (el: HTMLElement) => { setDraftAt((crisis.scenario_at ?? '').slice(0, 16)); setPop({ kind: 'date', rect: el.getBoundingClientRect() }); };
  const openPause = (el: HTMLElement) => { setNote(''); setScope('all'); setCabId(openCabs[0]?.id ?? ''); setPop({ kind: 'pause', rect: el.getBoundingClientRect() }); };

  const saveDate = async () => {
    if (!draftAt || busy) return;
    setBusy('date');
    try {
      await patchCrisis(cref, { scenario_at: draftAt });
      setPop(null);
      notifyOk('Date saved', 'crisis-command');
      onChanged();
    } catch (e) { notifyErr(crisisError(e, 'Could not save the date.'), 'crisis-command'); }
    finally { setBusy(null); }
  };

  const setOpen = async (open: boolean) => {
    if (busy) return;
    setBusy('open');
    try {
      await patchCrisis(cref, open ? { directives_open: true, directives_paused_note: null } : { directives_open: false, directives_paused_note: note.trim() || null });
      setPop(null); setNote('');
      notifyOk(open ? 'Directives are open' : 'Directives are paused', 'crisis-command');
      onChanged();
    } catch (e) { notifyErr(crisisError(e, 'Could not change that.'), 'crisis-command'); }
    finally { setBusy(null); }
  };

  /** Pauses or reopens ONE cabinet; the crisis-wide switch is not touched. */
  const setCabinetOpen = async (cab: Cabinet, open: boolean) => {
    if (busy) return;
    setBusy('open');
    try {
      await setCabinetDirectivesOpen(cref, cab.id, open, note);
      setPop(null); setNote('');
      notifyOk(open ? `Directives are open for ${cab.name}` : `Directives are paused for ${cab.name}`, 'crisis-command');
      onChanged();
    } catch (e) { notifyErr(crisisError(e, 'Could not change that.'), 'crisis-command'); }
    finally { setBusy(null); }
  };
  const pauseNow = () => {
    if (scope === 'one' && many) {
      const cab = cabinets.find((c) => c.id === cabId);
      if (cab) void setCabinetOpen(cab, false);
      return;
    }
    void setOpen(false);
  };

  return (
    <div className="flex items-center flex-wrap" style={{ gap: '6px 18px', marginBottom: 10, minHeight: 52 }}>
      <div className="flex items-center" style={{ gap: 10, flex: '1 1 260px', minWidth: 0 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoUrl || '/committee-emblems/crisis.svg'} alt="" width={44} height={44} style={{ width: 44, height: 44, borderRadius: '50%', objectFit: 'cover', flex: 'none' }} />
        <div style={{ minWidth: 0 }}>
          <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, lineHeight: 1.12, color: CK.ink, overflowWrap: 'anywhere', textWrap: 'balance' }}>
            {lead}{last && ' '}
            {last && <em style={{ fontFamily: ACCENT_FONT, fontStyle: 'italic', fontWeight: 600, color: CK.goldMid }}>{last}</em>}
          </h1>
        </div>
      </div>

      {extra}
      {!backroom && <TryAsButton cref={cref} />}
      {/* The status block sits at the far right; Statistics and Try as are just to its left (review round 1). */}
      <div
        role="group"
        aria-label="Crisis status"
        className="cmd-strip"
        style={{ display: 'flex', alignItems: 'stretch', flexWrap: 'wrap', background: CK.redGrad, color: '#FFF4E6', borderRadius: 16, boxShadow: CK.redShadow, minWidth: 0, maxWidth: '100%' }}
      >
        <StripCell icon={<CalendarClock size={13} strokeWidth={1.5} />} label="Date">
          <span style={{ fontSize: 14.5, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
            <span>{scenarioLabel(crisis.scenario_at)}</span>
            {!backroom && <button ref={dateBtn} type="button" style={STRIP_BTN} aria-haspopup="dialog" aria-expanded={pop?.kind === 'date'} onClick={(e) => (pop?.kind === 'date' ? setPop(null) : openDate(e.currentTarget))}>
              <Pencil size={11} strokeWidth={1.6} aria-hidden />Edit
            </button>}
          </span>
        </StripCell>

        <StripCell
          icon={<span aria-hidden style={{ width: 7, height: 7, borderRadius: '50%', display: 'inline-block', background: crisis.directives_open ? '#6BCB8B' : CK.gold, boxShadow: crisis.directives_open ? '0 0 0 3px rgba(107,203,139,0.25)' : '0 0 0 3px rgba(238,217,138,0.25)' }} />}
          label="Directives"
        >
          <span style={{ fontSize: 14.5, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap' }}>
            <span>{crisis.directives_open ? (pausedCabs.length ? `Open, ${pausedCabs.length} paused` : 'Open') : 'Paused'}</span>
            {backroom ? null : crisis.directives_open ? (
              <button type="button" style={STRIP_BTN} aria-haspopup="dialog" aria-expanded={pop?.kind === 'pause'} onClick={(e) => (pop?.kind === 'pause' ? setPop(null) : openPause(e.currentTarget))}><Pause size={11} strokeWidth={1.6} aria-hidden />Pause</button>
            ) : (
              <button type="button" style={STRIP_BTN} onClick={() => setOpen(true)} disabled={busy === 'open'}><Play size={11} strokeWidth={1.6} aria-hidden />Open</button>
            )}
          </span>
        </StripCell>

        <StripCell icon={<Users size={13} strokeWidth={1.5} />} label="Online">
          <span style={{ fontSize: 14.5, fontWeight: 800, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{online} of {canSignIn}</span>
        </StripCell>
      </div>
      <style>{'.cmd-strip .cmd-cell + .cmd-cell { border-left: 1px solid rgba(255,255,255,0.14); }'}</style>

      {pop?.kind === 'date' && (
        <Popover anchor={pop.rect} onClose={() => setPop(null)} width={340} label="Set the in-world date">
          <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 800 }}>Date and time</p>
          <DatePicker value={draftAt} onChange={setDraftAt} withTime anyYear yearsBack={500} placeholder="Pick a date and time" />
          <div className="flex gap-2" style={{ marginTop: 12 }}>
            <Btn size="sm" onClick={saveDate} disabled={!draftAt || busy === 'date'}>Save</Btn>
            <Btn size="sm" tone="ghost" onClick={() => setPop(null)}>Cancel</Btn>
          </div>
        </Popover>
      )}
      {pop?.kind === 'pause' && (
        <Popover anchor={pop.rect} onClose={() => setPop(null)} width={340} label="Pause directives">
          <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 800 }}>Pause directives</p>
          {many && (
            <div style={{ marginBottom: 10 }}>
              <Segmented
                ariaLabel="What to pause"
                value={scope}
                onChange={(x) => setScope(x as 'all' | 'one')}
                options={[{ value: 'all', label: 'All cabinets' }, { value: 'one', label: 'One cabinet' }]}
              />
              {scope === 'one' && (
                <div style={{ marginTop: 8 }}>
                  {openCabs.length ? (
                    <GSelect value={cabId} onChange={setCabId} options={openCabs.map((c) => ({ value: c.id, label: c.name }))} aria-label="Cabinet to pause" placeholder="Pick a cabinet" />
                  ) : <p style={{ margin: 0, fontSize: 13, color: CK.inkSoft }}>Every cabinet is already paused.</p>}
                </div>
              )}
            </div>
          )}
          <input
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, 140))}
            placeholder="Note for delegates (optional)"
            aria-label="Note for delegates"
            autoFocus
            style={{ ...fieldStyle, padding: '7px 10px', fontSize: 13.5, borderRadius: 10 }}
          />
          <div className="flex gap-2" style={{ marginTop: 12 }}>
            <Btn size="sm" tone="red" onClick={pauseNow} disabled={busy === 'open' || (scope === 'one' && many && !cabId)}>{scope === 'one' && many ? 'Pause this cabinet' : many ? 'Pause all cabinets' : 'Pause directives'}</Btn>
            <Btn size="sm" tone="ghost" onClick={() => setPop(null)}>Cancel</Btn>
          </div>
          {pausedCabs.length > 0 && (
            <div style={{ marginTop: 12, paddingTop: 10, boxShadow: `0 -1px 0 ${CK.hair}` }}>
              <p style={{ margin: '0 0 6px', fontSize: 11.5, fontWeight: 800, color: CK.muted }}>Paused cabinets</p>
              <div className="grid" style={{ gap: 6 }}>
                {pausedCabs.map((c) => (
                  <div key={c.id} className="flex items-center justify-between" style={{ gap: 8 }}>
                    <span style={{ fontSize: 13.5, fontWeight: 700, color: c.color, overflowWrap: 'anywhere', minWidth: 0 }}>{c.name}</span>
                    <Btn size="sm" tone="ghost" onClick={() => setCabinetOpen(c, true)} disabled={busy === 'open'}>Reopen</Btn>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Popover>
      )}
    </div>
  );
}

// ─────────── Needs your approval ───────────

export function ApprovalCard({ news, cabinets, members, cref, now, onChanged }: {
  news: News[] | null; cabinets: Cabinet[]; members: Member[]; cref: CrisisRef; now: number; onChanged: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  // The news composer opens as a pop-up (no navigation): blank for "Crisis news", loaded with a draft for "Edit".
  const [composer, setComposer] = useState<{ edit: News | null } | null>(null);
  const drafts = useMemo(() => (news ?? []).filter((n) => n.status === 'draft').sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()), [news]);
  const cabName = (id: string | null) => (id ? cabinets.find((c) => c.id === id)?.name ?? 'one room' : null);
  const authorOf = (id: string | null) => members.find((m) => m.id === id)?.display_name ?? null;
  const isPress = (n: News) => !!n.author_member_id && members.some((m) => m.id === n.author_member_id && m.role === 'press');

  const reject = async (n: News) => {
    if (busy) return;
    setBusy(n.id);
    try {
      await rejectPressRelease(cref, n.id);
      notifyOk('Rejected. The press member is told.', 'crisis-command');
      onChanged();
    } catch (e) { notifyErr(crisisError(e, 'Could not reject that.'), 'crisis-command'); }
    finally { setBusy(null); }
  };

  const publish = async (n: News) => {
    if (busy) return;
    setBusy(n.id);
    try {
      const r = await publishNews(cref, n.id);
      notifyOk(`Published to ${r.rooms} committee room${r.rooms === 1 ? '' : 's'}`, 'crisis-command');
      onChanged();
    } catch (e) { notifyErr(crisisError(e, 'Could not publish that.'), 'crisis-command'); }
    finally { setBusy(null); }
  };

  // Nothing waiting: the card is two short rows, so the queue above gets the height.
  const empty = news !== null && drafts.length === 0;
  const newsButton = <Btn size="sm" tone="red" icon={<Newspaper size={13} strokeWidth={1.5} />} onClick={() => setComposer({ edit: null })}>Crisis news</Btn>;

  return (
    <Card className={empty ? 'cmd-card cmd-approval cmd-approval-empty' : 'cmd-card cmd-approval'} style={empty ? { padding: '10px 14px' } : undefined}>
      {empty ? (
        <>
          <h2 className="flex items-center" style={{ gap: 7, margin: 0, fontSize: 15, fontWeight: 800, color: CK.ink }}>
            <span style={{ color: CK.red, lineHeight: 0 }}><ClipboardCheck size={17} strokeWidth={1.5} aria-hidden /></span>
            Needs Your Approval
          </h2>
          <div className="flex items-center justify-between flex-wrap" style={{ gap: '4px 8px', marginTop: 6 }}>
            <span style={{ fontSize: 13, color: CK.inkSoft }}>Nothing waiting</span>
            {newsButton}
          </div>
        </>
      ) : (
        <CardTitle icon={<ClipboardCheck size={17} strokeWidth={1.5} />} right={newsButton}>Needs Your Approval</CardTitle>
      )}
      {news === null ? <div className="flex flex-col" style={{ gap: 8 }}><Skeleton h={36} /></div>
        : drafts.map((n, i) => {
          const aud = cabName(n.audience_cabinet_id);
          const by = authorOf(n.author_member_id);
          return (
            <div key={n.id} className="flex items-center" style={{ gap: 10, padding: '7px 0', borderTop: i === 0 ? 0 : `1px solid ${CK.hair}` }}>
              <span aria-hidden style={{ width: 30, height: 30, flex: 'none', display: 'grid', placeItems: 'center', color: CK.red, background: cabinetTint(CK.red, 0.1), borderRadius: 10 }}><Newspaper size={17} strokeWidth={1.5} /></span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <b style={{ display: 'block', fontSize: 13, color: CK.ink, overflowWrap: 'anywhere' }}>{isPress(n) ? 'Press release: ' : ''}{n.title}</b>
                <span style={{ display: 'block', fontSize: 11.5, color: CK.inkSoft, overflowWrap: 'anywhere' }}>
                  {by ? `${by}` : 'Draft'} · {aud ? `${aud} committee room` : 'every committee room'} · {ago(n.created_at, now)}
                </span>
              </div>
              <div className="flex" style={{ gap: 6, flex: 'none' }}>
                <Btn size="sm" onClick={() => publish(n)} disabled={busy === n.id}>{isPress(n) ? 'Approve and send' : 'Publish'}</Btn>
                {isPress(n) && <Btn size="sm" tone="danger" onClick={() => reject(n)} disabled={busy === n.id}>Reject</Btn>}
                <Btn size="sm" tone="ghost" onClick={() => setComposer({ edit: n })}>Edit</Btn>
              </div>
            </div>
          );
        })}
      {composer && <NewsComposerDialog edit={composer.edit} onClose={() => setComposer(null)} onChanged={onChanged} />}
    </Card>
  );
}
