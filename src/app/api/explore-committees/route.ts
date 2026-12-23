import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { matchPresetEmblemEntry } from '@/lib/presetNames';
import { experienceBit, type CommitteeIndex } from '@/app/conferences/explore/exploreCommittees';
import { readAllRows } from '@/lib/publicConferences';

/**
 * GET /api/explore-committees
 *
 * What Explore's All Filters needs to know about committees (experience, a crisis, which
 * committee), for every upcoming public conference, as one small answer: about 5,000 rows read at
 * most once an hour and shared by everyone, never per visitor. Anonymous read of what every
 * conference page already shows.
 */

export const revalidate = 3600;

const PAGE = 1000;
/** A committee is offered as a filter from this many conferences. */
const MIN_CONFERENCES = 3;

type Row = { conference_id: string; name: string | null; abbreviation: string | null; difficulty: string | null; committee_type: string | null; logo_url: string | null };

/** Bodies organisers write in several ways: one key each. The presets' own aliases do the rest. */
const SAME: Record<string, string> = {
  'un women': 'csw', unw: 'csw', uncsw: 'csw', csw: 'csw', 'ga 2': 'ecofin', ga2: 'ecofin', hsc: 'hsc',
  gaunga: 'unga', copuos: 'copuos', unoosa: 'copuos', wha: 'who', sc: 'unsc', ip: 'press',
};
const LABEL: Record<string, string> = { csw: 'UN Women', ecofin: 'ECOFIN', hsc: 'HSC', copuos: 'COPUOS', hrc: 'UNHRC', unga: 'General Assembly', crisis: 'Crisis', press: 'Press', legal: 'Legal', senate: 'US Senate', commons: 'House of Commons', arab: 'Arab League', wb: 'World Bank' };
/** Real seals in the repo for bodies outside the presets. */
const LOGO: Record<string, string> = {
  unesco: '/logos/unesco.png', fao: '/logos/fao.png',
  // Bodies of the UN with no seal of their own in the repo wear the UN emblem, as in the committee editor.
  ...Object.fromEntries(['csw', 'unodc', 'ecofin', 'unhcr', 'undp', 'copuos', 'hsc', 'ccpcj', 'ilo', 'cstd', 'uncstd', 'imo', 'unctad', 'hlpf', 'wfp', 'cnd', 'unhabitat', 'unfccc', 'unfpa', 'cpd', 'ctc', 'icao', 'iom', 'unido', 'itu'].map((k) => [k, '/logos/un.svg'])),
};

function keyOf(r: Row): { key: string; label: string; logo: string | null } | null {
  const abbr = (r.abbreviation ?? '').trim();
  const raw = abbr.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const spaced = abbr.toLowerCase().replace(/\s+/g, ' ');
  const same = SAME[spaced] ?? SAME[raw];
  const preset = same ? null : matchPresetEmblemEntry(null, abbr || r.name) ?? matchPresetEmblemEntry(r.name, abbr);
  const key = same ?? preset?.key ?? raw;
  if (!key || key.length > 16) return null;
  const logo = LOGO[key] ?? (preset?.logo || matchPresetEmblemEntry(null, key)?.logo) ?? null;
  return { key, label: LABEL[key] ?? preset?.label ?? (same ? key.toUpperCase() : abbr), logo };
}

export async function GET() {
  const today = new Date().toISOString().slice(0, 10);
  const { data: confs, error } = await readAllRows<{ id: string }>((from, to) => supabase
    .from('conferences').select('id').eq('is_public', true).or(`end_date.gte.${today},end_date.is.null`)
    .order('id').range(from, to));
  if (error) return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  const live = new Set(confs.map((c) => c.id));

  const rows: Row[] = [];
  for (let from = 0; from < PAGE * 40; from += PAGE) {
    const { data, error: e } = await supabase
      .from('conference_committees')
      .select('conference_id, name, abbreviation, difficulty, committee_type, logo_url')
      .order('id').range(from, from + PAGE - 1);
    if (e) return NextResponse.json({ error: 'unavailable' }, { status: 503 });
    rows.push(...((data as Row[]) ?? []));
    if (!data || data.length < PAGE) break;
  }

  const bodies = new Map<string, { label: string; logo: string | null; confs: Set<string> }>();
  const per = new Map<string, { exp: number; crisis: 0 | 1; keys: Set<string> }>();
  for (const r of rows) {
    if (!live.has(r.conference_id)) continue;
    const c = per.get(r.conference_id) ?? { exp: 0, crisis: 0 as 0 | 1, keys: new Set<string>() };
    per.set(r.conference_id, c);
    c.exp |= experienceBit(r.difficulty ?? '');
    if (r.committee_type === 'crisis') c.crisis = 1;
    const k = keyOf(r);
    if (!k) continue;
    c.keys.add(k.key);
    const b = bodies.get(k.key) ?? { label: k.label, logo: k.logo, confs: new Set<string>() };
    b.confs.add(r.conference_id);
    if (!b.logo) b.logo = k.logo;
    bodies.set(k.key, b);
  }
  const offered = [...bodies.entries()]
    .filter(([, b]) => b.confs.size >= MIN_CONFERENCES)
    .sort((a, b) => b[1].confs.size - a[1].confs.size || a[1].label.localeCompare(b[1].label));
  const index = new Map(offered.map(([k], i) => [k, i]));
  const body: CommitteeIndex = {
    committees: offered.map(([key, b]) => ({ key, label: b.label, logo: b.logo, count: b.confs.size })),
    conferences: Object.fromEntries([...per.entries()].map(([id, c]) => [
      id, [c.exp, c.crisis, [...c.keys].map((k) => index.get(k)).filter((i): i is number => i !== undefined)],
    ])),
  };
  return NextResponse.json(body, { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' } });
}
