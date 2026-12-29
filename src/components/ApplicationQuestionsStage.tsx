'use client';

/**
 * ApplicationQuestionsStage — the full-page body of the apply wizard's
 * Questions step: the missing-answer line and the list of
 * ApplicationQuestionCards.
 *
 * Fork of the inline CustomQuestionsField renderer, NOT a restyle of it — that
 * one still serves AidRequestModal / PledgeInvoicingCard / AidFormEditor,
 * where this much furniture would be wrong.
 */

import { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { NEU, OUTFIT, EASE } from '@/components/neu';
import ApplicationQuestionCard from '@/components/ApplicationQuestionCard';
import {
  type FormBlock, type QuestionBlock, type CustomAnswers, type CustomAnswerValue,
} from '@/lib/customQuestions';
import type { UploadContext } from '@/components/FileUploadField';

const HELP_INK = NEU.inkSoft;

// ── Two-up pairing ─────────────────────────────────────────────────────────
// A column of full-width cards for "Full Name" / "School Name" / "Phone
// Number" wastes the whole right half of a 720px stage and makes a six-field
// roster form look longer than it is. Two consecutive SHORT questions with
// SHORT labels share a row on desktop; everything else stays full width, and
// the grid collapses to one column below 640px so nothing is cramped on a
// phone. Essays and choice lists never pair — their heights are unbounded and
// a ragged pair reads worse than a column.
const PAIRABLE_TYPES = new Set(['short_text', 'number', 'date']);
const PAIR_LABEL_MAX = 44;

function pairable(b: FormBlock): b is QuestionBlock {
  return b.kind === 'question'
    && PAIRABLE_TYPES.has(b.type)
    && b.label.length <= PAIR_LABEL_MAX
    && !b.help;
}

// ── Missing-answer summary ─────────────────────────────────────────────────
export function MissingSummary({ count, onJump }: { count: number; onJump: () => void }) {
  const [hover, setHover] = useState(false);
  if (count < 1) return null;
  return (
    <button
      type="button"
      onClick={onJump}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      className="w-full flex items-center gap-2.5 text-left focus:outline-none"
      style={{
        marginBottom: 16, padding: '12px 16px', borderRadius: 14,
        backgroundColor: 'rgba(139,32,32,0.07)', border: '1.5px solid rgba(139,32,32,0.34)',
        boxShadow: hover ? NEU.outSm : 'none', cursor: 'pointer',
        transition: `box-shadow 200ms ${EASE}`,
      }}
    >
      <AlertCircle size={16} strokeWidth={2.5} style={{ color: '#8B2020', flexShrink: 0 }} />
      <span style={{ fontFamily: OUTFIT, fontWeight: 700, fontSize: 16, color: '#8B2020' }}>
        {count === 1 ? '1 question still needs an answer' : `${count} questions still need an answer`}
      </span>
      <span style={{ fontFamily: OUTFIT, fontSize: 15, color: HELP_INK, marginLeft: 'auto', textDecoration: 'underline', textUnderlineOffset: 3 }}>
        Show me
      </span>
    </button>
  );
}

// ── The stage body ─────────────────────────────────────────────────────────
export default function ApplicationQuestionsStage({
  blocks, answers, onChange, missingIds = [], hideBlockId, solo = false, upload, onUploadingChange, numbers,
}: {
  /** The number drawn before each question, by question id. */
  numbers?: Record<string, number>;
  /** Where file_upload answers go (passed to every card). */
  upload?: UploadContext;
  /** A file upload started or ended on this page. */
  onUploadingChange?: (busy: boolean) => void;
  blocks: FormBlock[];
  answers: CustomAnswers;
  onChange: (next: CustomAnswers) => void;
  missingIds?: string[];
  /** Block promoted to the stage heading — rendered there, not again here. */
  hideBlockId?: string | null;
  /** This page holds exactly one essay question. */
  solo?: boolean;
}) {
  const visible = blocks.filter(b => !(b.kind === 'question' && b.archived) && b.id !== hideBlockId);
  const setAnswer = (id: string, v: CustomAnswerValue) => onChange({ ...answers, [id]: v });

  // Walk once, emitting either a single block or a pair.
  const rows: Array<{ key: string; blocks: FormBlock[] }> = [];
  for (let i = 0; i < visible.length; i++) {
    const block = visible[i];
    const next = visible[i + 1];
    if (!solo && pairable(block) && next && pairable(next)) {
      rows.push({ key: `${block.id}+${next.id}`, blocks: [block, next] });
      i += 1;
      continue;
    }
    rows.push({ key: block.id, blocks: [block] });
  }

  const renderBlock = (block: FormBlock, compact: boolean) => {
    if (block.kind === 'title' || block.kind === 'section') {
      return (
        <div key={block.id} style={{ paddingLeft: 2 }}>
          <p style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 21, letterSpacing: '-0.02em', color: NEU.ink }}>{block.title}</p>
          {block.description && (
            <p className="whitespace-pre-wrap" style={{ fontFamily: OUTFIT, fontSize: 16, lineHeight: 1.5, color: HELP_INK, marginTop: 4 }}>
              {block.description}
            </p>
          )}
        </div>
      );
    }
    return (
      <ApplicationQuestionCard
        key={block.id}
        question={block}
        number={numbers?.[block.id]}
        value={answers[block.id]}
        onChange={(v) => setAnswer(block.id, v)}
        hasError={missingIds.includes(block.id)}
        solo={solo}
        compact={compact}
        upload={upload}
        onUploadingChange={onUploadingChange}
      />
    );
  };

  return (
    <div className="flex flex-col gap-4">
      {rows.map(row => (
        row.blocks.length === 2 ? (
          <div
            key={row.key}
            className="grid gap-4"
            // One column on a phone, two from 640px up. `items-start` so the
            // shorter of the pair keeps its natural height instead of being
            // stretched to match its neighbour.
            style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', alignItems: 'start' }}
          >
            {row.blocks.map((b) => renderBlock(b, true))}
          </div>
        ) : renderBlock(row.blocks[0], false)
      ))}
    </div>
  );
}
