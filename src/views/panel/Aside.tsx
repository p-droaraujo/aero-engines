import { useState } from 'react';
import { GLOSSARY, shown, type Control, type InputKey } from '../../content';
import { compute, ctxOf, defaultsOf, engineOf, inputsOf, itemOf, lensOf, useApp } from '../../navigator';
import { t } from '../../i18n';
import { plain, Rich } from '../common/Rich';
import { ValueEdit } from '../common/ValueEdit';
import { qtext } from '../../lib/units';

function LensTabs() {
  const engine = useApp(engineOf);
  const lens = useApp((s) => s.lens);
  const goItem = useApp((s) => s.goItem);
  return (
    <div className="lenses" role="tablist" aria-label={t.lens}>
      {engine.lenses.map((l, i) => (
        <button key={l.id} role="tab" aria-selected={i === lens} onClick={() => goItem(i, 0)}>
          {l.name}
        </button>
      ))}
    </div>
  );
}

/**
 * Item chips in physical order. An optional component sits where it belongs: "+ Name" while it is
 * not on the engine (adding it opens its item), and its first chip carries "×" to remove it.
 */
function Chips() {
  const engine = useApp(engineOf);
  const lens = useApp(lensOf);
  const lensIdx = useApp((s) => s.lens);
  const item = useApp((s) => s.item);
  const picked = useApp((s) => s.picked);
  const goItem = useApp((s) => s.goItem);
  const setInput = useApp((s) => s.setInput);
  const inputs = useApp(inputsOf);
  const seen = new Set<string>();
  const name = (k: InputKey) => plain(engine.controls.find((c) => c.k === k)?.label ?? k);
  // a component brings what it requires, and takes away what requires it
  const add = (k: InputKey) => {
    const req = engine.controls.find((c) => c.k === k)?.requires;
    if (req) setInput(req, 1);
    setInput(k, 1);
  };
  const remove = (k: InputKey) => {
    for (const c of engine.controls) if (c.requires === k) setInput(c.k, 0);
    setInput(k, 0);
  };
  return (
    <nav className="items" aria-label={t.items}>
      {lens.items.map((it, i) => {
        const label = it.chip ?? (it.part ? engine.parts[it.part]!.name : it.title);
        const first = it.adds !== undefined && !seen.has(it.adds);
        if (it.adds) seen.add(it.adds);
        if (it.adds && !shown(it, inputs)) {
          const k = it.adds;
          return first && (
            <button key={it.id} className="add" onClick={() => { add(k); goItem(lensIdx, i); }}>
              <span aria-hidden="true">+</span> {name(k)}
            </button>
          );
        }
        if (!shown(it, inputs)) return null;
        const chip = (
          <button key={it.id} aria-current={i === item && !picked} onClick={() => goItem(lensIdx, i)}>{label}</button>
        );
        if (!it.adds || !first) return chip;
        const k = it.adds;
        return (
          <span key={it.id} className="opt">
            {chip}
            <button className="remove" aria-label={`${t.remove} ${name(k)}`} title={`${t.remove} ${name(k)}`} onClick={() => remove(k)}>×</button>
          </span>
        );
      })}
    </nav>
  );
}

