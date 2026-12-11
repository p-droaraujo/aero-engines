import type { Engine, EngineId } from './types';
import { ramjet } from './engines/ramjet';
import { turbojet } from './engines/turbojet';
import { turbofan } from './engines/turbofan';
import { turboprop } from './engines/turboprop';

export * from './types';
export { figuresOf, isFig, type FigKey } from './figures';
export { GLOSSARY } from './glossary';
export { THEORY } from './theory';
export { SOURCES } from './sources';
export { MESSAGES } from './messages';

/** Registry: views ask for engines[id] and never know which engine they draw. */
export const ENGINES: Record<EngineId, Engine> = { ramjet, turbojet, turbofan, turboprop };
export const ENGINE_ORDER: EngineId[] = ['ramjet', 'turbojet', 'turbofan', 'turboprop'];
export const isEngineId = (x: string | undefined): x is EngineId => x !== undefined && (ENGINE_ORDER as string[]).includes(x);
