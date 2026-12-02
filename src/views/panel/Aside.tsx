import { GLOSSARY, shown, type InputKey } from '../../content';
import { engineOf, inputsOf, itemOf, lensOf, useApp } from '../../navigator';
import { fmt, NB } from '../../lib/format';
import { t } from '../../i18n';
import { Rich } from '../common/Rich';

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

/** Plain text of a rich label: [[k:shown]] → shown, [[k]] → the term's name. */
const plain = (rich: string) => rich.replace(/\[\[(\w+)(?::([^\]]+))?\]\]/g, (_m, k: string, shownText?: string) => shownText ?? GLOSSARY[k]?.name ?? k);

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
  const rows = picked ? [] : (it.kv?.(results, inputs) ?? []);
  const tag = pickedTag ? GLOSSARY[pickedTag] : undefined;
  return (
    <div className="card" aria-live="polite">
      <div className="cardnav">
        <button className="ib" aria-label={t.previous} disabled={idx <= first} onClick={() => step(-1)}>←</button>
        <button className="ib" aria-label={t.next} disabled={idx >= last} onClick={() => step(1)}>→</button>
      </div>
      <h3>{title}</h3>
      {body && <p><Rich text={body} /></p>}
      {rows.length > 0 && (
        <dl className="kv">
          {rows.map(([k, v]) => (
            <div key={k} style={{ display: 'contents' }}>
              <dt><Rich text={k} /></dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {tag && <div className="sel"><b>{tag.name}</b> · {tag.def}</div>}
    </div>
  );
}

function Controls() {
  const engine = useApp(engineOf);
  const inputs = useApp(inputsOf);
  const setInput = useApp((s) => s.setInput);
  return (
    <div className="group">
      <div className="h">{t.parameters}</div>
      {engine.controls.map((c) => {
        // optional components are added and removed from the item chips
        if (c.toggle || !shown(c, inputs)) return null;
        const v = inputs[c.k] ?? c.min;
        return (
          <div className="ctl" key={c.k}>
            <label htmlFor={`in-${c.k}`}>
              <span><Rich text={c.label} /></span> <output>{fmt(v, c.digits) + (c.unit ? NB + c.unit : '')}</output>
            </label>
            <input id={`in-${c.k}`} type="range" min={c.min} max={c.max} step={c.step} value={v} onChange={(e) => setInput(c.k, Number(e.target.value))} />
            {c.note && <div className="hint2 num">{c.note(inputs)}</div>}
          </div>
        );
      })}
    </div>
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
