// Email addresses we can send to are plain letters, digits and signs. An
// address with an accented letter ("sofía.rübel@...") passes a loose @-and-dot
// check, imports cleanly and is then refused by Resend ("Invalid recipient
// address ... non-ASCII characters"), so the person never gets their invite.
//
// We never change such an address on our own: "sofía.rübel" may really be
// "sofia.rubel" or "sofia.ruebel", and only the organiser or leader knows.
// Import flags the row and offers the accent-free spelling as a one-tap fix.

/** True when the address holds anything outside printable ASCII. */
export function hasSpecialEmailChars(email: string): boolean {
  return /[^\x21-\x7E]/.test(email.trim());
}

// Letters that do not fall apart into a base letter plus an accent.
const SINGLE_LETTERS: Record<string, string> = {
  ß: 'ss', æ: 'ae', Æ: 'AE', œ: 'oe', Œ: 'OE', ø: 'o', Ø: 'O', ł: 'l', Ł: 'L',
  đ: 'd', Đ: 'D', ð: 'd', Ð: 'D', þ: 'th', Þ: 'TH', ı: 'i',
};

const SENDABLE = /^[^@\s,;<>]+@[^@\s,;<>]+\.[A-Za-z]{2,}$/;

/** The same address with accents taken off ("sofía.rübel@x.com" becomes
 *  "sofia.rubel@x.com"), or null when that still is not a sendable plain
 *  address or nothing would change. A suggestion only, never applied silently. */
export function asciiEmailSuggestion(email: string): string | null {
  const raw = email.trim();
  if (!hasSpecialEmailChars(raw)) return null;
  const out = raw
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\x00-\x7F]/g, ch => SINGLE_LETTERS[ch] ?? ch)
    .replace(/\s+/g, '');
  if (out === raw || hasSpecialEmailChars(out) || !SENDABLE.test(out)) return null;
  return out;
}
