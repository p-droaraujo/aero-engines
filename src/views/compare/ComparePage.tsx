import { CycleSwitch } from '../common/CycleSwitch';
import { useEffect, useState } from 'react';
import { ENGINES, ENGINE_ORDER, shown, type Control, type EngineId, type InputKey } from '../../content';
import {
  CMP_LENSES, FLIGHT_RANGE, compareCsv, compareCsvName, designControls, flies, hasF, machRange, merged, run, useApp,
  type FlightKey,
} from '../../navigator';
import { fmt, NB } from '../../lib/format';
import { fv, unitOf } from '../../lib/units';
import { t } from '../../i18n';
import { plain, Rich } from '../common/Rich';
import { useTip } from '../common/tip';
import { CompareChart, optionsOf } from './CompareChart';
import { ValueEdit } from '../common/ValueEdit';

/** A slider in the comparison: the same label and value line as the engine panel, smaller. */
function Mini({ c, v, onChange }: { c: Pick<Control, 'k' | 'label' | 'min' | 'max' | 'step' | 'digits' | 'unit'>; v: number; onChange: (v: number) => void }) {
  const id = `cmp-${c.k}`;
  return (
    <div className="ctl mini">
      <label htmlFor={id}>
        <span><Rich text={c.label} /></span> <ValueEdit v={v} digits={c.digits} unit={c.unit} min={c.min} max={c.max} label={plain(c.label)} onCommit={onChange} />
      </label>
      <input id={id} type="range" min={c.min} max={c.max} step={c.step} value={v} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

function Bar() {
  const lens = useApp((s) => s.compare.lens);
  const flight = useApp((s) => s.compare.flight);
  const setCompare = useApp((s) => s.setCompare);
  // the flight sliders take their labels from the turbojet's controls (same symbols, same glossary terms)
  // the bar is narrow: in Portuguese the Tt4 slider goes by its symbol alone (its tip still says what it is)
  const label = (k: FlightKey) => (k === 'Tt4' && t.compare.tt4) || ENGINES.turbojet.controls.find((c) => c.k === k)!.label;
  return (
    <div className="cbar">
      <div className="lenses" role="tablist" aria-label={t.lens}>
        {CMP_LENSES.map((l) => (
          <button key={l} role="tab" aria-selected={l === lens} onClick={() => setCompare({ lens: l }, true)}>{t.compare.lenses[l].name}</button>
        ))}
      </div>
      <div className="ccycle"><span className="h">{t.cycle.title}</span><CycleSwitch /></div>
      <div className="flight" role="group" aria-label={t.compare.flight}>
        <span className="h">{t.compare.flight}</span>
        {(['M0', 'h', 'Tt4'] as FlightKey[]).map((k) => (
          <Mini key={k} c={{ k, label: label(k), ...FLIGHT_RANGE[k] }} v={flight[k]} onChange={(v) => setCompare({ flight: { ...useApp.getState().compare.flight, [k]: v } })} />
        ))}
      </div>
    </div>
  );
}

function Title() {
  const lens = useApp((s) => s.compare.lens);
  const L = t.compare.lenses[lens];
  const on = (el: HTMLElement) => useTip.getState().show(L.title, L.body, { kind: 'below', rect: el.getBoundingClientRect() });
  const off = () => useTip.getState().hide();
  return (
    <div className="ctitle">
      <h2>{L.title}</h2>
      <span className="q" role="button" tabIndex={0} aria-label={t.compare.about} onPointerEnter={(e) => on(e.currentTarget)} onPointerLeave={off} onFocus={(e) => on(e.currentTarget)} onBlur={off}>?</span>
    </div>
  );
}

const Eye = ({ off }: { off: boolean }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d="M1 8s2.6-5 7-5 7 5 7 5-2.6 5-7 5-7-5-7-5z" />
    {off ? <path d="M2 2l12 12" /> : <circle cx="8" cy="8" r="2.2" />}
  </svg>
);

function Cells({ id }: { id: EngineId }) {
  const i = useApp((s) => s.inputs[id]);
  const flight = useApp((s) => s.compare.flight);
  if (!flies(id, flight.M0)) {
    const [a, b] = machRange(id);
    return <td colSpan={5} className="na">{t.compare.flies(fmt(a, 1), fmt(b, 1))}</td>;
  }
  const cycle = useApp((s) => s.cycle);
  const r = run(id, i, flight, {}, cycle);
  if (!r.ok) return <td colSpan={5} className="na">{t.noCycle}</td>;
  return (
    <>
      <td>{hasF(id) ? fv('Fs', r.F, 0) : <span className="na">—</span>}</td>
      <td>{fv('S', r.S, 1)}</td>
      <td className="wide">{fmt(r.etaT * 100, 1)}{NB}%</td>
      <td className="wide">{fmt(r.etaP * 100, 1)}{NB}%</td>
      <td>{fmt(r.eta0 * 100, 1)}{NB}%</td>
    </>
  );
}

/** An engine's own design: its options as chips (as on its page) and its sliders. */
function Detail({ id }: { id: EngineId }) {
  const i = useApp((s) => s.inputs[id]);
  const flight = useApp((s) => s.compare.flight);
  const setInputOf = useApp((s) => s.setInputOf);
  const e = ENGINES[id], m = merged(i, flight);
  const toggles = e.controls.filter((c) => c.toggle);
  const add = (c: Control) => { if (c.requires) setInputOf(id, c.requires, 1); setInputOf(id, c.k, 1); };
  const remove = (c: Control) => { for (const d of toggles) if (d.requires === c.k) setInputOf(id, d.k, 0); setInputOf(id, c.k, 0); };
  const sliders = designControls(id, m).filter((c) => !c.toggle && shown(c, m));
  return (
    <tr className="detail">
      <td colSpan={7}>
        <div className="in">
          {toggles.length > 0 && (
            <div className="chips">
              {toggles.map((c) => (i[c.k] === 1
                ? <button key={c.k} className="on" aria-label={`${t.remove} ${plain(c.label)}`} onClick={() => remove(c)}>{plain(c.label)} <span aria-hidden="true">×</span></button>
                : <button key={c.k} onClick={() => add(c)}><span aria-hidden="true">+</span> {plain(c.label)}</button>))}
            </div>
          )}
          {sliders.map((c) => <Mini key={c.k} c={c} v={i[c.k] ?? c.min} onChange={(v) => setInputOf(id, c.k as InputKey, v)} />)}
          {!toggles.length && !sliders.length && <div className="none">{t.compare.none}</div>}
        </div>
      </td>
    </tr>
  );
}

/** The table is the legend and the controls: show or hide an engine, open it to change its design. */
function Table() {
  const hidden = useApp((s) => s.compare.hidden);
  const open = useApp((s) => s.compare.open);
  const inputs = useApp((s) => s.inputs);
  const setCompare = useApp((s) => s.setCompare);
  const toggle = (id: EngineId) => setCompare({ hidden: hidden.includes(id) ? hidden.filter((x) => x !== id) : ENGINE_ORDER.filter((x) => x === id || hidden.includes(x)) });
  const pick = (id: EngineId) => setCompare(open === id ? { open: null } : { open: id, hidden: hidden.filter((x) => x !== id) });
  return (
    <table className="cmp">
      <thead>
        <tr><th className="eyec" /><th className="l">{t.compare.engine}</th><th>F/ṁ0 [{unitOf('Fs')}]</th><th>S [{unitOf('S')}]</th><th className="wide">ηT</th><th className="wide">ηP</th><th>η0</th></tr>
      </thead>
      <tbody>
        {ENGINE_ORDER.map((id) => {
          const off = hidden.includes(id), opts = optionsOf(id, inputs[id]), name = ENGINES[id].name;
          return [
            <tr key={id} className={`row${open === id ? ' open' : ''}${off ? ' off' : ''}`} onClick={() => pick(id)}>
              <td className="eyec">
                <button className="eye" aria-pressed={!off} aria-label={`${off ? t.compare.show : t.compare.hide} ${name}`} onClick={(e) => { e.stopPropagation(); toggle(id); }}><Eye off={off} /></button>
              </td>
              <td className="l name">
                <button className="nm" aria-expanded={open === id}>
                  <span className="nm1"><span className="sw" style={{ background: `var(--e-${id})` }} />{name}<span className="caret" aria-hidden="true">›</span></span>
                  {opts && <span className="opts">+ {opts}</span>}
                </button>
              </td>
              <Cells id={id} />
            </tr>,
            open === id && <Detail key={`${id}-d`} id={id} />,
          ];
        })}
      </tbody>
    </table>
  );
}

function Actions() {
  const [copied, setCopied] = useState(false);
  const copy = () => navigator.clipboard?.writeText(location.href).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
  const csv = () => {
    const s = useApp.getState();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([compareCsv(s.inputs, s.compare, s.cycle)], { type: 'text/csv' }));
    a.download = compareCsvName(s.compare.flight, s.cycle);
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

export default function ComparePage() {
  // the "?" tip is placed once; scrolling would leave it behind
  useEffect(() => {
    const hide = () => useTip.getState().hide();
    addEventListener('scroll', hide, { passive: true, capture: true });
    return () => removeEventListener('scroll', hide, { capture: true });
  }, []);
  return (
    <main className="compare">
      <Bar />
      <Title />
      <CompareChart />
      <Table />
      <Actions />
    </main>
  );
}
