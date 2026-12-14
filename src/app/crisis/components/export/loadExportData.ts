// Reads everything the export needs, with the same calls the crisis pages use. Staff only (the database decides what comes back).
import { CLOSED_DIRECTIVE_STATUSES, DIRECTIVE_PAGE, listClosedDirectivesPage, listDirectives, listNews, type CrisisRef } from '@/lib/crisis/api';
import { getCrisisClient } from '@/lib/crisis/client';
import type { Directive, News } from '@/lib/crisis/types';

export async function loadExportData(ref: CrisisRef): Promise<{ directives: Directive[]; news: News[]; coauthors: Map<string, string[]> }> {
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
  const co = await client.from('crisis_directive_coauthors').select('directive_id, character_id').limit(20000);
  if (co.error) throw co.error;
  const coauthors = new Map<string, string[]>();
  for (const r of (co.data ?? []) as Array<{ directive_id: string; character_id: string }>) {
    const list = coauthors.get(r.directive_id) ?? [];
    list.push(r.character_id);
    coauthors.set(r.directive_id, list);
  }
  return { directives: [...byId.values()], news, coauthors };
}
