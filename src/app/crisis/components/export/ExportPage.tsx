'use client';
// Gavelling Crisis: the Export page, its own entry in the left menu (owner, 14 Dec 2026). Everything in one file for the crisis team: directives,
// crisis updates, map changes, troop movements, resource changes, meetings. The delegates' file has the directives and updates
// they were allowed to read. Only the director and the assistant director see the buttons.

import { Download, FileSpreadsheet } from 'lucide-react';
import { Card, CK } from '../../crisisKit';
import PageTitle from '../command/crisisPageTitle';
import ExportButtons, { useMayExport } from './ExportButtons';

const SHEETS = ['Directives', 'Crisis updates', 'Map changes', 'Troop movements', 'Resource changes', 'Resources now', 'Meetings'];

export default function ExportPage() {
  const may = useMayExport();
  return (
    <div style={{ width: '100%', minWidth: 0, paddingBottom: 40 }}>
      <PageTitle title="Export" />
      <Card style={{ padding: '22px 24px' }}>
        <div className="flex items-center flex-wrap" style={{ gap: '14px 28px', justifyContent: 'flex-start' }}>
          <FileSpreadsheet size={30} strokeWidth={1.5} aria-hidden style={{ color: CK.forest, flex: 'none' }} />
          {may ? <ExportButtons size="md" /> : <span style={{ fontSize: 13.5, color: CK.inkSoft }}>Only the Crisis Director and the assistant director can export.</span>}
        </div>
        <ul className="flex flex-wrap" style={{ gap: '8px 10px', margin: '18px 0 0', padding: 0, listStyle: 'none' }}>
          {SHEETS.map((s) => (
            <li key={s} className="flex items-center" style={{ gap: 6, padding: '6px 12px', borderRadius: 999, background: '#FDFCF9', boxShadow: `0 0 0 1px ${CK.hair}`, fontSize: 13, fontWeight: 600, color: CK.ink }}>
              <Download size={13} strokeWidth={1.5} aria-hidden style={{ color: CK.inkSoft }} />{s}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
