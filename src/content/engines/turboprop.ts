import { SUBSONIC_FIGURES, compressorStages, drawnStages, realTurboprop, turbineStages, turboprop as cycle } from '../../physics';
import { fmt } from '../../lib/format';
import { t } from '../../i18n';
import type { Engine } from '../types';
import { figControls, figDefaults } from '../figures';
import { M0_LABEL, MDOT_DEFAULT, altitude, massFlow, core, kEta0, kEtaT, kF, kOptTt, kPower, kPropShare, kS, kT, kV, kf, sweep } from '../rows';

/** Power turbine stages drawn in the model. */
export const PT_STAGES = 2;
/** Gas generator turbine stages for n compressor stages: a turboprop core needs one or two. */
export const ggStages = (n: number) => Math.min(2, turbineStages(n));

export const turboprop: Engine = {
  id: 'turboprop',
  name: 'Turboprop',
  cycle,
  real: realTurboprop,
  figures: SUBSONIC_FIGURES,
  controls: [
    { k: 'M0', label: M0_LABEL, min: 0.1, max: 0.9, step: 0.05, digits: 2 },
    { k: 'pic', label: '[[pic:Pressure ratio πc]]', min: 2, max: 30, step: 0.5, digits: 1, note: (i) => t.notes.stages(compressorStages(i.pic ?? 1), ggStages(drawnStages(i.pic ?? 1)) + PT_STAGES) },
    { k: 'Tt4', label: '[[Tt4]], turbine entry', min: 1200, max: 1800, step: 10, digits: 0, unit: 'K' },
    { k: 'tt', label: '[[tt:Turbine expansion τt]]', min: 0.3, max: 0.95, step: 0.01, digits: 2 },
    { k: 'etaProp', label: '[[etaProp:Propeller efficiency ηprop]]', min: 0.6, max: 0.95, step: 0.01, digits: 2 },
    altitude,
    massFlow('[[mdot:Core air flow ṁ0]]'),
    ...figControls('turboprop'),
  ],
  defaults: { M0: 0.6, pic: 15, Tt4: 1500, tt: 0.5, etaProp: 0.83, h: 6, mdot: MDOT_DEFAULT, ...figDefaults('turboprop', SUBSONIC_FIGURES) },
  // the hot gas (γt 1.3) drops more pressure for the same τt: at 0.5 it would leave below ambient pressure
  realDefaults: { tt: 0.6 },
  parts: {
    prop: { name: 'Propeller', short: 'Propeller', text: 'Six [[propblade:propeller blades]] on a hub, as on the ATR 72; the Dash 8-100 uses four. They move a very large mass of air a little: most of the thrust, at a high [[etaP:propulsive efficiency]], as long as the flight is slow.' },
    rgb: { name: 'Reduction gearbox', short: 'Gearbox', text: 'The power turbine spins far too fast for the propeller. The [[rgb:reduction gearbox]] in the nose slows the shaft by 13 to 23 times, depending on the engine (15 on a PT6A), and multiplies its torque.' },
    inlet: { name: 'Inlet', short: 'Inlet', stations: [0, 2], text: 'An annular intake behind the gearbox. Only the core air enters the engine; the propeller moves the rest outside.' },
    comp: { name: 'Compressor', short: 'Compressor', stations: [2, 3], text: 'Axial stages of [[rotor]] and [[stator]] raise the pressure by [[pic:πc]], as in the turbojet.' },
    burner: { name: 'Combustor', short: 'Combustor', stations: [3, 4], text: 'Burns fuel at nearly constant pressure. [[swirler:Swirlers]] hold the flame; [[dilution:dilution holes]] cool the gas before the turbine.' },
    turb: { name: 'Turbines', short: 'Turbines', stations: [4, 5], text: 'The gas generator turbine ([[ngv:guide vanes]] and [[turbrotor:rotor]]) drives the compressor. Behind it, the free [[powerturbine:power turbine]] takes most of what is left and drives the propeller through its own shaft.' },
    exhaust: { name: 'Exhaust', short: 'Exhaust', stations: [5, 9], text: 'A short nozzle. Little energy is left after the power turbine, so the jet is slow and adds only a little thrust.' },
    shaft: { name: 'Shafts', short: 'Shafts', text: 'Two shafts: the gas generator spool links the compressor and its turbine; the power shaft links the power turbine to the gearbox. [[bearing:Bearings]] carry both.' },
    casing: { name: 'Casing and accessories', short: 'Casing', text: 'Holds the pressure and carries the [[gearbox:accessory gearbox]], the [[manifold:fuel manifold]], the [[igniter:igniters]] and the [[mount:mounts]].' },
  },
  lenses: [
    { id: 'anatomy', name: 'Anatomy', items: [
      { id: 'overview', chip: 'Overview', title: 'Turboprop', body: 'A gas turbine that turns a propeller. The turbines take almost all the energy out of the gas as shaft power; the propeller turns it into thrust by moving a lot of air slowly. Efficient for regional flights, below about Mach 0.7.', kv: (r) => [kPropShare(r), kPower(r), kV(r)], scene: {} },
      { id: 'prop', part: 'prop', kv: (r, i) => [kPropShare(r), ['[[etaProp:ηprop]]', fmt(i.etaProp ?? 0, 2)]], scene: { focus: 'prop', explode: 0.55, hide: ['casing'] } },
      { id: 'rgb', part: 'rgb', chip: 'Gearbox', kv: (r) => [kPower(r)], scene: core('rgb') },
      { id: 'inlet', part: 'inlet', kv: (r) => [kT(r, 0, 2)], scene: core('inlet') },
      { id: 'comp', part: 'comp', kv: (r, i) => [kT(r, 2, 3), [t.rows.stages, String(compressorStages(i.pic ?? 1))]], scene: core('comp') },
      { id: 'burner', part: 'burner', kv: (r) => [kT(r, 3, 4), kf(r)], scene: core('burner') },
      { id: 'turb', part: 'turb', kv: (r) => [kT(r, 4, 5), ['τtH · τtL', `${fmt(r.prop?.ttH ?? 0, 3)} · ${fmt(r.prop?.ttL ?? 0, 3)}`]], scene: core('turb') },
      { id: 'exhaust', part: 'exhaust', kv: (r) => [kV(r)], scene: core('exhaust') },
      { id: 'shaft', part: 'shaft', chip: 'Shafts', scene: { focus: 'shaft', explode: 0.6, hide: ['casing'] } },
      { id: 'casing', part: 'casing', chip: 'Casing', scene: { focus: 'casing', explode: 0.6, view: 'below' } },
      { id: 'exploded', chip: 'Exploded', title: 'Exploded view', scene: { explode: 1 } },
    ] },
    { id: 'cycle', name: 'Cycle', items: [
      { id: 'compression', title: 'Compression', body: 'The inlet and the compressor raise the pressure by [[tau_r:τr]] and [[pic:πc]], exactly as in the turbojet: $$\\tau_c = \\pi_c^{(\\gamma-1)/\\gamma}$$', real: 'In the real cycle the inlet keeps [[pid:πd]] of the total pressure, and the compressor heats the air more for the same pressure ratio, by its [[ec:polytropic efficiency ec]]: $$\\tau_c = \\pi_c^{(\\gamma_c-1)/(\\gamma_c\\,e_c)}$$', kv: (r) => [kT(r, 2, 3), ['τc', fmt(r.tc, 3)]], scene: { focus: 'comp', inset: 'ts', lit: [2, 3] } },
      { id: 'combustion', title: 'Combustion', body: 'Fuel raises the total temperature to Tt4: $$f = \\frac{c_p\\,(T_{t4}-T_{t3})}{h_{PR}}$$', real: 'In the real cycle the burner releases [[etab:ηb]] of the fuel\'s energy and keeps [[pib:πb]] of the pressure; the hot gas has its own $c_{pt}$, and the fuel heats its own mass too: $$f = \\frac{\\tau_\\lambda - \\tau_r\\,\\tau_c}{\\eta_b\\,h_{PR}/(c_{pc}\\,T_0) - \\tau_\\lambda}$$ with $\\tau_\\lambda = c_{pt}T_{t4}/(c_{pc}T_0)$.', kv: (r) => [kT(r, 3, 4), kf(r)], scene: { focus: 'burner', inset: 'ts', lit: [3, 4] } },
      { id: 'turbines', title: 'Two turbines', body: 'The gas generator turbine pays the compressor: $$\\tau_{tH} = 1-\\frac{\\tau_r}{\\tau_\\lambda}(\\tau_c-1)$$ The power turbine takes the gas on to [[tt:τt]] and sends that work to the propeller. The lower τt, the more power, and the less is left for the jet.', real: 'In the real cycle, 1 + f kilograms of gas drive the compressor through a shaft that passes [[etam:ηm]] of the work: $$\\tau_{tH} = 1-\\frac{1}{\\eta_m\\,(1+f)}\\,\\frac{\\tau_r}{\\tau_\\lambda}\\,(\\tau_c-1)$$ The two turbines expand with [[et:et]] and [[etL:etL]], so the same τt is a larger pressure drop.', kv: (r) => [kT(r, 4, 5), kPower(r)], scene: { focus: 'turb', inset: 'ts', lit: [4, 5] } },
      { id: 'propeller', title: 'Propeller', body: 'The propeller turns shaft power into thrust power, with [[etaProp:efficiency ηprop]]. In work coefficients, $$C = \\frac{F\\,V_0}{\\dot m_0\\,c_p\\,T_0}$$ the propeller gives $$C_{prop} = \\eta_{prop}\\,\\tau_\\lambda\\,\\tau_{tH}\\,(1-\\tau_{tL})$$', real: 'In the real cycle the power reaches the propeller through the shaft and the [[etg:gearbox ηg]], from 1 + f kilograms of gas: $$C_{prop} = \\eta_{prop}\\,\\eta_g\\,\\eta_m\\,(1+f)\\,\\tau_\\lambda\\,\\tau_{tH}\\,(1-\\tau_{tL})$$', kv: (r) => [['Cprop', fmt(r.prop?.Cprop ?? 0, 3)], kPropShare(r)], scene: { focus: 'prop', inset: 'ts' } },
      { id: 'jet', title: 'Core jet', body: 'What the power turbine leaves becomes a slow jet: $$C_{core} = (\\gamma-1)\\,M_0\\left(\\frac{V_9}{a_0}-M_0\\right)$$ Thrust adds both: $$\\frac{F}{\\dot m_0} = \\frac{(C_{prop}+C_{core})\\,c_p\\,T_0}{V_0}$$', real: 'In the real cycle the jet carries the fuel\'s mass and leaves through a nozzle that keeps [[pin:πn]] of the pressure: $$C_{core} = (\\gamma_c-1)\\,M_0\\left[(1+f)\\,\\frac{V_9}{a_0}-M_0\\right]$$', kv: (r) => [kV(r), ['Ccore', fmt(r.prop?.Ccore ?? 0, 3)]], scene: { focus: 'exhaust', inset: 'ts', lit: [5, 9] } },
      { id: 'efficiency', title: 'Efficiency', body: 'Thermal efficiency is the core\'s, $$\\eta_T = 1-\\frac{1}{\\tau_r\\,\\tau_c}$$ and the [[eta0:overall efficiency]] counts the thrust work against the fuel energy, $$\\eta_0 = \\frac{F\\,V_0}{f\\,h_{PR}}$$', real: 'In the real cycle [[etaT:thermal efficiency]] is measured from what the engine delivers, the shaft power to the propeller plus the jet\'s kinetic energy, over the fuel energy. [[eta0:η0]] keeps its definition.', kv: (r) => [kEtaT(r), kEta0(r)], scene: { inset: 'ts' } },
    ] },
    { id: 'perf', name: 'Performance', items: [
      { id: 'tt', title: 'Power split', body: 'Lowering [[tt:τt]] moves energy from the jet to the propeller. In the ideal cycle, thrust peaks where the core jet leaves at the flight speed divided by the propeller efficiency: $$V_9 = \\frac{V_0}{\\eta_{prop}}$$', kv: (r, i, x) => [kOptTt(r, i.etaProp ?? 0.83, x), kF(r), kS(r)], scene: sweep('tt') },
      { id: 'etaProp', title: 'Propeller efficiency', body: 'Thrust scales almost directly with [[etaProp:ηprop]], since most of it comes from the propeller. Fuel per kilogram of air does not change, so fuel per newton falls as the propeller improves.', kv: (r) => [kF(r), kS(r)], scene: sweep('etaProp') },
      { id: 'pic', title: 'Pressure ratio', body: 'As in every gas turbine, more compression means higher thermal efficiency and less fuel per newton.', kv: (r) => [kEtaT(r), kF(r), kS(r)], scene: sweep('pic', ['S', 'etaT']) },
      { id: 'mach', title: 'Flight Mach', body: 'The propeller turns power into thrust, and thrust is power divided by speed: the faster the flight, the less thrust from the same power. Near Mach 0.7 the blade tips approach the speed of sound and the propeller loses efficiency, which neither cycle here models.', kv: (r) => [kF(r), kS(r), kEta0(r)], scene: sweep('M0') },
    ] },
  ],
};
