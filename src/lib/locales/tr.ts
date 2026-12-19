// Turkish strings for the sessions UI. Code-split: loaded only when a visitor picks or
// has stored 'tr' (src/lib/loadLocale.ts). ALL of this language's strings live under
// src/lib/locales/tr/ and never in an area file (translations<Area>.ts), so nobody
// who does not read Turkish downloads them. English (src/lib/translations.ts) is the
// fallback for any key missing here. Terms: .claude/glossaries/sessions-8-languages.md.
// Check with: node scripts/i18n/check-locales.mjs tr
import type { LocaleStrings } from '../translations';
import { trArea } from './tr/area';
import { trMainA } from './tr/mainA';
import { trMainB } from './tr/mainB';
import { trMainC } from './tr/mainC';

const tr: LocaleStrings = {
    ...trArea,
    ...trMainA,
    ...trMainB,
    ...trMainC,
};

export default tr;
