import { useState } from 'react';
import { absolute, change, csvFileName, engineOf, inputsOf, pinnedOf, pinnedResult, toCsv, useApp } from '../../navigator';
import { fmt, NB } from '../../lib/format';
import { t } from '../../i18n';
import { Rich } from '../common/Rich';

/** "+8 %", "−12 %": the change from the pinned design, with a true minus sign. */
function delta(cur: number, ref: number): string | null {
  const p = change(cur, ref);
  if (p === null) return null;
  const a = Math.abs(p), d = a < 10 ? 1 : 0;
  if (+a.toFixed(d) === 0) return `±0${NB}%`;
  return `${p > 0 ? '+' : '\u2212'}${fmt(a, d)}${NB}%`;
}

function Readouts() {
  const r = useApp((s) => s.results);
  const mdot = useApp((s) => inputsOf(s).mdot ?? 0);
  const engine = useApp(engineOf);
  const pin = useApp(pinnedOf);
  const ref = pin ? pinnedResult(engine, pin) : null;
  const both = r.ok && ref?.ok ? ref : null;
  const v = (x: string) => (r.ok ? x : '—');
  const { F, mf } = absolute(r, mdot);
  const abs0 = both ? absolute(both, pin!.mdot ?? 0) : null;
  const rows: [string, string, number, number | undefined][] = [
    [t.readouts.F, v(`${fmt(r.F)}${NB}N·s/kg`), r.F, both?.F],
    [t.readouts.S, v(`${fmt(r.S, 1)}${NB}mg/(N·s)`), r.S, both?.S],
    [t.readouts.etaT, v(`${fmt(r.etaT * 100, 1)}${NB}%`), r.etaT, both?.etaT],
    [t.readouts.etaP, v(`${fmt(r.etaP * 100, 1)}${NB}%`), r.etaP, both?.etaP],
    [t.readouts.V9, v(`${fmt(r.V9)}${NB}m/s`), r.V9, both?.V9],
    [t.readouts.Fabs, v(`${fmt(F / 1000, F < 1e4 ? 2 : 1)}${NB}kN`), F, abs0?.F],
    [t.readouts.mf, v(`${fmt(mf)}${NB}kg/h`), mf, abs0?.mf],
  ];
  return (
    <>
      {rows.map(([l, val, cur, was]) => {
        const d = was === undefined ? null : delta(cur, was);
        return (
          <div key={l}>
            <div className="l"><Rich text={l} /></div>
            <div className="v">{val}{d && <span className="dv">{d}</span>}</div>
          </div>
        );
      })}
    </>
  );
}

const PinIcon = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 1.5h4M7 1.5v5L4.5 9.5h7L9 6.5v-5M8 9.5v5" /></svg>
);

function Actions() {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard?.writeText(location.href).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };
  const csv = () => {
    const s = useApp.getState();
    const e = engineOf(s), i = inputsOf(s);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([toCsv(e, i, s.results)], { type: 'text/csv' }));
    a.download = csvFileName(e, i);
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const pinned = useApp((s) => pinnedOf(s) !== null);
  const setPinned = useApp((s) => s.setPinned);
  return (
    <div className="actions">
      <button className={`btn pin${pinned ? ' on' : ''}`} aria-pressed={pinned} onClick={() => setPinned(!pinned)}>
        <PinIcon />
        {/* both words take the same cell, so the button keeps its width when it flips */}
        <span className="pw"><span aria-hidden={pinned}>{t.pin}</span><span aria-hidden={!pinned}>{t.unpin}</span></span>
      </button>
      <button className="btn" onClick={copy}>{copied ? t.copied : t.copyLink}</button>
      <button className="btn" onClick={csv}>{t.csv}</button>
    </div>
  );
}

export function Footer() {
  return (
    <footer>
      <Readouts />
      <Actions />
    </footer>
  );
}
