import { TYPICAL_FIGURES, compressorStages, drawnStages, flyTurbojet, realTurbojet, turbineStages, turbojet as cycle, type Figures } from '../../physics';
import { fq } from '../../lib/units';
import { fmt, NB } from '../../lib/format';
import { t } from '../../i18n';
import type { Engine } from '../types';
import { figControls, figDefaults } from '../figures';
import { M0_LABEL, MDOT_DEFAULT, altitude, massFlow, core, kEtaP, kEtaT, kF, kOffOn, kOptPic, kS, kT, kV, kf, stagesRow, sweep } from '../rows';
import type { CycleInputs } from '../../physics';
import type { Inputs } from '../types';

const dry = (i: Inputs) => i.ab !== 1;
/** The afterburner switch decides whether the cycle sees a Tt7. */
const run = (x: CycleInputs & { ab?: number }) => cycle({ ...x, Tt7: x.ab === 1 ? x.Tt7 : undefined });
const real = (x: CycleInputs & { ab?: number }, fig: Figures) => realTurbojet({ ...x, Tt7: x.ab === 1 ? x.Tt7 : undefined }, fig);

const stagesNote = (pic: number) => {
  const n = compressorStages(pic);
  return n === 0 ? t.notes.noCompression : t.notes.stages(n, turbineStages(n));
};

