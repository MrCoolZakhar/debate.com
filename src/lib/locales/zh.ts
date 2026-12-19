// Chinese, Simplified (zh-CN) strings for the sessions UI. Code-split: loaded only when a visitor picks or
// has stored 'zh' (src/lib/loadLocale.ts). ALL of this language's strings live under
// src/lib/locales/zh/ and never in an area file (translations<Area>.ts), so nobody
// who does not read Chinese, Simplified (zh-CN) downloads them. English (src/lib/translations.ts) is the
// fallback for any key missing here. Terms: .claude/glossaries/sessions-8-languages.md.
// Check with: node scripts/i18n/check-locales.mjs zh
import type { LocaleStrings } from '../translations';
import { zhArea } from './zh/area';
import { zhMainA } from './zh/mainA';
import { zhMainB } from './zh/mainB';
import { zhMainC } from './zh/mainC';

const zh: LocaleStrings = {
    ...zhArea,
    ...zhMainA,
    ...zhMainB,
    ...zhMainC,
};

export default zh;
