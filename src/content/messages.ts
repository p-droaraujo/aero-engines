import type { Messages } from './types';

/** Physics returns codes; these are the plain-language reasons (F4.3). */
export const MESSAGES: Messages = {
  'compressor-too-hot': 'No cycle: the air leaves the compressor hotter than Tt4. Raise Tt4 or lower πc.',
  'ram-too-hot': 'No cycle: ram compression already heats the air past Tt4. Raise Tt4 or fly slower.',
  'turbine-work': 'No cycle: the turbine cannot drive the compressor. Lower πc or M0.',
  'no-thrust': 'No thrust: the jet is not faster than the flight (V9 ≤ V0).',
  'at-rest': 'No thrust: at rest and with no compressor, nothing compresses the air.',
};
