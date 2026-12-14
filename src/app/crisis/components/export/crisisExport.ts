// Gavelling Crisis: the end-of-conference export. One pure builder turns what the crisis client already reads into sheets;
// nothing here touches the network or loads SheetJS (the button does, inside the click).
// Two versions: the full one for the crisis team, and "for delegates", which leaves out everything delegates never saw:
// covert and private directives, unanswered, rejected and withdrawn ones, who answered, and every staff or internal note.

import { dirNumber } from '@/lib/crisis/format';
import { KIND_LABEL, OUTCOME_LABEL, type Cabinet, type Character, type Directive, type DirectiveStatus, type Member, type News } from '@/lib/crisis/types';

export type Cell = string | number | Date | null;
export interface ExportSheet { name: string; header: string[]; rows: Cell[][]; widths: number[] }

export interface ExportInput {
  crisisName: string;
  directives: Directive[];
  news: News[];
  cabinets: Cabinet[];
  characters: Character[];
  members: Member[];
  /** directive id to the character ids that co-signed it */
  coauthors: Map<string, string[]>;
  /** Whether this crisis asks delegates to mark directives Public or Private. */
  usesVisibility: boolean;
  forDelegates: boolean;
  /** More sheets for the crisis team's file (map changes, resources, meetings), built by the Export page. Never in the delegates' file. */
  extraSheets?: ExportSheet[];
}

const STATUS_LABEL: Record<DirectiveStatus, string> = {
  awaiting_coauthors: 'Waiting for co-authors', awaiting_chair: 'Waiting for the chair', changes_requested: 'Changes requested', rejected: 'Rejected',
  queued: 'In the queue', claimed: 'Being answered', clarify: 'More detail needed', answered: 'Answered', withdrawn: 'Withdrawn',
};

const date = (iso: string | null | undefined): Date | null => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** Is this directive something delegates were allowed to read afterwards? */
export function delegateVisibleDirective(d: Directive): boolean {
  return (d.kind === 'committee' || !d.covert) && d.visibility !== 'private' && d.status === 'answered';
}

export function buildCrisisExport(input: ExportInput): ExportSheet[] {
  const { forDelegates } = input;
  const cabinet = new Map(input.cabinets.map((c) => [c.id, c]));
  const character = new Map(input.characters.map((c) => [c.id, c]));
  const member = new Map(input.members.map((m) => [m.id, m]));
  const cabName = (id: string | null) => (id ? cabinet.get(id)?.name ?? '' : '');

  /** "Character (Delegate name)" when a delegate sits in the character's seat. */
  const person = (characterId: string | null, memberId: string | null): string => {
    const ch = characterId ? character.get(characterId) : undefined;
    const delegate = memberId ? member.get(memberId) : input.members.find((m) => m.character_id === characterId && m.role === 'delegate');
    const name = ch?.name ?? '';
    const who = delegate?.display_name ?? '';
    if (name && who && who !== name) return `${name} (${who})`;
    return name || who;
  };

  const dirs = input.directives
    .filter((d) => (forDelegates ? delegateVisibleDirective(d) : true))
    .slice()
    .sort((a, b) => dirNumber(a) - dirNumber(b) || a.no - b.no);

  const showVis = input.usesVisibility && !forDelegates;
  const dHeader = ['Number', 'Title', 'Kind', 'Cabinet', 'Author', 'Co-authors',
    ...(showVis ? ['Public or private'] : []),
    ...(forDelegates ? [] : ['Covert']),
    'Sent at', 'Status', 'Outcome', 'Reply', 'Answered at',
    ...(forDelegates ? [] : ['Answered by'])];
  const dRows: Cell[][] = dirs.map((d) => [
    dirNumber(d), d.title, KIND_LABEL[d.kind] ?? d.kind, cabName(d.cabinet_id),
    person(d.author_character_id, d.author_member_id),
    (input.coauthors.get(d.id) ?? []).map((id) => character.get(id)?.name ?? '').filter(Boolean).join(', '),
    ...(showVis ? [d.visibility === 'private' ? 'Private' : d.visibility === 'public' ? 'Public' : ''] : []),
    ...(forDelegates ? [] : [d.covert && d.kind !== 'committee' ? 'Yes' : 'No']),
    date(d.created_at), STATUS_LABEL[d.status] ?? d.status, d.outcome ? OUTCOME_LABEL[d.outcome] : '', d.reply ?? '', date(d.answered_at),
    ...(forDelegates ? [] : [d.answered_by ? member.get(d.answered_by)?.display_name ?? '' : '']),
  ]);
  const dWidths = [8, 36, 18, 22, 28, 28, ...(showVis ? [16] : []), ...(forDelegates ? [] : [9]), 17, 20, 18, 60, 17, ...(forDelegates ? [] : [22])];

  // Crisis updates: published only, in the order they were published. Press releases a director approved are folded in:
  // the Source column says who wrote them (the press member's outlet or name), so one sheet reads as the whole record.
  const news = input.news
    .filter((n) => n.status === 'published')
    .slice()
    .sort((a, b) => (date(a.published_at)?.getTime() ?? 0) - (date(b.published_at)?.getTime() ?? 0));
  const numbersOf = (n: News): string => {
    if (n.audience_cabinet_id) {
      const v = n.numbers?.[n.audience_cabinet_id];
      return v != null ? String(v) : '';
    }
    return Object.entries(n.numbers ?? {})
      .map(([cab, v]) => [cabName(cab) || cab, v] as const)
      .sort((a, b) => a[1] - b[1])
      .map(([name, v]) => `${name} ${v}`).join(', ');
  };
  const nRows: Cell[][] = news.map((n) => {
    const author = n.author_member_id ? member.get(n.author_member_id) : undefined;
    const source = n.source_label || (author?.role === 'press' ? `Press: ${author.display_name}` : '');
    return [numbersOf(n), n.title, source, n.body, n.audience_cabinet_id ? cabName(n.audience_cabinet_id) : 'All', date(n.published_at)];
  });

  return [
    { name: 'Directives', header: dHeader, rows: dRows, widths: dWidths },
    { name: 'Crisis Updates', header: ['Number', 'Headline', 'Source', 'Text', 'Audience', 'Published at'], rows: nRows, widths: [16, 36, 24, 70, 20, 17] },
    ...(forDelegates ? [] : input.extraSheets ?? []),
  ];
}

export function exportFileName(crisisName: string, forDelegates: boolean): string {
  const safe = crisisName.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Crisis';
  return forDelegates ? `${safe} directives and updates for delegates.xlsx` : `${safe} full record.xlsx`;
}
