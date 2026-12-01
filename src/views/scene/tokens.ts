import * as THREE from 'three';

/**
 * Engine colors come from CSS variables (F9). The engine is an object, not UI: a hidden probe
 * carries the engine palette — the paper model in the light theme, mid-gray parts in the dark one.
 */
const KEYS = ['paper', 'line', 'line-2', 'ink', 'ink-3', 'signal', 'cold', 'mid', 'hot', 'm-static', 'm-stator', 'm-rotor', 'm-dark'] as const;
export type TokenKey = (typeof KEYS)[number];
export type Tokens = Record<TokenKey, THREE.Color>;

let probe: HTMLDivElement | null = null;

export function readTokens(dark: boolean): Tokens {
  if (!probe) {
    probe = Object.assign(document.createElement('div'), { hidden: true, className: 'probe' });
    probe.dataset.theme = 'light';
    document.body.appendChild(probe);
  }
  probe.dataset.engine = dark ? 'gray' : 'light';
  const cs = getComputedStyle(probe);
  return Object.fromEntries(KEYS.map((k) => [k, new THREE.Color(cs.getPropertyValue(`--${k}`).trim())])) as Tokens;
}

/** Temperature tint: cold blue → paper → hot orange over 200 … 2,000 K. */
export function tempColor(tok: Tokens, T: number, out = new THREE.Color()): THREE.Color {
  const t = Math.min(1, Math.max(0, (T - 200) / 1800));
  return t < 0.3 ? out.copy(tok.cold).lerp(tok.mid, t / 0.3) : out.copy(tok.mid).lerp(tok.hot, (t - 0.3) / 0.7);
}
