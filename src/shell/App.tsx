import { Component, lazy, Suspense, useEffect, type ReactNode } from 'react';
import { useApp } from '../navigator';
import { Tip } from '../views/common/Tip';
import { useTip } from '../views/common/tip';
import { Aside } from '../views/panel/Aside';
import { Footer } from '../views/footer/Footer';
import { Stage } from '../views/Stage';
import { Header } from './Header';
import { t } from '../i18n';
import { useLang } from './lang';
import { useUnits } from './unitSystem';

/** Theory is its own chunk; it never pulls Three.js. */
const TheoryPage = lazy(() => import('../views/theory/TheoryPage'));
/** Compare is its own chunk too: SVG only, no Three.js. */
const ComparePage = lazy(() => import('../views/compare/ComparePage'));

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error(error);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="err">
        <h1>{t.error.title}</h1>
        <p><button className="btn" onClick={() => location.reload()}>{t.error.reload}</button></p>
      </div>
    );
  }
}

/** ← → move between items; Escape drops a 3D pick. Ignored while typing or moving a slider. */
function useKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useApp.getState();
      if ((e.target as HTMLElement).tagName === 'INPUT' || s.mode !== 'engine' || e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.key === 'ArrowRight') s.step(1);
      if (e.key === 'ArrowLeft') s.step(-1);
      if (e.key === 'Escape') s.clearPick();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
}

export function App() {
  const mode = useApp((s) => s.mode);
  // a language change swaps the strings in place; subscribing here re-renders the whole tree
  useLang((s) => s.lang);
  // and so does a change of units: every formatter reads the live system
  useUnits((s) => s.sys);
  useKeys();
  useEffect(() => useTip.getState().hide(), [mode]);
  return (
    <ErrorBoundary>
      <div className={`app${mode === 'engine' ? '' : ` mode-${mode}`}`}>
        <Header />
        {/* the engine screen stays mounted in Theory and Compare (hidden by CSS), so returning is instant */}
        <Stage />
        <Aside />
        <Footer />
        {mode === 'theory' && (
          <Suspense fallback={<main className="theory" />}>
            <TheoryPage />
          </Suspense>
        )}
        {mode === 'compare' && (
          <Suspense fallback={<main className="compare" />}>
            <ComparePage />
          </Suspense>
        )}
      </div>
      <Tip />
    </ErrorBoundary>
  );
}
