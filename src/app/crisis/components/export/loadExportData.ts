// Reads everything the export needs, with the same calls the crisis pages use. Staff only (the database decides what comes back).
import { CLOSED_DIRECTIVE_STATUSES, DIRECTIVE_PAGE, listClosedDirectivesPage, listDirectives, listMeetings, listNews, loadResources, readAllRows, type CrisisRef } from '@/lib/crisis/api';
import { getCrisisClient } from '@/lib/crisis/client';
import { crisisHistory, type HistoryRow } from '@/lib/crisis/history';
import type { Directive, Meeting, News, Resource, ResourceType } from '@/lib/crisis/types';

export interface ResourceLogRow { resource_id: string; delta: number; amount_after: number; reason: string | null; member_id: string | null; created_at: string }
export interface ExportData {
  directives: Directive[];
  news: News[];
  coauthors: Map<string, string[]>;
  /** Every map change (troops, borders, areas, characters), newest first. */
  mapRows: HistoryRow[];
  meetings: Meeting[];
  resourceTypes: ResourceType[];
  resources: Resource[];
  resourceLog: ResourceLogRow[];
}

/** The whole map history: a big read can be refused (the rows are heavy), so smaller ones follow. */
async function readMapHistory(ref: CrisisRef): Promise<HistoryRow[]> {
  let last: unknown;
  for (const limit of [10000, 3000, 800, 200]) {
    try { return await crisisHistory(ref, { limit }); } catch (e) { last = e; }
  }
  // Never hand over a "full record" with the map sheets silently empty.
  throw last;
}

export async function loadExportData(ref: CrisisRef): Promise<ExportData> {
  const [first, news] = await Promise.all([listDirectives(ref), listNews(ref)]);
  // listDirectives brings every open directive and only the newest page of finished ones: read the older finished ones too.
  const byId = new Map(first.map((d) => [d.id, d]));
  const closed = first.filter((d) => CLOSED_DIRECTIVE_STATUSES.includes(d.status));
  let before = closed.length >= DIRECTIVE_PAGE ? Math.min(...closed.map((d) => d.no)) : 0;
  while (before > 0) {
    const page = await listClosedDirectivesPage(ref, before);
    page.forEach((d) => byId.set(d.id, d));
    before = page.length >= DIRECTIVE_PAGE ? Math.min(...page.map((d) => d.no)) : 0;
  }
  const client = await getCrisisClient(ref.conf, ref.crisis);
  const co = await readAllRows<{ directive_id: string; character_id: string }>((from, to) => client.from('crisis_directive_coauthors')
    .select('directive_id, character_id').order('directive_id').order('character_id').range(from, to), 'Could not read the co-authors.');
  const coauthors = new Map<string, string[]>();
  for (const r of co) {
    const list = coauthors.get(r.directive_id) ?? [];
    list.push(r.character_id);
    coauthors.set(r.directive_id, list);
  }
  const [mapRows, meetings, res, log] = await Promise.all([
    readMapHistory(ref),
    listMeetings(ref),
    loadResources(ref),
    readAllRows<ResourceLogRow>((from, to) => client.from('crisis_resource_log').select('resource_id, delta, amount_after, reason, member_id, created_at')
      .eq('crisis_id', ref.id).order('created_at', { ascending: true }).order('id').range(from, to), 'Could not read the resource changes.'),
  ]);
  return {
    directives: [...byId.values()], news, coauthors, mapRows, meetings, resourceTypes: res.types, resources: res.resources,
    resourceLog: log,
  };
}
