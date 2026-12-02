import type { Source } from './types';

/** Listed once, at the end of Theory. */
export const SOURCES: Source[] = [
  {
    ref: 'Mattingly, J. D. _Elements of Gas Turbine Propulsion_. McGraw-Hill, 1996.',
    what: [
      ['Thrust equation', 'Sec. 4-2'],
      ['Thermal, propulsive and overall efficiency', 'Sec. 1-4, 4-3'],
      ['Brayton cycle', 'Sec. 4-5'],
      ['Total temperature and pressure, station notation, τ and π ratios', 'Sec. 5-2'],
      ['Assumptions of the ideal cycle', 'Sec. 5-5'],
      ['Ideal ramjet and its optimum Mach number', 'Sec. 5-6'],
      ['Ideal turbojet and its optimum compressor pressure ratio', 'Sec. 5-7'],
      ['Ideal turbojet with afterburner, ideal turbofan with separate and mixed exhausts, ideal turboprop', 'ch. 5'],
      ['Engine components', 'Sec. 4-4, ch. 10'],
      ['Pressure ratio of one compressor stage', 'p. 357, Sec. 9-3'],
      ['Standard atmosphere', 'Sec. 1-3'],
    ],
  },
  {
    ref: 'NASA Glenn Research Center. _Beginner’s Guide to Propulsion_.',
    url: 'https://www.grc.nasa.gov/www/k-12/airplane/bgp.html',
    what: [['Introductory explanations of thrust and engine parts', '']],
  },
];
