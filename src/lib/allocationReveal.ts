'use client';

// ── "You Are Spain": the allocation reveal ───────────────────────────────────
//
// The pop-up a delegate sees on the first full page load after the organisers
// SEND their allocation (owner, 29 Nov 2026, version B of the design board
// https://claude.ai/artifact/KdARcr1YH3tQPsYWZYT3Df). This file is its data:
// which allocation to reveal, and the seen mark. The gate is
// src/components/allocationReveal/AllocationRevealGate.tsx.
//
// WHAT COUNTS. The caller's own `conference_allocations` rows with
// `allocation_sent = true` (an unsent allocation stays hidden, as on
// /account/conferences, so the pop-up arrives with the allocation email and a
// seat still being moved never leaks), at a conference that is not over. Read
// as the caller through RLS ("Users read own allocations", by user_id), the
// same rule the role page reads by, so the pop-up never announces a seat the
// role page cannot show. Rows whose user_id is empty (57 found on 29 Nov 2026,
// UIMUN / KRMUN / YOMUN, from allocations/page.tsx taking the account from
// the embedded profile) are invisible to both until they are backfilled: that
// fix is the chat's Supabase work and also mends their role pages.
//
// SEEN. Once per allocation per account, in the database: `mark_items_seen`
// into `user_seen_markers` (own rows, synced across devices) under
// `allocation-reveal:<allocation id>`, compared with `allocation_sent_at`, so
// an allocation sent again (a new seat) shows again. The same call marks the
// "Needs your attention" row (`allocation:<id>`) seen: the pop-up told them.
// Mirrored in localStorage so it never comes back on this device while the
// write is in flight or if it fails.
//
// Reads: one small query for everyone signed in (their sent allocations, at
// most 10), a second for the seen marks only when there is one, and the
// committee, conference, study guide, role and crest only when a reveal is due.

import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { hasConcluded } from '@/lib/conferenceDates';
import { effectiveSlotArt, parseGroups, type SlotArtSource } from '@/lib/slotGroups';
import type { ConferenceTheme } from '@/lib/theme';

export const REVEAL_SEEN_PREFIX = 'allocation-reveal:';

export interface AllocationReveal {
  allocationId: string;
  conference: {
    id: string;
    slug: string;
    /** The acronym when there is one, else the full name. */
    name: string;
    startDate: string | null;
    endDate: string | null;
    datesTbd: boolean;
    logoUrl: string | null;
    bannerUrl: string | null;
    listedBy: string | null;
    theme: ConferenceTheme | null;
  };
  committee: { name: string; abbreviation: string | null; logoUrl: string | null };
  seat: { name: string; code: string | null; crestUrl: string | null };
  /** The role page this allocation belongs to. */
  roleHref: string;
  /** The position paper, only while its deadline is ahead and submissions are on. */
  paper: { label: string; dueAt: string } | null;
  /** A study guide the delegate can open now (RLS returns only released ones). */
  studyGuide: boolean;
}

interface AllocRow {
  id: string;
  conference_id: string;
  conference_committee_id: string;
  country_code: string | null;
  country_name: string;
  application_id: string | null;
  allocation_sent_at: string | null;
  created_at: string;
}

interface ConfRow {
  id: string;
  slug: string;
  acronym: string | null;
  full_name: string | null;
  start_date: string | null;
  end_date: string | null;
  dates_tbd: boolean | null;
  logo_url: string | null;
  banner_url: string | null;
  listed_by: string | null;
  theme: ConferenceTheme | null;
}

const sentMs = (r: AllocRow) => Date.parse(r.allocation_sent_at ?? r.created_at) || 0;

// ── The local mirror of the seen marks ───────────────────────────────────────

const localKey = (uid: string) => `gavelling-allocation-reveal-seen:${uid}`;

function readLocalSeen(uid: string): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(localKey(uid));
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) if (typeof v === 'number') out[k] = v;
    return out;
  } catch {
    return {};
  }
}

function writeLocalSeen(uid: string, allocationId: string) {
  try {
    const next = { ...readLocalSeen(uid), [allocationId]: Date.now() };
    const kept = Object.entries(next).sort((a, b) => b[1] - a[1]).slice(0, 50);
    window.localStorage.setItem(localKey(uid), JSON.stringify(Object.fromEntries(kept)));
  } catch { /* blocked storage: the database mark still applies */ }
}

/** Mark this allocation's reveal (and its attention row) seen. Local first, then the database. */
export async function markRevealSeen(uid: string, allocationId: string): Promise<void> {
  writeLocalSeen(uid, allocationId);
  try {
    const client = await getFreshAuthedClient();
    if (!client) return;
    await client.rpc('mark_items_seen', { p_keys: [`${REVEAL_SEEN_PREFIX}${allocationId}`, `allocation:${allocationId}`] });
  } catch { /* best effort: the local mirror keeps it closed on this device */ }
}

