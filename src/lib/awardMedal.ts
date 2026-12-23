// The colours of an award's medal: [face, rim, ribbon]. Best first, then by what the award says.

const GOLD: Medal = ['#E3B93F', '#B6871F', '#9C2F2A'];
const SILVER: Medal = ['#C9CED6', '#8F97A3', '#1B3828'];
const BRONZE: Medal = ['#D39A66', '#A5673A', '#22466B'];
const CREAM: Medal = ['#E9DCAE', '#B9A56A', '#6B5F50'];
const GREEN: Medal = ['#8CC3A8', '#4C8A6B', '#1B3828'];
const BLUE: Medal = ['#A9BFE6', '#6480B5', '#22466B'];

type Medal = [string, string, string];

export function awardMedalColours(award: string): Medal {
  const a = award.toLowerCase();
  if (/paper|research/.test(a)) return GREEN;
  if (/diplom|spirit|leader|speaker|negotiat/.test(a)) return BLUE;
  if (/outstanding|high commendation|second|runner/.test(a)) return SILVER;
  if (/honou?rable|third/.test(a)) return BRONZE;
  if (/verbal|mention|commend/.test(a)) return CREAM;
  return GOLD;
}
