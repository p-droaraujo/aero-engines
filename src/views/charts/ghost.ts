import { create } from 'zustand';

const KEY = 'ps.idealGhost';
const saved = (): boolean => {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
};

/** In the real cycle, whether the T–s shows the ideal cycle behind it. Saved, on by default. */
export const useIdealGhost = create<{ on: boolean; toggle: () => void }>()((set, get) => ({
  on: saved(),
  toggle: () => {
    const on = !get().on;
    try {
      localStorage.setItem(KEY, on ? 'on' : 'off');
    } catch {
      /* not saved: acceptable */
    }
    set({ on });
  },
}));
