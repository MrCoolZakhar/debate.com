'use client';

// ── Special fees: "Add a Question to the <Role> Form" (prompt 4, 30 Nov 2026) ─
// Appends ONE choice question to the role's application form exactly the way
// the Settings form builder saves it: read application_role_configs
// .custom_questions for (conference, role), normalizeBlocks, append the block,
// write it back and count the rows. Replaces the step's content (no modal).

import { useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { friendlyError } from '@/lib/friendlyError';
import { notifyOk } from '@/lib/appNotify';
import { normalizeBlocks, type FormBlock } from '@/lib/customQuestions';
import { BackRow, FieldErr, FONT, FOREST, INK, INK_SOFT, LINE, StepHead, inputStyle, labelStyle } from './kit';

type QType = 'choice' | 'yesno';

export default function AddQuestion({ conferenceId, role, roleLabel, onBack, onAdded }: {
  conferenceId: string; role: string; roleLabel: string;
  onBack: () => void;
  /** The role's whole form after the write, and the new question's id. */
  onAdded: (blocks: FormBlock[], questionId: string) => void;
}) {
  const [label, setLabel] = useState('');
  const [type, setType] = useState<QType>('choice');
  const [options, setOptions] = useState<string[]>(['', '']);
  const [required, setRequired] = useState(false);
  const [errs, setErrs] = useState<{ label?: string; options?: string; save?: string }>({});
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  async function add() {
    if (busyRef.current) return;
    const q = label.trim();
    const opts = type === 'yesno' ? ['Yes', 'No'] : options.map(o => o.trim()).filter(Boolean);
    if (!q) { setErrs({ label: 'Write the question.' }); return; }
    if (opts.length < 2) { setErrs({ options: 'Add at least two options.' }); return; }
    if (new Set(opts.map(o => o.toLowerCase())).size !== opts.length) { setErrs({ options: 'Each option must be different.' }); return; }
    busyRef.current = true;
    setBusy(true);
    setErrs({});
    const fallback = 'The question could not be added. Try again.';
    try {
      const c = await getFreshAuthedClient();
      if (!c) { setErrs({ save: 'Your session has expired. Please sign in again.' }); return; }
      const { data: row, error: readErr } = await c.from('application_role_configs')
        .select('custom_questions').eq('conference_id', conferenceId).eq('role', role).maybeSingle();
      if (readErr || !row) { setErrs({ save: readErr ? friendlyError(readErr, fallback) : fallback }); return; }
      const id = crypto.randomUUID();
      const blocks: FormBlock[] = [
        ...normalizeBlocks((row as { custom_questions: unknown }).custom_questions ?? []),
        { kind: 'question', id, label: q, type: 'multiple_choice', required, options: opts },
      ];
      const { data, error } = await c.from('application_role_configs')
        .update({ custom_questions: blocks })
        .eq('conference_id', conferenceId)
        .eq('role', role)
        .select('id');
      if (error || !data || data.length === 0) { setErrs({ save: error ? friendlyError(error, fallback) : fallback }); return; }
      notifyOk(`Question added to the ${roleLabel} form`);
      onAdded(blocks, id);
    } catch (e) {
      setErrs({ save: friendlyError(e, fallback) });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const typeCard = (k: QType, title: string) => (
    <button type="button" aria-pressed={type === k} onClick={() => { setType(k); setErrs({}); }} className="focus:outline-none"
      style={{ flex: '1 1 160px', border: `1.5px solid ${type === k ? FOREST : LINE}`, borderRadius: 14, padding: '12px 14px', background: type === k ? 'rgba(27,56,40,0.05)' : '#FFFFFF', cursor: 'pointer', fontFamily: FONT, fontSize: 15, fontWeight: 700, color: INK, textAlign: 'left' }}>
      {title}
    </button>
  );

  return (
    <>
      <BackRow onBack={onBack} />
      <StepHead title={`Add a Question to the ${roleLabel} Form`} line="Only choice questions can set a special fee." />

      <label htmlFor="sf-q-label" style={labelStyle}>Question</label>
      <input id="sf-q-label" style={inputStyle} maxLength={300} value={label} onChange={(e) => setLabel(e.target.value)} />
      <FieldErr m={errs.label} />

      <p style={{ ...labelStyle, marginTop: 16 }}>Type</p>
      <div className="flex gap-2 flex-wrap">
        {typeCard('choice', 'Multiple choice')}
        {typeCard('yesno', 'Yes or no')}
      </div>

      {type === 'choice' && (
        <>
          <p style={{ ...labelStyle, marginTop: 16 }}>Options</p>
          <div className="flex flex-col gap-2">
            {options.map((o, i) => (
              <div key={i} className="flex items-center gap-2">
                <input aria-label={`Option ${i + 1}`} style={inputStyle} maxLength={200} value={o}
                  onChange={(e) => setOptions(os => os.map((x, j) => (j === i ? e.target.value : x)))} />
                {options.length > 2 && (
                  <button type="button" aria-label={`Remove option ${i + 1}`} className="focus:outline-none"
                    onClick={() => setOptions(os => os.filter((_, j) => j !== i))}
                    style={{ border: 'none', background: 'none', padding: 6, cursor: 'pointer', color: INK_SOFT, lineHeight: 0 }}>
                    <X size={18} strokeWidth={1.5} aria-hidden />
                  </button>
                )}
              </div>
            ))}
          </div>
          <button type="button" className="gv-st-link" onClick={() => setOptions(os => [...os, ''])}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 10, textDecoration: 'none' }}>
            <Plus size={16} strokeWidth={1.5} aria-hidden /> Add an option
          </button>
        </>
      )}
      <FieldErr m={errs.options} />

      <div className="flex items-center justify-between gap-3" style={{ marginTop: 18 }}>
        <span id="sf-q-req" style={{ fontFamily: FONT, fontSize: 14, fontWeight: 700, color: INK }}>Required</span>
        <button type="button" role="switch" aria-checked={required} aria-labelledby="sf-q-req" onClick={() => setRequired(r => !r)} className="focus:outline-none"
          style={{ position: 'relative', width: 44, height: 26, borderRadius: 999, border: 'none', cursor: 'pointer', background: required ? FOREST : '#CFC5B1', transition: 'background-color 140ms ease', flexShrink: 0 }}>
          <span aria-hidden style={{ position: 'absolute', top: 3, left: required ? 21 : 3, width: 20, height: 20, borderRadius: 999, background: '#FFFFFF', transition: 'left 140ms ease' }} />
        </button>
      </div>

      <FieldErr m={errs.save} />
      <div style={{ marginTop: 18 }}>
        <button type="button" className="gv-st-btn gv-st-forest" disabled={busy} onClick={() => { void add(); }}>
          {busy ? 'Adding' : 'Add question'}
        </button>
      </div>
      <p className="gv-st-quiet [overflow-wrap:anywhere]" style={{ marginTop: 10 }}>
        It also appears on the {roleLabel} application form. Deleting it there removes this special fee.
      </p>
    </>
  );
}
