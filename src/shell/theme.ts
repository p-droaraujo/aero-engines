import { create } from 'zustand';

/** Light/dark: CSS variables + data-theme on <html>, saved, defaulting to the system preference. */
export type Theme = 'light' | 'dark';

const initial = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

export const useThemeStore = create<{ theme: Theme; toggle: () => void }>()((set, get) => ({
  theme: initial(),
  toggle: () => {
    const theme: Theme = get().theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('ps.theme', theme);
    } catch {
      /* not saved: acceptable */
    }
    set({ theme });
  },
}));

export const useTheme = (): [Theme, () => void] => [useThemeStore((s) => s.theme), useThemeStore((s) => s.toggle)];
