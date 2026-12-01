import { ENGINES, ENGINE_ORDER } from '../content';
import { format, useApp } from '../navigator';
import { t } from './i18n';
import { useTheme } from './theme';

function Tabs() {
  const mode = useApp((s) => s.mode);
  const engine = useApp((s) => s.engine);
  const lens = useApp((s) => s.lens);
  const inputs = useApp((s) => s.inputs);
  return (
    <nav className="engines" aria-label={t.tabs.engines}>
      <a href="#/theory" aria-current={mode === 'theory' ? 'page' : 'false'}>{t.tabs.theory}</a>
      {ENGINE_ORDER.map((id) => {
        // engine tabs keep the current lens; the engine's own inputs come along
        const l = Math.min(lens, ENGINES[id].lenses.length - 1);
        return (
          <a key={id} href={format({ mode: 'engine', engine: id, lens: l, item: 0, inputs: inputs[id] })} aria-current={mode === 'engine' && engine === id ? 'page' : 'false'}>
            {ENGINES[id].name}
          </a>
        );
      })}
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

export function Header() {
  return (
    <header>
      <a className="brand" href="#/" aria-label={t.brandHome}>
        <svg viewBox="0 0 28 14" aria-hidden="true"><path d="M1 4h9l8-3h4l5 6-5 6h-4l-8-3H1z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /><path d="M22 7h5" stroke="var(--signal)" strokeWidth="2.4" /></svg>
        {t.brand}
      </a>
      <Tabs />
      <ThemeSwitch />
      <a className="madeby" href="https://x.com/p_droaraujo" target="_blank" rel="noopener" aria-label={t.xProfile}>
        <svg className="x" viewBox="0 0 24 24" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg>
        {t.madeBy} <span className="wordmark">P<i />dro</span>
      </a>
    </header>
  );
}
