import { useEffect, useRef, useState } from 'react';
import { ENGINES, ENGINE_ORDER } from '../content';
import { format, routeOf, useApp } from '../navigator';
import { LANGS, t } from '../i18n';
import { useLang } from './lang';
import { useTheme } from './theme';

function Tabs() {
  const mode = useApp((s) => s.mode);
  const engine = useApp((s) => s.engine);
  const lens = useApp((s) => s.lens);
  const inputs = useApp((s) => s.inputs);
  const compare = useApp((s) => s.compare);
  const nav = useRef<HTMLElement>(null);
  // on a narrow screen the tabs scroll sideways: keep the current one in view
  useEffect(() => {
    const el = nav.current, a = el?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!el || !a) return;
    const n = el.getBoundingClientRect(), r = a.getBoundingClientRect();
    if (r.left < n.left || r.right > n.right) el.scrollLeft += r.left - n.left - (n.width - r.width) / 2;
  }, [mode, engine]);
  return (
    <nav className="engines" ref={nav} aria-label={t.tabs.engines}>
      {ENGINE_ORDER.map((id) => {
        // engine tabs keep the current lens; the engine's own inputs come along
        const l = Math.min(lens, ENGINES[id].lenses.length - 1);
        return (
          <a key={id} href={format({ mode: 'engine', engine: id, lens: l, item: 0, inputs: inputs[id] })} aria-current={mode === 'engine' && engine === id ? 'page' : 'false'}>
            {ENGINES[id].name}
          </a>
        );
      })}
      {/* three kinds of page: the engines (the lab), Compare (all of them together), Theory (reference) */}
      <span className="sep" aria-hidden="true" />
      <a href={format(routeOf({ ...useApp.getState(), mode: 'compare', inputs, compare }))} aria-current={mode === 'compare' ? 'page' : 'false'}>{t.tabs.compare}</a>
      <span className="sep" aria-hidden="true" />
      <a href="#/theory" aria-current={mode === 'theory' ? 'page' : 'false'}>{t.tabs.theory}</a>
    </nav>
  );
}

function ThemeSwitch() {
  const [theme, toggle] = useTheme();
  return (
    <button className="switch" role="switch" aria-checked={theme === 'dark'} aria-label={t.darkTheme} onClick={toggle}>
      <span className="knob" />
      <svg className="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
      <svg className="moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></svg>
    </button>
  );
}

/** Propulsion Lab mark: a de Laval lip and a shock-diamond plume (also the favicon).
 *  Thermal palette from the design system's temp ramp: --cold, --mid, --hot.
 *  Nozzle uses currentColor (ink); sized by `.brand .plume-mark` (30x30). */
export function PlumeMark() {
  return (
    <svg className="plume-mark" viewBox="0 0 32 32" aria-hidden="true">
      <path fill="currentColor" d="M1.6,6.8 L7.4,6.8 L9.4,9.6 L13.6,6.2 L13.6,9.4 L9.4,12.6 L7.4,9.9 L4.6,9.9 L4.6,22.1 L7.4,22.1 L9.4,19.4 L13.6,22.6 L13.6,25.8 L9.4,22.4 L7.4,25.2 L1.6,25.2 Z" />
      <polygon fill="var(--cold, #3a63d8)" points="18.0,12.3 23.0,16 18.0,19.7 13.0,16" />
      <polygon fill="var(--hot, #d9481c)" points="26.9,13.5 30.3,16 26.9,18.5 23.5,16" />
    </svg>
  );
}

/** Globe with the current language's code; opens a short list (English is the default). */
function LanguagePicker() {
  const { lang, setLang } = useLang();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    addEventListener('pointerdown', away);
    addEventListener('keydown', esc);
    return () => { removeEventListener('pointerdown', away); removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div className="langs" ref={root}>
      <button className="lang-btn" aria-haspopup="menu" aria-expanded={open} aria-label={t.language.title} onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" /><path d="M1.5 8h13M8 1.5c-2 2-2.8 4.2-2.8 6.5S6 12.5 8 14.5M8 1.5c2 2 2.8 4.2 2.8 6.5S10 12.5 8 14.5" /></svg>
        <span className="code">{lang.toUpperCase()}</span>
      </button>
      {open && (
        <div className="lang-menu" role="menu" aria-label={t.language.title}>
          <div className="h">{t.language.title}</div>
          {LANGS.map((l) => (
            <button key={l.id} role="menuitemradio" aria-checked={l.id === lang} onClick={() => { setLang(l.id); setOpen(false); }}>
              <span className="chip">{l.id === lang ? '✓' : l.id.toUpperCase()}</span>
              <span className="names"><b>{l.native}</b><span>{t.language.names[l.id]}</span></span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Header() {
  return (
    <header>
      <a className="brand" href="#/" aria-label={t.brandHome}>
        <PlumeMark />
        {t.brand}
      </a>
      <Tabs />
      <LanguagePicker />
      <ThemeSwitch />
      <a className="gh" href="https://github.com/p-droaraujo/aero-engines" target="_blank" rel="noopener" aria-label={t.source}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" /></svg>
      </a>
      <a className="madeby" href="https://x.com/p_droaraujo" target="_blank" rel="noopener" aria-label={t.xProfile}>
        <svg className="x" viewBox="0 0 24 24" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg>
        <span className="sep" aria-hidden="true">|</span>
        <span className="by">{t.madeBy}</span> <span className="wordmark">P<i />dro</span>
      </a>
    </header>
  );
}
