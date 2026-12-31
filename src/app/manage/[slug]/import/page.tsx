'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AlertTriangle, Mail, ArrowLeft } from 'lucide-react';
import { useManage } from '@/app/manage/[slug]/manageContext';
import { useAuth } from '@/components/AuthProvider';
import { getAuthedClient, getFreshAuthedClient } from '@/lib/supabase-auth';
import { openCreditsPopup } from '@/lib/purchasePopup';
import { IMPORTS_PAID_LAUNCH, importsArePaid, isChargedImportRole, isImportCreditsError, readImportQuote, transferIntoConference } from './importQuote';
import { GavellingImportPopup, type ImportInvoice } from './ImportCheckout';
import { useConfirmModal } from '@/components/ConfirmModal';
import {
  buildImportTemplateWorkbook, parseImportFile, classifyImportRows, MAX_IMPORT_PEOPLE,
  type ClassifiedImportRow, type CommitteeLite, type ImportableRole, type RosterSlot,
  type ExistingApplication, type ParsedImportRow, type TemplateCommittee,
} from '@/lib/applicantImport';
import { queueImportJoinInviteEmails } from '@/lib/emailEvents';
import { friendlyError } from '@/lib/friendlyError';
import { looksLikeSameDelegation } from '@/lib/similarDelegations';
import { chunk, fetchAllRows } from '@/lib/fetchAllRows';
import { notifyErr } from '@/lib/appNotify';
import {
  AMBER, IMPORT_CSS, ImportDropZone, ImportReview, RED,
  type ImportFilter, type ResultRow,
} from './importView';
import ImportedPeople from './ImportedPeople';


// ── Pool accounting (mirrors applications/page.tsx) ─────────────────────────

type Pool = 'delegate' | 'advisor';
const POOL_SPOTS_COLUMN: Record<Pool, 'spots_purchased' | 'advisor_spots_purchased'> = {
  delegate: 'spots_purchased',
  advisor: 'advisor_spots_purchased',
};
function poolForRole(role: ImportableRole): Pool | null {
  if (role === 'delegate' || role === 'head-delegate') return 'delegate';
  if (role === 'faculty-advisor') return 'advisor';
  return null;
}


// ── Pre-amendment repair ─────────────────────────────────────────────────────
// Imports run before conference_allocations.user_id became nullable could only
// set the application's assigned_* fields, no allocation row exists for them.
// This detects and backfills those orphans; the claim trigger (which now also
// attaches conference_allocations.user_id on signup) still owns claim behavior.

interface OrphanAllocationRow {
  id: string; // application id
  assigned_committee_id: string;
  assigned_country_code: string;
  assigned_country_name: string;
}

// ── DB context for the dry-run ──────────────────────────────────────────────

interface DbContext {
  committees: CommitteeLite[];
  existingByEmailRole: Map<string, ExistingApplication>;
  existingAllocations: Set<string>;
  committeeSlots: Map<string, RosterSlot[]>;
  existingByEmail: Map<string, { role: string; name: string | null }[]>;
  /** The names of the delegations the conference already has. */
  delegations: string[];
}

/** New people written in one request. */
const IMPORT_PART = 50;

/** People who were turned down or pulled out are never invited again. */
const NOT_COMING = '(rejected,withdrawn,not-attending)';

/** The conference itself could not be read: nothing wrong with the file. */
class ContextReadError extends Error {}

async function loadContext(supabase: ReturnType<typeof getAuthedClient>, conferenceId: string): Promise<DbContext> {
  // Paged: one request stops silently at 1,000 rows, and a short list here means
  // duplicate people and countries "not in the committee".
  const [committeesRes, appsRes, allocsRes, societiesRes] = await Promise.all([
    supabase.from('conference_committees').select('id, name, abbreviation, delegation_size').eq('conference_id', conferenceId),
    fetchAllRows((from, to) => supabase.from('applications').select('id, role, status, invited_email, invited_name, society_id, profiles(email, display_name)').eq('conference_id', conferenceId).order('id').range(from, to)),
    fetchAllRows((from, to) => supabase.from('conference_allocations').select('application_id, conference_committee_id, country_code, country_name, seat').eq('conference_id', conferenceId).order('id').range(from, to)),
    fetchAllRows((from, to) => supabase.from('societies').select('name').eq('conference_id', conferenceId).order('id').range(from, to)),
  ]);
  if (committeesRes.error || appsRes.error || allocsRes.error || societiesRes.error) throw new ContextReadError();
  const committees = committeesRes.data;
  const apps = appsRes.data;
  const allocs = allocsRes.data;

  const allocRows = (allocs ?? []) as {
    application_id: string | null; conference_committee_id: string; country_code: string;
    country_name: string | null; seat: number | null;
  }[];

  // Allocation by application, so a re-import knows whether this person is
  // already seated somewhere (and where) before deciding what to change.
  const allocByApp = new Map<string, (typeof allocRows)[number]>();
  for (const al of allocRows) if (al.application_id) allocByApp.set(al.application_id, al);

  const existingByEmailRole = new Map<string, ExistingApplication>();
  // Every live place by email, so a row can say this email already has another role here (prompt 6).
  const existingByEmail = new Map<string, { role: string; name: string | null }[]>();
  for (const a of (apps ?? []) as unknown as {
    id: string; role: string; status: string | null; invited_email: string | null; invited_name: string | null; society_id: string | null;
    profiles: { email: string; display_name: string | null } | null;
  }[]) {
    const email = (a.invited_email ?? a.profiles?.email)?.toLowerCase();
    if (!email) continue;
    if (a.status !== 'withdrawn' && a.status !== 'rejected') {
      const list = existingByEmail.get(email) ?? [];
      list.push({ role: a.role, name: a.profiles?.display_name || a.invited_name || null });
      existingByEmail.set(email, list);
    }
    const al = allocByApp.get(a.id);
    existingByEmailRole.set(`${email}|${a.role}`, {
      id: a.id,
      committeeId: al?.conference_committee_id ?? null,
      countryCode: al?.country_code ?? null,
      countryName: al?.country_name ?? null,
      seat: al?.seat ?? null,
      hasSociety: !!a.society_id,
      notPaid: a.status === 'payment_pending',
    });
  }

  const existingAllocations = new Set<string>();
  for (const al of allocRows) {
    existingAllocations.add(`${al.conference_committee_id}|${al.country_code}|${al.seat ?? 1}`);
  }

  // Every committee's roster, the sole source of truth for what's
  // assignable there — a country for a standard committee, or a character
  // for a crisis one (same table, same shape).
  const committeeIds = ((committees ?? []) as CommitteeLite[]).map(c => c.id);
  const committeeSlots = new Map<string, RosterSlot[]>();
  if (committeeIds.length > 0) {
    const { data: slots, error: slotsError } = await fetchAllRows((from, to) => supabase
      .from('committee_country_slots')
      .select('conference_committee_id, country_code, country_name, delegation_size')
      .in('conference_committee_id', committeeIds)
      .order('id')
      .range(from, to));
    if (slotsError) throw new ContextReadError();
    for (const s of (slots ?? []) as { conference_committee_id: string; country_code: string; country_name: string; delegation_size: number | null }[]) {
      if (!committeeSlots.has(s.conference_committee_id)) committeeSlots.set(s.conference_committee_id, []);
      committeeSlots.get(s.conference_committee_id)!.push({ country_code: s.country_code, country_name: s.country_name, delegation_size: s.delegation_size });
    }
  }

  return { committees: (committees ?? []) as CommitteeLite[], existingByEmailRole, existingAllocations, committeeSlots, existingByEmail, delegations: (societiesRes.data as { name: string | null }[]).map(s => s.name ?? '').filter(Boolean) };
}

