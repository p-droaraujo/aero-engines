import { useState } from 'react';
import { absolute, airFlow, change, csvFileName, engineOf, flyOf, inputsOf, pinnedOf, toCsv, useApp, useReference } from '../../navigator';
import { fmt, NB } from '../../lib/format';
import { t } from '../../i18n';
import { Rich } from '../common/Rich';
import { fv, unitOf, type Quantity } from '../../lib/units';

/** "+8 %", "−12 %": the change from the pinned design, with a true minus sign. */
function delta(cur: number, ref: number): string | null {
  const p = change(cur, ref);
  if (p === null) return null;
  const a = Math.abs(p), d = a < 10 ? 1 : 0;
  if (+a.toFixed(d) === 0) return `±0${NB}%`;
  return `${p > 0 ? '+' : '\u2212'}${fmt(a, d)}${NB}%`;
}

/** A readout: its label, unit, how its number is written, and its current and pinned values. */
type Row = { l: string; u: string; show: (x: number) => string; cur: number; was?: number };

function Readouts() {
  const r = useApp((s) => s.results);
  const mdot = useApp((s) => airFlow(inputsOf(s), s.op));
  const ref = useReference();
  const both = r.ok && ref?.results.ok ? ref.results : null;
  const { F, mf } = absolute(r, mdot);
  const abs0 = both ? absolute(both, airFlow(ref!.inputs, ref!.op)) : null;
  const pct = (x: number) => fmt(x * 100, 1);
  // a readout in a quantity with units: shown in the current system
  const q = (k: Quantity, si?: number | ((x: number) => number)) => ({ u: unitOf(k), show: (x: number) => fv(k, x, typeof si === 'function' ? si(x) : si) });
  const rows: Row[] = [
    { l: t.readouts.F, ...q('Fs', 0), cur: r.F, was: both?.F },
    { l: t.readouts.S, ...q('S', 1), cur: r.S, was: both?.S },
    { l: t.readouts.etaT, u: '%', show: pct, cur: r.etaT, was: both?.etaT },
    { l: t.readouts.etaP, u: '%', show: pct, cur: r.etaP, was: both?.etaP },
    { l: t.readouts.V9, ...q('V', 0), cur: r.V9, was: both?.V9 },
    { l: t.readouts.Fabs, ...q('F', (x) => (x < 1e4 ? 2 : 1)), cur: F, was: abs0?.F },
    { l: t.readouts.mf, ...q('mf', 0), cur: mf, was: abs0?.mf },
  ];
  return (
    <>
      {rows.map(({ l, u, show, cur, was }) => {
        const d = was === undefined ? null : delta(cur, was);
        const pinned = was !== undefined && d ? (
          <span className="in">{ref!.kind === 'pin' ? <PinIcon /> : <DesignIcon />}<span className="sr-only">{ref!.kind === 'pin' ? t.pinnedValue : t.fly.ref} </span>{show(was)} · {d}</span>
        ) : null;
        return (
          <div key={l}>
            <div className="l"><Rich text={l} /></div>
            <div className="v">
              {r.ok ? `${show(cur)}${NB}${u}` : '—'}
              {/* the pinned (or, in flight, the design) value, in the unit above, and the change from it.
                  Its line is always there, so nothing else on the page moves when it fills */}
              <span className="dv">{pinned}</span>
            </div>
          </div>
        );
      })}
    </>
  );
}

const PinIcon = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 1.5h4M7 1.5v5L4.5 9.5h7L9 6.5v-5M8 9.5v5" /></svg>
);

/** A set square: the design an engine in flight is compared with. */
const DesignIcon = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 2v11.5H14zM5.5 8.5v2h2z" /></svg>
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
    const e = engineOf(s), i = inputsOf(s), f = flyOf(s), flight = f && s.op ? { f, op: s.op } : null;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([toCsv(e, i, s.results, s.cycle, undefined, flight)], { type: 'text/csv' }));
    a.download = csvFileName(e, i, s.cycle, flight);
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
      <button className="btn" onClick={copy}><span className="pw"><span aria-hidden={copied}>{t.copyLink}</span><span aria-hidden={!copied}>{t.copied}</span></span></button>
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
