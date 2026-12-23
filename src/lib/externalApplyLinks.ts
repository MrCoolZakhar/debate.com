'use client';

// A conference that takes applications on its own website (`external_apply_url`) can have several
// links there, each with its name and price (MUNIK, 23 Dec 2026: Pakistan Delegates and International
// Delegates, in two currencies). `conferences.external_apply_links` is set by the chat, never by a
// screen: [{ label, price, note?, url }]. Display only: no invoice, ticket or public price reads it.
// Read on its own and only for these conferences, so a failed read leaves the one link as before.

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

export interface ExternalApplyLink {
  label: string;
  /** As the conference writes it, e.g. "6,500 PKR". */
  price: string;
  /** One line under the name, e.g. "Delegation fee 5,000 PKR". */
  note: string | null;
  url: string;
}

export function readExternalApplyLinks(raw: unknown): ExternalApplyLink[] {
  if (!Array.isArray(raw)) return [];
  const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  return raw.flatMap((r: Record<string, unknown> | null) => {
    const label = text(r?.label);
    const url = text(r?.url);
    if (!label || !/^https:\/\//i.test(url)) return [];
    return [{ label, price: text(r?.price), note: text(r?.note) || null, url }];
  }).slice(0, 4);
}

export function useExternalApplyLinks(conferenceId: string | null | undefined, externalUrl: string | null | undefined): ExternalApplyLink[] {
  const [got, setGot] = useState<{ id: string; links: ExternalApplyLink[] } | null>(null);
  useEffect(() => {
    if (!conferenceId || !externalUrl) return;
    let on = true;
    void supabase.from('conferences').select('external_apply_links').eq('id', conferenceId).maybeSingle()
      .then(({ data }) => {
        if (on && data) setGot({ id: conferenceId, links: readExternalApplyLinks((data as { external_apply_links?: unknown }).external_apply_links) });
      });
    return () => { on = false; };
  }, [conferenceId, externalUrl]);
  return externalUrl && got && got.id === conferenceId ? got.links : [];
}
