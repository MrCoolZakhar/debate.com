// What a conference needs before it can be public: its logo.
//
// Peter, 29 Dec 2026: "conferences without an icon can't be published from now, these are often
// spam or uncompleted conferences". The database refuses it too (trigger `ab_publish_needs_logo`,
// "Add your conference's logo before you publish it."): change both. A conference that is already
// public keeps its page. The rule is asked at the moment of publishing, by
// components/LogoToPublish.tsx. The picture at the top of the page (the banner) is optional.

export function hasLogo(logoUrl: string | null | undefined): boolean {
  return !!logoUrl?.trim();
}

/** True for a picture the organiser put there; false for none and for our ready-made banners. */
export function hasOwnPicture(bannerUrl: string | null | undefined): boolean {
  const url = bannerUrl?.trim() ?? '';
  return url !== '' && !/^(https?:\/\/[^/]+)?\/banners\/preset-/.test(url);
}