function Card() {
  const engine = useApp(engineOf);
  const it = useApp(itemOf);
  const idx = useApp((s) => s.item);
  // the first and last items the current options show
  const first = useApp((s) => lensOf(s).items.findIndex((x) => shown(x, inputsOf(s))));
  const last = useApp((s) => lensOf(s).items.findLastIndex((x) => shown(x, inputsOf(s))));
  const picked = useApp((s) => s.picked);
  const pickedTag = useApp((s) => s.pickedTag);
  const results = useApp((s) => s.results);
  const inputs = useApp(inputsOf);
  const step = useApp((s) => s.step);
  const part = picked ? engine.parts[picked] : it.part ? engine.parts[it.part] : undefined;
  const title = part?.name ?? it.title ?? '';
  const body = part?.text ?? it.body ?? '';
  const cycle = useApp((s) => s.cycle);
  const rows = picked ? [] : (it.kv?.(results, inputs, ctxOf(engine, inputs, cycle)) ?? []);
  // in the real cycle each value shows what it would be with perfect components
  const ideal = !picked && cycle === 'real' && it.kv ? it.kv(compute(engine, inputs, 'ideal'), inputs, ctxOf(engine, inputs, 'ideal')) : null;
  const tag = pickedTag ? GLOSSARY[pickedTag] : undefined;
  return (
    <div className="card" aria-live="polite">
      <div className="cardnav">
        <button className="ib" aria-label={t.previous} disabled={idx <= first} onClick={() => step(-1)}>←</button>
        <button className="ib" aria-label={t.next} disabled={idx >= last} onClick={() => step(1)}>→</button>
      </div>
      <h3>{title}</h3>
      {body && <p><Rich text={body} /></p>}
      {!picked && cycle === 'real' && it.real && <p className="realnote"><Rich text={it.real} /></p>}
      {rows.length > 0 && (
        <dl className="kv">
          {rows.map(([k, v], n) => {
            const w = ideal?.[n]?.[0] === k ? ideal[n]![1] : null;
            return (
              <div key={k} style={{ display: 'contents' }}>
                <dt><Rich text={k} /></dt>
                <dd>{v}{w !== null && w !== v && <span className="was">{t.cycle.idealValue(w)}</span>}</dd>
              </div>
            );
          })}
        </dl>
      )}
      {tag && <div className="sel"><b>{tag.name}</b> · {qtext(tag.def)}</div>}
    </div>
  );
}

/**
 * A group of sliders that folds: Parameters (the design and the flight) and, in the real cycle, Components
 * (the figures of each part). Its restore button appears once a value leaves its default.
 */
function Group({ id, title, controls, open0, group }: { id: string; title: string; controls: Control[]; open0: boolean; group: 'params' | 'figs' }) {
  const [open, setOpen] = useState(open0);
  const engine = useApp(engineOf);
  const inputs = useApp(inputsOf);
  const cycle = useApp((s) => s.cycle);
  const setInput = useApp((s) => s.setInput);
  const restore = useApp((s) => s.restore);
  const d = defaultsOf(engine, cycle);
  const changed = controls.some((c) => inputs[c.k] !== d[c.k]);
  return (
    <div className="group">
      <div className="ghead">
        <button className="fold" aria-expanded={open} aria-controls={`g-${id}`} onClick={() => setOpen(!open)}>
          <svg viewBox="0 0 10 10" aria-hidden="true"><path d="M3 2l4 3-4 3" /></svg>
          {title}
        </button>
        {changed && <button className="restore" onClick={() => restore(group)}>{t.restore}</button>}
      </div>
      <div id={`g-${id}`} className="gbody" hidden={!open}>
        {controls.map((c) => <Slider key={c.k} c={c} v={inputs[c.k] ?? c.min} note={c.note?.(inputs)} set={setInput} />)}
      </div>
    </div>
  );
}

function Slider({ c, v, note, set }: { c: Control; v: number; note?: string; set: (k: InputKey, v: number) => void }) {
  return (
    <div className="ctl">
      <label htmlFor={`in-${c.k}`}>
        <span><Rich text={c.label} /></span> <ValueEdit v={v} digits={c.digits} unit={c.unit} min={c.min} max={c.max} label={plain(c.label)} onCommit={(x) => set(c.k, x)} />
      </label>
      <input id={`in-${c.k}`} type="range" min={c.min} max={c.max} step={c.step} value={v} onChange={(e) => set(c.k, Number(e.target.value))} />
      {note && <div className="hint2 num">{note}</div>}
    </div>
  );
}

function Controls() {
  const engine = useApp(engineOf);
  const inputs = useApp(inputsOf);
  const real = useApp((s) => s.cycle === 'real');
  // optional components are added and removed from the item chips
  const live = engine.controls.filter((c) => !c.toggle && shown(c, inputs));
  return (
    <>
      <Group key={`p-${engine.id}`} id="params" title={t.parameters} controls={live.filter((c) => !c.fig)} open0 group="params" />
      {real && <Group key={`f-${engine.id}`} id="figs" title={t.components} controls={live.filter((c) => c.fig)} open0={false} group="figs" />}
    </>
  );
}

export function Aside() {
  return (
    <aside>
      <LensTabs />
      <Chips />
      <Card />
      <Controls />
    </aside>
  );
}
