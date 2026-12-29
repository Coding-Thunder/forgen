import * as en from './locales/en';

export const SUPPORTED_LOCALES = ['en'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export const dictionaries = {
  en,
} as const;

export type ContentDictionary = typeof en;
export type ContentNamespace = keyof ContentDictionary;

export function getDictionary(locale: SupportedLocale = 'en'): ContentDictionary {
  return dictionaries[locale] ?? dictionaries.en;
}

export function formatCopy(
  template: string,
  params: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    if (Object.prototype.hasOwnProperty.call(params, key)) {
      return String(params[key]);
    }
    return match;
  });
}

export { en };
