/**
 * UI strings. Long text (items, Theory, glossary) lives in Content.
 * The Portuguese file exports the same shape: `typeof en` makes a missing key a build error.
 */
export const en = {
  locale: 'en-US',
  lang: 'en',
  brand: 'Propulsion Lab',
  brandHome: 'Propulsion Lab, home',
  tabs: { theory: 'Theory', engines: 'Engines', compare: 'Compare' },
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
  rows: { stages: 'Stages', stagesOnShaft: 'Stages on the shaft', peakM0: 'Peak at M0', peakPic: 'Peak at πc', offOn: 'off → on', peakPif: 'Peak at πf', bestAlpha: 'Lowest S at α', bypassShare: 'Thrust from the bypass', propShare: 'Thrust from the propeller', shaftPower: 'Shaft power', peakTt: 'Peak at τt', idleStage: '1, idle' },
  notes: {
    noCompression: 'No compression · the compressor idles',
    stages: (n: number, nt: number) => `${n} compressor stage${n > 1 ? 's' : ''} · ${nt} turbine`,
    coreStages: (n: number) => (n === 0 ? 'The fan does all the compression' : `${n} core compressor stage${n > 1 ? 's' : ''} after the fan`),
  },
  remove: 'Remove',
  typeValue: 'Type a value',
  compare: {
    flight: 'Flight',
    lenses: {
      map: { name: 'Map', title: 'Thrust and fuel', body: 'More thrust from each kilogram of air costs more fuel for each newton: a small, fast engine sits right and up, a large, frugal one left and down. Each curve sweeps an engine over πc, or α for the turbofan. The turboprop is left out: its ṁ0 counts only the core air, not the air its propeller moves.' },
      mach: { name: 'Mach', title: 'Flight Mach', body: 'The faster the flight, the more the inlet compresses. The turboprop stops at Mach 0.9, where its propeller loses efficiency; past Mach 2–3 the turbojet fades and the ramjet takes over. The turboprop appears only in fuel consumption, which counts newtons, whatever moves the air.' },
      eta: { name: 'η', title: 'Where efficiency comes from', body: 'η0 = ηT·ηP; each dashed curve joins equal η0. The same core gives the turbofan the same ηT as the turbojet: it wins on ηP, by pushing more air more slowly.' },
    },
    about: 'About this chart',
    axes: {
      F: 'F/ṁ0, specific thrust [N·s/kg] →', S: '↑ S, fuel consumption [mg/(N·s)]',
      etaP: 'ηP, propulsive →', etaT: '↑ ηT, thermal',
      M0: 'M0, flight Mach →', Fm: '↑ F/ṁ0 [N·s/kg]', Sm: '↑ S [mg/(N·s)]', Ft: 'Specific thrust', St: 'Fuel consumption',
    },
    engine: 'Engine',
    show: 'Show', hide: 'Hide',
    flies: (a: string, b: string) => `flies from M0 ${a} to ${b}`,
    meet: 'Ramjet = turbojet at πc 1',
    asSet: 'as set',
    none: 'No design choices of its own: the flight condition sets it all.',
    aria: 'Comparison of the engines',
  },
  language: { title: 'Language', names: { en: 'English', pt: 'Portuguese' } as Record<string, string> },
};

/** Same shape for every language; plain strings widened so other languages can fill them. */
export type Strings = Widen<typeof en>;
type Widen<T> = T extends string ? string : T extends (...a: infer A) => infer R ? (...a: A) => Widen<R> : T extends object ? { [K in keyof T]: Widen<T[K]> } : T;
