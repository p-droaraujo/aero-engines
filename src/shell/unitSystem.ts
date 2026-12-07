import { create } from 'zustand';
import { units, type UnitSystem } from '../lib/units';

/**
 * SI or imperial for what is shown: SI by default, saved in localStorage like the language.
 * Not in the URL: a link means the same design in either system. App re-renders on `sys`.
 */
const KEY = 'ps.units';

const initial = (): UnitSystem => {
  try { return localStorage.getItem(KEY) === 'imp' ? 'imp' : 'si'; } catch { return 'si'; }
};

export const useUnits = create<{ sys: UnitSystem; setSys: (s: UnitSystem) => void }>()((set) => ({
  sys: 'si',
  setSys: (sys) => {
    units.sys = sys;
    try { localStorage.setItem(KEY, sys); } catch { /* not saved: acceptable */ }
    set({ sys });
  },
}));

/** Before the first render: the saved system. */
export function startUnits(): void {
  const s = initial();
  if (s !== 'si') useUnits.getState().setSys(s);
}
