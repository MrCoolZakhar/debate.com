'use client';
// Gavelling Crisis: the price, one source. The database function crisis_price() (docs/crisis/sql/065) says what Crisis costs and until
// when it is free; every price line on a crisis page reads it here. One read per page load, shared by every caller; a failed read
// is not kept, so the next mount tries again. Nothing is charged yet.

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

export interface CrisisPrice {
  /** The last day it is free, as YYYY-MM-DD (free until the start of that day, UTC). */
  free_until: string;
  credits_per_delegate_day: number;
  free_now: boolean;
}

let cached: CrisisPrice | null = null;
let inFlight: Promise<CrisisPrice> | null = null;

function isPrice(v: unknown): v is CrisisPrice {
  const p = v as Partial<CrisisPrice> | null;
  return !!p && typeof p.free_until === 'string' && typeof p.credits_per_delegate_day === 'number' && typeof p.free_now === 'boolean';
}

/** The price, read once per page load. */
export function loadCrisisPrice(): Promise<CrisisPrice> {
  if (cached) return Promise.resolve(cached);
  if (!inFlight) {
    inFlight = (async () => {
      try {
        const res = await supabase.rpc('crisis_price');
        if (res.error || !isPrice(res.data)) throw new Error('crisis_price unavailable');
        cached = res.data;
        return res.data;
      } finally {
        inFlight = null;
      }
    })();
  }
  return inFlight;
}

/** The price while loading is null (draw nothing or a grey skeleton); a failed read stays null. */
export function useCrisisPrice(): CrisisPrice | null {
  const [price, setPrice] = useState<CrisisPrice | null>(cached);
  useEffect(() => {
    if (cached) return;
    let alive = true;
    loadCrisisPrice().then((p) => { if (alive) setPrice(p); }, () => { /* stays null */ });
    return () => { alive = false; };
  }, []);
  return price;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "24 February 2027" from "2027-02-24" (no time zone maths: the date is a calendar date). */
function longDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** The two price lines: what it will cost (was) and what it costs now. */
export function crisisPriceLines(p: CrisisPrice): { was: string; now: string } {
  const n = p.credits_per_delegate_day;
  return {
    was: `${n} ${n === 1 ? 'credit' : 'credits'} per delegate per day`,
    now: p.free_now ? `Free until ${longDate(p.free_until)}` : `${n} ${n === 1 ? 'credit' : 'credits'} per delegate per day`,
  };
}
