'use client';

// Request Financial Aid modal, extracted from PaymentPanel so both the
// participant view and the /pay page can open it against the same
// financial_aid_requests lifecycle (submit_aid_request RPC). Owns only the
// form + submit — the caller still owns fetching/displaying the resulting
// aid request status (see AidRequestModalProps.onSubmitted).

import { useEffect, useState } from 'react';
import { notifyOk } from '@/lib/appNotify';
import { money, readPayOverview } from '../pay/payApi';
import { itemsCurrency } from '../pay/BalanceHeader';
import { TriangleAlert } from 'lucide-react';
import PayActionPopup from './PayActionPopup';
import { useAuth } from '@/components/AuthProvider';
import { getAuthedClient } from '@/lib/supabase-auth';
import { currencySymbol } from '@/lib/utils';
import { type FormBlock, type CustomAnswers, questionsOf, splitIntoSections, validateAnswers, answerIsEmpty } from '@/lib/customQuestions';
import CustomQuestionsField from '@/components/CustomQuestionsField';
import { OUTFIT } from './shared';
import { friendlyError, plainOrFallback } from '@/lib/friendlyError';

export interface AidRequestModalProps {
  applicationId: string;
  conferenceId: string;
  aidBlocks: FormBlock[];
  aidIntro: string | null;
  currency: string;
  /** Set when requesting aid for a whole delegation pool rather than a single applicant. */
  societyId?: string;
  open: boolean;
  onClose: () => void;
  /** Called after a successful submit, before onClose — the caller refetches its own aid-request state. */
  onSubmitted: () => void;
  /** The organiser's Preview (Financials, prompt 81): the form exactly as an applicant
   *  sees it, answers checked, but nothing is uploaded and Submit sends nothing. */
  preview?: boolean;
}

