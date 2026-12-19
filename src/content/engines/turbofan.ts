import { SUBSONIC_FIGURES, compressorStages, drawnStages, flyTurbofan, realTurbofan, turbineStages, turbofan as cycle, type CycleInputs, type Figures } from '../../physics';
import { fq } from '../../lib/units';
import { fmt, NB } from '../../lib/format';
import { t } from '../../i18n';
import type { Ctx, Engine, Inputs } from '../types';
import { figControls, figDefaults } from '../figures';
import { M0_LABEL, MDOT_DEFAULT, altitude, massFlow, core, kEtaP, kEtaT, kF, kOffOn, kOptAlpha, kOptPif, kS, kShare, kT, kV, kV19, kf, stagesRow, sweep } from '../rows';

const sep = (i: Inputs) => i.mix !== 1;
/** The mixer and the afterburner reach the cycle only together: the afterburner burns the mixed stream. */
const shape = (x: CycleInputs & { mix?: number; ab?: number }): CycleInputs => ({ ...x, mixed: x.mix === 1, Tt7: x.mix === 1 && x.ab === 1 ? x.Tt7 : undefined });
const run = (x: CycleInputs & { mix?: number; ab?: number }) => cycle(shape(x));
const real = (x: CycleInputs & { mix?: number; ab?: number }, fig: Figures) => realTurbofan(shape(x), fig);
/** α: the slider's, or the one the mixer's pressure match or the flight sets. */
const kAlpha = (r: Parameters<typeof kV>[0], i: Inputs): [string, string] => ['[[alpha:α]]', fmt(r.fan?.alpha ?? i.alpha ?? 0, 2)];
/** πf and πc: the design's or, in flight, where the engine settles. */
const kPif = (i: Inputs, x: Ctx): [string, string] => ['[[pif:πf]]', fmt(x.op?.fan?.pif ?? i.pif ?? 1, 2)];
const kPic = (i: Inputs, x: Ctx): [string, string] => ['[[pic:πc]]', fmt(x.op?.pic ?? i.pic ?? 1, 1)];

/** The core compressor does what the fan root has not: πc/πf (the fan's inner part compresses by πf). */
const corePR = (i: Inputs) => Math.max(1, (i.pic ?? 1) / (i.pif ?? 1));
const coreStages = (i: Inputs) => compressorStages(corePR(i));
/** Low-pressure turbine stages that drive the fan, drawn in the model. */
export const LPT_STAGES = 4;

