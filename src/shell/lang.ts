import { create } from 'zustand';
import { setStrings, stringsOf, type Lang } from '../i18n';
import { setContentLanguage } from '../content/localize';

/**
 * UI language: English by default, Portuguese on request; saved in localStorage.
 * A change swaps the UI strings and the content text in place; App re-renders on `lang`.
 */
const KEY = 'ps.lang';

async function apply(lang: Lang) {
  const [strings] = await Promise.all([stringsOf(lang), setContentLanguage(lang)]);
  setStrings(strings);
  document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'en';
}

const initial = (): Lang => {
  try { return localStorage.getItem(KEY) === 'pt' ? 'pt' : 'en'; } catch { return 'en'; }
};

export const useLang = create<{ lang: Lang; setLang: (l: Lang) => Promise<void> }>()((set) => ({
  lang: 'en',
  setLang: async (l) => {
    await apply(l);
    try { localStorage.setItem(KEY, l); } catch { /* not saved: acceptable */ }
    set({ lang: l });
  },
}));

/** Before the first render: the saved language (English needs nothing loaded). */
export async function startLanguage(): Promise<void> {
  const l = initial();
  if (l !== 'en') await useLang.getState().setLang(l);
}
