'use client';

// The premium listing editor: every field of admin_job_premium_save, laid out
// in two columns on wide screens, with the question builder underneath.

import { useMemo, useState } from 'react';
import {
  ArrowDown, ArrowUp, Award, Banknote, BedDouble, Building2, FileText, Gavel, Gem, Globe, Layers, MapPin,
  Plane, Plus, Trash2, X, Briefcase, Users, type LucideIcon,
} from 'lucide-react';
import { NEU, OUTFIT } from '@/components/neu';
import GSelect from '@/components/GSelect';
import { DatePicker } from '@/components/DatePicker';
import { LogoDisc } from '@/components/LogoDisc';
import { CircleFlag, flagMonogram } from '@/components/CircleFlag';
import { notifyOk } from '@/lib/appNotify';
import { UN_COUNTRIES } from '@/lib/countries';
import {
  JOB_OFFER_LABEL, JOB_OFFER_ORDER, JOB_ROLE_LABEL,
  type JobOffer, type JobOffers, type JobRole,
} from '@/lib/jobBoard';
import { RED, WHITE_CARD } from '../staffBits';
import {
  INPUT, Label, MainButton, SoftButton, Toggle, rpc, writeError, type AdminListing, type AdminQuestion,
} from './shared';

const EMPTY_OFFERS: JobOffers = { paid: false, paid_amount: null, accommodation: false, travel: false, certificate: false, letter: false };

interface Draft {
  id: string | null;
  ext_name: string;
  ext_city: string;
  ext_country: string;
  ext_format: '' | 'in-person' | 'online' | 'hybrid';
  ext_logo_url: string;
  ext_website: string;
  role: '' | JobRole;
  title: string;
  description: string;
  offers: JobOffers;
  premium_apply: 'link' | 'form';
  outside_url: string;
  questions: AdminQuestion[];
  deadline: string; // YYYY-MM-DD or ''
}

function draftFromListing(l: AdminListing | null): Draft {
  if (!l) {
    return {
      id: null, ext_name: '', ext_city: '', ext_country: '', ext_format: '', ext_logo_url: '', ext_website: '',
      role: '', title: '', description: '', offers: { ...EMPTY_OFFERS }, premium_apply: 'link', outside_url: '',
      questions: [], deadline: '',
    };
  }
  const c = l.conference;
  const fmt = c?.format;
  return {
    id: l.id,
    ext_name: c?.name ?? '',
    ext_city: c?.city ?? '',
    ext_country: c?.country ?? '',
    ext_format: fmt === 'in-person' || fmt === 'online' || fmt === 'hybrid' ? fmt : '',
    ext_logo_url: c?.logo_url ?? '',
    ext_website: c?.website ?? '',
    role: l.role ?? '',
    title: l.title ?? '',
    description: l.description ?? '',
    offers: { ...EMPTY_OFFERS, ...(l.offers ?? {}) },
    premium_apply: l.premium_apply === 'form' ? 'form' : 'link',
    outside_url: l.outside_url ?? '',
    questions: (l.questions ?? []).map(qq => ({
      id: qq.id, text: qq.text ?? '', type: qq.type ?? 'text', options: qq.options ?? [],
      ideal: qq.ideal ?? null, essential: !!qq.essential,
    })),
    deadline: l.deadline ? l.deadline.slice(0, 10) : '',
  };
}

function deadlineIso(d: string): string | null {
  return d ? `${d}T23:59:59Z` : null;
}