export const turbofan: Engine = {
  id: 'turbofan',
  name: 'Turbofan',
  cycle: run,
  real,
  // the mixed turbofan matches differently (the mixer's pressures): not flown yet
  fly: { can: sep, run: flyTurbofan },
  figures: SUBSONIC_FIGURES,
  controls: [
    { k: 'M0', label: M0_LABEL, min: 0, max: 2, step: 0.05, digits: 2 },
    { k: 'pic', label: '[[pic:Overall pressure ratio πc]]', min: 1, max: 40, step: 0.5, digits: 1, note: (i) => t.notes.coreStages(coreStages(i)) },
    { k: 'pif', label: '[[pif:Fan pressure ratio πf]]', min: 1, max: 4, step: 0.05, digits: 2 },
    { k: 'alpha', label: '[[alpha:Bypass ratio α]]', min: 0, max: 12, step: 0.1, digits: 1, when: sep },
    { k: 'Tt4', label: '[[Tt4]], turbine entry', min: 1200, max: 2000, step: 10, digits: 0, unit: 'K' },
    { k: 'mix', label: '[[mixer:Mixer]]', min: 0, max: 1, step: 1, digits: 0, toggle: true },
    { k: 'ab', label: '[[afterburner:Afterburner]]', min: 0, max: 1, step: 1, digits: 0, toggle: true, requires: 'mix' },
    { k: 'Tt7', label: '[[Tt7]], afterburner exit', min: 1400, max: 2400, step: 10, digits: 0, unit: 'K', adds: 'ab' },
    altitude,
    massFlow(),
    ...figControls('turbofan'),
  ],
  defaults: { M0: 0.8, pic: 24, pif: 1.8, alpha: 5, Tt4: 1670, mix: 0, ab: 0, Tt7: 2200, h: 11, mdot: MDOT_DEFAULT, ...figDefaults('turbofan', SUBSONIC_FIGURES) },
  parts: {
    fan: { name: 'Fan', short: 'Fan', stations: [2, 13], text: 'A single row of wide [[fanblade:fan blades]] behind the [[spinner]]. It compresses all the air a little; the [[splitter]] then sends most of it around the core.' },
    comp: { name: 'Compressor', short: 'Compressor', stations: [2, 3], text: 'Only the core air goes through it. Each stage pairs a [[rotor]] and a [[stator]], as in the turbojet, up to the [[pic:overall pressure ratio πc]].' },
    burner: { name: 'Combustor', short: 'Combustor', stations: [3, 4], text: 'Burns fuel in the core air at nearly constant pressure. [[swirler:Swirlers]] hold the flame; [[dilution:dilution holes]] cool the gas before the turbine.' },
    turb: { name: 'Turbine', short: 'Turbine', stations: [4, 5], text: 'The high-pressure stages ([[ngv:guide vanes]] and [[turbrotor:rotor]]) drive the compressor; the [[lpt:low-pressure turbine]] behind them drives the fan.' },
    mixer: { name: 'Mixer', short: 'Mixer', stations: [5, 6], text: 'Lobes that fold the hot core gas and the cool bypass air into each other, so they leave as one jet. They can only meet at the same pressure, which fixes the [[alpha:bypass ratio]]. Since they meet behind the turbine, the bypass duct must wrap the whole core: a longer, heavier engine outside, which is why most airliners keep separate exhausts.' },
    ab: { name: 'Afterburner', short: 'Afterburner', stations: [6, 7], text: 'Burns fuel in the mixed stream, which still holds most of its oxygen: [[fuelinjector:spray bars]], [[flameholder:flameholders]] and a [[abliner:cooling liner]], as in the turbojet.' },
    exhaust: { name: 'Nozzle', short: 'Nozzle', stations: [7, 9], text: 'Turns what is left in the gas into the jet, around a [[cone:tail cone]]. With separate exhausts it carries the core gas only; after a mixer, both streams. With an afterburner it is a [[varnozzle:variable nozzle]].' },
    casing: { name: 'Fan case, bypass duct and accessories', short: 'Fan case', stations: [13, 19], text: 'The fan case holds the fan and forms the outside of the bypass duct. Behind the fan, [[ogv:outlet guide vanes]] straighten the bypass air, the [[splitter]] wall forms its inside, and the [[fannozzle:fan nozzle]] at its end makes the bypass jet. The core has its own cases. The accessories hang on the outside.' },
    shaft: { name: 'Shafts', short: 'Shafts', text: 'Two shafts, one inside the other: the inner one links the fan to the low-pressure turbine, the outer one links the compressor to the high-pressure turbine. Each turns at its own speed. [[bearing:Bearings]] carry both.' },
  },
  lenses: [
    { id: 'anatomy', name: 'Anatomy', items: [
      { id: 'overview', chip: 'Overview', title: 'Turbofan', body: 'A turbojet core that also drives a fan. Part of the air goes around the core, and the [[alpha:bypass ratio]] says how much: modern airliners send five to twelve times the core\'s air around it, for a big, slow, efficient jet; fighters less than once, for a small, fast one.', kv: (r, i) => (i.mix === 1 ? [kV(r), kAlpha(r, i)] : [kV(r), kV19(r), kShare(r)]), scene: {} },
      { id: 'fan', part: 'fan', kv: (r, i, x) => [kT(r, 2, 13), kPif(i, x)], scene: core('fan') },
      { id: 'comp', part: 'comp', kv: (r, i, x) => [kT(r, 2, 3), [t.rows.stages, stagesRow(coreStages(i))], kPic(i, x)], scene: core('comp') },
      { id: 'burner', part: 'burner', kv: (r) => [kT(r, 3, 4), kf(r)], scene: core('burner') },
      { id: 'turb', part: 'turb', kv: (r, i) => [kT(r, 4, 5), [t.rows.stages, `${turbineStages(drawnStages(corePR(i)))} + ${LPT_STAGES}`]], scene: core('turb') },
      { id: 'mixer', part: 'mixer', kv: (r, i) => [kT(r, 5, 6), kAlpha(r, i)], scene: core('mixer'), adds: 'mix' },
      { id: 'ab', part: 'ab', kv: (r) => [kT(r, 6, 7), kf(r)], scene: core('ab'), adds: 'ab' },
      { id: 'exhaust', part: 'exhaust', kv: (r) => [kV(r)], scene: core('exhaust') },
      { id: 'casing', part: 'casing', chip: 'Bypass duct', kv: (r, i) => (i.mix === 1 ? [kAlpha(r, i)] : [kAlpha(r, i), kV19(r)]), scene: { focus: 'casing', explode: 0.6 } },
      { id: 'accessories', chip: 'Accessories', title: 'Accessories', body: 'The engine runs its own systems. A radial shaft takes power from the core to the [[gearbox:accessory gearbox]] on the fan case, which turns the fuel and oil pumps, the [[generator]] and, at start, the [[starter]]. The [[fadec:FADEC]] commands the fuel; the [[oiltank:oil tank]] feeds the bearings; [[bleed:bleed ducts]] take compressed air to the aircraft; [[harness:harnesses]] carry the signals; [[fueltube:fuel lines]] feed the [[manifold:fuel manifold]]; and the [[acc:clearance-control rings]] cool the turbine case so the blade tips run close to it.', scene: { focus: 'casing', explode: 0, view: 'below' } },
      { id: 'shaft', part: 'shaft', chip: 'Shafts', scene: { focus: 'shaft', explode: 0.6, hide: ['casing'] } },
      { id: 'exploded', chip: 'Exploded', title: 'Exploded view', scene: { explode: 1 } },
    ] },
    { id: 'cycle', name: 'Cycle', items: [
      { id: 'matching', flight: true, title: 'Matching', body: 'The areas of a built engine are fixed, and each shaft finds its own balance. The gas is choked at the inlet of both turbines, so the high-pressure one keeps its design ratio and ties the core compressor to $T_{t4}/T_{t2}$, as in the turbojet. The bypass air only has to pass the fan nozzle, so its flow falls less than the core\'s as the throttle eases. Their ratio, the [[alpha:bypass ratio]], is not fixed: $$\\frac{\\alpha}{\\alpha_R} = \\frac{\\dot m_{fan}/\\dot m_{fan,R}}{\\dot m_{core}/\\dot m_{core,R}}$$ So in flight, with less throttle, [[pif:πf]] falls and α rises.', kv: (r, i, x) => [['Tt4/Tt2', fmt((r.T[4] ?? 0) / (r.T[2] ?? 1), 2)], kPif(i, x), kAlpha(r, i)], scene: { inset: 'ts', lit: [4, 5] } },
      { id: 'compression', title: 'Compression', body: 'The fan compresses all the air by [[pif:πf]]. The core air goes on through the compressor, up to [[pic:πc]] overall: $$\\tau_f = \\pi_f^{(\\gamma-1)/\\gamma} \\qquad \\tau_c = \\pi_c^{(\\gamma-1)/\\gamma}$$', real: 'In the real cycle the inlet keeps [[pid:πd]] of the total pressure, and the fan and the compressor heat the air more for the same pressure ratios, by their polytropic efficiencies [[ef:ef]] and [[ec:ec]]: $$\\tau_f = \\pi_f^{(\\gamma_c-1)/(\\gamma_c\\,e_f)} \\qquad \\tau_c = \\pi_c^{(\\gamma_c-1)/(\\gamma_c\\,e_c)}$$', kv: (r) => [kT(r, 2, 3), ['τc', fmt(r.tc, 3)], ['τf', fmt(r.fan?.tf ?? 1, 3)]], scene: { focus: 'comp', inset: 'ts', lit: [2, 3] } },
      { id: 'combustion', title: 'Combustion', body: 'Only the core air burns fuel, so [[f]] counts kilograms of fuel per kilogram of core air: $$f = \\frac{c_p\\,(T_{t4}-T_{t3})}{h_{PR}}$$', real: 'In the real cycle the burner releases [[etab:ηb]] of the fuel\'s energy and keeps [[pib:πb]] of the pressure; the hot gas has its own $c_{pt}$, and the fuel heats its own mass too. Per kilogram of core air: $$f = \\frac{\\tau_\\lambda - \\tau_r\\,\\tau_c}{\\eta_b\\,h_{PR}/(c_{pc}\\,T_0) - \\tau_\\lambda}$$ with $\\tau_\\lambda = c_{pt}T_{t4}/(c_{pc}T_0)$.', kv: (r) => [kT(r, 3, 4), kf(r)], scene: { focus: 'burner', inset: 'ts', lit: [3, 4] } },
      { id: 'turbine', title: 'Turbine', body: 'The turbine pays for the compressor and for the fan, which moves [[alpha:α]] times more air: $$T_{t4}-T_{t5} = (T_{t3}-T_{t2}) + \\alpha\\,(T_{t13}-T_{t2})$$', real: 'In the real cycle, 1 + f kilograms of gas drive the compressor and the fan through a shaft that passes [[etam:ηm]] of the work: $$\\tau_t = 1-\\frac{\\tau_r\\left[\\tau_c-1 + \\alpha\\,(\\tau_f-1)\\right]}{\\eta_m\\,(1+f)\\,\\tau_\\lambda}$$ With [[et:et]] below 1, the same work needs a larger pressure drop: $$\\pi_t = \\tau_t^{\\gamma_t/((\\gamma_t-1)\\,e_t)}$$', kv: (r) => [kT(r, 4, 5), ['ΔTt', `${fq('T', (r.T[4] ?? 0) - (r.T[5] ?? 0))}`]], scene: { focus: 'turb', inset: 'ts', lit: [4, 5] } },
      { id: 'mixing', title: 'Mixing', body: 'Hot core gas and cool bypass air meet at the same total pressure. The turbine must bring the core down to the fan\'s pressure, $$\\pi_t = \\frac{\\pi_f}{\\pi_c}$$ and its work balance then sets the [[alpha:bypass ratio]]. The mixed stream takes the mean temperature, weighted by mass: $$T_{t6} = \\frac{T_{t5} + \\alpha\\,T_{t13}}{1+\\alpha}$$', real: 'In the real cycle the mixer is a duct of constant area. The core gas enters it at Mach [[M6:M6]], and joining two streams of different speed and temperature costs total pressure, on top of what the walls take, [[piM:πM]]. The faster the core enters, the larger the loss; near M6 0.7 the flow would reach the speed of sound.', kv: (r, i) => [kT(r, 5, 6), kAlpha(r, i)], scene: { focus: 'mixer', inset: 'ts', lit: [5, 6] }, adds: 'mix' },
      { id: 'reheat', title: 'Afterburning', body: 'The [[afterburner]] heats all of the mixed stream, core and bypass air, at constant pressure up to [[Tt7]]. Fuel for the whole engine, per kilogram of all the air: $$\\frac{f}{1+\\alpha} = \\frac{c_p\\,T_0\\,(\\tau_{\\lambda AB}-\\tau_r)}{h_{PR}}$$', real: 'In the real cycle the afterburner releases [[etaAB:ηAB]] of its fuel\'s energy and keeps [[piAB:πAB]] of the pressure. It heats a mixture of hot gas and bypass air, whose $c_p$ is the mass average of the two.', kv: (r) => [kT(r, 6, 7), kf(r)], scene: { focus: 'ab', inset: 'ts', lit: [6, 7] }, adds: 'ab' },
      { id: 'jets', when: sep, title: 'Two jets', body: 'The core gas leaves hot and fast at [[V9]]; the bypass air leaves cool and slower at [[V19]]. Thrust adds both, per kilogram of all the air: $$\\frac{F}{\\dot m_0} = \\frac{a_0}{1+\\alpha}\\left[\\left(\\frac{V_9}{a_0}-M_0\\right) + \\alpha\\left(\\frac{V_{19}}{a_0}-M_0\\right)\\right]$$', real: 'In the real cycle the core nozzle keeps [[pin:πn]] and the fan nozzle [[pifn:πfn]] of the total pressure, and the core jet carries the fuel\'s mass: $$\\frac{F}{\\dot m_0} = \\frac{(1+f)\\,V_9 - V_0 + \\alpha\\,(V_{19}-V_0)}{1+\\alpha}$$', kv: (r) => [kV(r), kV19(r), kShare(r)], scene: { focus: 'exhaust', inset: 'ts', lit: [5, 9] } },
      { id: 'bypass', title: 'Bypass stream', body: 'The bypass air is compressed by the fan and expanded back to ambient pressure with no heat added. On the [[ts:T–s diagram]] it climbs to 13 and comes straight back down: it takes work from the turbine and returns it as jet speed.', real: 'In the real cycle the fan\'s [[ef:ef]] makes the climb to 13 lean right, and the ducts and nozzles lose some of the pressure, so the bypass air leaves slower than in the ideal cycle.', kv: (r) => [kT(r, 2, 13), kV19(r)], scene: { focus: 'casing', inset: 'ts', lit: [2, 13] } },
      { id: 'efficiency', when: sep, title: 'Efficiency', body: 'Thermal efficiency belongs to the core, as in the turbojet: $$\\eta_T = 1-\\frac{1}{\\tau_r\\,\\tau_c}$$ The fan raises [[etaP:propulsive efficiency]]: the same energy pushes more air, more slowly, closer to the flight speed.', real: 'In the real cycle the losses keep [[etaT:ηT]] below that. It is measured from both jets, as the kinetic energy gained over the fuel energy: $$\\eta_T = \\frac{(1+f)\\,V_9^2 + \\alpha\\,V_{19}^2 - (1+\\alpha)\\,V_0^2}{2\\,f\\,h_{PR}}$$', kv: (r) => [kEtaT(r), kEtaP(r)], scene: { inset: 'ts' } },
    ] },
    { id: 'perf', name: 'Performance', items: [
      { id: 'flight', flight: true, title: 'Speed and altitude', body: 'A turbofan gives its largest thrust at rest, at sea level: takeoff. As it speeds up, the thrust falls, because the slow bypass jet soon has little margin over [[V0]]; near Mach 1, ram compression stops the fall. Higher up the air is thinner, so each curve sits lower. Where the inlet air is cold, the compressor is at its [[pic:πc]] limit and holds the throttle back; where it is warm, full [[Tt4]] is in use and πc falls instead.', kv: (r) => [kT(r, 0, 2), kF(r), kS(r)], scene: { inset: 'flight', flight: 'envelope' } },
      { id: 'throttle', flight: true, title: 'Throttle', body: 'Easing the throttle lowers [[Tt4]]: πc, [[pif:πf]] and thrust fall together while, in flight, the [[alpha:bypass ratio]] rises. Both jets slow down, so [[etaP:propulsive efficiency]] rises, while the weaker compression lowers [[etaT:thermal efficiency]].', real: 'In the real cycle the losses weigh more as the engine gives less. Fuel per newton falls a little at first and then climbs: the curve pilots call the throttle hook.', kv: (r, i) => [kAlpha(r, i), kS(r), kEtaT(r), kEtaP(r)], scene: { inset: 'flight', flight: 'throttle' } },
      { id: 'line', flight: true, title: 'Operating line', body: 'Throttle, speed and altitude all move the engine along almost the same line: more [[mc2:corrected air flow]], more [[pic:πc]]. Most of that air is the bypass, which falls less than the core\'s, so the line is steeper than a turbojet\'s. The solid curve moves the throttle and the dashed one the flight Mach. The grey mark is the design point.', kv: (r, i, x) => [[kPic(i, x)[0], r.ok ? kPic(i, x)[1] : '—'], ['[[mc2:ṁc2]]', r.ok ? `${fmt((x.op?.mc2 ?? 1) * 100, 0)}${NB}%` : '—']], scene: { inset: 'flight', flight: 'line' } },
      { id: 'alpha', design: true, when: sep, title: 'Bypass ratio', body: 'More bypass air spreads the core\'s energy over more mass: specific thrust falls, and so does fuel per newton, down to a minimum. In the ideal cycle, that is where the core jet is the mean of the fan jet and the flight: $$V_9 = \\frac{V_{19}+V_0}{2}$$', kv: (r, _i, x) => [kOptAlpha(r, x), kF(r), kS(r)], scene: sweep('alpha') },
      { id: 'pifmix', title: 'Fan pressure ratio, mixed', body: 'With a mixer, [[pif:πf]] sets the bypass ratio: a higher fan pressure leaves the turbine less to give, so less air can go around the core. Low πf gives an airliner\'s high bypass; high πf a fighter\'s low bypass and a faster jet.', kv: (r, i) => [kAlpha(r, i), kF(r), kS(r)], scene: sweep('pif'), adds: 'mix' },
      { id: 'tt7', title: 'Afterburner temperature', body: 'A hotter [[Tt7]] speeds up the single jet. With all the air passing the flame, the gain is large, and so is the fuel per newton.', kv: (r) => [kF(r), kS(r), kEtaT(r)], scene: sweep('Tt7'), adds: 'ab' },
      { id: 'abcost', title: 'Thrust for fuel', body: 'Lighting the afterburner on a mixed turbofan multiplies the thrust of the same engine, at a far higher fuel use: for takeoff, climb and supersonic dash, as on fighters.', kv: (r, _i, x) => kOffOn(x.again({ ab: 0 }), r), scene: sweep('Tt7', ['F', 'S']), adds: 'ab' },
      { id: 'pif', design: true, when: sep, title: 'Fan pressure ratio', body: 'For a given bypass ratio, thrust peaks, and fuel per newton bottoms, in the ideal cycle when both jets leave at the same speed, [[V9]] = [[V19]]. Fuel per kilogram of core air does not depend on the fan.', kv: (r, _i, x) => [kOptPif(r, x), kF(r), kS(r)], scene: sweep('pif') },
      { id: 'pic', design: true, title: 'Pressure ratio', body: 'As in the turbojet, more compression raises thermal efficiency and lowers fuel per newton, until the air leaves the compressor too hot to add much fuel.', kv: (r) => [kEtaT(r), kF(r), kS(r)], scene: sweep('pic', ['S', 'etaT']) },
      { id: 'mach', design: true, title: 'Flight Mach', body: 'A turbofan loses thrust fast as flight speed rises: the slow bypass jet has little margin over [[V0]]. This is why airliners cruise near Mach 0.8, and why fighters use small bypass ratios.', kv: (r) => [kF(r), kS(r), kEtaP(r)], scene: sweep('M0', ['F', 'etaP']) },
    ] },
  ],
};
