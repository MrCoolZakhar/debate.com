// A small round flag beside an answer that is a country or belongs to one: a president, a Middle East
// country, a conference's host country (owner, 28 Nov 2026). Round since 29 Dec 2026 ("flags should
// always be round"). It uses the emails' ready-made discs, 2 to 5 KB each: some of the drawings
// CircleFlag loads are 50 KB, and the game is kept light.
import { getCountryByName } from '@/lib/countries';

export default function CountryFlag({ country, size = 20 }: { country: string | null | undefined; size?: number }) {
  const code = country ? getCountryByName(country)?.code : undefined;
  if (!code) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="mn-flag" src={`/email/flags/${code.toLowerCase()}.png`} alt={country ?? ''} width={size} height={size} loading="lazy" decoding="async" />
  );
}