export const turbojet: Engine = {
  id: 'turbojet',
  name: 'Turbojet',
  cycle: run,
  real,
  fly: { can: () => true, run: (d: CycleInputs & { P0: number; ab?: number }, x, fig, lim) => flyTurbojet({ ...d, Tt7: d.ab === 1 ? d.Tt7 : undefined }, x, fig, lim) },
  figures: TYPICAL_FIGURES,
  controls: [
    { k: 'M0', label: M0_LABEL, min: 0, max: 3, step: 0.05, digits: 2 },
    { k: 'pic', label: '[[pic:Pressure ratio πc]]', min: 1, max: 40, step: 0.5, digits: 1, note: (i) => stagesNote(i.pic ?? 1) },
    { k: 'Tt4', label: '[[Tt4]], turbine entry', min: 1200, max: 2000, step: 10, digits: 0, unit: 'K' },
    { k: 'ab', label: '[[afterburner:Afterburner]]', min: 0, max: 1, step: 1, digits: 0, toggle: true },
    { k: 'Tt7', label: '[[Tt7]], afterburner exit', min: 1400, max: 2400, step: 10, digits: 0, unit: 'K', adds: 'ab' },
    altitude,
    massFlow(),
    ...figControls('turbojet'),
  ],
  defaults: { M0: 2, pic: 10, Tt4: 1670, ab: 0, Tt7: 2200, h: 11, mdot: MDOT_DEFAULT, ...figDefaults('turbojet', TYPICAL_FIGURES) },
  parts: {
    inlet: { name: 'Inlet', short: 'Inlet', stations: [0, 2], text: 'Slows the air and delivers it evenly to the compressor. The [[igv:inlet guide vanes]] set the angle of the air before the first stage.' },
    comp: { name: 'Compressor', short: 'Compressor', stations: [2, 3], text: 'Each stage has a [[rotor]], which spins and adds energy to the air, followed by a [[stator]], fixed, which turns that speed into pressure. The [[pic:pressure ratio πc]] sets how many stages are needed.' },
    burner: { name: 'Combustor', short: 'Combustor', stations: [3, 4], text: 'Burns fuel at nearly constant pressure. [[swirler:Swirlers]] hold the flame; [[dilution:dilution holes]] cool the gas before the turbine.' },
    turb: { name: 'Turbine', short: 'Turbine', stations: [4, 5], text: 'Extracts the power that drives the compressor. [[ngv:Nozzle guide vanes]] speed the gas up and aim it at the [[turbrotor:rotor]].' },
    ab: { name: 'Afterburner', short: 'Afterburner', stations: [5, 7], text: 'A second combustor after the turbine. [[fuelinjector:Spray bars]] add fuel to the gas, which still has most of its oxygen, and [[flameholder:flameholders]] keep the flame lit. A [[abliner:cooling liner]] protects the duct.' },
    exhaust: { name: 'Nozzle', short: 'Nozzle', stations: [7, 9], text: 'Turns the energy left in the gas into jet speed. Thrust comes from the difference between [[V9]] and [[V0]]. With an afterburner, a [[varnozzle:variable nozzle]] opens when it lights.' },
    shaft: { name: 'Shaft and bearings', short: 'Shaft', text: 'Links turbine and compressor: same speed, same power. Three [[bearing:bearings]] carry it.' },
    casing: { name: 'Casing and accessories', short: 'Casing', text: 'Holds the internal pressure and carries the stators, [[mount:mounts]] and accessories. The [[gearbox:accessory gearbox]], underneath, takes power from the shaft for the pumps and the generator.' },
  },
  lenses: [
    { id: 'anatomy', name: 'Anatomy', items: [
      { id: 'overview', chip: 'Overview', title: 'Turbojet', body: 'A ramjet with a compressor in front, driven by a turbine behind. It compresses the air even standing still.', kv: (r) => [kV(r)], scene: {} },
      { id: 'inlet', part: 'inlet', kv: (r) => [kT(r, 0, 2)], scene: core('inlet') },
      { id: 'comp', part: 'comp', kv: (r, i, x) => [kT(r, 2, 3), [t.rows.stages, stagesRow(compressorStages(i.pic ?? 1))], ['[[pic:πc]]', fmt(x.op?.pic ?? i.pic ?? 1, 1)]], scene: core('comp') },
      { id: 'burner', part: 'burner', kv: (r) => [kT(r, 3, 4), kf(r)], scene: core('burner') },
      { id: 'turb', part: 'turb', kv: (r, i) => [kT(r, 4, 5), [t.rows.stages, String(turbineStages(drawnStages(i.pic ?? 1)))]], scene: core('turb') },
      { id: 'ab', part: 'ab', kv: (r) => [kT(r, 5, 7), kf(r)], scene: core('ab'), adds: 'ab' },
      { id: 'exhaust', part: 'exhaust', kv: (r) => [kV(r)], scene: core('exhaust') },
      { id: 'shaft', part: 'shaft', chip: 'Shaft', kv: (_r, i) => { const n = drawnStages(i.pic ?? 1); return [[t.rows.stagesOnShaft, `${n} + ${turbineStages(n)}`]]; }, scene: { focus: 'shaft', explode: 0.6, hide: ['casing'] } },
      { id: 'casing', part: 'casing', chip: 'Casing', scene: { focus: 'casing', explode: 0.6, view: 'below' } },
      { id: 'accessories', chip: 'Accessories', title: 'Accessories', body: 'A tower shaft takes power from the compressor to the [[gearbox:accessory gearbox]] underneath, which turns the fuel and oil pumps, the [[generator]] and, at start, the [[starter]]. The [[oiltank:oil tank]] feeds the bearings, [[fueltube:fuel lines]] run to the [[manifold:fuel manifold]], a [[bleed:bleed duct]] takes hot air forward to keep the inlet free of ice, and [[harness:harnesses]] link the [[igniter:igniters]] and the [[egt:EGT probes]].', scene: { focus: 'casing', explode: 0, view: 'below' } },
      { id: 'exploded', chip: 'Exploded', title: 'Exploded view', scene: { explode: 1 } },
    ] },
    { id: 'cycle', name: 'Cycle', items: [
      { id: 'compression', title: 'Compression', body: 'Speed compresses the air in the inlet ([[tau_r:τr]]), then the compressor multiplies the pressure by [[pic:πc]]. In an ideal compressor, temperature follows pressure: $$\\tau_c = \\frac{T_{t3}}{T_{t2}} = \\pi_c^{(\\gamma-1)/\\gamma}$$', real: 'In the real cycle the inlet keeps [[pid:πd]] of the total pressure, and the compressor heats the air more for the same pressure ratio, by its [[ec:polytropic efficiency ec]]: $$\\tau_c = \\pi_c^{(\\gamma_c-1)/(\\gamma_c\\,e_c)}$$', kv: (r) => [kT(r, 2, 3), ['τc', fmt(r.tc, 3)]], scene: { focus: 'comp', inset: 'ts', lit: [2, 3] } },
      { id: 'combustion', title: 'Combustion', body: 'Fuel raises the total temperature to Tt4 at nearly constant pressure: $$f = \\frac{c_p\\,(T_{t4}-T_{t3})}{h_{PR}}$$', real: 'In the real cycle the burner releases [[etab:ηb]] of the fuel\'s energy and keeps [[pib:πb]] of the pressure; the hot gas has its own $c_{pt}$, and the fuel heats its own mass too: $$f = \\frac{\\tau_\\lambda - \\tau_r\\,\\tau_c}{\\eta_b\\,h_{PR}/(c_{pc}\\,T_0) - \\tau_\\lambda}$$ with $\\tau_\\lambda = c_{pt}T_{t4}/(c_{pc}T_0)$.', kv: (r) => [kT(r, 3, 4), kf(r)], scene: { focus: 'burner', inset: 'ts', lit: [3, 4] } },
      { id: 'turbine', title: 'Turbine', body: 'The turbine takes from the gas exactly the work the compressor needs. The temperature drop across it matches the rise across the compressor: $$T_{t4}-T_{t5} = T_{t3}-T_{t2}$$', real: 'In the real cycle, 1 + f kilograms of gas drive the compressor through a shaft that passes [[etam:ηm]] of the work: $$\\eta_m\\,(1+f)\\,\\tau_\\lambda\\,(1-\\tau_t) = \\tau_r\\,(\\tau_c-1)$$ With [[et:et]] below 1, the same work needs a larger pressure drop: $$\\pi_t = \\tau_t^{\\gamma_t/((\\gamma_t-1)\\,e_t)}$$', kv: (r) => [kT(r, 4, 5), ['ΔTt', `${fq('T', (r.T[3] ?? 0) - (r.T[2] ?? 0))}`]], scene: { focus: 'turb', inset: 'ts', lit: [4, 5] } },
      { id: 'reheat', title: 'Afterburning', body: 'Past the turbine, the gas still carries most of its oxygen. The [[afterburner]] burns more fuel in it at constant pressure, from Tt5 up to [[Tt7]], and the nozzle expands it from there. Fuel for the whole engine: $$f = \\frac{c_p\\,T_0\\,(\\tau_{\\lambda AB}-\\tau_r)}{h_{PR}}$$', real: 'In the real cycle the afterburner releases [[etaAB:ηAB]] of its fuel\'s energy and keeps [[piAB:πAB]] of the pressure. Its energy balance, per kilogram of air: $$f_{AB} = \\frac{(1+f)\\,(c_{pAB}\\,T_{t7} - c_{pt}\\,T_{t5})}{\\eta_{AB}\\,h_{PR} - c_{pAB}\\,T_{t7}}$$', kv: (r) => [kT(r, 5, 7), kf(r)], scene: { focus: 'ab', inset: 'ts', lit: [5, 7] }, adds: 'ab' },
      { id: 'nozzle', title: 'Nozzle', body: 'What the turbine leaves in the gas becomes jet speed. The hotter the gas entering the nozzle, the faster the jet.', real: 'In the real cycle the nozzle keeps [[pin:πn]] of the total pressure left after every loss upstream, and expands the gas in its own properties ($\\gamma_{AB}$ and $c_{pAB}$ when lit): $$\\frac{V_9^2}{2} = c_{pt}\\,T_{t9}\\left[1-\\left(\\frac{P_{t9}}{P_9}\\right)^{-(\\gamma_t-1)/\\gamma_t}\\right]$$ The fuel mass leaves with the jet, the afterburner\'s included: $$\\frac{F}{\\dot m_0} = (1+f)\\,V_9 - V_0$$', kv: (r) => [kV(r), kF(r)], scene: { focus: 'exhaust', inset: 'ts', lit: [7, 9] } },
      { id: 'brayton', when: dry, title: 'Brayton cycle', body: 'The same [[brayton:Brayton cycle]] as the ramjet, with the compressor adding a second compression. More compression, higher [[etaT:thermal efficiency]]: $$\\eta_T = 1-\\frac{1}{\\tau_r\\,\\tau_c}$$', real: 'In the real cycle the losses keep [[etaT:ηT]] below that. It is measured from the jet, as the kinetic energy gained over the fuel energy: $$\\eta_T = \\frac{(1+f)\\,V_9^2 - V_0^2}{2\\,f\\,h_{PR}}$$', kv: (r) => [kEtaT(r)], scene: { inset: 'ts' } },
    ] },
    { id: 'perf', name: 'Performance', items: [
      { id: 'flight', flight: true, title: 'Speed and altitude', body: 'Thrust follows the air the engine takes in. Higher up the air is thinner, so each curve sits lower. Along a curve, speed pushes more air into the inlet but also heats it. While that air is cold, the compressor is at its [[pic:πc]] limit and holds the throttle back; once it is warm enough, full [[Tt4]] is in use and πc falls instead.', kv: (r) => [kT(r, 0, 2), kF(r), kS(r)], scene: { inset: 'flight', flight: 'envelope' } },
      { id: 'throttle', flight: true, title: 'Throttle', body: 'Easing the throttle lowers [[Tt4]]: πc, air flow and thrust fall together. The slower jet wastes less, so [[etaP:propulsive efficiency]] rises, while the weaker compression lowers [[etaT:thermal efficiency]]. Fuel per newton falls a little at first and then climbs steeply: the curve pilots call the throttle hook. An afterburner adds a second branch, with more thrust at a much higher cost.', kv: (r) => [kS(r), kEtaT(r), kEtaP(r)], scene: { inset: 'flight', flight: 'throttle' } },
      { id: 'line', flight: true, title: 'Operating line', body: 'Throttle, speed and altitude all move the compressor along almost the same line, set by the areas of the turbine inlet and the nozzle: more [[mc2:corrected air flow]], more [[pic:πc]]. The solid curve moves the throttle and the dashed one the flight Mach. The grey mark is the design point.', kv: (r, i, x) => [['[[pic:πc]]', r.ok ? fmt(x.op?.pic ?? i.pic ?? 1, 1) : '—'], ['[[mc2:ṁc2]]', r.ok ? `${fmt((x.op?.mc2 ?? 1) * 100, 0)}${NB}%` : '—']], scene: { inset: 'flight', flight: 'line' } },
      { id: 'matching', flight: true, title: 'Matching', body: 'The areas of a built engine are fixed. The gas is choked at the turbine inlet and, in most flights, at the nozzle, so the turbine keeps its design ratio $\\tau_t$. The shaft balance then ties the compressor to one number, $T_{t4}/T_{t2}$. With R for the design point: $$\\tau_c - 1 = (\\tau_c-1)_R\\,\\frac{T_{t4}/T_{t2}}{(T_{t4}/T_{t2})_R}$$ More throttle or colder air at the inlet gives more [[pic:πc]].', kv: (r) => [['Tt4/Tt2', fmt((r.T[4] ?? 0) / (r.T[2] ?? 1), 2)], ['τt', fmt(r.tt, 3)], ['τc', fmt(r.tc, 3)]], scene: { inset: 'ts', lit: [4, 5] } },
      { id: 'pic', design: true, title: 'Pressure ratio', body: 'More compression raises efficiency, but it also heats the air before the combustor, leaving less room for fuel before Tt4. In the ideal cycle, specific thrust peaks at $$\\tau_c = \\frac{\\sqrt{\\tau_\\lambda}}{\\tau_r}$$', kv: (r, _i, x) => [kOptPic(r, x), kF(r), kS(r)], scene: sweep('pic') },
      { id: 'efficiency', design: true, title: 'Efficiency', body: 'Thermal efficiency keeps rising with [[pic:πc]]. Past the thrust peak the jet slows toward the flight speed, so [[etaP:propulsive efficiency]] rises too: less thrust per kilogram of air, less fuel per newton.', kv: (r) => [kEtaT(r), kEtaP(r)], scene: sweep('pic', ['etaT', 'etaP']) },
      { id: 'tt4', design: true, title: 'Turbine temperature', body: 'A hotter [[Tt4]] puts more energy into each kilogram of air: more specific thrust, so a smaller engine for the same thrust. The limit is what the turbine blades survive.', kv: (r) => [kF(r), kS(r)], scene: sweep('Tt4') },
      { id: 'tt7', title: 'Afterburner temperature', body: 'A hotter [[Tt7]] speeds up the jet, so the thrust grows. The heat is added at the lowest pressure in the engine, so less of it becomes jet energy: [[etaT:thermal efficiency]] drops and fuel per newton climbs.', kv: (r) => [kF(r), kS(r), kEtaT(r)], scene: sweep('Tt7'), adds: 'ab' },
      { id: 'abcost', design: true, title: 'Thrust for fuel', body: 'The afterburner trades fuel for thrust: it burns far more fuel per kilogram of air for a gain in specific thrust, so every newton costs more fuel. Fighters light it for takeoff, climb and supersonic dash, not for cruise. Lit, thrust peaks at a much higher [[pic:πc]].', kv: (r, _i, x) => [...kOffOn(x.again({ ab: 0 }), r), kOptPic(r, x)], scene: sweep('pic', ['F', 'S']), adds: 'ab' },
      { id: 'mach', design: true, title: 'Flight Mach', body: 'As M0 rises, the inlet does more of the compressing and the compressor less. Near Mach 3 the turbojet runs out of room, and the ramjet takes over.', kv: (r) => [['[[tau_r:τr]]', fmt(r.tr, 2)], kF(r)], scene: sweep('M0') },
    ] },
  ],
};
