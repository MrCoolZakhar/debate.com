'use client';

// The delegation as it reads inside one People row on Applications.
//
// Peter, 29 Dec 2026: a box in its own column of the row that opens the
// delegation: its crest with the country's flag on the edge, its name (never
// cut, it wraps), the city, then how many members it has and how many it
// expects. Who leads it and this applicant's own expected size stay in the
// hover title (rowDelegationTitle). Somebody on their own has no box at all.
//
// Presentational only; the caller owns the click (DelegationPopupLink) and
// draws the box's shape with ROW_DELEGATION_BOX so the hover tint of the
// button is the box itself.

import { ChevronRight } from 'lucide-react';
import DelegationCrest from '@/components/DelegationCrest';
import { CircleFlag } from '@/components/CircleFlag';
import { getCountryByCode } from '@/lib/countries';
import { delegationPlace, plural } from './DelegationAvatar';
import { countryShortName } from '../allocations/displayNames';

const OUTFIT = "var(--font-brand), sans-serif";
const INK = '#1C1410';
const INK_SOFT = '#5C5048';

/** The box's shape, drawn by whoever wraps <RowDelegation> (the button or a div). */
export const ROW_DELEGATION_BOX: React.CSSProperties = {
  display: 'flex', alignItems: 'center', width: '100%', maxWidth: '100%', padding: '9px 10px 9px 9px', borderRadius: 14,
  background: '#FFFFFF', boxShadow: 'inset 0 0 0 1px rgba(28,20,16,0.14)', textAlign: 'left', textDecoration: 'none',
};

export interface RowDelegationProps {
  name: string;
  logoUrl?: string | null;
  city?: string | null;
  countryCode?: string | null;
  members?: number | null;
  /** The delegation's expected size (src/lib/delegationExpected.ts), or null when unknown. */
  expected?: number | null;
  /** The leader's name ("Ana Pérez and 1 more"), or null when nobody leads. */
  lead?: string | null;
  leadRole?: string | null;
  /** This applicant is (one of) the delegation's leaders. */
  leads?: boolean;
  /** Expected size this applicant asked for, when they pledged a delegation. */
  pledge?: { spots: number; received: boolean } | null;
}

/** The full sentence behind the box, for the row's hover title. */
export function rowDelegationTitle(p: RowDelegationProps): string {
  const parts: string[] = [];
  if (p.members != null) parts.push(plural(p.members, 'member'));
  if (p.expected != null) parts.push(`${p.expected} expected`);
  const place = delegationPlace(p.city, p.countryCode);
  if (place) parts.push(`Based in ${place.label}`);
  if (p.leads) parts.push(`${p.leadRole ?? 'Head Delegate'}: this applicant`);
  else if (p.lead) parts.push(`${p.leadRole ?? 'Head Delegate'}: ${p.lead}`);
  else parts.push('No head delegate yet');
  if (p.pledge) parts.push(`Asked for an expected size of ${p.pledge.spots}${p.pledge.received ? ', received' : ''}`);
  return parts.join(' · ');
}

export function RowDelegation({ opens = false, ...p }: RowDelegationProps & { opens?: boolean }) {
  const place = delegationPlace(p.city, p.countryCode);
  const city = p.city?.trim() || '';
  const countryName = place?.code ? (getCountryByCode(place.code)?.name ?? place.code) : '';
  // The flag says the country; its name is written only when there is no city.
  const where = city || (place?.code ? countryShortName(countryName, place.code) : '');
  const num: React.CSSProperties = { fontWeight: 800, color: INK };

  return (
    <span className="flex items-center min-w-0 flex-1" style={{ gap: 10, fontFamily: OUTFIT }}>
      <span className="relative flex-shrink-0" style={{ lineHeight: 0 }}>
        <DelegationCrest name={p.name} logoUrl={p.logoUrl ?? null} size={44} />
        {place?.code && (
          <span className="absolute rounded-full" style={{ insetInlineEnd: -4, bottom: -2, boxShadow: '0 0 0 2px #FFFFFF' }}>
            <CircleFlag code={place.code} size={18} decorative />
          </span>
        )}
      </span>
      <span className="flex flex-col min-w-0 flex-1" style={{ lineHeight: 1.3 }}>
        <span className="[overflow-wrap:anywhere]" style={{ fontSize: 15, fontWeight: 800, letterSpacing: '-0.01em', color: INK, lineHeight: 1.2 }}>{p.name}</span>
        {where && <span className="[overflow-wrap:anywhere]" style={{ fontSize: 13, color: INK_SOFT, marginTop: 1 }}>{where}</span>}
        {p.members != null && (
          <span style={{ fontSize: 13.5, color: INK_SOFT, fontVariantNumeric: 'tabular-nums', marginTop: 1 }}>
            <span className="whitespace-nowrap"><b style={num}>{p.members}</b> {p.members === 1 ? 'member' : 'members'}{p.expected != null && p.expected > 0 ? ',' : ''}</span>{' '}
            {p.expected != null && p.expected > 0 && <span className="whitespace-nowrap"><b style={num}>{p.expected}</b> expected</span>}
          </span>
        )}
      </span>
      {opens && <ChevronRight size={15} strokeWidth={2.6} aria-hidden style={{ flexShrink: 0, color: INK }} />}
    </span>
  );
}
