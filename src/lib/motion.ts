import { useLayoutEffect, type RefObject } from 'react';

/**
 * Layout changes that read as movement, not as a jump. Values and controls update at once; only their
 * place is animated, with transforms, so nothing outside the panel or the chart box is laid out again.
 * Both hooks watch the DOM: the callback runs after a change is in the page and before it is painted.
 */
const MS = 180, EASE = 'cubic-bezier(0.23, 1, 0.32, 1)';
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const fadeIn = (el: Element) => el.animate({ opacity: [0, 1] }, { duration: MS, easing: EASE });
/** what is left of a running move, so a change in the middle of it does not start the clock again */
const left = (a: Animation) => Math.max(1, MS - Number(a.currentTime ?? 0));

/** The side panel: its blocks slide to their new place, new blocks fade in, and so does the text of a new item. */
export function useGlide(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    let at = new Map<Element, number>(); // where each block was, from the top of the content
    const card = () => box.querySelector<HTMLElement>('.card');
    let scroll = box.scrollTop, width = box.clientWidth, title = box.querySelector('h3')?.textContent, tall = card()?.offsetHeight ?? 0;
    const moves = new Map<Element, Animation>();
    const measure = () => {
      const top = box.getBoundingClientRect().top - box.scrollTop;
      const m = new Map<Element, number>();
      for (const el of box.querySelectorAll(':scope > *, .gbody > *')) {
        const r = el.getBoundingClientRect();
        if (r.height) m.set(el, r.top - top);
      }
      return m;
    };
    const settle = () => {
      for (const a of moves.values()) a.cancel();
      moves.clear();
      at = measure();
      scroll = box.scrollTop;
      width = box.clientWidth;
      tall = card()?.offsetHeight ?? 0;
    };
    const change = () => {
      const shown = new Map<Element, { y: number; ms: number }>(); // how far from its place each block is drawn now
      for (const [el, a] of moves) if (a.playState === 'running') shown.set(el, { y: new DOMMatrix(getComputedStyle(el).transform).m42, ms: left(a) });
      const was = at, before = scroll, name = title, short = tall;
      settle();
      title = box.querySelector('h3')?.textContent;
      if (!width || !was.size || reduced()) return;
      const shift = new Map<Element, number>();
      for (const [el, y] of at) {
        const parent = el.parentElement!.closest('.group'), old = was.get(el);
        if (old === undefined) {
          if (!parent || parent === el || was.has(parent)) fadeIn(el);
          continue;
        }
        const jump = old - before - (y - scroll);
        shift.set(el, jump);
        // a block inside another already moves with it
        const own = jump - (parent ? (shift.get(parent) ?? 0) : 0), now = shown.get(el);
        const from = own + (now?.y ?? 0);
        if (Math.abs(from) < 0.5) continue;
        moves.set(el, el.animate({ transform: [`translateY(${from}px)`, 'none'] }, { duration: Math.abs(own) < 0.5 && now ? now.ms : MS, easing: EASE }));
      }
      // a taller card opens as what is below it moves away, so the two never overlap
      if (tall - short > 0.5) card()!.animate({ clipPath: [`inset(0 0 ${tall - short}px 0)`, 'inset(0)'] }, { duration: MS, easing: EASE });
      if (title !== name) for (const el of box.querySelectorAll('.card > :not(.cardnav)')) fadeIn(el);
    };
    const onScroll = () => { scroll = box.scrollTop; };
    const dom = new MutationObserver(change);
    const size = new ResizeObserver(() => { if (box.clientWidth !== width) settle(); });
    settle();
    document.fonts?.ready.then(settle);
    dom.observe(box, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden'] });
    size.observe(box);
    box.addEventListener('scroll', onScroll, { passive: true });
    return () => { dom.disconnect(); size.disconnect(); box.removeEventListener('scroll', onScroll); };
  }, []);
}

/** The chart box: it fades in, and when another chart needs another height it grows or shrinks to it. Resizing by hand stays direct. */
export function useGrow(ref: RefObject<HTMLElement | null>, open: boolean) {
  useLayoutEffect(() => {
    const box = ref.current;
    if (!open || !box) return;
    let move: Animation | undefined, height = box.offsetHeight, style = box.getAttribute('style');
    if (!reduced()) fadeIn(box);
    const dom = new MutationObserver(() => {
      const running = move?.playState === 'running', now = running ? box.offsetHeight : height, ms = running ? left(move!) : MS;
      move?.cancel();
      const was = height, last = style;
      height = box.offsetHeight;
      style = box.getAttribute('style');
      if (style !== last || Math.abs(now - height) < 1 || reduced()) return;
      move = box.animate({ height: [`${now}px`, `${height}px`], overflow: ['clip', 'clip'] }, { duration: height === was ? ms : MS, easing: EASE });
    });
    dom.observe(box, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['style'] });
    return () => { dom.disconnect(); move?.cancel(); };
  }, [open]);
}
