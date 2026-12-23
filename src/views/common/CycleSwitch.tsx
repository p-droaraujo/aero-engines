import { useApp } from '../../navigator';
import { t } from '../../i18n';

/**
 * Ideal or real cycle: whether the components are perfect or have losses. It is part of the design, so it sits on
 * the Components group in Design and on the Compare bar, and it holds for every engine.
 */
export function CycleSwitch({ names = t.cycle }: { names?: { ideal: string; real: string } }) {
  const cycle = useApp((s) => s.cycle);
  const setCycle = useApp((s) => s.setCycle);
  return (
    <div className="cycle" role="group" aria-label={t.cycle.title}>
      {(['ideal', 'real'] as const).map((m) => (
        <button key={m} aria-pressed={cycle === m} onClick={() => setCycle(m)}>{names[m]}</button>
      ))}
    </div>
  );
}