// ── The read ─────────────────────────────────────────────────────────────────

/** The newest sent, unseen allocation at a conference that is not over, or null. */
export async function fetchAllocationReveal(uid: string): Promise<AllocationReveal | null> {
  const client = await getFreshAuthedClient();
  if (!client) return null;

  const { data: allocData, error: allocErr } = await client
    .from('conference_allocations')
    .select('id, conference_id, conference_committee_id, country_code, country_name, application_id, allocation_sent_at, created_at')
    .eq('user_id', uid)
    .eq('allocation_sent', true)
    .order('allocation_sent_at', { ascending: false, nullsFirst: false })
    .limit(10);
  if (allocErr || !allocData || allocData.length === 0) return null;
  const allocs = allocData as AllocRow[];

  // Seen marks. A failed read shows nothing: better silent than shown twice.
  const { data: markData, error: markErr } = await client
    .from('user_seen_markers')
    .select('key, seen_at')
    .eq('user_id', uid)
    .in('key', allocs.map((a) => `${REVEAL_SEEN_PREFIX}${a.id}`));
  if (markErr) return null;
  const serverSeen = new Map<string, number>();
  for (const m of (markData ?? []) as { key: string; seen_at: string }[]) {
    serverSeen.set(m.key.slice(REVEAL_SEEN_PREFIX.length), Date.parse(m.seen_at) || 0);
  }
  const localSeen = readLocalSeen(uid);
  const unseen = allocs.filter((a) => {
    const at = sentMs(a);
    return !((serverSeen.get(a.id) ?? -1) >= at || (localSeen[a.id] ?? -1) >= at);
  });
  if (unseen.length === 0) return null;

  const { data: confData, error: confErr } = await client
    .from('conferences')
    .select('id, slug, acronym, full_name, start_date, end_date, dates_tbd, logo_url, banner_url, listed_by, theme')
    .in('id', Array.from(new Set(unseen.map((a) => a.conference_id))));
  if (confErr || !confData) return null;
  const confs = new Map((confData as ConfRow[]).map((c) => [c.id, c]));
  const pick = unseen.find((a) => {
    const c = confs.get(a.conference_id);
    return !!c && !!c.slug && !hasConcluded(c);
  });
  if (!pick) return null;
  const conf = confs.get(pick.conference_id)!;

  const [committeeRes, guideRes, appRes, slotRes] = await Promise.all([
    client
      .from('conference_committees')
      .select('name, abbreviation, logo_url, position_paper_deadline, pp_submissions_enabled, position_paper_label, groups')
      .eq('id', pick.conference_committee_id)
      .maybeSingle(),
    client
      .from('study_guides')
      .select('id')
      .eq('conference_committee_id', pick.conference_committee_id)
      .limit(1),
    pick.application_id
      ? client.from('applications').select('role').eq('id', pick.application_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    pick.country_code
      ? client
          .from('committee_country_slots')
          .select('country_code, logo_url, group_id')
          .eq('conference_committee_id', pick.conference_committee_id)
          .eq('country_code', pick.country_code)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  const committee = committeeRes.data as {
    name: string; abbreviation: string | null; logo_url: string | null;
    position_paper_deadline: string | null; pp_submissions_enabled: boolean | null;
    position_paper_label: string | null; groups: unknown;
  } | null;
  if (committeeRes.error || !committee) return null;

  const art = slotRes.data ? effectiveSlotArt(slotRes.data as SlotArtSource, parseGroups(committee.groups)) : null;
  const role = (appRes.data as { role?: string } | null)?.role || 'delegate';
  const due = committee.position_paper_deadline ? Date.parse(committee.position_paper_deadline) : NaN;
  const paper = committee.pp_submissions_enabled !== false && Number.isFinite(due) && due > Date.now()
    ? { label: committee.position_paper_label?.trim() || 'Position paper', dueAt: committee.position_paper_deadline! }
    : null;

  return {
    allocationId: pick.id,
    conference: {
      id: conf.id,
      slug: conf.slug,
      name: conf.acronym?.trim() || conf.full_name?.trim() || 'Your conference',
      startDate: conf.start_date,
      endDate: conf.end_date,
      datesTbd: !!conf.dates_tbd,
      logoUrl: conf.logo_url,
      bannerUrl: conf.banner_url,
      listedBy: conf.listed_by,
      theme: conf.theme,
    },
    committee: { name: committee.name, abbreviation: committee.abbreviation, logoUrl: committee.logo_url },
    seat: { name: pick.country_name, code: pick.country_code, crestUrl: art?.kind === 'logo' ? art.url : null },
    roleHref: `/conferences/${conf.slug}/role/${encodeURIComponent(role)}`,
    paper,
    studyGuide: !guideRes.error && (guideRes.data?.length ?? 0) > 0,
  };
}