function payloadFromDraft(d: Draft): Record<string, unknown> {
  const form = d.premium_apply === 'form';
  return {
    ...(d.id ? { id: d.id } : {}),
    title: d.title.trim(),
    description: d.description,
    offers: { ...d.offers, paid_amount: d.offers.paid ? (d.offers.paid_amount?.trim() || null) : null },
    questions: form
      ? d.questions.map(qq => ({
          id: qq.id, text: qq.text.trim(), type: qq.type,
          options: qq.type === 'choice' ? qq.options.map(o => o.trim()).filter(Boolean) : [],
          ideal: qq.type === 'text' ? null : (qq.ideal || null),
          essential: qq.type === 'text' ? false : qq.essential,
        }))
      : [],
    premium_apply: d.premium_apply,
    outside_url: form ? '' : d.outside_url.trim(),
    deadline: deadlineIso(d.deadline),
    role: d.role || null,
    ext_name: d.ext_name, ext_city: d.ext_city, ext_country: d.ext_country, ext_format: d.ext_format || null,
    ext_logo_url: d.ext_logo_url.trim(), ext_website: d.ext_website,
  };
}

/** The full payload from a row, so a close never blanks a field (the save writes every field). */
export function premiumPayloadFromListing(l: AdminListing): Record<string, unknown> {
  return payloadFromDraft(draftFromListing(l));
}

function nextQuestionId(qs: AdminQuestion[]): string {
  const used = new Set(qs.map(x => x.id));
  let n = 1;
  while (used.has(`q${n}`)) n += 1;
  return `q${n}`;
}

const ico = (Icon: LucideIcon) => <Icon size={15} strokeWidth={1.5} aria-hidden />;

const FORMAT_OPTIONS = [
  { value: '' as const, label: 'Not set' },
  { value: 'in-person' as const, label: 'In person', icon: ico(MapPin) },
  { value: 'online' as const, label: 'Online', icon: ico(Globe) },
  { value: 'hybrid' as const, label: 'Hybrid', icon: ico(Layers) },
];
const ROLE_OPTIONS = [
  { value: '' as const, label: 'None' },
  { value: 'chair' as const, label: JOB_ROLE_LABEL.chair, icon: ico(Gavel) },
  { value: 'secretariat' as const, label: JOB_ROLE_LABEL.secretariat, icon: ico(Briefcase) },
  { value: 'staff' as const, label: JOB_ROLE_LABEL.staff, icon: ico(Users) },
];
const TYPE_OPTIONS = [
  { value: 'yesno' as const, label: 'Yes or no' },
  { value: 'choice' as const, label: 'Choice' },
  { value: 'text' as const, label: 'Text' },
];
const OFFER_ICON: Record<JobOffer, LucideIcon> = {
  paid: Banknote, accommodation: BedDouble, travel: Plane, certificate: Award, letter: FileText,
};
const COUNTRY_OPTIONS = [
  { value: '', label: 'Not set', icon: undefined as React.ReactNode },
  ...UN_COUNTRIES.map(c => ({ value: c.name, label: c.name, icon: <CircleFlag code={c.code} size={18} decorative /> as React.ReactNode })),
];

function SectionTitle({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2" style={{ fontFamily: OUTFIT, fontSize: 15, fontWeight: 700, color: NEU.ink }}>
      <Icon size={17} strokeWidth={1.5} aria-hidden />{children}
    </div>
  );
}