export default function AidRequestModal({
  applicationId, conferenceId, aidBlocks, aidIntro, currency, societyId, open, onClose, onSubmitted, preview = false,
}: AidRequestModalProps) {
  const { session } = useAuth();
  // File answers still uploading: Next and Submit wait for them (8 Nov 2026).
  const [uploadsBusy, setUploadsBusy] = useState(0);
  const [requestedAmount, setRequestedAmount] = useState('');
  const [customAnswers, setCustomAnswers] = useState<CustomAnswers>({});
  const [missingIds, setMissingIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  // Each Section block gets its own page within this modal (see
  // ConferenceApplyClient's Experience step for the same pattern). The modal
  // stays mounted across opens (the caller just flips `open`), so resetting
  // to page 0 on open is a state-adjustment-on-prop-change done during render
  // (React's documented alternative to an effect for this exact case) rather
  // than a useEffect, which would fire a render late and cascade.
  // What the person still owes (prompt 92): my_pay_overview's To pay, the same total /pay shows. Read on open.
  const [owed, setOwed] = useState<{ cents: number; currency: string } | null>(null);
  useEffect(() => {
    if (!open || preview) return;
    let alive = true;
    readPayOverview(conferenceId)
      .then(o => { if (alive) setOwed({ cents: o.totals.owed_cents, currency: itemsCurrency(o) ?? o.conference.currency }); })
      .catch(() => { /* the line is left out */ });
    return () => { alive = false; };
  }, [open, preview, conferenceId]);
  const [page, setPage] = useState(0);
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setPage(0);
  }

  if (!open) return null;

  const pages = splitIntoSections(aidBlocks);
  const current = pages[page] ?? { section: null, blocks: [] };
  const isFirst = page === 0;
  const isLast = page === pages.length - 1;

  function handleNext() {
    const questionCheck = validateAnswers(questionsOf(current.blocks), customAnswers);
    if (!questionCheck.valid) {
      setMissingIds(questionCheck.missingIds);
      setSubmitError('Please answer all required questions.');
      return;
    }
    setSubmitError('');
    setPage(p => p + 1);
  }

  async function handleSubmit() {
    if (submitting || (!session && !preview)) return;
    const questionCheck = validateAnswers(questionsOf(aidBlocks), customAnswers);
    if (!questionCheck.valid) {
      setMissingIds(questionCheck.missingIds);
      setSubmitError('Please answer all required questions.');
      // Jump to the page holding the first missing answer so the highlight
      // is actually visible, not just recorded off-page.
      const firstMissingId = questionCheck.missingIds[0];
      const targetPage = pages.findIndex(p => questionsOf(p.blocks).some(q => q.id === firstMissingId));
      setPage(targetPage >= 0 ? targetPage : 0);
      return;
    }
    if (preview || !session) {
      setSubmitError('This is a preview. Nothing was sent.');
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    const supabase = getAuthedClient(session.access_token);
    const requestedAmountNum = requestedAmount.trim() ? parseFloat(requestedAmount) : null;
    const { data, error } = await supabase.rpc('submit_aid_request', {
      p_application_id: applicationId,
      p_statement: null,
      p_requested_amount: requestedAmountNum != null && !Number.isNaN(requestedAmountNum) ? requestedAmountNum : null,
      p_custom_answers: customAnswers,
      p_society_id: societyId ?? null,
    });
    const result = data as { ok?: boolean; error?: string } | null;
    if (error || !result?.ok) {
      setSubmitting(false);
      setSubmitError(error
        ? friendlyError(error, 'Could not submit your request. Please try again.')
        : plainOrFallback(result?.error, 'Could not submit your request. Please try again.'));
      return;
    }
    setSubmitting(false);
    setRequestedAmount('');
    setCustomAnswers({});
    setMissingIds([]);
    notifyOk('Request sent');
    onSubmitted();
    onClose();
  }

  return (
    <PayActionPopup
      title={societyId ? 'Apply for Financial Aid for Your Delegation' : 'Apply for Financial Aid'}
      line="Ask the organizers to lower your fee. They review every request and reply by email."
      onClose={() => { if (!submitting) onClose(); }}
      testId="pay-aid"
    >

        {isFirst && aidIntro && (
          <p className="text-sm" style={{ color: '#6E5F4E', fontFamily: OUTFIT, lineHeight: 1.6 }}>
            {aidIntro}
          </p>
        )}

        {pages.length > 1 && (
          <p style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 10, letterSpacing: '0.15em', color: '#9A8A78' }}>
            SECTION {page + 1} OF {pages.length}
          </p>
        )}

        {current.section && (
          <div>
            <h3 className="font-semibold text-base" style={{ color: '#1C1410', fontFamily: OUTFIT }}>
              {current.section.title}
            </h3>
            {current.section.description && (
              <p className="text-sm mt-1" style={{ color: '#6E5F4E', fontFamily: OUTFIT }}>
                {current.section.description}
              </p>
            )}
          </div>
        )}

        {current.blocks.length > 0 && (
          <CustomQuestionsField
            blocks={current.blocks}
            answers={customAnswers}
            onChange={(next) => {
              setCustomAnswers(next);
              if (missingIds.length > 0) {
                setMissingIds(prev => prev.filter(id => answerIsEmpty(next[id])));
              }
            }}
            missingIds={missingIds}
            upload={preview ? undefined : { conferenceId, userId: session?.user?.id ?? null }}
            onUploadingChange={(b) => setUploadsBusy(n => Math.max(0, n + (b ? 1 : -1)))}
          />
        )}

        {isLast && (
          <div>
            {owed && (
              <p className="text-sm mb-2" style={{ color: '#1C1410', fontFamily: OUTFIT }}>
                You owe: <b style={{ fontVariantNumeric: 'tabular-nums' }}>{money(owed.cents, owed.currency)}</b>
              </p>
            )}
            <label className="block font-semibold text-xs mb-1.5" style={{ color: '#1C1410', fontFamily: OUTFIT }}>
              Amount you are requesting <span className="font-normal" style={{ color: '#9A8A78' }}>(optional)</span>
            </label>
            <div className="flex items-center gap-2">
              <span style={{ color: '#6E5F4E', fontFamily: OUTFIT, fontWeight: 700 }}>{currencySymbol(currency)}</span>
              <input
                type="number"
                min={0}
                step="0.01"
                value={requestedAmount}
                onChange={(e) => setRequestedAmount(e.target.value)}
                placeholder="0.00"
                className="flex-1 min-w-0 rounded-xl px-3.5 py-2.5 text-base sm:text-sm focus:outline-none"
                style={{ border: '1px solid #DDD4C0', backgroundColor: '#FFFFFF', color: '#1C1410', fontFamily: OUTFIT }}
              />
            </div>
            <p className="text-[11px] mt-1.5" style={{ color: '#9A8A78', fontFamily: OUTFIT }}>
              Optional. The organizing team decides the final amount.
            </p>
          </div>
        )}

        {submitError && (
          <div
            className="flex items-start gap-2 rounded-xl px-3.5 py-2.5"
            style={{ backgroundColor: 'rgba(139,32,32,0.08)', border: '1px solid rgba(139,32,32,0.22)' }}
          >
            <TriangleAlert size={14} style={{ color: '#8B2020', marginTop: 1, flexShrink: 0 }} />
            <p className="text-[12.5px]" style={{ color: '#8B2020', fontFamily: OUTFIT, lineHeight: 1.5 }}>
              {submitError}
            </p>
          </div>
        )}

        <div className="flex gap-3">
          <button
            onClick={isFirst ? onClose : () => { setSubmitError(''); setPage(p => p - 1); }}
            disabled={submitting}
            className="flex-1 rounded-xl py-2.5 font-bold text-sm focus:outline-none transition-colors"
            style={{ border: '1.5px solid #DDD4C0', color: '#1C1410', backgroundColor: 'transparent', fontFamily: OUTFIT, cursor: submitting ? 'default' : 'pointer' }}
          >
            {isFirst ? 'Cancel' : 'Back'}
          </button>
          <button
            onClick={isLast ? handleSubmit : handleNext}
            disabled={submitting || uploadsBusy > 0}
            className="flex-1 rounded-xl py-2.5 font-bold text-sm focus:outline-none transition-colors"
            style={{
              backgroundColor: submitting ? '#DDD4C0' : 'var(--gv-main)',
              color: submitting ? '#9A8A78' : 'var(--gv-on-main)',
              fontFamily: OUTFIT, cursor: submitting ? 'default' : 'pointer',
            }}
          >
            {isLast ? (submitting ? 'Submitting…' : 'Submit request') : 'Next'}
          </button>
        </div>
    </PayActionPopup>
  );
}
