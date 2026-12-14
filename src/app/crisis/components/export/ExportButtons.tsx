'use client';
// Gavelling Crisis: the Export buttons for the Crisis Director and the assistant director. SheetJS loads only inside the click.

import { useState } from 'react';
import { Download } from 'lucide-react';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { crisisError } from '@/lib/crisis/api';
import { Btn } from '../../crisisKit';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import { parseAnyChange, type AnyChange } from '../history/charChange';
import { describe, useChangeCtx } from '../history/changeKit';
import { buildCrisisExport, exportFileName } from './crisisExport';
import { buildExtraSheets } from './exportSheets';
import { loadExportData } from './loadExportData';

/** Only the director and assistant director see the export. */
export function useMayExport(): boolean {
  const { role } = useCrisis();
  return role === 'director' || role === 'assistant_director';
}

export default function ExportButtons({ size = 'sm' }: { size?: 'sm' | 'md' }) {
  const { ref, core, settings } = useCrisis();
  const may = useMayExport();
  const ctx = useChangeCtx();
  const [busy, setBusy] = useState<null | 'all' | 'delegates'>(null);
  if (!may) return null;

  const run = async (forDelegates: boolean) => {
    if (busy) return;
    setBusy(forDelegates ? 'delegates' : 'all');
    try {
      const data = await loadExportData(ref);
      const changes = data.mapRows.map(parseAnyChange).filter((c): c is AnyChange => !!c);
      const extraSheets = forDelegates ? [] : buildExtraSheets({ data, cabinets: ctx.cabinets, characters: core.characters, changes, describe: (c) => describe(c, ctx) });
      const sheets = buildCrisisExport({
        crisisName: core.crisis.name, directives: data.directives, news: data.news, coauthors: data.coauthors,
        cabinets: core.cabinets, characters: core.characters, members: core.members,
        usesVisibility: settings.publicPrivateDirectives, forDelegates, extraSheets,
      });
      const XLSX = await import('xlsx');
      const wb = XLSX.utils.book_new();
      for (const s of sheets) {
        const ws = XLSX.utils.aoa_to_sheet([s.header, ...s.rows], { cellDates: true });
        ws['!cols'] = s.widths.map((wch) => ({ wch }));
        // Real dates, shown YYYY-MM-DD HH:mm.
        for (const addr of Object.keys(ws)) if (addr[0] !== '!' && ws[addr].t === 'd') ws[addr].z = 'yyyy-mm-dd hh:mm';
        XLSX.utils.book_append_sheet(wb, ws, s.name);
      }
      XLSX.writeFile(wb, exportFileName(core.crisis.name, forDelegates), { compression: true, cellDates: true });
      notifyOk('Your export is downloading', 'crisis-export');
    } catch (e) {
      notifyErr(crisisError(e, 'Could not make the export. Try again.'), 'crisis-export');
    } finally { setBusy(null); }
  };

  return (
    <div className="flex items-center flex-wrap" style={{ gap: 8 }}>
      <Btn size={size} tone="green" icon={<Download size={15} strokeWidth={1.5} aria-hidden />} disabled={!!busy} onClick={() => void run(false)}>
        {busy === 'all' ? 'Preparing' : 'Export everything'}
      </Btn>
      <Btn size={size} tone="ghost" icon={<Download size={15} strokeWidth={1.5} aria-hidden />} disabled={!!busy} onClick={() => void run(true)}>
        {busy === 'delegates' ? 'Preparing' : 'Download for delegates'}
      </Btn>
    </div>
  );
}
