import { Fragment, useRef, useState, type ReactNode } from 'react';
import { GLOSSARY, shown, type Control, type InputKey } from '../../content';
import { airFlow, canFly, compute, ctxOf, defaultsOf, engineOf, flightControls, flightTt7, flyOf, inputsOf, isFlying, itemOf, lensOf, PIC_LIMIT_MAX, picLimit, tabOf, useApp, format, routeOf, type Tab } from '../../navigator';
import { t } from '../../i18n';
import { plain, Rich } from '../common/Rich';
import { ValueEdit } from '../common/ValueEdit';
import { CycleSwitch } from '../common/CycleSwitch';
import { fq, fv, qtext } from '../../lib/units';
import { fmt } from '../../lib/format';
import { useGlide } from '../../lib/motion';

/** Learn, Design, Fly: what the panel is for. Learn splits into the anatomy and the cycle. */
function Tabs() {
  const engine = useApp(engineOf), tab = useApp(tabOf), lens = useApp((s) => s.lens);
  const can = useApp((s) => canFly(engineOf(s), inputsOf(s))), ready = useApp((s) => s.results.ok);
  const goTab = useApp((s) => s.goTab), goItem = useApp((s) => s.goItem);
  const tabs: Tab[] = ['learn', 'design', 'fly'];
  return (
    <>
      <div className="lenses tabs" role="tablist" aria-label={t.lens}>
        {tabs.map((k) => {
          const off = k === 'fly' && (!can || (!ready && tab !== 'fly'));
          return (
            <button key={k} role="tab" aria-selected={k === tab} aria-disabled={off || undefined} title={k === 'fly' && !can ? t.panelTabs.noFly : undefined}
              onClick={() => { if (!off) goTab(k); }}>
              {t.panelTabs[k]}
            </button>
          );
        })}
      </div>
      {tab === 'learn' && (
        <div className="lenses sub" role="tablist" aria-label={t.panelTabs.learn}>
          {engine.lenses.map((l, i) => l.id !== 'perf' && (
            <button key={l.id} role="tab" aria-selected={i === lens} onClick={() => goItem(i, 0)}>{l.name}</button>
          ))}
        </div>
      )}
    </>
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
  const flying = useApp(isFlying);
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
          if (flying) return null; // the engine is built
          const k = it.adds;
          return first && (
            <button key={it.id} className="add" onClick={() => { add(k); goItem(lensIdx, i); }}>
              <span aria-hidden="true">+</span> {name(k)}
            </button>
          );
        }
        if (!shown(it, inputs, flying)) return null;
        const chip = (
          <button key={it.id} aria-current={i === item && !picked} onClick={() => goItem(lensIdx, i)}>{label}</button>
        );
        if (!it.adds || !first || flying) return chip;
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
  const first = useApp((s) => lensOf(s).items.findIndex((x) => shown(x, inputsOf(s), isFlying(s))));
  const last = useApp((s) => lensOf(s).items.findLastIndex((x) => shown(x, inputsOf(s), isFlying(s))));
  const picked = useApp((s) => s.picked);
  const pickedTag = useApp((s) => s.pickedTag);
  const results = useApp((s) => s.results);
  const inputs = useApp(inputsOf);
  const step = useApp((s) => s.step);
  const fly = useApp(flyOf), op = useApp((s) => s.op);
  const part = picked ? engine.parts[picked] : it.part ? engine.parts[it.part] : undefined;
  const title = part?.name ?? it.title ?? '';
  const body = part?.text ?? it.body ?? '';
  const cycle = useApp((s) => s.cycle);
  const rows = picked ? [] : (it.kv?.(results, inputs, ctxOf(engine, inputs, cycle, fly, op)) ?? []);
  // in flight each value shows what it was at the design point; else, in the real cycle, what it would be with perfect components
  const was = picked || !it.kv ? null
    : fly ? it.kv(compute(engine, inputs, cycle), inputs, ctxOf(engine, inputs, cycle))
    : cycle === 'real' ? it.kv(compute(engine, inputs, 'ideal'), inputs, ctxOf(engine, inputs, 'ideal')) : null;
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
            const w = was?.[n]?.[0] === k ? was[n]![1] : null;
            return (
              <div key={k} style={{ display: 'contents' }}>
                <dt><Rich text={k} /></dt>
                <dd>{v}{w !== null && w !== v && <span className="was">{fly ? t.fly.value(w) : t.cycle.idealValue(w)}</span>}</dd>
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
function Group({ id, title, controls, open0, group, head }: { id: string; title: string; controls: Control[]; open0: boolean; group: 'params' | 'figs'; head?: ReactNode }) {
  const [open, setOpen] = useState(open0);
  const engine = useApp(engineOf);
  const inputs = useApp(inputsOf);
  const cycle = useApp((s) => s.cycle);
  const setInput = useApp((s) => s.setInput);
  const restore = useApp((s) => s.restore);
  const d = defaultsOf(engine, cycle);
  const changed = controls.some((c) => inputs[c.k] !== d[c.k]);
  // Components with ideal parts has nothing to set: the group shows only its switch
  const empty = controls.length === 0;
  return (
    <div className="group">
      <div className="ghead">
        {empty ? <span className="h">{title}</span> : (
          <button className="fold" aria-expanded={open} aria-controls={`g-${id}`} onClick={() => setOpen(!open)}>
            <svg viewBox="0 0 10 10" aria-hidden="true"><path d="M3 2l4 3-4 3" /></svg>
            {title}
          </button>
        )}
        {changed && <button className="restore" onClick={() => restore(group)}>{t.restore}</button>}
        {head}
      </div>
      {!empty && <div id={`g-${id}`} className="gbody" hidden={!open}>
        {controls.map((c) => <Slider key={c.k} c={c} v={inputs[c.k] ?? c.min} note={c.note?.(inputs)} set={setInput} />)}
      </div>}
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

/** In flight: the flight and the throttle, then what the fixed engine does with them. */
function FlightControls() {
  const engine = useApp(engineOf), i = useApp(inputsOf), f = useApp(flyOf)!, op = useApp((s) => s.op)!;
  const setFlight = useApp((s) => s.setFlight), setFlying = useApp((s) => s.setFlying);
  const lit = flightTt7(i, f) > 0;
  const moved = f.M0 !== i.M0 || f.h !== i.h || f.Tt4 !== i.Tt4 || (i.ab === 1 && flightTt7(i, f) !== i.Tt7) || f.picMax !== undefined;
  const limit = picLimit(i, f), set = (k: InputKey, v: number) => setFlight({ [k]: v });
  const throttle = !op.cycle.ok ? undefined : op.limit === 'pic' ? t.fly.held(fq('T', op.Tt4), fmt(limit, 1)) : op.choked || lit || op.prop ? undefined : t.fly.unchoked;
  const now = (a: string, b: string) => (op.cycle.ok ? `${a} → ${b}` : `${a} → —`);
  return (
    <>
      <div className="group">
        <div className="ghead">
          <span className="h">{t.fly.flight}</span>
          {moved && <button className="restore" onClick={() => setFlying(true)}>{t.fly.back}</button>}
        </div>
        <div className="gbody">
          {flightControls(engine, i).map((c) => (
            <Fragment key={c.k}>
              {c.k === 'Tt7' && (
                <div className="lever">
                  <Rich text={engine.controls.find((x) => x.k === 'ab')!.label} />
                  <div className="cycle" role="group" aria-label={plain(engine.controls.find((x) => x.k === 'ab')!.label)}>
                    <button aria-pressed={!lit} onClick={() => setFlight({ Tt7: 0 })}>{t.fly.off}</button>
                    <button aria-pressed={lit} onClick={() => { if (!lit) setFlight({ Tt7: i.Tt7 }); }}>{t.fly.lit}</button>
                  </div>
                </div>
              )}
              {(c.k !== 'Tt7' || lit) && <Slider c={c} v={f[c.k as 'M0' | 'h' | 'Tt4' | 'Tt7'] ?? c.max} note={c.k === 'Tt4' ? throttle : undefined} set={set} />}
            </Fragment>
          ))}
        </div>
      </div>
      <div className="group built">
        <span className="h">{t.fly.engine}</span>
        <dl className="kv">
          <dt><Rich text="[[pic:πc]]" /></dt><dd>{now(fmt(i.pic ?? 1, 1), fmt(op.pic, 1))}</dd>
          {op.fan && <><dt><Rich text="[[pif:πf]]" /></dt><dd>{now(fmt(i.pif ?? 1, 2), fmt(op.fan.pif, 2))}</dd>
            <dt><Rich text="[[alpha:α]]" /></dt><dd>{now(fmt(op.alphaR ?? 0, 1), fmt(op.fan.alpha, 1))}</dd></>}
          {op.prop && <><dt><Rich text="[[tt:τt]]" /></dt><dd>{now(fmt(i.tt ?? 0, 2), fmt(op.prop.tt, 2))}</dd>
            <dt><Rich text="[[etaProp:ηprop]]" /></dt><dd>{now(fmt(i.etaProp ?? 0, 2), fmt(op.prop.etaProp, 2))}</dd></>}
          <dt><Rich text="[[mdot:ṁ0]]" /></dt><dd>{now(fv('mdot', i.mdot ?? 0, 1), fq('mdot', airFlow(i, op), 1))}</dd>
          <dt><Rich text={t.fly.limit} /></dt><dd><ValueEdit v={limit} digits={1} min={i.pic ?? 1} max={PIC_LIMIT_MAX} label={plain(t.fly.limit)} onCommit={(v) => setFlight({ picMax: v })} /></dd>
        </dl>
      </div>
    </>
  );
}

/** In Design: the same flight and the engine's design, next to the other engines. */
function CompareLink() {
  const design = useApp((s) => tabOf(s) === 'design');
  if (!design) return null;
  return <a className="tocompare" href={format(routeOf({ ...useApp.getState(), mode: 'compare' }))}>{t.compareWith}</a>;
}

function Controls() {
  return useApp(isFlying) ? <FlightControls /> : <DesignControls />;
}

function DesignControls() {
  const engine = useApp(engineOf);
  const inputs = useApp(inputsOf);
  const real = useApp((s) => s.cycle === 'real'), learn = useApp((s) => tabOf(s) === 'learn');
  // optional components are added and removed from the item chips
  const live = engine.controls.filter((c) => !c.toggle && shown(c, inputs));
  return (
    <>
      <Group key={`p-${engine.id}`} id="params" title={learn ? t.tryIt : t.parameters} controls={live.filter((c) => !c.fig)} open0 group="params" />
      {/* ideal or real parts is part of the design: the switch heads the Components group, in Design only */}
      {!learn && <Group key={`f-${engine.id}`} id="figs" title={t.components} controls={real ? live.filter((c) => c.fig) : []} open0 group="figs" head={<CycleSwitch names={t.cycle.parts} />} />}
    </>
  );
}

export function Aside() {
  const box = useRef<HTMLElement>(null);
  useGlide(box);
  return (
    <aside ref={box}>
      <Tabs />
      <Chips />
      <Card />
      <CompareLink />
      <Controls />
    </aside>
  );
}
