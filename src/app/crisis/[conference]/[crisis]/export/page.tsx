'use client';
// Export is its own page in the left menu (staff only, round 2, 14 Dec 2026). Anyone else is sent home.
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import ExportPage from '../../../components/export/ExportPage';
import { useMayExport } from '../../../components/export/ExportButtons';
import { crisisBase, useCrisis } from '../CrisisContext';

export default function Page() {
  const router = useRouter();
  const { ref } = useCrisis();
  const may = useMayExport();
  useEffect(() => { if (!may) router.replace(crisisBase(ref)); }, [may, router, ref]);
  return may ? <ExportPage /> : null;
}
