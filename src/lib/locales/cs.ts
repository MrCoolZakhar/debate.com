// Czech strings for the sessions UI. Code-split: loaded only when a visitor picks or
// has stored 'cs' (src/lib/loadLocale.ts). ALL of this language's strings live under
// src/lib/locales/cs/ and never in an area file (translations<Area>.ts), so nobody
// who does not read Czech downloads them. English (src/lib/translations.ts) is the
// fallback for any key missing here. Terms: .claude/glossaries/sessions-8-languages.md.
// Check with: node scripts/i18n/check-locales.mjs cs
import type { LocaleStrings } from '../translations';
import { csArea } from './cs/area';
import { csMainA } from './cs/mainA';
import { csMainB } from './cs/mainB';
import { csMainC } from './cs/mainC';

const cs: LocaleStrings = {
    ...csArea,
    ...csMainA,
    ...csMainB,
    ...csMainC,
};

export default cs;
