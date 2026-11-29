'use client';

// One question of a game: success rate as the focal number, how many opened,
// answered and left, points, time, attempts, the change against the same
// position in the previous game, and (expanded) the most typed right answers
// with their tier and the most common wrong ones.

import { useState } from 'react';
import { ChevronDown, LogOut, Target } from 'lucide-react';
import { NEU, NeuCard, OUTFIT } from '@/components/neu';
import { TierIcon } from '@/components/munillion/PixelArt';
import { tierMeta } from '@/lib/munillion';
import { NUM } from '../staffBits';
import { DeltaLine, RankList, RULE } from './kit';
import { fmtDuration, fmtNum, fmtPct, ppChange, rate, type GameQuestion } from './stats';

function Fact({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div style={{ minWidth: 0 }}>
      <p style={{ fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 700, color: NEU.inkSoft, margin: 0 }}>{label}</p>
      <p style={{ fontFamily: OUTFIT, fontSize: 17, fontWeight: 900, color: NEU.ink, margin: '1px 0 0', lineHeight: 1.15, ...NUM }}>{value}</p>
      {sub && <p style={{ fontFamily: OUTFIT, fontSize: 11, color: NEU.inkSoft, margin: '1px 0 0' }}>{sub}</p>}
    </div>
  );
}

export function QuestionCard({ q, before, prevLabel, hardest, biggestDrop }: {
  q: GameQuestion;
  /** The question before this one in the same game (null for the first). */
  before: GameQuestion | null;
  prevLabel: string | null;
  hardest: boolean;
  biggestDrop: boolean;
}) {
  const [open, setOpen] = useState(false);
  const success = rate(q.correct, q.answered);
  const timedOut = Math.max(0, q.opened - q.answered);
  const left = before ? Math.max(0, before.opened - q.opened) : null;
  const leftRate = before ? rate(left ?? 0, before.opened) : null;
  // The previous game only has opened and correct, so the comparison is "right of those who opened it" on both sides.
  const nowOfOpened = rate(q.correct, q.opened);
  const prevOfOpened = q.prev_opened != null && q.prev_correct != null ? rate(q.prev_correct, q.prev_opened) : null;
  const flagged = hardest || biggestDrop;

  return (
    <NeuCard style={{ padding: '18px 20px 16px', minWidth: 0, boxShadow: flagged ? `${NEU.out}, ${NEU.goldRing}` : NEU.out }}>
      <div className="flex items-start gap-3 flex-wrap">
        <p style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 800, color: NEU.inkSoft, margin: 0 }}>Question {q.position}</p>
        <div className="flex flex-col gap-0.5 ms-auto" style={{ fontFamily: OUTFIT, fontSize: 12, fontWeight: 800, color: NEU.ink }}>
          {hardest && (
            <span className="inline-flex items-center gap-1"><Target size={14} strokeWidth={1.5} aria-hidden />Hardest question</span>
          )}
          {biggestDrop && (
            <span className="inline-flex items-center gap-1"><LogOut size={14} strokeWidth={1.5} aria-hidden />Biggest drop-off</span>
          )}
        </div>
      </div>
      <h3 style={{ fontFamily: OUTFIT, fontSize: 16, fontWeight: 800, color: NEU.ink, margin: '2px 0 0', lineHeight: 1.3, overflowWrap: 'anywhere' }}>{q.prompt}</h3>
      <p style={{ fontFamily: OUTFIT, fontSize: 11.5, color: NEU.inkSoft, margin: '2px 0 0' }}>
        {q.kind === 'list' ? 'Pick from a list' : q.kind === 'number' ? 'A number' : q.kind === 'conference' ? 'A conference' : q.kind} · {q.seconds}s to answer
      </p>

      <div className="flex items-end gap-3 flex-wrap" style={{ margin: '14px 0 6px' }}>
        <p style={{ fontFamily: OUTFIT, fontSize: 40, fontWeight: 900, color: NEU.ink, lineHeight: 1, margin: 0, letterSpacing: '-0.02em', ...NUM }}>{fmtPct(success)}</p>
        <p style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.inkSoft, margin: '0 0 3px' }}>
          got it right ({fmtNum(q.correct)} of {fmtNum(q.answered)} who answered)
        </p>
      </div>
      <span style={{ display: 'block', height: 8, borderRadius: 999, backgroundColor: NEU.base, boxShadow: NEU.inSm }}>
        <span style={{ display: 'block', height: '100%', borderRadius: 999, width: `${Math.max(2, Math.min(100, success ?? 0))}%`, backgroundColor: NEU.forest }} />
      </span>
      <div style={{ marginTop: 6 }}>
        <DeltaLine
          delta={ppChange(nowOfOpened, prevOfOpened)}
          vs={prevLabel && prevOfOpened != null ? `right of those who opened it (${fmtPct(nowOfOpened)} now, ${fmtPct(prevOfOpened)} in ${prevLabel})` : 'vs the same question last game'}
        />
      </div>

      <div className="grid gap-x-4 gap-y-3" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(120px,1fr))', marginTop: 14, paddingTop: 12, borderTop: RULE }}>
        <Fact label="Opened" value={fmtNum(q.opened)} sub={q.prev_opened != null && prevLabel ? `${fmtNum(q.prev_opened)} in ${prevLabel}` : undefined} />
        <Fact
          label="Left the game"
          value={left == null ? '–' : fmtNum(left)}
          sub={left == null ? 'First question' : `${fmtPct(leftRate)} of those on question ${q.position - 1}`}
        />
        <Fact label="Timed out or skipped" value={fmtNum(timedOut)} sub={`${fmtPct(rate(timedOut, q.opened))} of those who opened it`} />
        <Fact label="Average points" value={fmtNum(q.avg_tier, 1)} />
        <Fact label="Average time" value={fmtDuration(q.avg_seconds)} sub={`of ${q.seconds}s`} />
        <Fact label="Attempts" value={fmtNum(q.avg_attempts, 1)} sub="per player" />
      </div>

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="focus:outline-none inline-flex items-center gap-1.5"
        style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 800, color: NEU.ink, background: 'none', border: 'none', padding: '14px 0 0', cursor: 'pointer', textDecoration: 'underline' }}
      >
        <ChevronDown size={16} strokeWidth={1.5} aria-hidden style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 200ms' }} />
        {open ? 'Hide answers' : 'Show answers'}
      </button>

      {open && (
        <div className="grid gap-5" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', marginTop: 12, paddingTop: 12, borderTop: RULE }}>
          <div>
            <p style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 900, color: NEU.ink, margin: '0 0 8px' }}>Most typed right answers</p>
            <RankList
              lead
              empty="No right answers yet"
              rows={q.top_answers.map((a) => ({
                key: `${a.label}-${a.tier}`,
                label: a.label,
                sub: tierMeta(a.tier).name,
                n: a.n,
                lead: <TierIcon tier={a.tier} size={22} label={tierMeta(a.tier).name} />,
              }))}
            />
          </div>
          <div>
            <p style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 900, color: NEU.ink, margin: '0 0 8px' }}>Most common wrong answers</p>
            <RankList
              empty="No wrong answers yet"
              rows={q.top_misses.map((m) => ({ key: m.typed, label: m.typed, n: m.n }))}
            />
            <p style={{ fontFamily: OUTFIT, fontSize: 11, color: NEU.inkSoft, margin: '8px 0 0' }}>Counts are players, one per answer.</p>
          </div>
        </div>
      )}
    </NeuCard>
  );
}
