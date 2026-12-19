import type { CycleMode, Engine, FlyInputs, Inputs } from '../content';
import { airFlow, flightTt7, solve, TT4_IDLE } from './cycle';

/** The curves of an engine in flight. SI values; null where the engine does not run or gives no thrust. */

export interface FlightPt {
  M0: number; h: number; Tt4: number; Tt7: number;
  /** thrust, N; null with no cycle */
  F: number | null;
  S: number | null;
  pic: number;
  /** corrected air flow over the design one; null with no cycle */
  mc2: number | null;
}

const N = 60;
const steps = (a: number, b: number, n = N): number[] => Array.from({ length: n + 1 }, (_, k) => a + ((b - a) * k) / n);

export function flightPoint(e: Engine, i: Inputs, m: CycleMode, f: FlyInputs): FlightPt {
  const { results: r, op } = solve(e, i, m, f);
  return {
    M0: f.M0, h: f.h, Tt4: op?.Tt4 ?? f.Tt4, Tt7: flightTt7(i, f),
    F: r.ok ? airFlow(i, op) * r.F : null, S: r.ok ? r.S : null, pic: op?.pic ?? i.pic ?? 1, mc2: r.ok ? (op?.mc2 ?? 1) : null,
  };
}

/** Altitudes drawn behind the current one, km. */
export const LEVELS = [0, 5, 10, 15, 20];

/** Thrust and fuel consumption against flight Mach at the current throttle: the current altitude (first) and the levels around it. */
export function envelope(e: Engine, i: Inputs, m: CycleMode, f: FlyInputs, M0: [number, number]): { h: number; pts: FlightPt[] }[] {
  return [f.h, ...LEVELS.filter((h) => Math.abs(h - f.h) >= 1.5)].map((h) => ({ h, pts: steps(...M0).map((x) => flightPoint(e, i, m, { ...f, h, M0: x })) }));
}

/** The throttle moved at the current flight: the dry engine and, where there is an afterburner, its Tt7 over the current throttle. */
export function throttle(e: Engine, i: Inputs, m: CycleMode, f: FlyInputs): { dry: FlightPt[]; wet: FlightPt[] } {
  const dry = steps(TT4_IDLE, i.Tt4).map((Tt4) => flightPoint(e, i, m, { ...f, Tt4, Tt7: 0 }));
  if (i.ab !== 1) return { dry, wet: [] };
  // what reaches the flame: the turbine exit, or the mixed stream
  const { T } = solve(e, i, m, { ...f, Tt7: 0 }).results, cold = T[6] ?? T[5] ?? i.Tt7!;
  return { dry, wet: cold < i.Tt7! ? steps(cold + 1, i.Tt7!).map((Tt7) => flightPoint(e, i, m, { ...f, Tt7 })) : [] };
}

/** πc against corrected air flow: as the throttle moves at this flight, and as the flight Mach moves at this altitude and throttle. */
export function operating(e: Engine, i: Inputs, m: CycleMode, f: FlyInputs, M0: [number, number]): { throttle: FlightPt[]; mach: FlightPt[] } {
  return {
    throttle: steps(TT4_IDLE, i.Tt4).map((Tt4) => flightPoint(e, i, m, { ...f, Tt4, Tt7: 0 })),
    mach: steps(...M0).map((x) => flightPoint(e, i, m, { ...f, M0: x, Tt7: 0 })),
  };
}
