import { Megaphone } from 'lucide-react';

/** A country the organiser marked as an observer (committee_country_slots.is_observer): the
 *  same gold megaphone as their committee editor, in a small circle with the word under it
 *  (Peter, 28 Dec 2026: "in a circle and an observer underneath, not the pill"). Shown in the
 *  public members list and wherever an applicant picks or ranks a country.
 *  `wordColor` is for a ground in the conference's main colour (a picked country). */
export function ObserverMark({ size = 26, wordColor = 'var(--gv-main)' }: { size?: number; wordColor?: string }) {
  return (
    <span className="flex flex-col items-center flex-shrink-0" style={{ gap: 3, margin: size < 26 ? '-3px 0' : '-5px 0' }}>
      <span
        aria-hidden
        className="flex items-center justify-center"
        style={{ width: size, height: size, borderRadius: '9999px', backgroundColor: 'var(--gv-accent-light)', color: 'var(--gv-main)' }}
      >
        <Megaphone size={Math.round(size * 0.54)} strokeWidth={2.2} />
      </span>
      <span style={{ fontFamily: 'var(--font-brand), sans-serif', fontSize: 10.5, fontWeight: 700, lineHeight: 1, color: wordColor }}>Observer</span>
    </span>
  );
}
