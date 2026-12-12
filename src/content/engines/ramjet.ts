import { TYPICAL_FIGURES, ramjet as cycle, realRamjet } from '../../physics';
import { fq } from '../../lib/units';
import { fmt } from '../../lib/format';
import type { Engine } from '../types';
import { figControls, figDefaults } from '../figures';
import { M0_LABEL, MDOT_DEFAULT, altitude, massFlow, core, kEtaP, kEtaT, kF, kOptM0, kS, kT, kTt, kV, kf, sweep } from '../rows';

export const ramjet: Engine = {
  id: 'ramjet',
  name: 'Ramjet',
  cycle,
  real: realRamjet,
  figures: TYPICAL_FIGURES,
  controls: [
    { k: 'M0', label: M0_LABEL, min: 0, max: 5, step: 0.05, digits: 2 },
    { k: 'Tt4', label: '[[Tt4]], combustor exit', min: 1200, max: 2200, step: 10, digits: 0, unit: 'K' },
    altitude,
    massFlow(),
    ...figControls('ramjet'),
  ],
  defaults: { M0: 2.2, Tt4: 1660, h: 11, mdot: MDOT_DEFAULT, ...figDefaults('ramjet', TYPICAL_FIGURES) },
  parts: {
    inlet: { name: 'Inlet', short: 'Inlet', stations: [0, 2], text: 'Slows the air from flight speed to a low subsonic speed, and slowing down is what compresses it. At supersonic speed, shock waves off the [[spike]] do most of the work.' },
    burner: { name: 'Combustor', short: 'Combustor', stations: [2, 4], text: '[[fuelinjector:Spray bars]] inject fuel into the slow air. Behind the [[flameholder:flameholders]], a wake of recirculating gas keeps the flame lit.' },
    nozzle: { name: 'Nozzle', short: 'Nozzle', stations: [4, 9], text: 'The [[cdnozzle:converging–diverging nozzle]] accelerates the hot gas past the speed of sound, to [[V9]].' },
    casing: { name: 'Casing', short: 'Casing', text: 'Holds the combustion pressure and carries the [[manifold:fuel manifold]], the [[igniter]] and the [[mount:mounts]]. A fuel control unit underneath meters the fuel through a [[fueltube:fuel line]]; [[harness:leads]] run to the igniter and to the pressure and temperature probes.' },
  },
  lenses: [
    { id: 'anatomy', name: 'Anatomy', items: [
      { id: 'overview', chip: 'Overview', title: 'Ramjet', body: 'The simplest jet engine, with no moving parts. Flight speed alone compresses the air, so it only works once it is already flying fast.', kv: (r) => [kV(r)], scene: {} },
      { id: 'inlet', part: 'inlet', kv: (r) => [kT(r, 0, 2)], scene: core('inlet') },
      { id: 'burner', part: 'burner', kv: (r) => [kT(r, 2, 4), kf(r)], scene: core('burner') },
      { id: 'nozzle', part: 'nozzle', kv: (r) => [kV(r)], scene: core('nozzle') },
      { id: 'casing', part: 'casing', scene: { focus: 'casing', explode: 0.6, view: 'below' } },
      { id: 'exploded', chip: 'Exploded', title: 'Exploded view', scene: { explode: 1 } },
    ] },
    { id: 'cycle', name: 'Cycle', items: [
      { id: 'thrust', title: 'Thrust', body: 'An engine pushes by throwing air backwards. It takes in air at the flight speed [[V0]] and sends it out faster, at [[V9]]. Per kilogram of air per second, thrust is the speed gained: $$\\frac{F}{\\dot m_0} = V_9 - V_0$$', real: 'In the real cycle the fuel\'s own mass leaves with the jet, 1 + [[f]] kilograms for each kilogram of air: $$\\frac{F}{\\dot m_0} = (1+f)\\,V_9 - V_0$$', kv: (r) => [kV(r), kF(r)], scene: {} },
      { id: 'stations', title: 'Stations', body: 'Points along an engine are numbered by a common convention: the [[stations]]. A ramjet uses four of them: 0, 2, 4 and 9.', kv: (r) => r.stations.map((s) => kTt(r, s)), scene: { inset: 'ts' } },
      { id: 'total', chip: 'Ram compression', title: 'Total temperature', body: 'Slowing air down heats it: kinetic energy becomes internal energy. The temperature the air reaches when brought to rest is the [[Tt:total temperature]]: $$T_t = T\\left(1+\\frac{\\gamma-1}{2}M^2\\right) = \\tau_r\\,T_0$$', real: 'In the real cycle the inlet keeps only [[pid:πd]] of the total pressure; above Mach 1 its shocks take more. The total temperature does not change: no work is done, only pressure is lost.', kv: (r) => [['T0', `${fq('T', r.T0)}`], ['[[tau_r:τr]]', fmt(r.tr, 3)], ['Tt2', `${fq('T', r.T[2] ?? 0)}`]], scene: { focus: 'inlet', inset: 'ts', lit: [0, 2] } },
      { id: 'heat', title: 'Heat addition', body: 'Burning fuel raises the total temperature from Tt2 to Tt4 at nearly constant pressure. The fuel needed per kilogram of air is $$f = \\frac{c_p\\,(T_{t4}-T_{t2})}{h_{PR}}$$', real: 'In the real cycle the burner releases [[etab:ηb]] of the fuel\'s energy, the hot gas has its own $c_{pt}$, and the fuel heats its own mass too: $$f = \\frac{\\tau_\\lambda - \\tau_r}{\\eta_b\\,h_{PR}/(c_{pc}\\,T_0) - \\tau_\\lambda}$$ with $\\tau_\\lambda = c_{pt}T_{t4}/(c_{pc}T_0)$. The burner also loses a little pressure: [[pib:πb]].', kv: (r) => [kT(r, 2, 4), kf(r)], scene: { focus: 'burner', inset: 'ts', lit: [2, 4] } },
      { id: 'expansion', title: 'Expansion', body: 'The nozzle turns the hot, pressurized gas back into speed. Because Tt4 is higher than Tt2, the gas leaves faster than it came in: $$\\frac{V_9}{V_0} = \\sqrt{\\frac{T_{t4}}{T_{t2}}}$$', real: 'In the real cycle the nozzle starts from less total pressure, after [[pid:πd]], [[pib:πb]] and its own [[pin:πn]], and expands a gas with $\\gamma_t$: $$\\frac{V_9^2}{2} = c_{pt}\\,T_{t9}\\left[1-\\left(\\frac{P_{t9}}{P_9}\\right)^{-(\\gamma_t-1)/\\gamma_t}\\right]$$', kv: (r) => [kV(r)], scene: { focus: 'nozzle', inset: 'ts', lit: [4, 9] } },
      { id: 'brayton', title: 'Brayton cycle', body: 'Compress, heat at constant pressure, expand: the [[brayton:Brayton cycle]]. Its [[etaT:thermal efficiency]] depends only on how much the air was compressed: $$\\eta_T = 1 - \\frac{1}{\\tau_r}$$', real: 'In the real cycle the losses keep [[etaT:ηT]] below that. It is measured from the jet, as the kinetic energy gained over the fuel energy: $$\\eta_T = \\frac{(1+f)\\,V_9^2 - V_0^2}{2\\,f\\,h_{PR}}$$', kv: (r) => [kEtaT(r)], scene: { inset: 'ts' } },
    ] },
    { id: 'perf', name: 'Performance', items: [
      { id: 'mach', title: 'Flight Mach', body: 'Too slow, and there is little compression. Too fast, and the air arrives so hot that little fuel can be added before Tt4. Specific thrust peaks in between, in the ideal cycle at $$\\tau_r = \\tau_\\lambda^{1/3}$$ At low speed a ramjet makes almost no thrust: a rocket booster or a turbojet has to get it moving.', kv: (r, _i, x) => [kOptM0(r, x), kF(r), kS(r)], scene: sweep('M0') },
      { id: 'efficiency', title: 'Efficiency', body: 'Thermal efficiency keeps rising with M0, since all compression comes from speed. [[etaP:Propulsive efficiency]] rises as V9 gets closer to V0.', kv: (r) => [kEtaT(r), kEtaP(r)], scene: sweep('M0', ['etaT', 'etaP']) },
      { id: 'tt4', title: 'Combustor temperature', body: 'A hotter [[Tt4]] puts more energy into each kilogram of air: more specific thrust, so a smaller engine for the same thrust. The limit is what the walls and the nozzle survive.', kv: (r) => [kF(r), kS(r)], scene: sweep('Tt4') },
    ] },
  ],
};
