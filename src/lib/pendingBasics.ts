// ── Nationality + date of birth ──────────────────────────────────────────────
// One check for sign-up, onboarding and the apply page's basics wall.

import { ageAt } from '@/lib/age';
import { getCountryByName } from '@/lib/countries';

export type PendingBasics = { nationality: string; dateOfBirth: string };

/** The same checks the e-mail sign-up form and the onboarding basics screen
 *  run. Returns the canonical country name, or the message to show. */
export function validateBasics(
  nationalityInput: string,
  dateOfBirth: string,
): { ok: true; value: PendingBasics } | { ok: false; error: string } {
  const country = getCountryByName(nationalityInput);
  if (!country) return { ok: false, error: 'Please choose your nationality from the list.' };
  if (!dateOfBirth) return { ok: false, error: 'Please enter your date of birth.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) {
    return { ok: false, error: 'That date of birth does not look right. Please double-check it.' };
  }
  const age = ageAt(dateOfBirth);
  if (age === null || age < 0 || age > 120) {
    return { ok: false, error: 'That date of birth does not look right. Please double-check it.' };
  }
  if (age < 13) return { ok: false, error: 'You need to be at least 13 years old to create a Gavelling account.' };
  return { ok: true, value: { nationality: country.name, dateOfBirth } };
}
