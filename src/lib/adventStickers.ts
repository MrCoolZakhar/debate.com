// Advent gift 17 (Peter, 17 Dec 2026): 30 MUN stickers for WhatsApp. Data only, like adventWallpapers.ts.
// Every file is a plain public object URL on Supabase's CDN (bucket advent-stickers, flat, no folders): no
// Vercel or API route, no next/image, no /render/image/ link, no database read or write. <slug>.png is the
// 512 x 512 sticker, <slug>-thumb.webp exists for the 12 previews only, Gavelling-Stickers.zip is the pack.

export const STICKER_BASE = `${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''}/storage/v1/object/public/advent-stickers/`;

export const STICKER_SLUGS: readonly string[] = [
  '01-abstain',
  '02-present-and-voting',
  '03-your-time-has-elapsed',
  '04-motion-to-stop-yapping',
  '05-right-of-reply-requested',
  '06-point-of-personal-privilege',
  '08-honourable-mention-certificate',
  '09-you-are-vatican-city',
  '10-drake-position-paper',
  '11-diplomatic-immunity',
  '12-distracted-delegate',
  '13-after-one-gsl-speech',
  '16-focus-mode-in-committee',
  '16b-notifications-silenced',
  '17-weather-chance-of-crisis',
  '18-mun-wrapped',
  '19-committee-calendar',
  '20-placard-raised',
  '21-yap-session',
  '22-surprised-pikachu',
  '23-golden-gavelling',
  '24-veto-otter',
  '25-best-delegate-otter',
  '26-stop-doing-mun-or-draw-25',
  '27-gavel-and-laurel',
  '28-eat-sleep-mun',
  '29-speech-prompt',
  '30-sorry-i-am-gavelling',
  '31-running-on-no-sleep',
  '32-veto-stamp',
];

/** The 12 shown on the card, in this order (each has a -thumb.webp). */
export const STICKER_PREVIEWS: readonly { slug: string; alt: string }[] = [
  { slug: '24-veto-otter', alt: 'An otter in a suit holding up a VETO sign' },
  { slug: '17-weather-chance-of-crisis', alt: 'Weather forecast: 100% chance of crisis' },
  { slug: '08-honourable-mention-certificate', alt: 'Honourable Mention certificate' },
  { slug: '28-eat-sleep-mun', alt: 'Eat sleep MUN' },
  { slug: '09-you-are-vatican-city', alt: 'You Are Vatican City' },
  { slug: '27-gavel-and-laurel', alt: 'The Gavelling gavel and laurel' },
  { slug: '04-motion-to-stop-yapping', alt: 'Motion to Stop Yapping' },
  { slug: '25-best-delegate-otter', alt: 'An otter with the Best Delegate trophy' },
  { slug: '32-veto-stamp', alt: 'VETO stamp' },
  { slug: '19-committee-calendar', alt: 'A committee calendar' },
  { slug: '16-focus-mode-in-committee', alt: 'In Committee, on until the motion passes' },
  { slug: '30-sorry-i-am-gavelling', alt: 'sorry i am gavelling' },
];

/** The full 512 x 512 PNG. */
export function stickerUrl(slug: string): string {
  return `${STICKER_BASE}${slug}.png`;
}

/** The small WebP preview (the 12 previews only). */
export function stickerThumb(slug: string): string {
  return `${STICKER_BASE}${slug}-thumb.webp`;
}

/** The whole pack, served as a download. */
export const STICKER_PACK_URL = `${STICKER_BASE}Gavelling-Stickers.zip?download=Gavelling-Stickers.zip`;
