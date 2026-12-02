import type { Engine, EngineId } from './types';
import { ramjet } from './engines/ramjet';
import { turbojet } from './engines/turbojet';

export * from './types';
export { GLOSSARY } from './glossary';
export { THEORY } from './theory';
export { SOURCES } from './sources';
export { MESSAGES } from './messages';

/** Registry: views ask for engines[id] and never know which engine they draw. */
export const ENGINES: Record<EngineId, Engine> = { ramjet, turbojet };
export const ENGINE_ORDER: EngineId[] = ['ramjet', 'turbojet'];
export const isEngineId = (x: string | undefined): x is EngineId => x !== undefined && (ENGINE_ORDER as string[]).includes(x);
