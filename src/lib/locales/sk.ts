// Slovak strings for the sessions UI. Code-split: loaded only when a visitor picks or
// has stored 'sk' (src/lib/loadLocale.ts). ALL of this language's strings live under
// src/lib/locales/sk/ and never in an area file (translations<Area>.ts), so nobody
// who does not read Slovak downloads them. English (src/lib/translations.ts) is the
// fallback for any key missing here. Terms: .claude/glossaries/sessions-8-languages.md.
// Check with: node scripts/i18n/check-locales.mjs sk
import type { LocaleStrings } from '../translations';
import { skArea } from './sk/area';
import { skMainA } from './sk/mainA';
import { skMainB } from './sk/mainB';
import { skMainC } from './sk/mainC';

const sk: LocaleStrings = {
    ...skArea,
    ...skMainA,
    ...skMainB,
    ...skMainC,
};

export default sk;
