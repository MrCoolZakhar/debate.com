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
6. Antarctica is cut off (clip at 60 degrees south). Light simplification (90 percent of vertices kept, shapes kept) and quantisation to 32,000 steps. Each file is about 150 to 235 KB.
7. Gap filling (added 14 Dec 2026). After the normal selection, a polity whose row ends up to 3 years before Y (or starts up to 3 years after) is added for the part of its land that no kept polygon covers (the covered part is erased, so nothing overlaps; pieces under 20,000 km2 are dropped as slivers). This adds: 1914 Mexico (2012 row, about 2.0M km2), 1920 Great Mongol State (1919 row, Mongolia, about 1.6M km2), 1945 Territory of Papua and New Guinea (the uncovered part, about 100,000 km2). One manual exception: in 1945 Cliopatria paints occupied Germany as part of the "Soviet Union" and "United States" polygons, and its Nazi Germany 1944 row is all occupied Europe (2.7M km2), so the rule alone gives no Germany. "Germany (Allied occupation)" is Cliopatria's Nazi Germany 1937 footprint (about 500,000 km2), carved out of the polygons that covered it.
8. Ids are `y<year>:<slug of name>` and are unique inside a file. Properties carry only `name`.

Tools: Python (standard library) to select and rename, mapshaper 0.8.23 (via npx, not in package.json) to dissolve, clip, simplify and write TopoJSON.

## Known gaps

Land that is still uncovered after filling (scan against Natural Earth land 50m, parts over 50,000 km2, Antarctica excluded):

- Greenland is only partly covered in 1815, 1880, 1914 and 1920 (about 1.7M to 2.7M km2 of ice cap uncovered); from 1938 it is whole. No Greenland row within 3 years of those years.
- 1815 and 1880: interior Africa (about 25M km2 in 1815, 21M in 1880), interior Canada (13.6M and 3.9M), interior Australia (8.1M and 2.4M), parts of Argentina and Patagonia, Arabia and Siberian scraps. Cliopatria has no polity there; these are unclaimed in the data.
- 1914: Arabian interior (about 800,000 km2 and 510,000 km2). 1920: the same, plus northern and south-western China (about 1.7M and 0.6M km2, no Republic of China row within 3 years) and Greenland.
- 1945: western New Guinea (about 185,000 km2).
- 1994 and 2010: Western Sahara (about 270,000 km2).
- All years: thin strips along the Arctic coast near 71 to 72 degrees north (up to about 160,000 km2 in total per strip), and lakes that the land mask counts as land (Great Lakes, Lake Victoria, the Aral Sea). These are mask and coastline-resolution differences, not missing countries.

Other known problems:

- Germany in 1945 is a modelled shape (see step 7), not a Cliopatria polygon; the Soviet Union and United States polygons were cut to make room.
- Borders are Cliopatria's, which is coarse (about 10 km) and sometimes approximate; adjacent polities can leave hairline gaps.
- Names are polity names, not always country names ("Qing Dynasty", "Great Mongol State", "British Colonial Empire", "Russian-occupied territories", "Communist-held China"). 1815 and 1880 have many small German, Italian, Malay and Indonesian states.
- 1994 and 2010 still carry a few leftover imperial remnants ("British Empire", "British Colonial Empire") and breakaway entities (Chechen Republic, Turkish Republic of Northern Cyprus).
