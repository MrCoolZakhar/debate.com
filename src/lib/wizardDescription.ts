// The description the creation wizard writes when the organiser left theirs
// blank (Peter, 17 Dec 2026): two or three plain sentences built only from
// answers the wizard already holds. Pure, no React. The organiser's own
// description always wins; the caller only asks for this when theirs is empty.
//
// The result goes through `serializeDescription`, so a name that happens to
// contain something that looks like one of our tags is stored escaped and
// `descriptionPlainText` / `RichDescriptionText` read it back unchanged. Plain
// text needs no other wrapper: a stored value with no tags is one plain run.

import { formatConferenceDates } from '@/lib/conferenceDates';
import { serializeDescription } from '@/lib/richDescription';

const MONTHS_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

export interface WizardDescriptionInput {
  fullName: string;
  acronym: string;
  format: 'in-person' | 'online' | 'hybrid' | '';
  studentLevel: 'school' | 'university' | 'both' | '';
  country: string;
  city: string;
  startDate: string;
  endDate: string;
  datesTbd: boolean;
  expectedDelegates: string;
}

/** The stored description text, or '' when there is not enough to say anything. */
export function buildWizardDescription(i: WizardDescriptionInput): string {
  const name = i.fullName.trim();
  if (!name) return '';
  const acronym = i.acronym.trim();
  const label = acronym && acronym.toLowerCase() !== name.toLowerCase() ? `${name} (${acronym})` : name;

  const who =
    i.studentLevel === 'school' ? ' for school students'
    : i.studentLevel === 'university' ? ' for university students'
    : i.studentLevel === 'both' ? ' for school and university students'
    : '';

  const city = i.city.trim();
  const country = i.country.trim();
  const place = [city, country].filter(Boolean).join(', ');
  let where = '';
  if (i.format === 'online') where = ' held online';
  else if (i.format === 'hybrid') where = place ? ` held in ${place} and online` : ' held in person and online';
  else if (place) where = ` held in ${place}`;

  const sentences = [`${label} is a Model United Nations conference${who}${where}.`];

  if (i.datesTbd || !i.startDate) {
    sentences.push('The dates are still to be decided.');
  } else {
    const end = i.endDate && i.endDate >= i.startDate ? i.endDate : i.startDate;
    const range = formatConferenceDates(i.startDate, end, { style: 'dmy', months: MONTHS_FULL, fallback: '' });
    if (range) {
      sentences.push(i.startDate === end ? `It takes place on ${range}.` : `It runs from ${range.replace('–', ' to ')}.`);
    }
  }

  const n = parseInt(i.expectedDelegates, 10);
  if (n > 0) sentences.push(`It expects about ${n.toLocaleString('en-US')} delegates.`);

  return serializeDescription([{ text: sentences.join(' ') }]);
}
