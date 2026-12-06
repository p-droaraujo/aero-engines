import { useState } from 'react';
import { absolute, csvFileName, engineOf, inputsOf, toCsv, useApp } from '../../navigator';
import { fmt, NB } from '../../lib/format';
import { t } from '../../i18n';
import { Rich } from '../common/Rich';

function Readouts() {
  const r = useApp((s) => s.results);
  const mdot = useApp((s) => inputsOf(s).mdot ?? 0);
  const v = (x: string) => (r.ok ? x : '—');
  const { F, mf } = absolute(r, mdot);
  const rows: [string, string][] = [
    [t.readouts.F, v(`${fmt(r.F)}${NB}N·s/kg`)],
    [t.readouts.S, v(`${fmt(r.S, 1)}${NB}mg/(N·s)`)],
    [t.readouts.etaT, v(`${fmt(r.etaT * 100, 1)}${NB}%`)],
    [t.readouts.etaP, v(`${fmt(r.etaP * 100, 1)}${NB}%`)],
    [t.readouts.V9, v(`${fmt(r.V9)}${NB}m/s`)],
    [t.readouts.Fabs, v(`${fmt(F / 1000, F < 1e4 ? 2 : 1)}${NB}kN`)],
    [t.readouts.mf, v(`${fmt(mf)}${NB}kg/h`)],
  ];
  return (
    <>
      {rows.map(([l, val]) => (
        <div key={l}>
          <div className="l"><Rich text={l} /></div>
          <div className="v">{val}</div>
        </div>
      ))}
    </>
  );
}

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
  return (
    <div className="actions">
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
