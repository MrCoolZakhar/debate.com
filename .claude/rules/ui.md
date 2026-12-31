---
paths:
  - "src/**/*.tsx"
  - "src/**/*.css"
---

# Screens, Design and Copy

## Where the design stands
On 22 Dec 2026 Peter asked for a **fresh visual direction** and approved Round 4 of the drawings (https://claude.ai/artifact/EmtkBNZBxcg9p4iJTXCuFV#page-r4). Built so far: the homepage (top and wall), Explore, /create, the top of the conference page, the CV pop-up, the organiser's frame (top bar and menu), the dashboard, the committees step, Team, the account pages and the creation wizard (its look is scoped CSS in `wizardMotion.tsx`; the apply flow shares the cards and keeps its own). Those pages are the reference: white cards of radius 20 with a soft brown shadow on `#E9E1D1`, one big number or picture per card, `CrispButton`, underlined "See all". Pages he has not talked about keep their look until he does. The old look is described in `docs/history/design-rules-2026-12-22.md`.

**Words (22 Dec 2026):** never "seat" on any organiser or participant screen: an *allocation* is a committee and country given to a person, a *place* is room for one delegate. A Spotlight card always names the city and the country, at least its code (Karachi, PK).

**Fixed, whatever the direction**
- The logo: always the image (`/gavelling-lockup.webp`, the gavel mark in square spots), never typed or redrawn.
- The main colours: forest `#1B3828`, ivory `#EDE7D8`, gold `#EED98A`, ink `#1C1410`.
- Pages under `/conferences/[slug]` wear the conference's own colours (`var(--gv-main)` and its family), never Gavelling's.
- The chair console and the delegate phone keep their layout.

**He hates**
- Forest-green bands or cards; white fades over photos (the homepage hero is the exception: its foot fades into the page so people scroll, Christian, 27 Dec 2026); empty bands and half-empty cards.
- Icons inside rounded square tiles; native emoji; count or status pills; status dots.
- Spaced-out capital labels, anywhere (Peter, 29 Dec 2026: no "blocky font"): labels are sentence case, no letter spacing, weight 600 or 700, never typed in capitals. Real codes and acronyms stay. All-capitals or serif headings; captions under titles; rows of three short phrases.
- Dense tables and rows split only by hairlines.
- "Simple" done as bland: thin grey icons, no colour, no picture, nothing to look at first.
- Invented interface in pictures: show the real product.
- Big redesigns of a page he only called old (Peter, 29 Dec 2026): keep the layout and every fact on it, change the finish (white cards, flat buttons, photos, plain labels). A cleaner page that drops information is a fail.

**What has worked with him**: Airbnb, one clear focal point (a big number, a picture), white cards with soft depth, a logo or avatar slightly overlapping its card's edge, round flags, real photos and logos. Change one section at a time: he reverted a full homepage rebuild.

## Always
- **Names are never cut off.** No `truncate`, ellipsis or `line-clamp` on a person, committee, country, delegation, conference or email. Two rows instead: the short form big, the full name smaller beneath, wrapping. Use `SeatName` and `committeeDisplayName`. A country's usual short form ("USA") may stand alone.
- **Explore cards** (Peter, 28 Dec 2026: "go back to how the cards were", over the outlined card of 27 Dec): a white card with a soft shadow, gold edge for a Spotlight. A 104px photo strip, the round logo (60px) over its lower left edge with the name and place beside it, then ONE line with the dates, the price and Apply together, so no gap opens around the button. The year is drawn smaller than the name, and the place is one short line (`placeOf`: UK, UAE, USA, no region after the city), so nearly every card is the same height. Marks (Credit sponsored, Added by Gavelling, Hiring) sit on the photo, never in a row of their own. Three a row on `/explore`, four on `/explore/conferences`, on every desktop size. No View button: the whole card is the link. The cards / list by month switch is always in sight on both pages, phones too; never hide it in a menu.
- **Open roles on Explore** (Peter, 28 Dec 2026): every role in one panel that stays in view and scrolls on its own beside the conferences; no "See all" button at its foot (the one in its heading stays). The flag of the conference's country sits on each logo. The Ambassador card on top shows a crowd of today's ambassadors.
- A country name has its flag beside it, a committee its round logo. **Country flags are always round** (Peter, 29 Dec 2026): `CircleFlag` / `SeatCircleFlag`, in lists, inputs and chips too. No exceptions (Peter, again the same day: "flags should always be round"): MUNillion, emails, share pictures and PDFs too, and anything new, printed or posted. Emails, share pictures and MUNillion use the small discs in `public/email/flags/`. Logos stay logos.
- The observer mark has its own fixed column in the middle of a row, between the name and the status, the same spot in every row and never at the far edge (Peter, 29 Dec 2026).
- A person's avatar opens their public MUN CV (`ProfileLink`, `CvAvatar`).
- Delegations list advisors first, then head delegates, then delegates.
- Dashboards and consoles fit one screen from 1280x800. Page content fills its width at 1440 and 1920; only long text gets a reading width. Delegate and applicant screens are phone-first.
- Let a picture overlap an edge instead of giving it a row of its own, and put things to choose side by side, not in a list (Peter, 29 Dec 2026: Message the Floor). `PopupCard` takes `art` for a picture standing on its top edge.
- A pop-up never opens on top of another: replace its content, with a back button, and ask confirmations in place.
- Outcomes use `notifyOk` / `notifyErr`, never a banner. One stack shows them on every page (`SiteNotifications.tsx`, in `LazyGlobals`); only `/manage` and the live session pages mount their own, so never add another. Loading is grey skeletons, and a refresh of data never brings back a full-page loader.
- No SEO blocks (directories, FAQ cards, link rows) on the homepage, Explore or a conference page unless Peter asks.

## Copy
- Plain words. Sentence-case buttons, Title Case titles, no full stop after either, no em dashes.
- One short title and at most one plain line under it.
- Text right after a `{value}` that also contains an entity such as `&apos;` loses its first space in the build ("MUNIKare on their website", 23 Dec 2026, 11 places). Write `{value}{' '}text`.
- English everywhere except live sessions, which are translated (`i18n.md`).

## Use these, never a native or new one
| Need | Component |
|---|---|
| Icon with character (empty page, step, tab) | `GavelIcon` (`public/icons/gv/`, made in Blender; the source is `~/Documents/Gavelling/Icons/source/`). `Emoji3D` draws from the same set. A delegate is a lanyard badge, never a placard (Peter, 28 Dec 2026). They are rendered with a real lens; flat things (frame, envelope) face it almost level, or they look skewed (Peter, 29 Dec 2026) |
| Date | `DatePicker` |
| Dropdown | `GSelect` |
| Popover, menu | `Portal`, at fixed coordinates, flipped near edges, never clipped |
| Hint | `HoverHint` / `InfoHint`, opening on hover, not the browser's `title` |
| Any button on a new screen | `CrispButton` (gold, forest, line; `large` for the one main button). `GoldButton` and `neu.tsx` now draw the same look (Peter, 23 Dec 2026: one look for every button) |
| Pop-up | `PopupCard` in `ModalOverlay`: inner corners follow the outer ones, so the gap is the same all round (Peter, 23 Dec 2026) |
| A person's face | `PersonFace`, with the country flag on its edge where the country matters and is not drawn beside it, above all in applications (Peter, 23 Dec 2026) |
| Logo in a circle | `LogoDisc` (small copies in `logoSize.ts`) |
| Organiser's rich text | `RichDescriptionText`; plain text through `descriptionPlainText` |

- Images: shrink before upload with `shrinkImage`, never link Supabase's `/render/image/` (each one costs money), and do not lazy-load. Every upload also has a file size limit (`MAX_BYTES`: logos 120 KB, avatars 80 KB, banners 350 KB, email images and photos 300 KB); one still over its limit is refused, never saved.
- Global element styles go inside `@layer base`: unlayered CSS beats every Tailwind utility and has broken pages.
- The font is Inter, loaded as `var(--font-brand)`. Never name a font that is not loaded.
- URL-only changes use `replaceUrlInPlace`. Never `location.reload()` to refresh data.
- Every button gets `focus:outline-none` and a visible focus state of our own.
- Every pressed button and link already shows a loading circle after 200 ms of waiting (`src/lib/pressFeedback.ts`, site-wide except the live rooms; Christian, 27 Dec 2026). A screen with its own busy text or spinner keeps it. Never add a second one.
- **A pop-up that loads by itself never takes the page down** (27 Dec 2026): every site-wide `dynamic()` pop-up goes through `loadPopup(() => import(...), 'extra' | 'asked')` (`src/lib/loadPopup.ts`). A missing file then draws nothing, in place of the error page.
- **The profile menu has two letter styles** (Christian, 30 Dec 2026): `MENU_ROW` (14px) and `MENU_SMALL` (12px) in `src/components/profile/menuType.ts`, for the menu, its Live now and Needs your attention parts, and the phone sheet. No other size, no pixel font, no letter spacing in there.
