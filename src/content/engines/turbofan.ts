import { compressorStages, drawnStages, turbineStages, turbofan as cycle } from '../../physics';
import { fmt, NB } from '../../lib/format';
import { t } from '../../i18n';
import type { Engine, Inputs } from '../types';
import { M0_LABEL, altitude, core, kEtaP, kEtaT, kF, kOptAlpha, kOptPif, kS, kShare, kT, kV, kV19, kf, sweep } from '../rows';

/** The core compressor does what the fan root has not: πc/πf (the fan's inner part compresses by πf). */
const corePR = (i: Inputs) => Math.max(1, (i.pic ?? 1) / (i.pif ?? 1));
const coreStages = (i: Inputs) => compressorStages(corePR(i));
/** Low-pressure turbine stages that drive the fan, drawn in the model. */
export const LPT_STAGES = 4;

export const turbofan: Engine = {
  id: 'turbofan',
  name: 'Turbofan',
  cycle,
  controls: [
    { k: 'M0', label: M0_LABEL, min: 0, max: 2, step: 0.05, digits: 2 },
    { k: 'pic', label: '[[pic:Overall pressure ratio πc]]', min: 1, max: 40, step: 0.5, digits: 1, note: (i) => t.notes.coreStages(coreStages(i)) },
    { k: 'pif', label: '[[pif:Fan pressure ratio πf]]', min: 1, max: 4, step: 0.05, digits: 2 },
    { k: 'alpha', label: '[[alpha:Bypass ratio α]]', min: 0, max: 12, step: 0.1, digits: 1 },
    { k: 'Tt4', label: '[[Tt4]], turbine entry', min: 1200, max: 2000, step: 10, digits: 0, unit: 'K' },
    altitude,
  ],
  defaults: { M0: 0.8, pic: 24, pif: 1.8, alpha: 5, Tt4: 1670, h: 11 },
  parts: {
    fan: { name: 'Fan', short: 'Fan', stations: [2, 13], text: 'A single row of wide [[fanblade:fan blades]] behind the [[spinner]]. It compresses all the air a little; the [[splitter]] then sends most of it around the core.' },
    comp: { name: 'Compressor', short: 'Compressor', stations: [2, 3], text: 'Only the core air goes through it. Each stage pairs a [[rotor]] and a [[stator]], as in the turbojet, up to the [[pic:overall pressure ratio πc]].' },
    burner: { name: 'Combustor', short: 'Combustor', stations: [3, 4], text: 'Burns fuel in the core air at nearly constant pressure. [[swirler:Swirlers]] hold the flame; [[dilution:dilution holes]] cool the gas before the turbine.' },
    turb: { name: 'Turbine', short: 'Turbine', stations: [4, 5], text: 'The high-pressure stages ([[ngv:guide vanes]] and [[turbrotor:rotor]]) drive the compressor; the [[lpt:low-pressure turbine]] behind them drives the fan.' },
    exhaust: { name: 'Core nozzle', short: 'Core nozzle', stations: [5, 9], text: 'Turns what is left in the hot gas into the core jet, around a [[cone:tail cone]].' },
    casing: { name: 'Fan case, bypass duct and accessories', short: 'Fan case', stations: [13, 19], text: 'The fan case holds the fan and forms the outside of the bypass duct. Behind the fan, [[ogv:outlet guide vanes]] straighten the bypass air, the [[splitter]] wall forms its inside, and the [[fannozzle:fan nozzle]] at its end makes the bypass jet. The core has its own cases. The accessories hang on the outside.' },
    shaft: { name: 'Shafts', short: 'Shafts', text: 'Two shafts, one inside the other: the inner one links the fan to the low-pressure turbine, the outer one links the compressor to the high-pressure turbine. Each turns at its own speed. [[bearing:Bearings]] carry both.' },
  },
  lenses: [
    { id: 'anatomy', name: 'Anatomy', items: [
      { id: 'overview', chip: 'Overview', title: 'Turbofan', body: 'A turbojet core that also drives a large fan. Most of the air goes around the core: a big, slow jet beside a small, fast one. Moving more air more slowly is what makes airliners efficient.', kv: (r) => [kV(r), kV19(r), kShare(r)], scene: {} },
      { id: 'fan', part: 'fan', kv: (r, i) => [kT(r, 2, 13), ['[[pif:πf]]', fmt(i.pif ?? 1, 2)]], scene: core('fan') },
      { id: 'comp', part: 'comp', kv: (r, i) => [kT(r, 2, 3), [t.rows.stages, String(coreStages(i))], ['[[pic:πc]]', fmt(i.pic ?? 1, 1)]], scene: core('comp') },
      { id: 'burner', part: 'burner', kv: (r) => [kT(r, 3, 4), kf(r)], scene: core('burner') },
      { id: 'turb', part: 'turb', kv: (r, i) => [kT(r, 4, 5), [t.rows.stages, `${turbineStages(drawnStages(corePR(i)))} + ${LPT_STAGES}`]], scene: core('turb') },
      { id: 'exhaust', part: 'exhaust', kv: (r) => [kV(r)], scene: core('exhaust') },
      { id: 'casing', part: 'casing', chip: 'Bypass duct', kv: (r, i) => [['[[alpha:α]]', fmt(i.alpha ?? 0, 1)], kV19(r)], scene: { focus: 'casing', explode: 0.6 } },
      { id: 'accessories', chip: 'Accessories', title: 'Accessories', body: 'The engine runs its own systems. A radial shaft takes power from the core to the [[gearbox:accessory gearbox]] on the fan case, which turns the fuel and oil pumps, the [[generator]] and, at start, the [[starter]]. The [[fadec:FADEC]] commands the fuel; the [[oiltank:oil tank]] feeds the bearings; [[bleed:bleed ducts]] take compressed air to the aircraft; [[harness:harnesses]] carry the signals; [[fueltube:fuel lines]] feed the [[manifold:fuel manifold]]; and the [[acc:clearance-control rings]] cool the turbine case so the blade tips run close to it.', scene: { focus: 'casing', explode: 0, view: 'below' } },
      { id: 'shaft', part: 'shaft', chip: 'Shafts', scene: { focus: 'shaft', explode: 0.6, hide: ['casing'] } },
      { id: 'exploded', chip: 'Exploded', title: 'Exploded view', scene: { explode: 1 } },
    ] },
    { id: 'cycle', name: 'Cycle', items: [
      { id: 'compression', title: 'Compression', body: 'The fan compresses all the air by [[pif:πf]]. The core air goes on through the compressor, up to [[pic:πc]] overall: $$\\tau_f = \\pi_f^{(\\gamma-1)/\\gamma} \\qquad \\tau_c = \\pi_c^{(\\gamma-1)/\\gamma}$$', kv: (r) => [kT(r, 2, 3), ['τc', fmt(r.tc, 3)], ['τf', fmt(r.fan?.tf ?? 1, 3)]], scene: { focus: 'comp', inset: 'ts', lit: [2, 3] } },
      { id: 'combustion', title: 'Combustion', body: 'Only the core air burns fuel, so [[f]] counts kilograms of fuel per kilogram of core air: $$f = \\frac{c_p\\,(T_{t4}-T_{t3})}{h_{PR}}$$', kv: (r) => [kT(r, 3, 4), kf(r)], scene: { focus: 'burner', inset: 'ts', lit: [3, 4] } },
      { id: 'turbine', title: 'Turbine', body: 'The turbine pays for the compressor and for the fan, which moves [[alpha:α]] times more air: $$T_{t4}-T_{t5} = (T_{t3}-T_{t2}) + \\alpha\\,(T_{t13}-T_{t2})$$', kv: (r) => [kT(r, 4, 5), ['ΔTt', `${fmt((r.T[4] ?? 0) - (r.T[5] ?? 0))}${NB}K`]], scene: { focus: 'turb', inset: 'ts', lit: [4, 5] } },
      { id: 'jets', title: 'Two jets', body: 'The core gas leaves hot and fast at [[V9]]; the bypass air leaves cool and slower at [[V19]]. Thrust adds both, per kilogram of all the air: $$\\frac{F}{\\dot m_0} = \\frac{a_0}{1+\\alpha}\\left[\\left(\\frac{V_9}{a_0}-M_0\\right) + \\alpha\\left(\\frac{V_{19}}{a_0}-M_0\\right)\\right]$$', kv: (r) => [kV(r), kV19(r), kShare(r)], scene: { focus: 'exhaust', inset: 'ts', lit: [5, 9] } },
      { id: 'bypass', title: 'Bypass stream', body: 'The bypass air is compressed by the fan and expanded back to ambient pressure with no heat added. On the [[ts:T–s diagram]] it climbs to 13 and comes straight back down: it takes work from the turbine and returns it as jet speed.', kv: (r) => [kT(r, 2, 13), kV19(r)], scene: { focus: 'casing', inset: 'ts', lit: [2, 13] } },
      { id: 'efficiency', title: 'Efficiency', body: 'Thermal efficiency belongs to the core, as in the turbojet: $$\\eta_T = 1-\\frac{1}{\\tau_r\\,\\tau_c}$$ The fan raises [[etaP:propulsive efficiency]]: the same energy pushes more air, more slowly, closer to the flight speed.', kv: (r) => [kEtaT(r), kEtaP(r)], scene: { inset: 'ts' } },
    ] },
    { id: 'perf', name: 'Performance', items: [
      { id: 'alpha', title: 'Bypass ratio', body: 'More bypass air spreads the core\'s energy over more mass: specific thrust falls, and so does fuel per newton, down to a minimum where the core jet is the mean of the fan jet and the flight: $$V_9 = \\frac{V_{19}+V_0}{2}$$', kv: (r) => [kOptAlpha(r), kF(r), kS(r)], scene: sweep('alpha') },
      { id: 'pif', title: 'Fan pressure ratio', body: 'For a given bypass ratio, thrust peaks, and fuel per newton bottoms, when both jets leave at the same speed, [[V9]] = [[V19]]. Fuel per kilogram of core air does not depend on the fan.', kv: (r) => [kOptPif(r), kF(r), kS(r)], scene: sweep('pif') },
      { id: 'pic', title: 'Pressure ratio', body: 'As in the turbojet, more compression raises thermal efficiency and lowers fuel per newton, until the air leaves the compressor too hot to add much fuel.', kv: (r) => [kEtaT(r), kF(r), kS(r)], scene: sweep('pic', ['S', 'etaT']) },
      { id: 'mach', title: 'Flight Mach', body: 'A turbofan loses thrust fast as flight speed rises: the slow bypass jet has little margin over [[V0]]. This is why airliners cruise near Mach 0.8, and why fighters use small bypass ratios.', kv: (r) => [kF(r), kS(r), kEtaP(r)], scene: sweep('M0', ['F', 'etaP']) },
    ] },
  ],
};
