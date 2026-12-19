import { useEffect, useRef } from 'react';
import { GLOSSARY, type Block, type TheorySection } from '../../content';
import { SOURCES, THEORY } from '../../content/reference';
import { useApp } from '../../navigator';
import { t } from '../../i18n';
import { Rich } from '../common/Rich';

function BlockView({ b }: { b: Block }) {
  if (typeof b === 'string') return <p><Rich text={b} /></p>;
  if ('table' in b) {
    return (
      <table>
        {b.head && <thead><tr>{b.head.map((h) => <th key={h}>{h}</th>)}</tr></thead>}
        <tbody>{b.table.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}><Rich text={c} /></td>)}</tr>)}</tbody>
      </table>
    );
  }
  return <ul>{b.list.map((li, i) => <li key={i}><Rich text={li} /></li>)}</ul>;
}

/** _text_ → italics, the only mark in a citation */
const cite = (s: string) => s.split(/_([^_]+)_/).map((p, i) => (i % 2 ? <i key={i}>{p}</i> : p));

function Sources() {
  return (
    <ol className="refs">
      {SOURCES.map((s) => (
        <li key={s.ref}>
          {cite(s.ref)} {s.url && <a href={s.url} target="_blank" rel="noopener">{new URL(s.url).hostname.replace(/^www\./, '')}</a>}
          <table><tbody>{s.what.map(([w, sec]) => <tr key={w}><td>{w}</td><td>{sec}</td></tr>)}</tbody></table>
        </li>
      ))}
    </ol>
  );
}

/** Symbols (glossary terms that are not 3D sub-parts) and Sources close the page; built per render so the language applies. */
function sections(): TheorySection[] {
  const symbols: TheorySection = {
    id: 'symbols',
    title: t.theory.symbols,
    body: [{ table: Object.values(GLOSSARY).filter((g) => !g.tag).map((g) => [g.name, g.def]) }],
  };
  return [...THEORY, symbols, { id: 'sources', title: t.theory.sources, body: [] }];
}

/** One plain page: table of contents, numbered sections, equations, symbols, sources. */
export default function TheoryPage() {
  const section = useApp((s) => s.section);
  const cycle = useApp((s) => s.cycle);
  const box = useRef<HTMLElement>(null);
  const SECTIONS = sections();
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const target = section ? el.querySelector<HTMLElement>(`#th-${CSS.escape(section)}`) : null;
    // scroll the page's own box, never the document, so the header stays put
    el.scrollTop = target ? el.scrollTop + target.getBoundingClientRect().top - el.getBoundingClientRect().top - 8 : 0;
  }, [section]);
  return (
    <main className="theory" ref={box}>
      <nav className="toc" aria-label={t.theory.sections}>
        {SECTIONS.map((s) => <a key={s.id} href={`#/theory/${s.id}`} aria-current={s.id === section}>{s.title}</a>)}
      </nav>
      <article>
        <h1>{t.theory.title}</h1>
        <p className="lede">{t.theory.lede}</p>
        {SECTIONS.map((s, i) => (
          <section key={s.id} id={`th-${s.id}`}>
            <h2><span className="n">{String(i + 1).padStart(2, '0')}</span>{s.title}</h2>
            {s.body.map((b, j) => <BlockView key={j} b={b} />)}
            {s.id === 'sources' && <Sources />}
            {s.see && <div className="see">{s.see.map(([h, l]) => <a key={h} href={`#/${h}${cycle === 'real' && !h.includes('cycle=') ? `${h.includes('?') ? '&' : '?'}cycle=real` : ''}`}>{l} →</a>)}</div>}
          </section>
        ))}
      </article>
    </main>
  );
}
