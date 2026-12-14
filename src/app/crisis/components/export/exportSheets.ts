// Gavelling Crisis: the extra sheets of the full export (map changes, troop movements, resources, meetings). Pure: the page passes in
// what it read and how a map change reads in words (the same sentence the History page tells).

import { MEETING_STATUS_LABEL, type Cabinet, type Character, type Meeting, type Resource, type ResourceType } from '@/lib/crisis/types';
import type { ExportSheet, Cell } from './crisisExport';
import type { ExportData } from './loadExportData';
import type { AnyChange } from '../history/charChange';
import type { Described, Piece } from '../history/changeKit';

const date = (iso: string | null | undefined): Date | null => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
};

export interface ExtraInput {
  data: ExportData;
  cabinets: Map<string, Cabinet>;
  characters: Character[];
  /** Parsed map changes, newest first, and the words for one. */
  changes: AnyChange[];
  describe: (c: AnyChange) => Described;
}

const KIND_SHEET: Record<string, string> = { troops: 'Troops', borders: 'Borders', areas: 'Areas', characters: 'Characters', other: 'Other' };

export function buildExtraSheets(input: ExtraInput): ExportSheet[] {
  const { data, cabinets } = input;
  const cabName = (id: string | null | undefined): string => (id ? cabinets.get(id)?.name ?? '' : '');
  const chars = new Map(input.characters.map((c) => [c.id, c]));

  const pieceText = (p: Piece): string => {
    switch (p.t) {
      case 'text': return p.s;
      case 'person': return p.name;
      case 'who': return cabName(p.id) || 'Nobody';
      case 'owner': return `${p.from === null ? 'Nobody' : cabName(p.from) || 'Nobody'} to ${p.to === null ? 'Nobody' : cabName(p.to) || 'Nobody'}`;
      case 'num': return p.from === null ? String(p.to ?? '') : `${p.from} to ${p.to ?? ''}`;
    }
  };

  // Oldest first, so the sheet reads as the story of the map.
  const ordered = input.changes.slice().sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
  const mapRows: Cell[][] = ordered.map((c) => {
    const d = input.describe(c);
    return [date(c.at), c.by ?? '', KIND_SHEET[c.filter] ?? c.filter, d.title, d.lines.map((l) => l.map(pieceText).join(' ')).join('; ')];
  });
  const moveRows: Cell[][] = ordered.filter((c) => c.type === 'unit' && c.moved).map((c) => {
    if (c.type !== 'unit') return [];
    const from = c.posFrom ? `${c.posFrom[1].toFixed(2)}, ${c.posFrom[0].toFixed(2)}` : '';
    const to = c.posTo ? `${c.posTo[1].toFixed(2)}, ${c.posTo[0].toFixed(2)}` : '';
    return [date(c.at), c.by ?? '', c.name, cabName(c.ownerTo ?? c.ownerFrom), Math.round(c.moveKm), c.bearing ?? '', from, to, c.strengthTo ?? ''];
  });

  const types = new Map<string, ResourceType>(data.resourceTypes.map((t) => [t.id, t]));
  const resById = new Map<string, Resource>(data.resources.map((r) => [r.id, r]));
  const holder = (r: Resource | undefined): string => (r?.character_id ? chars.get(r.character_id)?.name ?? '' : r?.cabinet_id ? cabName(r.cabinet_id) : '');
  const resRows: Cell[][] = data.resourceLog.map((l) => {
    const r = resById.get(l.resource_id);
    const t = r ? types.get(r.type_id) : undefined;
    return [date(l.created_at), t?.name ?? '', holder(r), l.delta, l.amount_after, l.reason ?? ''];
  });
  const nowRows: Cell[][] = data.resources.map((r) => [types.get(r.type_id)?.name ?? '', holder(r), r.amount, types.get(r.type_id)?.unit ?? '']);

  const meetRows: Cell[][] = data.meetings.slice().sort((a: Meeting, b: Meeting) => a.created_at.localeCompare(b.created_at)).map((m) => [
    date(m.created_at),
    m.character_ids.map((id) => chars.get(id)?.name ?? '').filter(Boolean).join(', '),
    m.intention, MEETING_STATUS_LABEL[m.status] ?? m.status, m.duration_minutes, date(m.wanted_time), date(m.started_at), date(m.ended_at),
    m.outcome_note ?? '', m.staff_note ?? '',
  ]);

  return [
    { name: 'Map changes', header: ['When', 'By', 'Kind', 'What happened', 'Details'], rows: mapRows, widths: [17, 22, 12, 48, 50] },
    { name: 'Troop movements', header: ['When', 'By', 'Unit', 'Holder', 'Distance (km)', 'Direction', 'From (lat, lng)', 'To (lat, lng)', 'Strength after'], rows: moveRows, widths: [17, 22, 26, 22, 13, 14, 18, 18, 14] },
    { name: 'Resource changes', header: ['When', 'Resource', 'Holder', 'Change', 'Amount after', 'Reason'], rows: resRows, widths: [17, 22, 26, 10, 13, 50] },
    { name: 'Resources now', header: ['Resource', 'Holder', 'Amount', 'Unit'], rows: nowRows, widths: [24, 28, 12, 14] },
    { name: 'Meetings', header: ['Requested at', 'Characters', 'Reason', 'Status', 'Minutes', 'Wanted time', 'Started at', 'Ended at', 'Outcome', 'Staff note'], rows: meetRows, widths: [17, 40, 40, 22, 9, 17, 17, 17, 40, 30] },
  ];
}
