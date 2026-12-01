import { create } from 'zustand';

/** One floating tooltip for the whole app: glossary terms, chart points, T–s stations. */
export interface TipState {
  open: boolean;
  title: string;
  body: string;
  /** where to place it: next to the panel, under an element, or at the pointer */
  anchor: { kind: 'panel'; top: number; left: number } | { kind: 'below'; rect: DOMRect } | { kind: 'point'; x: number; y: number } | null;
  show: (title: string, body: string, anchor: TipState['anchor']) => void;
  hide: () => void;
}

export const useTip = create<TipState>()((set) => ({
  open: false,
  title: '',
  body: '',
  anchor: null,
  show: (title, body, anchor) => set({ open: true, title, body, anchor }),
  hide: () => set({ open: false }),
}));

/** Anchor for an element: terms in the side panel open beside the panel, so the text stays visible. */
export function anchorFor(el: Element): TipState['anchor'] {
  const r = el.getBoundingClientRect();
  const side = el.closest('aside');
  if (side) return { kind: 'panel', top: r.top, left: side.getBoundingClientRect().left };
  return { kind: 'below', rect: r };
}
