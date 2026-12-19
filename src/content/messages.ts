import type { Messages } from './types';

/** Physics returns codes; these are the plain-language reasons. */
export const MESSAGES: Messages = {
  'compressor-too-hot': 'No cycle: the air leaves the compressor hotter than Tt4. Raise Tt4 or lower πc.',
  'ram-too-hot': 'No cycle: ram compression already heats the air past Tt4. Raise Tt4 or fly slower.',
  'turbine-work': 'No cycle: the turbine cannot supply the work the compression needs. Lower πc or M0 (in a turbofan, also πf or α).',
  'no-thrust': 'No thrust: the jet is not faster than the flight (V9 ≤ V0).',
  'afterburner-cold': 'No cycle: Tt7 is not above the turbine exit temperature, so the afterburner has nothing to heat. Raise Tt7.',
  'mixer-pressure': 'No cycle: the turbine cannot bring the core gas down to the bypass pressure and still pay for the compression, so the streams cannot mix. Lower πf or raise πc.',
  'no-shaft-power': 'No power for the propeller: the turbine stops where the compressor alone is paid. Lower τt.',
  'exhaust-pressure': 'No cycle: the turbines expand the gas below ambient pressure, so it cannot leave the nozzle. Raise τt.',
  'mixer-sonic': 'No cycle: the flow through the mixer would reach the speed of sound. Lower M6, which makes the mixer larger.',
  'no-bypass': 'At the mixer, the core\'s pressure is above the fan\'s: the bypass air cannot enter. Lower Tt4 or fly faster.',
  'below-idle': 'The throttle is too low: the turbine cannot keep this engine turning. Raise Tt4 or fly faster.',
  'low-compression': 'With πc this low, the engine cannot hold its speed in flight. Go back to the design and raise πc.',
  'nozzle-pressure': 'No cycle: the gas reaches the nozzle below ambient pressure, so it cannot leave. Raise Tt4 or lower the work the turbine drives; with πc near 1, raise πc.',
  'at-rest': 'No thrust: at rest and with no compressor, nothing compresses the air.',
};
