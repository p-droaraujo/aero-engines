/**
 * UI strings. Long text (items, Theory, glossary) lives in Content.
 * The Portuguese file exports the same shape: `typeof en` makes a missing key a build error.
 */
export const en = {
  locale: 'en-US',
  lang: 'en',
  brand: 'Propulsion Lab',
  brandHome: 'Propulsion Lab, home',
  tabs: { theory: 'Theory', engines: 'Engines' },
  madeBy: 'made by',
  darkTheme: 'Dark theme',
  lens: 'Lens',
  items: 'Items',
  previous: 'Previous',
  next: 'Next',
  parameters: 'Parameters',
  view: 'View',
  resizeChart: 'Resize',
  xProfile: 'P-dro on X',
  source: 'Source code on GitHub',
  tools: { explode: 'Explode', casing: 'Casing', flow: 'Flow', grid: 'Grid', rotation: 'Rotation', recenter: 'Recenter' },
  noWebgl: 'WebGL is not available in this browser.',
  hud: (km: string) => `IDEAL CYCLE · ISA ${km} KM`,
  readouts: {
    F: '[[F:F/ṁ0, specific thrust]]',
    S: '[[S:S, fuel consumption]]',
    etaT: '[[etaT:ηT, thermal]]',
    etaP: '[[etaP:ηP, propulsive]]',
    V9: '[[V9:V9, jet]]',
  },
  copyLink: 'Copy link',
  copied: 'Copied',
  csv: 'CSV',
  ts: { title: 'T–s diagram', units: 'T [K] · s − s0 [J/(kg·K)]', aria: 'Temperature–entropy diagram of the current cycle' },
  station: 'Station',
  stationNames: { 0: 'free stream', 2: 'inlet exit', 3: 'compressor exit', 4: 'combustor exit', 5: 'turbine exit', 6: 'mixer exit', 7: 'afterburner exit', 9: 'nozzle exit', 13: 'fan exit', 19: 'fan nozzle exit' } as Record<number, string>,
  charts: {
    F: { t: 'Specific thrust F/ṁ0', u: 'N·s/kg' },
    S: { t: 'Fuel consumption S', u: 'mg/(N·s)' },
    etaT: { t: 'Thermal efficiency ηT', u: '%' },
    etaP: { t: 'Propulsive efficiency ηP', u: '%' },
  },
  vs: 'vs',
  against: 'against',
  noCycle: 'no cycle',
  axisLabel: { M0: 'M0', pic: 'πc', Tt4: 'Tt4', Tt7: 'Tt7', ab: 'AB', pif: 'πf', alpha: 'α', mix: 'MIX', tt: 'τt', etaProp: 'ηprop', h: 'h' } as Record<string, string>,
  theory: { title: 'Theory', lede: 'Ideal cycle analysis of jet engines.', sections: 'Sections', symbols: 'Symbols', sources: 'Sources' },
  error: { title: 'Something went wrong.', reload: 'Reload' },
  rows: { stages: 'Stages', stagesOnShaft: 'Stages on the shaft', peakM0: 'Peak at M0', peakPic: 'Peak at πc', offOn: 'off → on', peakPif: 'Peak at πf', bestAlpha: 'Lowest S at α', bypassShare: 'Thrust from the bypass', propShare: 'Thrust from the propeller', shaftPower: 'Shaft power', peakTt: 'Peak at τt' },
  notes: {
    noCompression: 'No compression · the compressor idles',
    stages: (n: number, nt: number) => `${n} compressor stage${n > 1 ? 's' : ''} · ${nt} turbine`,
    coreStages: (n: number) => (n === 0 ? 'The fan does all the compression' : `${n} core compressor stage${n > 1 ? 's' : ''} after the fan`),
  },
  remove: 'Remove',
  language: { title: 'Language', names: { en: 'English', pt: 'Portuguese' } as Record<string, string> },
};

/** Same shape for every language; plain strings widened so other languages can fill them. */
export type Strings = Widen<typeof en>;
type Widen<T> = T extends string ? string : T extends (...a: infer A) => infer R ? (...a: A) => Widen<R> : T extends object ? { [K in keyof T]: Widen<T[K]> } : T;
