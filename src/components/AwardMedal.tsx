// One drawn medal on a ribbon, a colour per award. Static markup: safe anywhere.

import { awardMedalColours } from '@/lib/awardMedal';

export default function AwardMedal({ award = 'Best Delegate', size = 40 }: { award?: string; size?: number }) {
  const [face, rim, ribbon] = awardMedalColours(award);
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden style={{ flex: 'none', display: 'block' }}>
      <path d="M14 2h8l4 16-8 4z" fill={ribbon} />
      <path d="M34 2h-8l-4 16 8 4z" fill={ribbon} opacity={0.75} />
      <circle cx="24" cy="31" r="14" fill={rim} />
      <circle cx="24" cy="30" r="13" fill={face} />
      <path d="M24 21.5l2.6 5.4 5.9.8-4.3 4.1 1.1 5.9-5.3-2.9-5.3 2.9 1.1-5.9-4.3-4.1 5.9-.8z" fill="#fff" opacity={0.92} />
    </svg>
  );
}
