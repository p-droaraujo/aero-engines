import { useApp } from '../../navigator';
import { t } from '../../i18n';
import { fq } from '../../lib/units';
import { Term } from '../common/Rich';

/** View options on the stage. Labels are CSS-only (data-tip), instant and identical for every control. */
export function Toolbar({ hasCasing }: { hasCasing: boolean }) {
  const view = useApp((s) => s.view);
  const setView = useApp((s) => s.setView);
  const doRecenter = useApp((s) => s.doRecenter);
  const toggle = (k: 'casing' | 'flow' | 'grid' | 'spin' | 'labels') => () => setView({ [k]: !view[k] });
  return (
    <div className="tools" role="toolbar" aria-label={t.view}>
      <div className="legend"><Term k="Tt">Tt</Term><span>{fq('T', 200)}</span><div className="ramp" /><span>{fq('T', 2000)}</span></div>
      <label className="tool slider" data-tip={t.tools.explode}>
        <svg viewBox="0 0 16 16"><path d="M1 8h4M11 8h4M3 6 1 8l2 2M13 6l2 2-2 2" /><rect x="6.5" y="4" width="3" height="8" /></svg>
        <input type="range" min={0} max={1} step={0.01} value={view.explode} aria-label={t.tools.explode} onChange={(e) => setView({ explode: Number(e.target.value) })} />
      </label>
      <button className="tool" aria-pressed={view.casing} disabled={!hasCasing} data-tip={t.tools.casing} aria-label={t.tools.casing} onClick={toggle('casing')}>
        <svg viewBox="0 0 16 16"><rect x="1.5" y="4" width="13" height="8" rx="1" /><path d="M5 4v8M11 4v8" /></svg>
      </button>
      <button className="tool" aria-pressed={view.flow} data-tip={t.tools.flow} aria-label={t.tools.flow} onClick={toggle('flow')}>
        <svg viewBox="0 0 16 16"><path d="M1 5.5c2.3-2 4.7 2 7 0s4.7 2 7 0M1 10.5c2.3-2 4.7 2 7 0s4.7 2 7 0" /></svg>
      </button>
      <button className="tool" aria-pressed={view.labels} data-tip={t.tools.labels} aria-label={t.tools.labels} onClick={toggle('labels')}>
        <svg viewBox="0 0 16 16"><rect x="2" y="1.5" width="12" height="6" rx="1" /><path d="M8 7.5v4" /><circle cx="8" cy="13" r="1.5" /></svg>
      </button>
      <button className="tool" aria-pressed={view.grid} data-tip={t.tools.grid} aria-label={t.tools.grid} onClick={toggle('grid')}>
        <svg viewBox="0 0 16 16"><path d="M1.5 5.5h13M1.5 10.5h13M5.5 1.5v13M10.5 1.5v13" /></svg>
      </button>
      <button className="tool" aria-pressed={view.spin} data-tip={t.tools.rotation} aria-label={t.tools.rotation} onClick={toggle('spin')}>
        <svg viewBox="0 0 16 16"><path d="M13.5 8A5.5 5.5 0 1 1 11.6 3.8" /><path d="M12 1v3h-3" /></svg>
      </button>
      <button className="tool" data-tip={t.tools.recenter} aria-label={t.tools.recenter} onClick={doRecenter}>
        <svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="4" /><path d="M8 1v3M8 12v3M1 8h3M12 8h3" /></svg>
      </button>
    </div>
  );
}
