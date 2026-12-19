// Korean strings for the sessions UI. Code-split: loaded only when a visitor picks or
// has stored 'ko' (src/lib/loadLocale.ts). ALL of this language's strings live under
// src/lib/locales/ko/ and never in an area file (translations<Area>.ts), so nobody
// who does not read Korean downloads them. English (src/lib/translations.ts) is the
// fallback for any key missing here. Terms: .claude/glossaries/sessions-8-languages.md.
// Check with: node scripts/i18n/check-locales.mjs ko
import type { LocaleStrings } from '../translations';
import { koArea } from './ko/area';
import { koMainA } from './ko/mainA';
import { koMainB } from './ko/mainB';
import { koMainC } from './ko/mainC';

const ko: LocaleStrings = {
    ...koArea,
    ...koMainA,
    ...koMainB,
    ...koMainC,
};

export default ko;
