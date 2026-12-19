// A dictionary lookup for code that has the active language but no `t` (module-level
// helpers, placeholders built outside a component). The active language is only ever
// one whose chunk has loaded (LanguageContext switches after loadLocale resolves), so
// its strings are in loadLocale's cache; a missing key or a language not loaded yet
// reads English, exactly like t().
import { enTranslations, type TranslationKey } from './translations';
import { loadedLocale, type LazyLanguage } from './loadLocale';

export function tl(language: string, key: TranslationKey): string {
  const strings = language === 'en' ? null : loadedLocale(language as LazyLanguage);
  return strings?.[key] ?? enTranslations[key];
}
