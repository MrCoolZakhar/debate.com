// Japanese strings for the sessions UI. Code-split: loaded only when a visitor picks or
// has stored 'ja' (src/lib/loadLocale.ts). ALL of this language's strings live under
// src/lib/locales/ja/ and never in an area file (translations<Area>.ts), so nobody
// who does not read Japanese downloads them. English (src/lib/translations.ts) is the
// fallback for any key missing here. Terms: .claude/glossaries/sessions-8-languages.md.
// Check with: node scripts/i18n/check-locales.mjs ja
import type { LocaleStrings } from '../translations';
import { jaArea } from './ja/area';
import { jaMainA } from './ja/mainA';
import { jaMainB } from './ja/mainB';
import { jaMainC } from './ja/mainC';

const ja: LocaleStrings = {
    ...jaArea,
    ...jaMainA,
    ...jaMainB,
    ...jaMainC,
};

export default ja;
