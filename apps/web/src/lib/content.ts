import { formatCopy, getDictionary, type SupportedLocale } from '@forge/content';

export function useContent(locale: SupportedLocale = 'en') {
  return getDictionary(locale);
}

export { formatCopy, getDictionary };
