import type { Figures } from '../physics';
import type { Control, EngineId, InputKey, Inputs } from './types';

/**
 * The component figures of the real cycle as controls: the Components group of the panel, in Real mode only.
 * Their values live with the engine's inputs, so the link, the pin and Compare carry them like any input;
 * a link writes only those that differ from the engine's typical figures.
 */
export type FigKey = 'pid' | 'ec' | 'ef' | 'pib' | 'etab' | 'et' | 'etL' | 'etam' | 'etg' | 'pin' | 'pifn' | 'piM' | 'M6' | 'piAB' | 'etaAB';

const eff = { min: 0.8, max: 1, step: 0.005, digits: 3, fig: true as const };
const loss = { min: 0.85, max: 1, step: 0.005, digits: 3, fig: true as const };
const sep = (i: Inputs) => i.mix !== 1, mixed = (i: Inputs) => i.mix === 1;

/** In flow order. Ids not listed for an engine do not exist on it. */
const ALL: (Control & { k: FigKey; on: EngineId[] })[] = [
  { k: 'pid', label: '[[pid:Inlet πd]]', ...loss, on: ['ramjet', 'turbojet', 'turbofan', 'turboprop'] },
  { k: 'ef', label: '[[ef:Fan ef]]', ...eff, on: ['turbofan'] },
  { k: 'ec', label: '[[ec:Compressor ec]]', ...eff, on: ['turbojet', 'turbofan', 'turboprop'] },
  { k: 'pib', label: '[[pib:Burner πb]]', ...loss, on: ['ramjet', 'turbojet', 'turbofan', 'turboprop'] },
  { k: 'etab', label: '[[etab:Burner ηb]]', ...eff, on: ['ramjet', 'turbojet', 'turbofan', 'turboprop'] },
  { k: 'et', label: '[[et:Turbine et]]', ...eff, on: ['turbojet', 'turbofan', 'turboprop'] },
  { k: 'etL', label: '[[etL:Power turbine etL]]', ...eff, on: ['turboprop'] },
  { k: 'etam', label: '[[etam:Shaft ηm]]', ...eff, on: ['turbojet', 'turbofan', 'turboprop'] },
  { k: 'etg', label: '[[etg:Gearbox ηg]]', ...eff, on: ['turboprop'] },
  { k: 'piM', label: '[[piM:Mixer πM]]', ...loss, on: ['turbofan'], when: mixed },
  { k: 'M6', label: '[[M6:Mixer Mach M6]]', min: 0.1, max: 0.8, step: 0.01, digits: 2, fig: true, on: ['turbofan'], when: mixed },
  { k: 'piAB', label: '[[piAB:Afterburner πAB]]', ...loss, on: ['turbojet', 'turbofan'], adds: 'ab' },
  { k: 'etaAB', label: '[[etaAB:Afterburner ηAB]]', ...eff, on: ['turbojet', 'turbofan'], adds: 'ab' },
  { k: 'pin', label: '[[pin:Nozzle πn]]', ...loss, on: ['ramjet', 'turbojet', 'turbofan', 'turboprop'] },
  { k: 'pifn', label: '[[pifn:Fan nozzle πfn]]', ...loss, on: ['turbofan'], when: sep },
];

/** An engine's figure controls, fresh objects (each engine translates its own labels). */
export const figControls = (id: EngineId): Control[] => ALL.filter((c) => c.on.includes(id)).map(({ on: _on, ...c }) => ({ ...c }));

/** The engine's typical figures as input values. */
export const figDefaults = (id: EngineId, f: Figures): Partial<Inputs> =>
  Object.fromEntries(ALL.filter((c) => c.on.includes(id)).map((c) => [c.k, f[c.k]]));

/** The figures a cycle runs with: the engine's typical ones, with the inputs' values over them. */
export function figuresOf(base: Figures, i: Inputs): Figures {
  const out = { ...base };
  for (const c of ALL) { const v = i[c.k as InputKey]; if (v !== undefined) out[c.k] = v; }
  return out;
}

export const isFig = (k: InputKey): k is FigKey => ALL.some((c) => c.k === k);
