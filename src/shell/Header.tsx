import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ENGINES, ENGINE_ORDER } from '../content';
import { format, routeOf, useApp } from '../navigator';
import { LANGS, t } from '../i18n';
import { useLang } from './lang';
import { useUnits } from './unitSystem';
import type { UnitSystem } from '../lib/units';
import { useTheme } from './theme';

function Tabs() {
  const mode = useApp((s) => s.mode);
  const engine = useApp((s) => s.engine);
  const lens = useApp((s) => s.lens);
  const inputs = useApp((s) => s.inputs);
  const compare = useApp((s) => s.compare);
  const pinned = useApp((s) => s.pinned);
  const pinnedCycle = useApp((s) => s.pinnedCycle);
  const fly = useApp((s) => s.fly);
  const pinnedFly = useApp((s) => s.pinnedFly);
  const cycle = useApp((s) => s.cycle);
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
          <a key={id} href={format(routeOf({ mode: 'engine', cycle, engine: id, lens: l, item: 0, section: null, inputs, compare, pinned, pinnedCycle, fly, pinnedFly }))} aria-current={mode === 'engine' && engine === id ? 'page' : 'false'}>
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

/** Ideal or real cycle, for every engine and for Compare: the first choice, so it leads the header. */
function CycleSwitch() {
  const cycle = useApp((s) => s.cycle);
  const setCycle = useApp((s) => s.setCycle);
  return (
    <div className="cycle" role="group" aria-label={t.cycle.title}>
      {(['ideal', 'real'] as const).map((m) => (
        <button key={m} aria-pressed={cycle === m} onClick={() => setCycle(m)}>{t.cycle[m]}</button>
      ))}
    </div>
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

/** Propulsion Lab wide mark: a de Laval lip and a three-diamond plume
 *  (cold / mid / hot). Mid uses --mid with a currentColor hairline so it
 *  stays visible on paper. Sized by `.brand .plume-wide` (~56x34). */
export function PlumeMarkWide() {
  return (
    <svg className="plume-wide" viewBox="0 0 52 32" aria-hidden="true">
      <path fill="currentColor" d="M2.2,8.2 L12.0,8.2 L15.0,10.7 L21.2,7.6 L21.2,10.4 L15.0,13.4 L12.0,11.0 L5.0,11.0 L5.0,21.0 L12.0,21.0 L15.0,18.6 L21.2,21.6 L21.2,24.4 L15.0,21.3 L12.0,23.8 L2.2,23.8 Z" />
      <polygon fill="var(--cold, #3a63d8)" points="26.4,11.8 32.4,16 26.4,20.2 20.4,16" />
      <polygon fill="var(--mid, #efe6d4)" stroke="currentColor" strokeWidth={0.8} strokeLinejoin="bevel" points="37.2,13.5 40.95,16 37.2,18.5 33.45,16" />
      <polygon fill="var(--hot, #d9481c)" points="44.75,14.0 47.55,16 44.75,18.0 41.95,16" />
    </svg>
  );
}

/** A short menu of two choices, with the current one's code on its button (the language and the units). */
function Picker<T extends string>({ title, icon, value, code, options, onPick }: { title: string; icon: ReactNode; value: T; code: string; options: { id: T; code: string; name: string; hint: string }[]; onPick: (v: T) => void }) {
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
      <button className="lang-btn" aria-haspopup="menu" aria-expanded={open} aria-label={`${title}: ${code}`} onClick={() => setOpen(!open)}>
        {icon}
        <span className="code">{code}</span>
      </button>
      {open && (
        <div className="lang-menu" role="menu" aria-label={title}>
          <div className="h">{title}</div>
          {options.map((o) => (
            <button key={o.id} role="menuitemradio" aria-checked={o.id === value} onClick={() => { onPick(o.id); setOpen(false); }}>
              <span className="chip">{o.id === value ? '✓' : o.code}</span>
              <span className="names"><b>{o.name}</b><span>{o.hint}</span></span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** SI or imperial for everything shown (the link and the CSV stay SI). */
function UnitPicker() {
  const { sys, setSys } = useUnits();
  const code = (s: UnitSystem) => (s === 'si' ? 'SI' : 'IMP');
  return (
    <Picker title={t.units.title} value={sys} code={code(sys)} onPick={setSys}
      icon={<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 5.5h13v5h-13zM4 5.5v2.2M6.5 5.5v1.4M9 5.5v2.2M11.5 5.5v1.4" /></svg>}
      options={(['si', 'imp'] as UnitSystem[]).map((s) => ({ id: s, code: code(s), name: t.units.names[s]!, hint: t.units.eg[s]! }))} />
  );
}

/** Globe with the current language's code; opens a short list (English is the default). */
function LanguagePicker() {
  const { lang, setLang } = useLang();
  return (
    <Picker title={t.language.title} value={lang} code={lang.toUpperCase()} onPick={setLang}
      icon={<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" /><path d="M1.5 8h13M8 1.5c-2 2-2.8 4.2-2.8 6.5S6 12.5 8 14.5M8 1.5c2 2 2.8 4.2 2.8 6.5S10 12.5 8 14.5" /></svg>}
      options={LANGS.map((l) => ({ id: l.id, code: l.id.toUpperCase(), name: l.native, hint: t.language.names[l.id]! }))} />
  );
}

export function Header() {
  return (
    <header>
      <a className="brand" href="#/" aria-label={t.brandHome}>
        <PlumeMarkWide />
        <span className="name">{t.brand}</span>
      </a>
      <CycleSwitch />
      <span className="hsep" aria-hidden="true" />
      <Tabs />
      <UnitPicker />
      <LanguagePicker />
      <ThemeSwitch />
      <span className="hsep" aria-hidden="true" />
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
