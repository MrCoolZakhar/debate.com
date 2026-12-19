// Russian strings for the sessions UI. Code-split: loaded only when a visitor picks or
// has stored 'ru' (src/lib/loadLocale.ts). ALL of this language's strings live under
// src/lib/locales/ru/ and never in an area file (translations<Area>.ts), so nobody
// who does not read Russian downloads them. English (src/lib/translations.ts) is the
// fallback for any key missing here. Terms: .claude/glossaries/sessions-8-languages.md.
// Check with: node scripts/i18n/check-locales.mjs ru
import type { LocaleStrings } from '../translations';
import { ruArea } from './ru/area';
import { ruMainA } from './ru/mainA';
import { ruMainB } from './ru/mainB';
import { ruMainC } from './ru/mainC';

const ru: LocaleStrings = {
    ...ruArea,
    ...ruMainA,
    ...ruMainB,
    ...ruMainC,
};

export default ru;
