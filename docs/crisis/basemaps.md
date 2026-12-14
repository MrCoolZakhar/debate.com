# Historical basemaps for the Crisis map year slider

Files: `public/crisis/basemaps/<year>.json` (TopoJSON, one object named `countries`) and `public/crisis/basemaps/index.json` (the list the app reads). Years: 1815, 1880, 1914, 1920, 1938, 1945, 1960, 1994, 2010. 2026 is the app's own modern map and is not listed.

## Source and credit

- Cliopatria, Seshat Global History Databank, https://github.com/Seshat-Global-History-Databank/cliopatria
- Release v0.2.2 (`cliopatria.geojson.zip`, 47,151,553 bytes, sha256 20d8e38baf8ea958d149883bc9b8e10f72c703bfdc79cb655b4fe16534c2f003; the GeoJSON inside is dated 24 Nov 2026).
- Licence: Creative Commons Attribution 4.0 International (the repository's LICENSE.md says so). Credit line used in the index: "Borders: Cliopatria (Seshat), CC BY 4.0". Changes were made (see method), as CC BY asks us to say.
- Paper describing the dataset: https://doi.org/10.1038/s41597-025-04516-9

## Method

1. Rows are valid in year Y when `FromYear <= Y <= ToYear`. Only `Type = POLITY` rows are used (`RELATION` rows are alliances and overlays).
2. Cliopatria nests polities. Aggregate rows (their name is in brackets, for example "(British Empire)") list their parts in `Components` and duplicate the land of those parts. Rows with a non-empty `Components` are dropped, so every land area belongs to exactly one polygon. Checked for 1914 and 1994: the summed area of the kept rows equals the area of their union (no overlaps to repair).
3. Colonies come out as the dataset's own colony polities, one polygon each, because those rows are the leaves under the colonial empire: "British Raj", "British Africa", "British Colonial Empire" (this one carries Canada before it has its own row, and other dominions), "French Africa", "French Indochina", "Belgian Congo", "Dutch East Indies", "Italian Africa", "German Africa", and so on. They are not merged into the mother country.
4. Several rows of one polity in a year are merged into one feature (mapshaper `-dissolve`).
5. Names are the dataset's `Name`, tidied to common English by a lookup in the build script (for example Union of Soviet Socialist Republics to Soviet Union, Russian Federation to Russia, Nazi Germany and Weimar Republic to Germany, Federal Republic of Germany to West Germany, "Republic of X" to X). Anything not in the lookup keeps the dataset's name.
6. Antarctica is cut off (clip at 60 degrees south). Light simplification (90 percent of vertices kept, shapes kept) and quantisation to 32,000 steps. Each file is about 290 to 360 KB (see Fixes of 14 Dec 2026).
7. Gap filling (added 14 Dec 2026). After the normal selection, a polity whose row ends up to 3 years before Y (or starts up to 3 years after) is added for the part of its land that no kept polygon covers (the covered part is erased, so nothing overlaps; pieces under 20,000 km2 are dropped as slivers). This adds: 1914 Mexico (2012 row, about 2.0M km2), 1920 Great Mongol State (1919 row, Mongolia, about 1.6M km2), 1945 Territory of Papua and New Guinea (the uncovered part, about 100,000 km2). One manual exception: in 1945 Cliopatria paints occupied Germany as part of the "Soviet Union" and "United States" polygons, and its Nazi Germany 1944 row is all occupied Europe (2.7M km2), so the rule alone gives no Germany. "Germany (Allied occupation)" is Cliopatria's Nazi Germany 1937 footprint (about 500,000 km2), carved out of the polygons that covered it.
8. Ids are `y<year>:<slug of name>` and are unique inside a file. Properties carry only `name`.

Tools: Python (standard library) to select and rename, mapshaper 0.8.23 (via npx, not in package.json) to dissolve, clip, simplify and write TopoJSON.

## Fixes of 14 Dec 2026 (owner: countries missing in some years, holes in Russia)

Causes found by probing every year file against Natural Earth 50m land:

1. **Missing land.** Cliopatria only draws land a polity claimed. In 1815 the "United States" polygon stops at about 94 degrees west, so the Louisiana Purchase, the Rockies and the whole west showed as nothing; 1815 and 1880 also had no polygon for most of Canada, Australia, inner Africa, Patagonia, Greenland and New Zealand (up to 38M km2 per file).
2. **Lake holes.** The source cuts every lake out of its polity (Baikal, Balkhash, Aral, Ladoga, Onega, Great Slave, Victoria and about 3,700 smaller ones per year). A hole carries no tint, so lakes inside Russia, Canada and Kazakhstan looked like blank patches.
3. **Palestine and Taiwan lumped.** Taiwan sat inside the Qing, Japanese or Chinese polygon in every year. Gaza and the West Bank were part of the Ottoman Empire (1815 to 1914), "British Africa" or the "British Empire" (1920 to 1945) and Israel (1994, 2010).

Fixes (all nine files rebuilt from the same Cliopatria extracts, then post-processed with mapshaper and node scripts):

- Every lake hole that holds no other polity and is Natural Earth land goes back to its polity. A final pass drops any leftover land hole. Real enclaves (Lesotho inside South Africa, Vatican, San Marino) are kept.
- Gap fill: land of the year that no polygon covers (pieces over 2,000 km2) is given to a polity. A piece goes to the polity that holds most land of the same present-day country in that year, with per-year overrides: 1815 US west of 94 degrees goes to New Spain (Mexico), Oregon Country, Russian Empire (Alaska) or the United States; 1815 and 1880 inner Africa, Patagonia, inner Australia and New Zealand become named unclaimed regions ("West Africa (unclaimed)", "Patagonia (unclaimed)", "New Holland (unclaimed)", and so on) so the map shows land rather than a hole. After this no land piece over 3,000 km2 is uncovered in any year.
- Taiwan is its own feature "Taiwan" in all nine years (the island and the Penghu group are cut out of the polygon that held it).
- Palestine: 1920, 1938 and 1945 "Mandatory Palestine" (Natural Earth Israel plus Palestine, cut out of the British polygon) and "Transjordan" for Jordan in 1920; 1960 Gaza joins Egypt's polity (United Arab Republic) and the West Bank joins Jordan, as held then; 1994 and 2010 "Palestine" (Gaza and the West Bank as Natural Earth draws them) is its own feature. Western Sahara is its own feature in 1994 and 2010; Lesotho is its own feature (Basutoland until 1966).
- Files are now 290 to 360 KB (they were 150 to 235 KB).

Checks run: point probes (US west and centre in 1815, Taiwan, Gaza, West Bank, Jerusalem, Haifa, Amman) in all years; a scan for holes over 0.04 square degrees that are land with nothing inside (none left except hand-checked real enclaves and Cliopatria's own Greenland coast slivers); renders of 1815, 1880, 1920 (Levant) and 2010.

## Known gaps

- 1815 and 1880 interior land that Cliopatria leaves unclaimed is shown as named "(unclaimed)" regions, not as real polities. They are placeholders for "no state claimed this".
- The 2,000 km2 cut-off drops tiny uncovered islands; coasts follow Natural Earth, not Cliopatria, where they differ.
- Palestine and Taiwan use Natural Earth shapes (Gaza and the West Bank are separate pieces; East Jerusalem is inside the West Bank piece). The 1920 to 1945 mandate shape is the whole of Israel plus Palestine as drawn today, not the exact mandate line.
- Lake holes are filled only when no other polity is inside; Caspian and other seas are not land and stay open.

Other known problems:

- Germany in 1945 is a modelled shape (see step 7), not a Cliopatria polygon; the Soviet Union and United States polygons were cut to make room.
- Borders are Cliopatria's, which is coarse (about 10 km) and sometimes approximate; adjacent polities can leave hairline gaps.
- Names are polity names, not always country names ("Qing Dynasty", "Great Mongol State", "British Colonial Empire", "Russian-occupied territories", "Communist-held China"). 1815 and 1880 have many small German, Italian, Malay and Indonesian states.
- 1994 and 2010 still carry a few leftover imperial remnants ("British Empire", "British Colonial Empire") and breakaway entities (Chechen Republic, Turkish Republic of Northern Cyprus).
