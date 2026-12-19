// The one list of Sessions languages (owner, 19 Dec 2026). Every language picker,
// the <html lang> / dir, every Intl locale and the /join JSON-LD read it, so adding
// a language is one entry here, one loader in loadLocale.ts and its strings under
// src/lib/locales/<code>/. English is the static default; every other language is
// code-split. Pickers show `nativeName`, so a Korean speaker finds 한국어 while the
// interface is still in English.
import type { Language } from './translations';

export interface SessionLanguage {
  code: Language;
  /** The language's own name, shown in every picker. */
  nativeName: string;
  /** The <html lang> tag. */
  htmlLang: string;
  /** The locale handed to Intl (dates, numbers, sorting, country names). */
  intlLocale: string;
  rtl: boolean;
}

export const SESSION_LANGUAGES: readonly SessionLanguage[] = [
  { code: 'en', nativeName: 'English', htmlLang: 'en', intlLocale: 'en-GB', rtl: false },
  { code: 'es', nativeName: 'Español', htmlLang: 'es', intlLocale: 'es-ES', rtl: false },
  { code: 'fr', nativeName: 'Français', htmlLang: 'fr', intlLocale: 'fr-FR', rtl: false },
  { code: 'pt', nativeName: 'Português', htmlLang: 'pt-BR', intlLocale: 'pt-BR', rtl: false },
  { code: 'de', nativeName: 'Deutsch', htmlLang: 'de', intlLocale: 'de-DE', rtl: false },
  { code: 'cs', nativeName: 'Čeština', htmlLang: 'cs', intlLocale: 'cs-CZ', rtl: false },
  { code: 'sk', nativeName: 'Slovenčina', htmlLang: 'sk', intlLocale: 'sk-SK', rtl: false },
  { code: 'ru', nativeName: 'Русский', htmlLang: 'ru', intlLocale: 'ru-RU', rtl: false },
  { code: 'tr', nativeName: 'Türkçe', htmlLang: 'tr', intlLocale: 'tr-TR', rtl: false },
  { code: 'ar', nativeName: 'العربية', htmlLang: 'ar', intlLocale: 'ar', rtl: true },
  { code: 'zh', nativeName: '中文', htmlLang: 'zh-CN', intlLocale: 'zh-CN', rtl: false },
  { code: 'ja', nativeName: '日本語', htmlLang: 'ja', intlLocale: 'ja-JP', rtl: false },
  { code: 'ko', nativeName: '한국어', htmlLang: 'ko', intlLocale: 'ko-KR', rtl: false },
];

const BY_CODE: Record<string, SessionLanguage> = Object.fromEntries(
  SESSION_LANGUAGES.map((l) => [l.code, l]),
);

/** The entry of a language code; English for anything unknown. */
export function sessionLanguage(code: string | null | undefined): SessionLanguage {
  return (code && BY_CODE[code]) || SESSION_LANGUAGES[0];
}

/** True for a code in the list (a stored preference is checked with it). */
export function isSessionLanguage(code: string | null | undefined): code is Language {
  return !!code && code in BY_CODE;
}

/** The Intl locale of a language code. */
export function intlLocaleOf(code: string | null | undefined): string {
  return sessionLanguage(code).intlLocale;
}

/** code → Intl locale, for the files that keep a plain map. */
export const INTL_LOCALES: Record<string, string> = Object.fromEntries(
  SESSION_LANGUAGES.map((l) => [l.code, l.intlLocale]),
);

/** The languages added on 19 Dec 2026. They have no hand-written country or preset
 *  tables: country names come from Intl.DisplayNames. */
export const INTL_NAMED_LANGUAGES: ReadonlySet<string> = new Set(['zh', 'ru', 'ko', 'ja', 'de', 'cs', 'sk', 'tr']);