export default function PremiumEditor({ listing, onClose, onSaved }: { listing: AdminListing | null; onClose: () => void; onSaved: () => void }) {
  const [d, setD] = useState<Draft>(() => draftFromListing(listing));
  const [busy, setBusy] = useState<null | 'draft' | 'publish'>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD(prev => ({ ...prev, [k]: v }));
  const isLive = (listing?.status ?? '') === 'live';

  const countryOptions = useMemo(() => {
    if (!d.ext_country || COUNTRY_OPTIONS.some(o => o.value === d.ext_country)) return COUNTRY_OPTIONS;
    return [...COUNTRY_OPTIONS, { value: d.ext_country, label: d.ext_country, icon: <CircleFlag country={d.ext_country} size={18} decorative /> as React.ReactNode }];
  }, [d.ext_country]);

  const save = async (publish: boolean) => {
    if (busy) return;
    if (d.title.trim().length < 3) { setProblem('Give the listing a title.'); return; }
    setBusy(publish ? 'publish' : 'draft');
    setProblem(null);
    const r = await rpc('admin_job_premium_save', { p: { ...payloadFromDraft(d), publish } });
    setBusy(null);
    // A refused publish still saved the fields, and hands back the id.
    if (r.data?.id && !d.id) set('id', r.data.id);
    const e = writeError(r);
    if (e) {
      setProblem(r.data?.field ? `${r.data.field}: ${e}` : e);
      onSaved();
      return;
    }
    if (publish) {
      notifyOk('Listing published');
      onSaved();
      onClose();
    } else {
      notifyOk(isLive ? 'Changes saved' : 'Draft saved. Drafts do not show in the list until published');
      onSaved();
    }
  };

  const setQuestion = (i: number, patch: Partial<AdminQuestion>) =>
    setD(prev => ({ ...prev, questions: prev.questions.map((x, j) => (j === i ? { ...x, ...patch } : x)) }));
  const moveQuestion = (i: number, dir: -1 | 1) =>
    setD(prev => {
      const qs = [...prev.questions];
      const j = i + dir;
      if (j < 0 || j >= qs.length) return prev;
      [qs[i], qs[j]] = [qs[j], qs[i]];
      return { ...prev, questions: qs };
    });
  const removeQuestion = (i: number) => setD(prev => ({ ...prev, questions: prev.questions.filter((_, j) => j !== i) }));
  const addQuestion = () =>
    setD(prev => prev.questions.length >= 5 ? prev : ({
      ...prev,
      questions: [...prev.questions, { id: nextQuestionId(prev.questions), text: '', type: 'yesno', options: [], ideal: null, essential: false }],
    }));

  const toggleOffer = (k: JobOffer) => setD(prev => ({ ...prev, offers: { ...prev.offers, [k]: !prev.offers[k] } }));

  const iconBtn = (color: string, disabled = false): React.CSSProperties => ({
    background: 'transparent', border: 'none', cursor: disabled ? 'default' : 'pointer', color, opacity: disabled ? 0.35 : 1, lineHeight: 0,
  });

  return (
    <div style={{ ...WHITE_CARD, borderRadius: 18, padding: '20px 24px' }}>
      <div className="flex items-center gap-2 mb-5">
        <Gem size={20} strokeWidth={1.5} style={{ color: NEU.ink }} aria-hidden />
        <h2 style={{ fontFamily: OUTFIT, fontSize: 'clamp(18px, 1.6vw, 22px)', fontWeight: 700, color: NEU.ink }}>
          {listing ? 'Edit Premium Listing' : d.id ? 'Premium Listing Draft' : 'New Premium Listing'}
        </h2>
        <div className="flex-1" />
        <button type="button" onClick={onClose} aria-label="Close editor" className="focus:outline-none" style={iconBtn(NEU.inkSoft)}>
          <X size={18} strokeWidth={1.5} />
        </button>
      </div>

      <div className="grid gap-x-10 gap-y-6" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))' }}>
        {/* Left: the organisation and the place */}
        <div className="flex flex-col gap-3">
          <SectionTitle icon={Building2}>The Organisation</SectionTitle>
          <div className="flex items-center gap-3">
            <LogoDisc src={d.ext_logo_url.trim() || null} alt="" size={52} fallbackText={flagMonogram(d.ext_name || 'Org', 3)} />
            <div className="flex-1">
              <Label>Organisation</Label>
              <input value={d.ext_name} onChange={e => set('ext_name', e.target.value)} className="focus:outline-none" style={INPUT} />
            </div>
          </div>
          <div className="grid gap-3" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <div><Label>City</Label><input value={d.ext_city} onChange={e => set('ext_city', e.target.value)} className="focus:outline-none" style={INPUT} /></div>
            <div><Label>Country</Label><GSelect value={d.ext_country} onChange={v => set('ext_country', v)} options={countryOptions} searchable size="sm" placeholder="Not set" /></div>
          </div>
          <div className="grid gap-3" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <div><Label>Format</Label><GSelect value={d.ext_format} onChange={v => set('ext_format', v)} options={FORMAT_OPTIONS} size="sm" /></div>
            <div><Label>Role (optional)</Label><GSelect value={d.role} onChange={v => set('role', v)} options={ROLE_OPTIONS} size="sm" /></div>
          </div>
          <div><Label>Logo URL (optional)</Label><input value={d.ext_logo_url} onChange={e => set('ext_logo_url', e.target.value)} placeholder="https://" className="focus:outline-none" style={INPUT} /></div>
          <div><Label>Website (optional)</Label><input value={d.ext_website} onChange={e => set('ext_website', e.target.value)} placeholder="https://" className="focus:outline-none" style={INPUT} /></div>
          <div><Label>Deadline (optional)</Label><DatePicker value={d.deadline} onChange={v => set('deadline', v)} futureOnly clearable /></div>
        </div>

        {/* Right: the listing */}
        <div className="flex flex-col gap-3">
          <SectionTitle icon={FileText}>The Listing</SectionTitle>
          <div><Label>Title</Label><input value={d.title} onChange={e => set('title', e.target.value)} maxLength={80} className="focus:outline-none" style={INPUT} /></div>
          <div>
            <Label>Description</Label>
            <textarea value={d.description} onChange={e => set('description', e.target.value)} rows={8} maxLength={4000} className="focus:outline-none" style={{ ...INPUT, resize: 'vertical' }} />
          </div>
          <div>
            <Label>Offers</Label>
            <div className="flex flex-wrap gap-2">
              {JOB_OFFER_ORDER.map(k => (
                <Toggle key={k} icon={OFFER_ICON[k]} on={!!d.offers[k]} onClick={() => toggleOffer(k)}>{JOB_OFFER_LABEL[k]}</Toggle>
              ))}
            </div>
            {d.offers.paid && (
              <input value={d.offers.paid_amount ?? ''} onChange={e => set('offers', { ...d.offers, paid_amount: e.target.value })}
                placeholder="Amount, like $200" maxLength={40} className="focus:outline-none mt-2" style={{ ...INPUT, maxWidth: 240 }} />
            )}
          </div>
        </div>
      </div>

      {/* How people apply */}
      <div className="mt-7 flex flex-col gap-3" style={{ paddingTop: 20, borderTop: '1px solid color-mix(in srgb, var(--gv-main) 10%, transparent)' }}>
        <SectionTitle icon={Users}>How People Apply</SectionTitle>
        <div className="flex gap-2 flex-wrap">
          <Toggle on={d.premium_apply === 'link'} onClick={() => set('premium_apply', 'link')}>Outside link</Toggle>
          <Toggle on={d.premium_apply === 'form'} onClick={() => set('premium_apply', 'form')}>Gavelling form</Toggle>
        </div>
        {d.premium_apply === 'link' ? (
          <input value={d.outside_url} onChange={e => set('outside_url', e.target.value)} placeholder="https://" className="focus:outline-none" style={{ ...INPUT, maxWidth: 560 }} />
        ) : (
          <div className="flex flex-col gap-3">
            <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 440px), 1fr))' }}>
              {d.questions.map((qq, i) => (
                <div key={qq.id} style={{ background: NEU.wash, borderRadius: 14, border: '1px solid color-mix(in srgb, var(--gv-main) 10%, transparent)', padding: '12px 14px' }}>
                  <div className="flex items-center gap-2 mb-2">
                    <p style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, color: NEU.inkSoft }}>Question {i + 1}</p>
                    <div className="flex-1" />
                    <button type="button" onClick={() => moveQuestion(i, -1)} disabled={i === 0} aria-label="Move up" className="focus:outline-none" style={iconBtn(NEU.forest, i === 0)}><ArrowUp size={16} strokeWidth={1.5} /></button>
                    <button type="button" onClick={() => moveQuestion(i, 1)} disabled={i === d.questions.length - 1} aria-label="Move down" className="focus:outline-none" style={iconBtn(NEU.forest, i === d.questions.length - 1)}><ArrowDown size={16} strokeWidth={1.5} /></button>
                    <button type="button" onClick={() => removeQuestion(i)} aria-label="Remove question" className="focus:outline-none" style={iconBtn(RED)}><Trash2 size={16} strokeWidth={1.5} /></button>
                  </div>
                  <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <input value={qq.text} onChange={e => setQuestion(i, { text: e.target.value })} maxLength={200} placeholder="The question" className="focus:outline-none" style={INPUT} />
                    </div>
                    <div>
                      <Label>Type</Label>
                      <GSelect value={qq.type} size="sm" options={TYPE_OPTIONS}
                        onChange={v => setQuestion(i, {
                          type: v, ideal: null,
                          essential: v === 'text' ? false : qq.essential,
                          options: v === 'choice' ? (qq.options.length >= 2 ? qq.options : ['', '']) : [],
                        })} />
                    </div>
                    {qq.type !== 'text' && (
                      <div>
                        <Label>Ideal answer (optional)</Label>
                        <GSelect
                          value={qq.ideal ?? ''}
                          size="sm"
                          onChange={v => setQuestion(i, { ideal: v || null })}
                          options={[
                            { value: '', label: 'None' },
                            ...(qq.type === 'yesno'
                              ? [{ value: 'Yes', label: 'Yes' }, { value: 'No', label: 'No' }]
                              : Array.from(new Set(qq.options.map(o => o.trim()).filter(Boolean))).map(o => ({ value: o, label: o }))),
                          ]}
                        />
                      </div>
                    )}
                    {qq.type !== 'text' && (
                      <div className="flex items-end">
                        <Toggle on={qq.essential} onClick={() => setQuestion(i, { essential: !qq.essential })}>Essential</Toggle>
                      </div>
                    )}
                  </div>
                  {qq.type === 'choice' && (
                    <div className="mt-3 flex flex-col gap-2">
                      <Label>Choices (2 to 6)</Label>
                      {qq.options.map((o, oi) => (
                        <div key={oi} className="flex items-center gap-2">
                          <input value={o} onChange={e => setQuestion(i, { options: qq.options.map((x, xj) => (xj === oi ? e.target.value : x)) })}
                            placeholder={`Choice ${oi + 1}`} className="focus:outline-none" style={{ ...INPUT, maxWidth: 360 }} />
                          <button type="button" onClick={() => setQuestion(i, { options: qq.options.filter((_, xj) => xj !== oi), ideal: qq.ideal === o ? null : qq.ideal })}
                            disabled={qq.options.length <= 2} aria-label="Remove choice" className="focus:outline-none" style={iconBtn(RED, qq.options.length <= 2)}>
                            <X size={15} strokeWidth={1.5} />
                          </button>
                        </div>
                      ))}
                      {qq.options.length < 6 && (
                        <div><SoftButton icon={Plus} onClick={() => setQuestion(i, { options: [...qq.options, ''] })}>Add choice</SoftButton></div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
            {d.questions.length < 5 && (
              <div><SoftButton icon={Plus} onClick={addQuestion}>Add question</SoftButton></div>
            )}
            <p style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft }}>Up to 5 screening questions.</p>
          </div>
        )}
      </div>

      {problem && <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: RED, marginTop: 14, overflowWrap: 'anywhere' }}>{problem}</p>}

      <div className="flex items-center gap-2 flex-wrap mt-6">
        <MainButton onClick={() => void save(true)} busy={busy === 'publish'} disabled={!!busy}>{isLive ? 'Save and publish' : 'Publish'}</MainButton>
        <SoftButton onClick={() => void save(false)} busy={busy === 'draft'} disabled={!!busy}>{isLive ? 'Save changes' : 'Save draft'}</SoftButton>
        <SoftButton onClick={onClose} disabled={!!busy}>Cancel</SoftButton>
      </div>
    </div>
  );
}
