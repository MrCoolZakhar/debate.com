// German strings for the sessions UI. Code-split: loaded only when a visitor picks or
// has stored 'de' (src/lib/loadLocale.ts). ALL of this language's strings live under
// src/lib/locales/de/ and never in an area file (translations<Area>.ts), so nobody
// who does not read German downloads them. English (src/lib/translations.ts) is the
// fallback for any key missing here. Terms: .claude/glossaries/sessions-8-languages.md.
// Check with: node scripts/i18n/check-locales.mjs de
import type { LocaleStrings } from '../translations';
import { deArea } from './de/area';
import { deMainA } from './de/mainA';
import { deMainB } from './de/mainB';
import { deMainC } from './de/mainC';

const de: LocaleStrings = {
    ...deArea,
    ...deMainA,
    ...deMainB,
    ...deMainC,
};

export default de;
