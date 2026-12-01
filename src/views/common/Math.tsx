import { useEffect, useState } from 'react';

/**
 * LaTeX through KaTeX, loaded on first use (ARCHITECTURE §5.4 rule 5): a screen with no formula
 * never downloads it. Rendered strings are cached, so a re-render costs a map lookup.
 */
type Katex = typeof import('katex').default;
let loading: Promise<Katex> | null = null;
let katex: Katex | null = null;
const cache = new Map<string, string>();

function load(): Promise<Katex> {
  loading ??= Promise.all([import('katex'), import('katex/dist/katex.min.css')]).then(([m]) => (katex = m.default));
  return loading;
}

function render(k: Katex, tex: string, display: boolean): string {
  const key = (display ? 'D' : 'I') + tex;
  let html = cache.get(key);
  if (html === undefined) {
    html = k.renderToString(tex, { displayMode: display, throwOnError: false });
    cache.set(key, html);
  }
  return html;
}

export function TeX({ tex, display = false }: { tex: string; display?: boolean }) {
  const [html, setHtml] = useState(() => (katex ? render(katex, tex, display) : null));
  useEffect(() => {
    if (html !== null && katex) return;
    let live = true;
    load().then((k) => live && setHtml(render(k, tex, display)));
    return () => {
      live = false;
    };
  }, [tex, display, html]);
  if (html === null) return <span className="math-src">{tex}</span>;
  return <span dangerouslySetInnerHTML={{ __html: html }} />;
}