/** A new delegation name in the file that looks like another one: `use` is the name to keep. */
interface DelegationClash { name: string; use: string; exists: boolean }

function delegationClashes(rows: ClassifiedImportRow[], existing: string[]): DelegationClash[] {
  const key = (n: string) => n.trim().toLowerCase();
  const have = new Set(existing.map(key));
  // The file's NEW names, the ones with the most people first.
  const count = new Map<string, { name: string; n: number }>();
  for (const r of rows) {
    const name = r.cls === 'error' ? null : r.resolved.societyName;
    if (!name || have.has(key(name))) continue;
    const c = count.get(key(name)) ?? { name, n: 0 };
    c.n++;
    count.set(key(name), c);
  }
  const fresh = [...count.values()].sort((a, b) => b.n - a.n).map(c => c.name);
  const out: DelegationClash[] = [];
  fresh.forEach((name, i) => {
    const known = existing.find(e => looksLikeSameDelegation(name, e));
    const twin = known ?? fresh.slice(0, i).find(f => looksLikeSameDelegation(name, f));
    if (twin) out.push({ name, use: twin, exists: !!known });
  });
  return out;
}

// ── Page ─────────────────────────────────────────────────────────────────────

type Phase = 'upload' | 'parsing' | 'preview' | 'importing' | 'results';
type Tab = 'import' | 'imported';

