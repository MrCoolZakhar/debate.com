// placeLabel.ts: a conference's place in one line. Pure, so a server page and an image route can use it.

/** "Paris, France". An address typed as the city keeps its last two parts, as on Explore. */
export function placeLabel(city: string | null | undefined, country: string | null | undefined): string {
  const land = (country ?? '').trim();
  let town = (city ?? '').replace(/\s+/g, ' ').trim();
  if (town.length > 28) {
    const parts = town.replace(/\s*\([^)]*\)/g, '').split(',').map((s) => s.trim()).filter(Boolean);
    town = parts.slice(-2).join(', ');
  }
  if (town) town = town.charAt(0).toUpperCase() + town.slice(1);
  if (town.toLowerCase() === land.toLowerCase()) town = '';
  return [town, land].filter(Boolean).join(', ');
}
