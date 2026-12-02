import type { Messages } from './types';

/** Physics returns codes; these are the plain-language reasons. */
export const MESSAGES: Messages = {
  'compressor-too-hot': 'No cycle: the air leaves the compressor hotter than Tt4. Raise Tt4 or lower πc.',
  'ram-too-hot': 'No cycle: ram compression already heats the air past Tt4. Raise Tt4 or fly slower.',
  'turbine-work': 'No cycle: the turbine cannot supply the work the compression needs. Lower πc or M0 (in a turbofan, also πf or α).',
  'no-thrust': 'No thrust: the jet is not faster than the flight (V9 ≤ V0).',
  'afterburner-cold': 'No cycle: Tt7 is not above the turbine exit temperature, so the afterburner has nothing to heat. Raise Tt7.',
  'mixer-pressure': 'No cycle: the bypass air cannot reach the pressure of the core gas, so the streams cannot mix. Raise πf or lower πc.',
  'at-rest': 'No thrust: at rest and with no compressor, nothing compresses the air.',
};
