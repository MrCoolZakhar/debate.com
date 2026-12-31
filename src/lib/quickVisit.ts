// Pages where most people come from Google for one thing, the daily game, and leave (Peter, 29 Dec 2026: people searching
// for Krillion "don't need any attention"). 87% of a week's players came on one day only. These pages ask for nothing
// that is not the game or the article: no Store sale check, no advent calendar code once its doors are over.
const QUICK = /^\/(munillion|blog\/[a-z0-9-]*(krillion|munillion)[a-z0-9-]*)\/?$/;

export function isQuickVisitPage(pathname: string | null | undefined): boolean {
  return QUICK.test(pathname ?? '');
}
