import { setLocale } from '../lib/format';
import { en, type Strings } from './en';

export type Lang = 'en' | 'pt';
export const LANGS: { id: Lang; native: string }[] = [
  { id: 'en', native: 'English' },
  { id: 'pt', native: 'Português' },
];

/**
 * The live UI strings. One object, swapped in place when the language changes, so modules can
 * import `t` once; the Shell re-renders the tree after a change. English is the default.
 */
export const t: Strings = { ...en };

/** Portuguese loads on request, like its content. */
export const stringsOf = async (lang: Lang): Promise<Strings> => (lang === 'pt' ? (await import('./pt')).pt : en);

export function setStrings(x: Strings): void {
  Object.assign(t, x);
  setLocale(t.locale);
}

setLocale(t.locale);
