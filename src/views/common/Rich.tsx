import { Fragment, type ReactNode } from 'react';
import { GLOSSARY } from '../../content';
import { useApp } from '../../navigator';
import { qtext } from '../../lib/units';
import { TeX } from './Math';
import { anchorFor, useTip } from './tip';

/** A glossary term: dotted underline; hover or focus shows its definition and lights its sub-part in 3D. */
export function Term({ k, children }: { k: string; children: ReactNode }) {
  const term = GLOSSARY[k];
  const on = (el: HTMLElement) => {
    if (!term) return;
    useTip.getState().show(term.name, qtext(term.def), anchorFor(el));
    useApp.getState().setHoverTag(term.tag ? k : null);
  };
  const off = () => {
    useTip.getState().hide();
    useApp.getState().setHoverTag(null);
  };
  return (
    <span className="term" tabIndex={0} data-k={k} onPointerEnter={(e) => on(e.currentTarget)} onPointerLeave={off} onFocus={(e) => on(e.currentTarget)} onBlur={off}>
      {children}
    </span>
  );
}

/** Plain text of a rich label, as Rich shows it: [[k:shown]] → shown, [[k]] → k, {{Q:x}} → value and unit. */
export const plain = (rich: string): string => qtext(rich).replace(/\[\[(\w+)(?::([^\]]+))?\]\]/g, (_m, k: string, shownText?: string) => shownText ?? k);

const MARK = /\$\$([\s\S]+?)\$\$|\$([^$]+?)\$|\[\[(\w+)(?::([^\]]+))?\]\]/g;

/** Renders the Content markup: [[term]], [[term:text]], $inline$ and $$display$$ math, {{Q:x}} values. */
export function Rich({ text: raw }: { text: string }) {
  const text = qtext(raw);
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(MARK)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] !== undefined) out.push(<TeX key={m.index} tex={m[1]} display />);
    else if (m[2] !== undefined) out.push(<TeX key={m.index} tex={m[2]} />);
    else out.push(<Term key={m.index} k={m[3]!}>{m[4] ?? m[3]}</Term>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <Fragment>{out}</Fragment>;
}
