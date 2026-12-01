import { setLocale } from '../lib/format';
import { en, type Strings } from './en';
import { pt } from './pt';

export type Lang = 'en' | 'pt';
export const LANGS: { id: Lang; native: string }[] = [
  { id: 'en', native: 'English' },
  { id: 'pt', native: 'Português' },
];
const DICTS: Record<Lang, Strings> = { en, pt };

/**
 * The live UI strings. One object, swapped in place when the language changes, so modules can
 * import `t` once; the Shell re-renders the tree after a change. English is the default (F8.1).
 */
export const t: Strings = { ...en };

export function setStrings(lang: Lang): void {
  Object.assign(t, DICTS[lang]);
  setLocale(t.locale);
}

setLocale(t.locale);
