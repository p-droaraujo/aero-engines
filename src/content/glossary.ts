import { STAGE_PR, compressorStages } from '../physics';
import type { Term } from './types';

/**
 * Every concept on screen is defined where it appears (F10). Terms with `tag` name a sub-part of
 * the 3D model and light it on hover; the others are listed in Theory › Symbols.
 */
export const GLOSSARY: Record<string, Term> = {
  igv: { name: 'Inlet guide vanes', def: 'Fixed vanes ahead of the first rotor. They give the air the right angle to enter the blades.', tag: true },
  rotor: { name: 'Rotor', def: 'A row of blades fixed to the shaft, spinning. It pushes the air and raises its speed and pressure.', tag: true },
  stator: { name: 'Stator', def: 'A row of vanes fixed to the casing, not spinning. It slows the air leaving the rotor, turning speed into pressure, and lines it up for the next rotor.', tag: true },
  diffuser: { name: 'Diffuser', def: 'A widening duct after the compressor. It slows the air so the flame is not blown out.', tag: true },
  liner: { name: 'Combustor liner', def: 'The inner wall where burning happens. Cooler air flowing outside it keeps it alive.', tag: true },
  swirler: { name: 'Swirler', def: 'Vanes at the combustor entry that spin the air. The swirl creates a recirculation zone where the flame stays lit even with fast air.', tag: true },
  dilution: { name: 'Dilution holes', def: 'Holes in the liner that let cooler air in. It mixes with the gas and brings it down to what the turbine can take (Tt4).', tag: true },
  fuelnozzle: { name: 'Fuel nozzles', def: 'They atomize the fuel inside the combustor, next to the swirlers.', tag: true },
  ngv: { name: 'Nozzle guide vanes', def: 'Fixed vanes ahead of the turbine rotor. They speed the gas up and aim it at the blades.', tag: true },
  turbrotor: { name: 'Turbine rotor', def: 'Blades on a disc fixed to the shaft. The gas pushes them and turns the shaft.', tag: true },
  bearing: { name: 'Bearing', def: 'Holds the spinning shaft with little friction.', tag: true },
  gearbox: { name: 'Accessory gearbox', def: 'Gears driven by the engine shaft. They run the fuel pump, the oil pump, the generator and the starter.', tag: true },
  egt: { name: 'EGT probes', def: 'Thermocouples at the turbine exit. Pilots watch this temperature to avoid overheating the engine.', tag: true },
  cone: { name: 'Tail cone', def: 'The center body that guides the gas smoothly after the turbine.', tag: true },
  nozzle: { name: 'Converging nozzle', def: 'A narrowing duct that speeds the gas up to the exit.', tag: true },
  spike: { name: 'Inlet spike', def: 'The cone in front of the inlet. At supersonic speed its shock waves slow and compress the air before it enters.', tag: true },
  fuelinjector: { name: 'Spray bars', def: 'Radial tubes with small holes that spray fuel across the airflow.', tag: true },
  flameholder: { name: 'Flameholder', def: 'V-shaped rings across the flow. Behind them the gas slows and recirculates, so the flame can stay lit in fast air.', tag: true },
  cdnozzle: { name: 'Converging–diverging nozzle', def: 'It narrows to a throat, where the gas reaches Mach 1, then widens so the gas keeps accelerating past the speed of sound.', tag: true },
  mount: { name: 'Mounts', def: 'Where the engine attaches to the aircraft.', tag: true },
  igniter: { name: 'Igniter', def: 'A spark plug in the combustor, used at start. After that the flame keeps itself going.', tag: true },
  manifold: { name: 'Fuel manifold', def: 'A ring-shaped pipe that feeds fuel to every injector.', tag: true },
  pic: { name: 'Compressor pressure ratio πc', def: `Total pressure at the compressor exit divided by the one at its entry: πc = pt3 / pt2. Each axial stage gives about ${STAGE_PR}×, so πc = 10 needs about ${compressorStages(10)} stages.` },
  Tt: { name: 'Total temperature Tt', def: 'The temperature the gas would reach if brought to rest without losses. It includes the energy of motion.' },
  tau_r: { name: 'Ram temperature ratio τr', def: 'How much flight speed alone raises the total temperature: τr = Tt0 / T0 = 1 + (γ − 1)/2 · M0².' },
  stations: { name: 'Stations', def: 'Numbered points along the engine: 0 free stream · 2 compressor entry · 3 compressor exit · 4 turbine entry · 5 turbine exit · 9 nozzle exit.' },
  h: { name: 'Altitude h', def: 'Height in the standard atmosphere. It sets the free-stream temperature T0: it falls 6.5 K per km up to 11 km, then stays at 216.65 K up to 20 km.' },
  M0: { name: 'Flight Mach M0', def: 'Flight speed divided by the speed of sound in the free stream. At 11 km, sound travels at about 295 m/s.' },
  Tt4: { name: 'Tt4', def: 'Total temperature at the turbine entry (the combustor exit). Limited by what the materials survive, it is the cycle’s main throttle.' },
  V0: { name: 'V0, flight speed', def: 'Speed of the air arriving at the engine: V0 = M0 · a0.' },
  V9: { name: 'V9, jet speed', def: 'Speed of the gas leaving the nozzle. The more V9 exceeds V0, the more thrust.' },
  f: { name: 'Fuel–air ratio f', def: 'Kilograms of fuel burned per kilogram of air through the engine.' },
  F: { name: 'Specific thrust F/ṁ0', def: 'Thrust per kg/s of air through the engine. Higher means a smaller engine for the same thrust.' },
  S: { name: 'Specific fuel consumption S', def: 'Fuel burned per unit of thrust. Lower is better.' },
  etaT: { name: 'Thermal efficiency ηT', def: 'Share of the fuel energy that becomes kinetic energy of the gas.' },
  etaP: { name: 'Propulsive efficiency ηP', def: 'Share of the jet’s kinetic energy that becomes thrust work. It falls when V9 is much larger than V0.' },
  brayton: { name: 'Brayton cycle', def: 'Compress, heat at constant pressure, expand, reject heat at constant pressure. The ideal cycle of every jet engine.' },
  ts: { name: 'T–s diagram', def: 'Temperature against entropy. Ideal compression and expansion are vertical lines; heating at constant pressure is a rising curve.' },
};
