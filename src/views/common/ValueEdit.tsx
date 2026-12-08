import { useLayoutEffect, useRef, useState } from 'react';
import { fmt, NB, readNumber } from '../../lib/format';
import { t } from '../../i18n';
import { back, cv, digitsOf, quantityOfUnit, unitOf } from '../../lib/units';

/** The decimal mark of the UI locale. */
const decimalMark = () => fmt(1.5, 1).charAt(1);

/**
 * A slider's value that can be typed exactly: the number is a button; it turns into a text box,
 * Enter or leaving it commits (clamped to the range, not snapped to the slider's step), Escape cancels.
 * Values are shown, and typed, in the shown unit system; what it commits is SI.
 */
export function ValueEdit({ v: si, digits: siDigits, unit: siUnit, min, max, label, onCommit }: { v: number; digits: number; unit?: string; min: number; max: number; label: string; onCommit: (v: number) => void }) {
  const q = quantityOfUnit(siUnit);
  const v = q ? cv(q, si) : si, digits = q ? digitsOf(q, siDigits) : siDigits, unit = q ? unitOf(q) : siUnit;
  const [edit, setEdit] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  // Enter and Escape close the box; the blur that follows must not commit again (or commit after Escape)
  const done = useRef(false);
  // layout effect: focus before any key can arrive (a passive effect could run after Escape and re-arm the blur)
  useLayoutEffect(() => { if (edit) { box.current?.focus(); box.current?.select(); } }, [edit]);
  const text = fmt(v, digits) + (unit ? NB + unit : '');
  if (!edit) {
    return (
      <button type="button" className="val num" aria-label={`${label}: ${text}. ${t.typeValue}`} onClick={(e) => { e.preventDefault(); done.current = false; setEdit(true); }}>
        {text}
      </button>
    );
  }
  const commit = (s: string) => {
    if (done.current) return;
    done.current = true;
    const n = readNumber(s, decimalMark());
    // back to SI, kept to 6 significant digits so a typed imperial value gives a short link
    if (n !== null) onCommit(Math.min(max, Math.max(min, q ? +back(q, n).toPrecision(6) : n)));
    setEdit(false);
  };
  return (
    <span className="val-edit">
      <input
        ref={box}
        type="text"
        inputMode="decimal"
        className="num"
        aria-label={label}
        defaultValue={String(+v.toFixed(6)).replace('.', decimalMark())}
        onBlur={(e) => commit(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit(e.currentTarget.value);
          if (e.key === 'Escape') { done.current = true; setEdit(false); }
          e.stopPropagation();
        }}
      />
      {unit && <span>{unit}</span>}
    </span>
  );
}
