'use client';

/**
 * The launch track's one-page "Add a Committee" (Peter, 4 Dec 2026: the full
 * committee editor "is just way too much ... it should just be one page").
 * Name and short name side by side, a topic of one or two lines, then the
 * countries: quick bundles above, a type-or-paste box below, the added
 * countries beside the delegates-per-country choice. No type chooser, no chair
 * invites, no emblem upload: everything else stays in Manage → Committees,
 * where the full editor opens this committee as it opens any other.
 *
 * Writes exactly what CommitteeEditorModal's create writes for a General
 * Assembly committee: the conference_committees row (the database gives it its
 * live room, trigger zz_committee_room_on_insert), its committee_country_slots
 * (trigger zz_room_seats_ins seats the room), then start_my_chair_session,
 * which finds that room (harmless, as the editor's doCreate does). Every write
 * is checked; refusals go through friendlyError.
 */

import { useMemo, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { CircleFlag } from '@/components/CircleFlag';
import { BUNDLES, CONFERENCE_COMMITTEE_PRESETS } from '@/components/ConferenceRosterPicker';
import { findCountryFlexible, getCountryByName } from '@/lib/countries';
import { deriveCommitteeAcronym, matchPresetEmblem } from '@/lib/presetNames';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { friendlyError } from '@/lib/friendlyError';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { pressAwareCommitteeType } from '@/lib/press';
import { DEFAULT_COMMITTEE_LANGUAGE } from '@/lib/committeeLanguage';
import { GoButton, LaunchPopup } from './launchKit';

const CSS = `
.lt-acm .lt-r2{display:grid;grid-template-columns:1fr 180px;gap:12px}
@media (max-width:560px){.lt-acm .lt-r2{grid-template-columns:1fr}}
.lt-acm textarea.lt-input{height:auto;padding:10px 14px;resize:none;line-height:1.4}
.lt-acm .lt-sec{margin-top:14px}
.lt-acm .lt-cth{display:flex;align-items:center;gap:10px;margin:0 0 8px}
.lt-acm .lt-cth .lt-lab{margin:0}
.lt-acm .lt-cth .lt-dpc{margin-left:auto;display:flex;align-items:center;gap:6px;font-size:12px;color:var(--lt-soft)}
.lt-acm .lt-dpc .lt-chip{height:28px;min-width:30px;padding:0 9px;justify-content:center;font-size:12.5px}
.lt-acm .lt-bund .lt-chip{height:32px;font-size:12.5px;padding:0 11px}
.lt-acm .lt-bund .lt-chip.lt-hint{background:color-mix(in srgb,#EED98A 40%,#FAF8F3);box-shadow:0 0 0 1px #E2C66A}
.lt-acm .lt-paste{display:flex;gap:10px;align-items:flex-start;margin-top:10px}
.lt-acm .lt-paste textarea{flex:1}
.lt-acm .lt-unk{margin-top:8px;font-size:12.5px;color:#4A4238;display:flex;flex-wrap:wrap;align-items:center;gap:8px;line-height:1.4}
.lt-acm .lt-added{margin-top:12px;border-radius:14px;background:#FAF8F3;box-shadow:0 0 0 1px rgba(27,56,40,.1);padding:10px;min-height:56px;max-height:150px;overflow:auto;display:flex;flex-wrap:wrap;gap:6px;align-content:flex-start}
.lt-acm .lt-added .lt-empty{font-size:12.5px;color:var(--lt-soft);align-self:center;padding:0 4px}
.lt-acm .lt-cpill{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 4px 0 5px;border-radius:999px;background:#fff;box-shadow:0 0 0 1px rgba(27,56,40,.12);font-size:12.5px;font-weight:600}
.lt-acm .lt-cpill button{width:22px;height:22px;border-radius:50%;border:0;background:none;display:grid;place-items:center;cursor:pointer;color:var(--lt-soft)}
.lt-acm .lt-cpill button:hover{background:#EDE7D8;color:#1C1410}
.lt-acm .lt-cpill button:focus{outline:none}
.lt-acm .lt-cpill button:focus-visible{outline:2px solid #B6871F}
.lt-acm .lt-cpill button svg{width:12px;height:12px}
.lt-acm .lt-foot{display:flex;align-items:center;gap:14px;margin-top:16px}
.lt-acm .lt-foot .lt-go{margin-left:auto}
.lt-acm .lt-err{margin-top:10px;font-size:12.5px;font-weight:600;color:#8B2020}
`;

const BUNDLE_ORDER = ['P5', 'G7', 'G20', 'EU', 'NATO', 'ASEAN', 'ArabLeague', 'BRICS'] as const;

/** Every UN member, the same list the UN General Assembly preset uses. */
const ALL_UN = CONFERENCE_COMMITTEE_PRESETS.find((p) => p.acronym === 'GA/UNGA')?.members ?? [];

const norm = (s: string) => s.trim().toLowerCase();

/** A preset committee the typed name or short name names ("UNSC", "World Health
 *  Organization"), when it brings a country list. */
function presetFor(name: string, short: string) {
  const keys = [norm(name), norm(short)].filter(Boolean);
  if (keys.length === 0) return null;
  return CONFERENCE_COMMITTEE_PRESETS.find((p) =>
    p.rosterMode !== 'character' && p.members.length > 0 &&
    (keys.includes(norm(p.name)) || p.acronym.split('/').some((a) => keys.includes(norm(a)))),
  ) ?? null;
}

export function AddCommitteePopup({ conferenceId, existingNames, onClose, onSaved }: {
  conferenceId: string;
  /** The conference's committee names, so a second one with the same name is refused. */
  existingNames: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState('');
  const [short, setShort] = useState('');
  const [topic, setTopic] = useState('');
  const [countries, setCountries] = useState<string[]>([]);
  const [perCountry, setPerCountry] = useState<1 | 2 | 3>(1);
  const [paste, setPaste] = useState('');
  const [unknown, setUnknown] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const have = useMemo(() => new Set(countries.map(norm)), [countries]);
  const preset = presetFor(name, short);
  const shortSuggestion = name.trim() ? deriveCommitteeAcronym(name) : '';

  function addMany(list: string[]) {
    const seen = new Set(have);
    const next = [...countries];
    for (const n of list) {
      const k = norm(n);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      next.push(n.trim());
    }
    setCountries(next);
  }

  /** Type or paste: commas, semicolons, tabs and new lines all split. Known
   *  countries go straight in; anything else waits in one line below. */
  function addPasted() {
    const tokens = paste.split(/\r?\n|[,;\t]|[·•]/).map((s) => s.trim()).filter(Boolean);
    if (tokens.length === 0) return;
    const found: string[] = [];
    const odd: string[] = [];
    for (const t of tokens) {
      const hit = findCountryFlexible(t);
      if (hit) found.push(hit); else odd.push(t);
    }
    addMany(found);
    setUnknown((u) => [...u, ...odd.filter((o) => !u.some((x) => norm(x) === norm(o)) && !have.has(norm(o)))]);
    setPaste('');
  }

  function bundleOn(members: string[]) {
    return members.length > 0 && members.every((m) => have.has(norm(m)));
  }

  function toggleBundle(members: string[]) {
    if (bundleOn(members)) {
      const drop = new Set(members.map(norm));
      setCountries((c) => c.filter((x) => !drop.has(norm(x))));
    } else {
      addMany(members);
    }
  }

  async function save() {
    const n = name.trim();
    if (!n) { setError('Give the committee a name.'); return; }
    if (existingNames.some((x) => norm(x) === norm(n))) { setError(`${n} is already one of your committees.`); return; }
    setSaving(true);
    setError('');
    const client = await getFreshAuthedClient();
    if (!client) { setSaving(false); setError('Your session has expired. Refresh the page and sign in again.'); return; }
    const abbreviation = short.trim() || deriveCommitteeAcronym(n) || null;
    const { data: created, error: insErr } = await client.from('conference_committees').insert({
      conference_id: conferenceId,
      name: n,
      abbreviation,
      topics: topic.trim() ? [topic.trim().replace(/\s+/g, ' ')] : [],
      difficulty: 'intermediate',
      committee_type: pressAwareCommitteeType('general-assembly', n, abbreviation ?? ''),
      total_slots: Math.max(1, countries.length),
      notification_email: null,
      logo_url: matchPresetEmblem(n, abbreviation),
      delegation_size: perCountry,
      groups: [],
      working_language: DEFAULT_COMMITTEE_LANGUAGE,
    }).select('id').single();
    if (insErr || !created) {
      setSaving(false);
      setError(friendlyError(insErr, "Couldn't add the committee. Please try again."));
      return;
    }
    if (countries.length > 0) {
      const { data: slots, error: slotErr } = await client.from('committee_country_slots').insert(
        countries.map((c) => ({
          conference_committee_id: created.id,
          country_code: getCountryByName(c)?.code ?? c,
          country_name: c,
          delegation_size: perCountry,
          importance: 'standard',
          is_observer: false,
          logo_url: null,
          group_id: null,
        })),
      ).select('id');
      if (slotErr || (slots?.length ?? 0) !== countries.length) {
        // The committee exists; saving again would add it twice. Close and fix the
        // countries in Committees.
        setSaving(false);
        notifyErr(`${n} was added, but its countries were not saved. Add them in Committees.`);
        onSaved();
        onClose();
        return;
      }
    }
    // The room already exists (database trigger); this finds it, as the editor does.
    try { await client.rpc('start_my_chair_session', { p_committee: created.id }); } catch { /* the chair can start it from their page */ }
    setSaving(false);
    notifyOk(`${n} added`);
    onSaved();
    onClose();
  }

  const bundles: { key: string; label: string; members: string[]; hint?: boolean }[] = [
    ...(preset ? [{ key: `preset:${preset.acronym}`, label: `${preset.acronym.split('/')[0]} members`, members: preset.members, hint: true }] : []),
    ...BUNDLE_ORDER.map((k) => ({ key: k, label: BUNDLES[k].label, members: BUNDLES[k].members })),
    { key: 'all', label: 'All UN members', members: ALL_UN },
  ];

  return (
    <LaunchPopup title="Add a Committee" labelId="lt-acm-title" onClose={onClose} width={720}>
      <style>{CSS}</style>
      <div className="lt-acm">
        <div className="lt-r2" style={{ marginTop: 10 }}>
          <div>
            <label className="lt-lab" htmlFor="lt-acm-name">Name</label>
            <input id="lt-acm-name" className="lt-input" value={name} autoFocus maxLength={120}
              onChange={(e) => { setName(e.target.value); setError(''); }}
              placeholder="UN Security Council" />
          </div>
          <div>
            <label className="lt-lab" htmlFor="lt-acm-short">Short name</label>
            <input id="lt-acm-short" className="lt-input" value={short} maxLength={20}
              onChange={(e) => setShort(e.target.value)}
              placeholder={shortSuggestion || 'UNSC'} />
          </div>
        </div>

        <div className="lt-sec">
          <label className="lt-lab" htmlFor="lt-acm-topic">Topic</label>
          <textarea id="lt-acm-topic" className="lt-input" rows={2} maxLength={200} value={topic}
            onChange={(e) => setTopic(e.target.value.replace(/\n/g, ' '))}
            placeholder="The situation in the Red Sea" />
        </div>

        <div className="lt-sec">
          <div className="lt-cth">
            <span className="lt-lab">Countries{countries.length > 0 ? ` (${countries.length})` : ''}</span>
            <div className="lt-dpc" role="group" aria-label="Delegates per country">
              Delegates per country
              {([1, 2, 3] as const).map((k) => (
                <button key={k} type="button" className="lt-chip" aria-pressed={perCountry === k} onClick={() => setPerCountry(k)}>{k}</button>
              ))}
            </div>
          </div>
          <div className="lt-chips lt-bund">
            {bundles.map((b) => {
              const on = bundleOn(b.members);
              return (
                <button key={b.key} type="button" className={`lt-chip${b.hint && !on ? ' lt-hint' : ''}`} aria-pressed={on} onClick={() => toggleBundle(b.members)}>
                  {on ? <Check size={13} strokeWidth={2} /> : <Plus size={13} strokeWidth={2} />}{b.label}
                </button>
              );
            })}
          </div>
          <div className="lt-paste">
            <textarea className="lt-input" rows={2} value={paste} aria-label="Type or paste countries"
              onChange={(e) => setPaste(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); addPasted(); } }}
              placeholder="Type or paste countries, separated by commas or new lines" />
            <GoButton className="alt" onClick={addPasted} disabled={!paste.trim()}><Plus strokeWidth={1.8} />Add</GoButton>
          </div>
          {unknown.length > 0 && (
            <div className="lt-unk">
              <span>Not countries we know: <b>{unknown.join(', ')}</b></span>
              <button type="button" className="lt-link" onClick={() => { addMany(unknown); setUnknown([]); }}>Add as written</button>
              <button type="button" className="lt-link" onClick={() => setUnknown([])}>Leave out</button>
            </div>
          )}
          <div className="lt-added" aria-label="Countries added">
            {countries.length === 0
              ? <span className="lt-empty">No countries yet. Pick a bundle or paste a list, or add them later in Committees.</span>
              : countries.map((c) => (
                <span key={c} className="lt-cpill">
                  <CircleFlag code={getCountryByName(c)?.code ?? ''} country={c} size={20} decorative />
                  {c}
                  <button type="button" aria-label={`Remove ${c}`} onClick={() => setCountries((l) => l.filter((x) => x !== c))}><X strokeWidth={2} /></button>
                </span>
              ))}
          </div>
        </div>

        {error && <div className="lt-err" role="alert">{error}</div>}
        <div className="lt-foot">
          {countries.length > 0 && <button type="button" className="lt-link" onClick={() => setCountries([])}>Clear countries</button>}
          <GoButton onClick={() => { void save(); }} disabled={saving || !name.trim()}>
            <Check strokeWidth={1.8} />{saving ? 'Adding' : 'Add committee'}
          </GoButton>
        </div>
      </div>
    </LaunchPopup>
  );
}