export default function ImportPage() {
  const { conference } = useManage();
  const { session } = useAuth();
  /** The two stable primitives the loaders below key on. AuthProvider replaces
   *  the session OBJECT on every auth event (token refresh, tab focus), so a
   *  loader depending on `session` refetches on each of those; the token is a
   *  string and only changes when it really changes — including the first time
   *  it arrives, which is the transition an auth-guarded loader has to catch.
   *  `conference` is likewise an object a background refresh can swap for an
   *  equal-but-new one, so the id is what belongs in a dep array. The action
   *  handlers below keep using `session`/`conference`; they run on a click. */
  const accessToken = session?.access_token;
  const conferenceId = conference?.id;
  const { confirm, modal: confirmModal } = useConfirmModal();
  const searchParams = useSearchParams();

  // Deep-linkable so a finished run's "View imported delegates" and any
  // outside link (?tab=imported) land straight on the roster, not the wizard.
  const initialTab: Tab = searchParams.get('tab') === 'imported' ? 'imported' : 'import';
  const [activeTab, setActiveTab] = useState<Tab>(initialTab);

  // ?fix=<applicationId> arrives from a failed delivery row in Communications:
  // land on the roster, scroll to that person, and open their email for editing.
  const fixApplicationId = searchParams.get('fix');

  const [phase, setPhase] = useState<Phase>('upload');
  const [acceptMode, setAcceptMode] = useState<'accepted' | 'submitted'>('accepted');
  const [fileError, setFileError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [classifiedRows, setClassifiedRows] = useState<ClassifiedImportRow[]>([]);
  // The parsed rows and the context they were checked against, kept so an
  // inline fix re-runs the SAME classifier over the whole file (in-file
  // duplicates and seat order depend on every row).
  const [rawRows, setRawRows] = useState<ParsedImportRow[]>([]);
  const [dbContext, setDbContext] = useState<DbContext | null>(null);
  const [filter, setFilter] = useState<ImportFilter>('all');
  // The small inline "import anyway?" for files with rows to flag.
  const [confirming, setConfirming] = useState(false);
  // Kept alongside classifiedRows purely so the preview table can tell a
  // double-delegation committee's allocations apart from a single's (same
  // seat=1 value on both) without a second query.
  const [contextCommittees, setContextCommittees] = useState<CommitteeLite[]>([]);
  const [resultRows, setResultRows] = useState<ResultRow[]>([]);
  const [unclaimedCount, setUnclaimedCount] = useState(0);
  const [sendingInvites, setSendingInvites] = useState(false);
  const [lastInviteQueued, setLastInviteQueued] = useState<number | null>(null);
  const [orphanRows, setOrphanRows] = useState<OrphanAllocationRow[]>([]);
  const [repairing, setRepairing] = useState(false);
  const importingRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadUnclaimedCount = useCallback(async () => {
    if (!conferenceId || !accessToken) return;
    const supabase = getAuthedClient(accessToken);
    const { count, error } = await supabase
      .from('applications')
      .select('id', { count: 'exact', head: true })
      .eq('conference_id', conferenceId)
      .is('user_id', null)
      .not('invited_email', 'is', null)
      .not('status', 'in', NOT_COMING);
    if (!error) setUnclaimedCount(count ?? 0);
  }, [conferenceId, accessToken]);

  useEffect(() => { loadUnclaimedCount(); }, [loadUnclaimedCount]);

  // Detects applications that carry an assignment but have no matching
  // conference_allocations row, the state pre-amendment imports could leave
  // behind. Re-checked after every repair run so the banner clears itself.
  const loadOrphanAllocations = useCallback(async () => {
    if (!conferenceId || !accessToken) return;
    const supabase = getAuthedClient(accessToken);
    // Whole lists, and nothing on a failed read: a short answer here offered to "repair" allocations
    // that are fine, and repairing one of those takes the person's allocation away.
    const { data: candidates, error } = await fetchAllRows((from, to) => supabase
      .from('applications')
      .select('id, assigned_committee_id, assigned_country_code, assigned_country_name')
      .eq('conference_id', conferenceId)
      .is('user_id', null)
      .not('assigned_committee_id', 'is', null)
      .order('id')
      .range(from, to));
    if (error) return;
    const rows = (candidates ?? []) as OrphanAllocationRow[];
    if (rows.length === 0) { setOrphanRows([]); return; }
    const { data: allocs, error: allocsError } = await fetchAllRows((from, to) => supabase
      .from('conference_allocations')
      .select('application_id')
      .eq('conference_id', conferenceId)
      .not('application_id', 'is', null)
      .order('id')
      .range(from, to));
    if (allocsError) return;
    const covered = new Set(((allocs ?? []) as { application_id: string | null }[]).map(a => a.application_id));
    setOrphanRows(rows.filter(r => !covered.has(r.id)));
  }, [conferenceId, accessToken]);

  useEffect(() => { loadOrphanAllocations(); }, [loadOrphanAllocations]);

  async function handleRepairAllocations() {
    if (!conference || !session || repairing || orphanRows.length === 0) return;
    const { confirmed } = await confirm({
      title: `Repair ${orphanRows.length} Allocation${orphanRows.length === 1 ? '' : 's'}?`,
      body: 'These applications were assigned a committee and country before allocation rows existed. This creates the missing allocation rows now. Any that conflict with an existing allocation are downgraded back to accepted with no allocation.',
      confirmLabel: 'Repair',
    });
    if (!confirmed) return;
    setRepairing(true);
    try {
      const supabase = getAuthedClient(session.access_token);
      for (const row of orphanRows) {
        const { error } = await supabase.from('conference_allocations').insert({
          conference_id: conference.id,
          conference_committee_id: row.assigned_committee_id,
          user_id: null,
          country_code: row.assigned_country_code,
          country_name: row.assigned_country_name,
          application_id: row.id,
          seat: 1,
          assigned_by: session.user.id,
        });
        if (error) {
          await supabase.from('applications').update({
            status: 'accepted',
            assigned_committee_id: null,
            assigned_country_code: null,
            assigned_country_name: null,
            decided_by: session.user.id, decided_at: new Date().toISOString(),
          }).eq('id', row.id);
        }
      }
      await loadOrphanAllocations();
    } finally {
      setRepairing(false);
    }
  }

  // The template is an Excel file with this conference's committees and countries on a
  // second sheet, "Committees", to copy from (owner, 3 Dec 2026). Read inside the click.
  async function handleDownloadTemplate() {
    if (!conference) return;
    let committees: TemplateCommittee[] = [];
    try {
      const supabase = session ? getAuthedClient(session.access_token) : null;
      if (supabase) {
        const { data: cs } = await supabase.from('conference_committees')
          .select('id, name, abbreviation, delegation_size').eq('conference_id', conference.id);
        const list = (cs ?? []) as { id: string; name: string; abbreviation: string | null; delegation_size: number | null }[];
        const { data: sl } = list.length === 0 ? { data: [] } : await fetchAllRows((from, to) => supabase.from('committee_country_slots')
          .select('conference_committee_id, country_name, delegation_size, is_observer')
          .in('conference_committee_id', list.map(c => c.id))
          .order('id')
          .range(from, to));
        const slots = (sl ?? []) as { conference_committee_id: string; country_name: string; delegation_size: number | null; is_observer: boolean | null }[];
        committees = list.map(c => ({
          name: c.name, abbreviation: c.abbreviation, delegation_size: c.delegation_size ?? 1,
          slots: slots.filter(x => x.conference_committee_id === c.id),
        }));
      }
    } catch {
      committees = []; // the template still downloads, with an empty Committees sheet
    }
    const buf = await buildImportTemplateWorkbook(committees);
    const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${conference.acronym || 'gavelling'} import template.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleFile(file: File) {
    if (!conference || !session) return;
    setFileError(null);
    setFileName(file.name);
    setPhase('parsing');
    try {
      const { rows, missingHeaders } = await parseImportFile(file);
      if (missingHeaders.length > 0) {
        setFileError(`Missing required column${missingHeaders.length > 1 ? 's' : ''}: ${missingHeaders.join(', ')}.`);
        setPhase('upload');
        return;
      }
      if (rows.length === 0) {
        setFileError('No data rows found in this file.');
        setPhase('upload');
        return;
      }
      if (rows.length > MAX_IMPORT_PEOPLE) {
        setFileError(`This file has ${rows.length} people. Import up to ${MAX_IMPORT_PEOPLE} at a time: split it into smaller files and bring them in one after another.`);
        setPhase('upload');
        return;
      }
      const supabase = getAuthedClient(session.access_token);
      const ctx = await loadContext(supabase, conference.id);
      const classified = classifyImportRows(rows, ctx);
      setRawRows(rows);
      setDbContext(ctx);
      setClassifiedRows(classified);
      setContextCommittees(ctx.committees);
      setResultRows([]);
      setImportBlocked(null);
      setLastInviteQueued(null);
      setFilter('all');
      setConfirming(false);
      setPhase('preview');
    } catch (e) {
      setFileError(e instanceof ContextReadError
        ? 'Your conference could not be read just now. Try the file again in a moment.'
        : 'Could not read that file. Make sure it\'s a valid .csv or .xlsx.');
      setPhase('upload');
    }
  }

  function handleFileInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    e.target.value = '';
  }

  /** An inline fix: replace one parsed row and classify the whole file again. */
  function applyRowFix(rowNumber: number, patch: Partial<ParsedImportRow>) {
    if (!dbContext) return;
    const next = rawRows.map(r => (r.rowNumber === rowNumber ? { ...r, ...patch } : r));
    setRawRows(next);
    setClassifiedRows(classifyImportRows(next, dbContext));
    setConfirming(false);
  }

  /** Two spellings of one delegation: every row of the first takes the second's name. */
  function mergeDelegationName(from: string, to: string) {
    if (!dbContext) return;
    const key = from.trim().toLowerCase();
    const next = rawRows.map(r => (r.delegation.trim().toLowerCase() === key ? { ...r, delegation: to } : r));
    setRawRows(next);
    setClassifiedRows(classifyImportRows(next, dbContext));
    setConfirming(false);
  }

  function resetToUpload() {
    setPhase('upload');
    setRawRows([]);
    setDbContext(null);
    setFilter('all');
    setConfirming(false);
    setImportBlocked(null);
    setLastInviteQueued(null);
    setClassifiedRows([]);
    setContextCommittees([]);
    setResultRows([]);
    setFileError(null);
    setFileName(null);
  }

  async function executeImport() {
    if (!conference || !session) return;
    const supabase = getAuthedClient(session.access_token);
    const importable = classifiedRows.filter(r => r.cls !== 'error');

    // 1. Get-or-create societies by normalized name.
    const uniqueNames = Array.from(new Set(
      importable.map(r => r.resolved.societyName).filter((n): n is string => !!n)
    ));
    const societyMap = new Map<string, string>(); // normalizedName -> id
    if (uniqueNames.length > 0) {
      const normalizedNames = uniqueNames.map(n => n.trim().toLowerCase());
      for (const part of chunk(normalizedNames, 50)) {
        const { data: existingSocieties, error: readError } = await supabase
          .from('societies')
          .select('id, name_normalized')
          .eq('conference_id', conference.id)
          .in('name_normalized', part);
        // A delegation we could not look up must never be made a second time.
        if (readError) {
          const note = friendlyError(readError, 'Your delegations could not be read, so nothing was imported. Please try again.');
          setResultRows(classifiedRows.map(r => ({ row: r, outcome: 'skipped' as const, note: r.cls === 'error' ? r.reasons.join(' ') : note })));
          return;
        }
        for (const s of (existingSocieties ?? []) as { id: string; name_normalized: string }[]) {
          societyMap.set(s.name_normalized, s.id);
        }
      }
      // One per name, however its capitals are typed ("LUMS" and "Lums" are one delegation).
      const missing = [...new Map(uniqueNames.map(n => [n.trim().toLowerCase(), n.trim()] as const)).entries()]
        .filter(([key]) => !societyMap.has(key)).map(([, name]) => name);
      if (missing.length > 0) {
        const { data: inserted, error: societyError } = await supabase
          .from('societies')
          .insert(missing.map(n => ({ conference_id: conference.id, name: n, name_normalized: n.trim().toLowerCase() })))
          .select('id, name_normalized');
        // Never import people without the delegation their file names.
        if (societyError) {
          const note = friendlyError(societyError, 'The delegations could not be made, so nothing was imported. Please try again.');
          setResultRows(classifiedRows.map(r => ({ row: r, outcome: 'skipped' as const, note: r.cls === 'error' ? r.reasons.join(' ') : note })));
          return;
        }
        for (const s of (inserted ?? []) as { id: string; name_normalized: string }[]) {
          societyMap.set(s.name_normalized, s.id);
        }
      }
    }

    // 2. Insert applications. Re-imported people are UPDATES, not inserts —
    // they already have a row, so they are patched further down instead.
    const toCreate = importable.filter(r => r.mode === 'create');
    // Re-imported people already have a row (patched further down) — the
    // accept-gate choice only ever applies to genuinely new applications.
    const toUpdate = importable.filter(r => r.mode === 'update');
    const insertRows = toCreate.map(r => ({
      conference_id: conference.id,
      invited_email: r.resolved.email,
      invited_name: r.resolved.name,
      role: r.resolved.role,
      society_id: r.resolved.societyName ? societyMap.get(r.resolved.societyName.trim().toLowerCase()) ?? null : null,
      // Derived convenience, kept in sync, society_id IS NULL is the actual
      // source of truth, never read is_independent for logic.
      is_independent: !r.resolved.societyName,
      is_head_delegate: r.resolved.role === 'head-delegate',
      // Imported rows land pre-accepted by default: the organiser running the
      // import is the one who made that call. "Normal flow" mode instead
      // leaves them submitted, with no decided_by/decided_at, exactly like a
      // fresh application awaiting review.
      ...(acceptMode === 'submitted'
        ? { status: 'submitted' }
        : { status: 'accepted', decided_by: session.user.id, decided_at: new Date().toISOString() }),
      payment_status: r.resolved.paymentStatus,
      self_paid: r.resolved.paymentStatus === 'paid',
      submitted_at: new Date().toISOString(),
    }));

    const results: ResultRow[] = classifiedRows
      .filter(r => r.cls === 'error')
      .map(r => ({ row: r, outcome: 'skipped', note: r.reasons.join(' ') }));

    if (insertRows.length === 0 && toUpdate.length === 0) {
      setResultRows(results);
      await loadUnclaimedCount();
      return;
    }

    // In parts of 50: every new person also gets an invoice, so one write of a thousand people runs
    // past the database's time limit and none of them come in. A refused part says so on its own
    // rows, and the file can simply be imported again: whoever came in is recognised.
    const failedRows = new Set<ClassifiedImportRow>();
    let stopNote: string | null = null;
    for (let i = 0; i < insertRows.length; i += IMPORT_PART) {
      let note: string | null = stopNote;
      if (!note) {
        const { error: insertError }: { error: { message: string } | null } = await supabase.from('applications').insert(insertRows.slice(i, i + IMPORT_PART));
        if (!insertError) continue;
        note = friendlyError(insertError, 'This person was not imported. Import the file again to retry.');
        // The conference ran out of credits between the quote and the insert
        // (applications_organizer_import_charge): say so, with the way to the
        // Store, and import nobody else.
        if (isImportCreditsError(insertError)) { setImportBlocked(note); stopNote = note; }
      }
      for (const r of toCreate.slice(i, i + IMPORT_PART)) {
        failedRows.add(r);
        results.push({ row: r, outcome: 'skipped', note });
      }
    }
    // Updates are independent of the inserts, so they still run below.
    const created = toCreate.filter(r => !failedRows.has(r));
    toCreate.length = 0;
    toCreate.push(...created);

    // Re-select to map row -> real application id (email+role pair is unique per conference).
    const emails = Array.from(new Set(toCreate.map(r => r.resolved.email)));
    const appIdByKey = new Map<string, string>();
    // In parts: hundreds of emails in one request are refused.
    for (const part of chunk(emails, 100)) {
      const readPart = () => supabase
        .from('applications')
        .select('id, invited_email, role')
        .eq('conference_id', conference.id)
        .in('invited_email', part);
      let res = await readPart();
      if (res.error) res = await readPart();
      for (const a of (res.data ?? []) as { id: string; invited_email: string; role: string }[]) {
        appIdByKey.set(`${a.invited_email.toLowerCase()}|${a.role}`, a.id);
      }
    }
    // Re-imported rows already know their application id from the dry run.
    for (const r of toUpdate) {
      if (r.existingId && r.resolved.role) appIdByKey.set(`${r.resolved.email}|${r.resolved.role}`, r.existingId);
    }

    // 3. Pool increments, batched per (society, pool).
    const poolIncrements = new Map<string, number>(); // `${societyId}|${column}` -> count
    for (const r of toCreate) {
      if (r.resolved.paymentStatus !== 'paid' || !r.resolved.societyName || !r.resolved.role) continue;
      const societyId = societyMap.get(r.resolved.societyName.trim().toLowerCase());
      const pool = poolForRole(r.resolved.role);
      if (!societyId || !pool) continue;
      const column = POOL_SPOTS_COLUMN[pool];
      const key = `${societyId}|${column}`;
      poolIncrements.set(key, (poolIncrements.get(key) ?? 0) + 1);
    }
    for (const [key, count] of poolIncrements) {
      const [societyId, column] = key.split('|') as [string, 'spots_purchased' | 'advisor_spots_purchased'];
      const { data: soc } = await supabase.from('societies').select(column).eq('id', societyId).single();
      const current = (soc as Record<string, number> | null)?.[column] ?? 0;
      await supabase.from('societies').update({ [column]: current + count }).eq('id', societyId);
    }

    // 3b. Patch re-imported applications. Fill-blanks-only: a missing cell in
    // the file means "no change", never "clear it", so a partial re-import
    // cannot wipe a delegation. Payment is deliberately untouched here —
    // marking paid now settles invoices as a side effect, which a spreadsheet
    // should not be able to trigger.
    const updateFailed = new Set<string>();
    for (const r of toUpdate) {
      if (r.noop || !r.existingId) continue;
      const patch: Record<string, unknown> = {};
      if (r.resolved.name) patch.invited_name = r.resolved.name;
      if (r.resolved.societyName) {
        const societyId = societyMap.get(r.resolved.societyName.trim().toLowerCase());
        if (societyId) { patch.society_id = societyId; patch.is_independent = false; }
      }
      // They applied themselves and had not paid: importing them is the organiser's yes, so their
      // application leaves Not sent and shows with everyone else.
      if (r.bringsIn && acceptMode === 'accepted') {
        patch.status = 'accepted';
        patch.decided_by = session.user.id;
        patch.decided_at = new Date().toISOString();
      }
      if (Object.keys(patch).length > 0) {
        const { data: patched, error } = await supabase.from('applications').update(patch).eq('id', r.existingId).select('id');
        if (error || !patched?.length) updateFailed.add(r.existingId);
      }
    }

    // 3c. "paid" in the file means the person paid before the import (owner,
    // 4 Dec 2026: CASMUN's 41 paid delegates showed unpaid). payment_status is
    // only an access flag; money is the ledger, so each new paid row's own
    // fee (the invoice the database created on insert) is recorded through
    // mark_invoices_paid, the one way manual money is written. Only new rows
    // and people whose own unpaid application this import accepted: any other
    // re-import never touches money (3b). A failure is said on the row.
    const paidAppIds = [...toCreate, ...toUpdate.filter(r => r.bringsIn && acceptMode === 'accepted' && r.existingId && !updateFailed.has(r.existingId))]
      .filter(r => r.resolved.paymentStatus === 'paid' && r.resolved.role)
      .map(r => appIdByKey.get(`${r.resolved.email}|${r.resolved.role}`))
      .filter((id): id is string => !!id);
    const paymentNotes = new Map<string, string>();
    if (paidAppIds.length > 0) {
      const feeIds: string[] = [];
      let failed: string | null = null;
      for (const part of chunk(paidAppIds, 100)) {
        const { data: feeRows, error: feeErr } = await supabase
          .from('invoices')
          .select('id, application_id')
          .in('application_id', part)
          .in('kind', ['role_fee', 'app_fee'])
          .eq('status', 'open');
        if (feeErr) { failed = friendlyError(feeErr, 'Could not record the payment.'); break; }
        for (const f of (feeRows ?? []) as { id: string }[]) feeIds.push(f.id);
      }
      for (let i = 0; !failed && i < feeIds.length; i += 500) {
        const { data: res, error } = await supabase.rpc('mark_invoices_paid', {
          p_invoice_ids: feeIds.slice(i, i + 500), p_method: 'other', p_note: 'Paid before the import',
        });
        const out = res as { ok?: boolean; error?: string } | null;
        if (error) failed = friendlyError(error, 'Could not record the payment.');
        else if (!out?.ok) failed = out?.error ?? 'Could not record the payment.';
      }
      if (failed) for (const id of paidAppIds) paymentNotes.set(id, `Imported, but not marked paid: ${failed} Mark it paid in Financials.`);
    }

    // 4. Allocations for rows with a resolved committee + country.
    // Several at a time: each row takes its own place, and one by one a thousand people took minutes.
    const seatOne = async (r: ClassifiedImportRow) => {
      if (!r.resolved.role) return;
      // Rows whose insert failed above were dropped from toCreate.
      if (r.mode === 'create' && !toCreate.includes(r)) return;
      if (r.noop) {
        results.push({ row: r, outcome: 'unchanged', note: r.reasons.join(' ') || null });
        return;
      }
      // "Normal flow" mode means a brand-new row must come out of the import
      // still submitted, no matter what the spreadsheet named — allocating a
      // committee/country is itself a decision, so it's skipped entirely here.
      if (acceptMode === 'submitted' && r.mode === 'create') {
        results.push({ row: r, outcome: 'imported', note: null });
        return;
      }
      // Not accepting on import: their own unpaid application stays where it is, with no allocation.
      if (acceptMode === 'submitted' && r.bringsIn) {
        results.push({ row: r, outcome: 'unchanged', note: 'They already applied and have not paid yet' });
        return;
      }
      const appId = appIdByKey.get(`${r.resolved.email}|${r.resolved.role}`);
      if (appId && updateFailed.has(appId)) {
        results.push({ row: r, outcome: 'skipped', note: 'This person could not be updated. Import the file again to retry.' });
        return;
      }
      if (!appId) {
        results.push({ row: r, outcome: 'skipped', note: 'Could not locate the created application.' });
        return;
      }
      if (!r.resolved.committeeId || !r.resolved.countryCode || !r.resolved.countryName) {
        results.push({
          row: r,
          outcome: r.mode === 'update' ? 'updated' : r.cls === 'warning' ? 'imported-no-allocation' : 'imported',
          note: r.cls === 'warning' ? r.reasons.join(' ') : null,
        });
        return;
      }
      const { error: allocError } = await supabase.from('conference_allocations').insert({
        conference_id: conference.id,
        conference_committee_id: r.resolved.committeeId,
        user_id: null,
        country_code: r.resolved.countryCode,
        country_name: r.resolved.countryName,
        application_id: appId,
        seat: r.resolved.seat ?? 1,
        assigned_by: session.user.id,
      });
      if (allocError) {
        results.push({
          row: r,
          outcome: 'imported-no-allocation',
          note: allocError.code === '23505' ? 'Country was allocated to someone else in the meantime.' : friendlyError(allocError, 'Allocation failed. Please try again.'),
        });
        return;
      }
      const { data: seated, error: seatedError } = await supabase.from('applications').update({
        status: 'assigned',
        assigned_committee_id: r.resolved.committeeId,
        assigned_country_code: r.resolved.countryCode,
        assigned_country_name: r.resolved.countryName,
        decided_by: session.user.id, decided_at: new Date().toISOString(),
      }).eq('id', appId).select('id');
      // The allocation is in, the application did not follow: never report that as done.
      if (seatedError || !seated?.length) {
        results.push({
          row: r,
          outcome: 'imported-no-allocation',
          note: seatedError ? friendlyError(seatedError, 'The application could not be updated. Check this person in Applications.') : 'The application could not be updated. Check this person in Applications.',
        });
        return;
      }
      results.push({ row: r, outcome: r.mode === 'update' ? 'updated' : 'imported', note: null });
    };
    const queue = [...importable];
    await Promise.all(Array.from({ length: 5 }, async () => {
      for (let r = queue.shift(); r; r = queue.shift()) await seatOne(r);
    }));

    // Auto-send the personal claim invite for every NEWLY CREATED row that
    // actually landed (with or without an allocation). Updates and no-ops are
    // excluded on purpose so re-importing a roster never re-spams anyone who
    // is already in the system. A failed email queue must never make the
    // import itself look failed, hence the try/catch.
    const inviteRecipients = results
      .filter(res => res.row.mode === 'create' && (res.outcome === 'imported' || res.outcome === 'imported-no-allocation'))
      .map(res => {
        const appId = appIdByKey.get(`${res.row.resolved.email}|${res.row.resolved.role}`);
        return appId ? { applicationId: appId, invitedEmail: res.row.resolved.email, invitedName: res.row.resolved.name } : null;
      })
      .filter((r): r is { applicationId: string; invitedEmail: string; invitedName: string } => r !== null);
    if (inviteRecipients.length > 0) {
      try {
        const inviteResult = await queueImportJoinInviteEmails(supabase, conference.id, inviteRecipients);
        setLastInviteQueued(inviteResult.queued);
      } catch {
        // Import stands even if the invite queue fails; the persistent
        // unclaimed banner is the manual resend path.
      }
    }

    for (const res of results) {
      const note = paymentNotes.get(appIdByKey.get(`${res.row.resolved.email}|${res.row.resolved.role}`) ?? '');
      if (note) res.note = res.note ? `${res.note} ${note}` : note;
    }
    setResultRows(results.sort((a, b) => a.row.rowNumber - b.row.rowNumber));
    await loadUnclaimedCount();
  }

  // What the import costs: 1 conference credit per NEW delegate, head
  // delegate, faculty advisor or observer row (importQuote.ts). Read once when
  // the organiser presses Import, shown in the confirm step, and when the
  // conference is short the credits pop-up buys the difference, moves it into
  // the conference and runs the SAME import once (ref-guarded).
  const [importBlocked, setImportBlocked] = useState<string | null>(null);
  const pendingImportRef = useRef<boolean>(false);

  async function runImportOnce() {
    if (importingRef.current) return;
    importingRef.current = true;
    setImportBlocked(null);
    setPhase('importing');
    try {
      await executeImport();
      setPhase('results');
    } finally {
      importingRef.current = false;
    }
  }

  // One button, and every import is confirmed in place first (coordinator,
  // 10 Oct 2026: an import queues invite emails, so one press must never send
  // them). The first press turns the bottom bar into "This sends an invite
  // email to N people. Import now?", folding in any flagged rows (without a
  // seat, skipped, with a note); the second press runs it. With paid imports
  // launched (IMPORTS_PAID_LAUNCH) the Gavelling Import checkout follows: the
  // invoice and the one button. Credits come from Conference Credits first,
  // then the organiser's own (moved in with store_transfer_in), then a
  // purchase of exactly what is still missing.
  const [invoice, setInvoice] = useState<ImportInvoice | null>(null);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutErr, setCheckoutErr] = useState<string | null>(null);

  function handleImportClick() {
    const importableCount = classifiedRows.filter(r => r.cls !== 'error').length;
    if (importableCount === 0 || !conference || !session || importingRef.current) return;
    if (!confirming) { setConfirming(true); return; }
    setConfirming(false);
    void openCheckout();
  }

  async function openCheckout() {
    if (!conference || !session) return;
    const importable = classifiedRows.filter(r => r.cls !== 'error');
    // Imports are free for now (IMPORTS_PAID_LAUNCH, importQuote.ts): no
    // invoice, no credits lines, straight to the import.
    if (!IMPORTS_PAID_LAUNCH) {
      await runImportOnce();
      return;
    }
    const chargedRows = importable.filter(r => r.mode === 'create' && isChargedImportRole(r.resolved.role));
    const byRole = new Map<string, number>();
    for (const r of chargedRows) {
      const k = r.resolved.role ?? 'delegate';
      byRole.set(k, (byRole.get(k) ?? 0) + 1);
    }
    const ROLE_ORDER = ['delegate', 'head-delegate', 'faculty-advisor', 'observer'];
    const WORDS: Record<string, [string, string]> = {
      delegate: ['delegate', 'delegates'], 'head-delegate': ['head delegate', 'head delegates'],
      'faculty-advisor': ['faculty advisor', 'faculty advisors'], observer: ['observer', 'observers'],
    };
    const charged = ROLE_ORDER.filter(k => byRole.has(k)).map(k => {
      const n = byRole.get(k)!;
      return { role: (WORDS[k] ?? [k, k])[n === 1 ? 0 : 1], count: n };
    });
    const client = getAuthedClient(session.access_token);
    const [quote, store] = await Promise.all([
      chargedRows.length > 0 ? readImportQuote(client, conference.id, chargedRows.length) : Promise.resolve(null),
      client.rpc('my_store', { p_conf: conference.id }).then(({ data }) => data as { your_credits?: number } | null, () => null),
    ]);
    const total = quote ? quote.credits : chargedRows.length;
    const conf = quote ? Math.min(quote.conference_credits, total) : 0;
    const own = Math.min(Math.max(0, typeof store?.your_credits === 'number' ? store.your_credits : 0), total - conf);
    setCheckoutErr(null);
    if (!importsArePaid(quote)) {
      // The launch switch is on but the database does not charge yet: the
      // same plain path as while paused.
      setInvoice(null);
      await runImportOnce();
      return;
    }
    setInvoice({
      charged,
      updates: importable.filter(r => r.mode === 'update').length,
      rows: importable.length,
      // Not charged yet (before launch), or the quote could not be read: the
      // database's own refusal is still the backstop at insert.
      free: !quote || !quote.charged,
      total,
      fromConference: conf,
      fromOwn: own,
      toBuy: Math.max(0, total - conf - own),
      acceptMode,
    });
  }

  async function handleCheckoutPay() {
    const inv = invoice;
    if (!inv || !conference || importingRef.current || checkoutBusy) return;
    setCheckoutErr(null);
    if (inv.free || inv.total === 0) { setInvoice(null); await runImportOnce(); return; }
    if (inv.toBuy === 0) {
      setCheckoutBusy(true);
      try {
        if (inv.fromOwn > 0) {
          const client = await getFreshAuthedClient();
          if (!client) { setCheckoutErr('Your session has expired. Refresh the page, then import again.'); return; }
          const moved = await transferIntoConference(client, conference.id, inv.fromOwn);
          if (!moved.ok) { setCheckoutErr(moved.message ?? 'Your credits could not be moved into the conference. Open the Store and try again.'); return; }
        }
        setInvoice(null);
        await runImportOnce();
      } finally {
        setCheckoutBusy(false);
      }
      return;
    }
    // Short: buy exactly what is missing, then move the organiser's own part
    // plus the purchase into the conference and run the SAME import once.
    pendingImportRef.current = true;
    const move = inv.fromOwn + inv.toBuy;
    setInvoice(null);
    openCreditsPopup({
      context: 'organizer',
      preselect: inv.toBuy,
      purpose: 'import',
      onComplete: () => {
        if (!pendingImportRef.current) return;
        pendingImportRef.current = false;
        void (async () => {
          const client = await getFreshAuthedClient();
          if (!client) { setImportBlocked('Your session has expired. Refresh the page, then import again.'); setPhase('results'); return; }
          const moved = await transferIntoConference(client, conference.id, move);
          if (!moved.ok) {
            setImportBlocked(moved.message ?? 'Your credits could not be moved into the conference. Open the Store and try again.');
            setPhase('results');
            return;
          }
          await runImportOnce();
        })();
      },
    });
  }

  async function handleSendInvites(count: number) {
    if (!conference || !session || sendingInvites) return;
    const { confirmed } = await confirm({
      title: `Send ${count} Gavelling Invite${count === 1 ? '' : 's'}?`,
      body: 'Everyone who has not joined yet gets an email with their personal invitation link, except anyone rejected, withdrawn or not attending. Their registration attaches automatically when they claim it, whichever email address they sign up with.',
      confirmLabel: 'Send invites',
    });
    if (!confirmed) return;
    setSendingInvites(true);
    try {
      const supabase = getAuthedClient(session.access_token);
      const { data: unclaimed, error } = await fetchAllRows((from, to) => supabase
        .from('applications')
        .select('id, invited_email, invited_name')
        .eq('conference_id', conference.id)
        .is('user_id', null)
        .not('invited_email', 'is', null)
        .not('status', 'in', NOT_COMING)
        .order('id')
        .range(from, to));
      if (error) { notifyErr('The invites were not sent. Try again in a moment.', 'import-invites'); return; }
      const recipients = (unclaimed ?? [])
        .filter((a): a is { id: string; invited_email: string; invited_name: string } => !!a.invited_email)
        .map(a => ({ applicationId: a.id, invitedEmail: a.invited_email, invitedName: a.invited_name ?? '' }));
      const result = await queueImportJoinInviteEmails(supabase, conference.id, recipients);
      if (result.queued === 0) { notifyErr('No invites were sent. Try again in a moment.', 'import-invites'); return; }
      setLastInviteQueued(result.queued);
      await loadUnclaimedCount();
    } catch (e) {
      notifyErr(friendlyError(e, 'The invites were not sent. Try again in a moment.'), 'import-invites');
    } finally {
      setSendingInvites(false);
    }
  }

  if (!conference) return null;

  const isLanding = phase === 'upload' || phase === 'parsing';
  const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

  const invitesLine = unclaimedCount > 0 ? (
    <div className="gv-imp-slim" style={{ backgroundColor: 'rgba(238,217,138,0.22)' }}>
      <Mail size={16} style={{ color: AMBER, flexShrink: 0 }} aria-hidden />
      <p style={{ flex: 1, margin: 0, color: '#5A4210', minWidth: 180 }}>
        {people(unclaimedCount)} {unclaimedCount === 1 ? "hasn't" : "haven't"} joined yet
      </p>
      <button type="button" onClick={() => { void handleSendInvites(unclaimedCount); }} disabled={sendingInvites} className="gv-imp-link">
        {sendingInvites ? 'Sending…' : 'Send the invite again'}
      </button>
    </div>
  ) : null;

  return (
    <div className="gv-page">
      <style>{IMPORT_CSS}</style>
      {/* The page fills its content width like the other organiser pages (prompt 81). */}
      <div>
        <header className="gv-title">
          <h1>{activeTab === 'imported' ? 'Imported People' : 'Import People'}</h1>
          <button type="button" className="gv-imp-link" onClick={() => setActiveTab(activeTab === 'imported' ? 'import' : 'imported')}>
            {activeTab === 'imported' ? <><ArrowLeft size={15} aria-hidden /> Back to import</> : 'See imported people'}
          </button>
        </header>

        <input ref={fileInputRef} type="file" accept=".csv,.xlsx" className="hidden" onChange={handleFileInputChange} />

        {activeTab === 'imported' ? (
          <ImportedPeople
            conference={conference} session={session} confirm={confirm} fixApplicationId={fixApplicationId}
            onInviteAll={n => { void handleSendInvites(n); }} inviting={sendingInvites} invitedCount={lastInviteQueued}
          />
        ) : isLanding ? (
          <>
            <ImportDropZone
              parsing={phase === 'parsing'}
              fileName={fileName}
              fileError={fileError}
              onChoose={() => fileInputRef.current?.click()}
              onFile={file => { void handleFile(file); }}
              onTemplate={() => { void handleDownloadTemplate(); }}
            />
            <div className="flex flex-col gap-3 mt-8">
              {invitesLine}
              {lastInviteQueued !== null && <p className="gv-imp-ok">Invites sent to {people(lastInviteQueued)}</p>}
              {orphanRows.length > 0 && (
                <div className="gv-imp-slim" style={{ backgroundColor: 'rgba(139,32,32,0.07)' }}>
                  <AlertTriangle size={16} style={{ color: RED, flexShrink: 0 }} aria-hidden />
                  <p style={{ flex: 1, margin: 0, color: RED, minWidth: 180 }}>
                    {orphanRows.length} imported {orphanRows.length === 1 ? 'allocation needs' : 'allocations need'} repairing
                  </p>
                  <button type="button" onClick={handleRepairAllocations} disabled={repairing} className="gv-imp-link" style={{ color: RED }}>
                    {repairing ? 'Repairing…' : 'Repair'}
                  </button>
                </div>
              )}
            </div>
          </>
        ) : (
          <ImportReview
            phase={phase === 'importing' ? 'importing' : phase === 'results' ? 'results' : 'preview'}
            fileName={fileName}
            rows={classifiedRows}
            committees={contextCommittees}
            results={resultRows}
            filter={filter}
            onFilter={setFilter}
            confirming={confirming}
            onCancelConfirm={() => setConfirming(false)}
            accepted={acceptMode === 'accepted'}
            onAccepted={on => setAcceptMode(on ? 'accepted' : 'submitted')}
            onImport={handleImportClick}
            onChooseFile={() => fileInputRef.current?.click()}
            onFixRow={applyRowFix}
            clashes={phase === 'preview' && dbContext ? delegationClashes(classifiedRows, dbContext.delegations) : []}
            onUseDelegation={mergeDelegationName}
            onReset={resetToUpload}
            importBlocked={importBlocked}
            invitesQueued={lastInviteQueued}
            applicationsHref={`/manage/${conference.slug}/applications`}
            storeHref={`/manage/${conference.slug}/store`}
            footer={invitesLine}
          />
        )}

        {confirmModal}
        {invoice && (
          <GavellingImportPopup
            invoice={invoice}
            busy={checkoutBusy}
            err={checkoutErr}
            onClose={() => { if (!checkoutBusy) setInvoice(null); }}
            onPay={() => { void handleCheckoutPay(); }}
          />
        )}
      </div>
    </div>
  );
}
