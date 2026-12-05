// Advent door 5 (owners, 4 Dec 2026): Peter's wallpapers, 10 for laptop and 9 for phone, free to download.
// Data only. Every image is a plain public object URL on Supabase's CDN (bucket advent-wallpapers): no
// Vercel or API route, no next/image, no /render/image/ link, no database read or write. The grid shows
// the -thumb.webp files, the big preview the -preview.webp, and the full JPEG is fetched only by the
// Download link.

export type WallpaperKind = 'laptop' | 'phone';

export interface Wallpaper {
  kind: WallpaperKind;
  /** two digits, '01' */
  no: string;
  slug: string;
  title: string;
  width: number;
  height: number;
  /** the full JPEG's size in KB */
  fullKb: number;
}

export const WALLPAPER_BASE = `${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''}/storage/v1/object/public/advent-wallpapers/`;

const L = (slug: string, title: string, fullKb: number): Wallpaper =>
  ({ kind: 'laptop', no: slug.slice(0, 2), slug, title, width: 2880, height: 1800, fullKb });
const P = (slug: string, title: string, fullKb: number): Wallpaper =>
  ({ kind: 'phone', no: slug.slice(0, 2), slug, title, width: 1290, height: 2796, fullKb });

export const WALLPAPERS: Wallpaper[] = [
  L('01-sunlit-gavel-and-coffee-on-marble', 'Sunlit Gavel and Coffee on Marble', 1403),
  L('02-sunlit-parliamentary-chamber-in-impasto-oils', 'Sunlit Parliamentary Chamber in Impasto Oils', 1720),
  L('03-sunlit-mediterranean-travel-still-life', 'Sunlit Mediterranean Travel Still Life', 1463),
  L('04-impasto-flag-avenue-to-the-palace', 'Impasto Flag Avenue to the Palace', 1718),
  L('05-impasto-united-nations-assembly-chamber', 'Impasto United Nations Assembly Chamber', 1007),
  L('06-moody-judicial-desk-still-life', 'Moody Judicial Desk Still Life', 1036),
  L('07-impasto-chess-game-over-in-a-luxurious-study', 'Impasto Chess Game Over in a Luxurious Study', 1339),
  L('08-grand-parliamentary-chamber-in-emerald-and-gold', 'Grand Parliamentary Chamber in Emerald and Gold', 1377),
  L('09-diplomatic-still-life-in-gold-and-green', 'Diplomatic Still Life in Gold and Green', 1274),
  L('10-sunlit-impasto-committee-table', 'Sunlit Impasto Committee Table', 1474),
  P('01-sunlit-gavel-and-marble-desk', 'Sunlit Gavel and Marble Desk', 982),
  P('02-grand-assembly-hall-under-a-glass-dome', 'Grand Assembly Hall Under a Glass Dome', 1182),
  P('03-olive-branch-and-diplomatic-still-life', 'Olive Branch and Diplomatic Still Life', 929),
  P('04-flag-lined-avenue-to-the-neoclassical-pavilion', 'Flag-Lined Avenue to the Neoclassical Pavilion', 1129),
  P('05-impasto-united-nations-assembly-hall', 'Impasto United Nations Assembly Hall', 522),
  P('06-moody-oil-painted-legal-desk-vignette', 'Moody Oil-Painted Legal Desk Vignette', 536),
  P('07-grand-green-and-gold-assembly-hall', 'Grand Green and Gold Assembly Hall', 666),
  P('08-impasto-study-desk-with-united-nations-book', 'Impasto Study Desk with United Nations Book', 625),
  P('09-sunlit-impasto-boardroom-table', 'Sunlit Impasto Boardroom Table', 937),
];

export function wallpapersOf(kind: WallpaperKind): Wallpaper[] {
  return WALLPAPERS.filter((w) => w.kind === kind);
}

export function findWallpaper(kind: WallpaperKind, no: string): Wallpaper {
  return WALLPAPERS.find((w) => w.kind === kind && w.no === no) ?? wallpapersOf(kind)[0];
}

/** The three files in the bucket: <kind>-<slug>.jpg, -thumb.webp and -preview.webp. */
export function wallpaperUrls(w: Wallpaper): { full: string; thumb: string; preview: string } {
  const stem = `${WALLPAPER_BASE}${w.kind}-${w.slug}`;
  return { full: `${stem}.jpg`, thumb: `${stem}-thumb.webp`, preview: `${stem}-preview.webp` };
}

/** Supabase sends the file as a download with this name; still a plain CDN request. */
export function wallpaperDownloadUrl(w: Wallpaper): string {
  return `${wallpaperUrls(w).full}?download=${encodeURIComponent(`Gavelling-${w.kind}-${w.slug}.jpg`)}`;
}

/** The full JPEG's size in MB with one decimal, "1.4 MB". */
export function wallpaperSize(w: Wallpaper): string {
  return `${(w.fullKb / 1024).toFixed(1)} MB`;
}

/** Laptop grid (row, column): the five dark ones make a cross. */
export const LAPTOP_LAYOUT: Record<string, { row: number; col: number }> = {
  '01': { row: 1, col: 1 }, '02': { row: 1, col: 2 }, '03': { row: 1, col: 3 },
  '04': { row: 2, col: 1 }, '05': { row: 2, col: 2 }, '10': { row: 2, col: 3 },
  '06': { row: 3, col: 1 }, '07': { row: 3, col: 2 }, '08': { row: 3, col: 3 },
  '09': { row: 4, col: 2 },
};

/** Phone rows: the light row, then the dark row centred under it. */
export const PHONE_ROWS: string[][] = [['01', '02', '03', '04', '09'], ['05', '06', '07', '08']];

export const DEFAULT_WALLPAPER: Record<WallpaperKind, string> = { laptop: '01', phone: '09' };

/** The picture inside door 5's box (laptop 02). */
export const DOOR_WALLPAPER: Wallpaper = findWallpaper('laptop', '02');
