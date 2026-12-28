// What a conference needs before it can be public: its own picture (the banner).
//
// Peter, 29 Dec 2026: "a conference needs a picture to publish". One of our ready-made banners
// does not count: the creation wizard puts one on every new conference, so 210 of 454 public
// conferences wore the same five pictures and a check for "a banner" stopped nobody. The logo
// and the committees stay optional (4 Dec 2026). A conference that is already public keeps its
// page; the rule is asked at the moment of publishing, by components/PictureToPublish.tsx.

/** True for a picture the organiser put there; false for none and for our ready-made banners. */
export function hasOwnPicture(bannerUrl: string | null | undefined): boolean {
  const url = bannerUrl?.trim() ?? '';
  return url !== '' && !/^(https?:\/\/[^/]+)?\/banners\/preset-/.test(url);
}
