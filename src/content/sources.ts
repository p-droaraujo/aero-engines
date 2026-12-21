import type { Source } from './types';

/** Listed once, at the end of Theory. Each row: the claim, then where the source says it. */
export const SOURCES: Source[] = [
  {
    ref: 'Mattingly, J. D. _Elements of Gas Turbine Propulsion_. McGraw-Hill, 1996.',
    what: [
      ['Thrust equation', 'Sec. 4-2'],
      ['Thermal, propulsive and overall efficiency', 'Sec. 1-4, 4-3'],
      ['Brayton cycle', 'Sec. 4-5'],
      ['Total temperature and pressure, station notation, τ and π ratios', 'Sec. 5-2'],
      ['Assumptions of the ideal cycle', 'Sec. 5-5'],
      ['Gas properties and fuel heating value of the examples: γ = 1.4, cp = 1.004 kJ/(kg·K), hPR = 42,800 kJ/kg', 'Example 5-1'],
      ['Ideal ramjet and its optimum Mach number', 'Sec. 5-6'],
      ['Ramjet: air slowed for combustion at low subsonic speed', 'Sec. 1-4'],
      ['Ideal turbojet and its optimum compressor pressure ratio', 'Sec. 5-7'],
      ['Ideal turbojet with afterburner and its optimum compressor pressure ratio', 'Sec. 5-8'],
      ['Ideal turbofan with separate exhausts', 'Sec. 5-9'],
      ['Optimum bypass ratio, V9 = (V19 + V0)/2', 'Sec. 5-10'],
      ['Optimum fan pressure ratio, V9 = V19', 'Sec. 5-11'],
      ['Ideal mixed-flow turbofan with afterburning', 'Sec. 5-12'],
      ['Ideal turboprop, its optimum power split and its limit near Mach 0.7', 'Sec. 5-13'],
      ['Component figures of the real cycle and their typical values (level of technology 4)', 'Sec. 6-8, Table 6-2'],
      ['Real turbojet, with and without afterburner, and the ram recovery of a supersonic inlet', 'Sec. 7-2, 7-3, Example 7-1'],
      ['Real turbofan, separate and mixed exhausts, and the constant-area mixer', 'Sec. 7-4, 7-6, Examples 7-6, 7-10'],
      ['Real turboprop and its optimum turbine expansion', 'Sec. 7-7, Example 7-12'],
      ['Off-design turbojet, with and without afterburner: matching, air flow and limits', 'Sec. 8-2 to 8-4, Examples 8-3, 8-6, 8-7'],
      ['Off-design turbofan with separate exhausts: two shafts, bypass ratio and fan', 'Sec. 8-5, Example 8-8'],
      ['Off-design mixed turbofan with afterburner: the mixer, the nozzle and their balance', 'Sec. 8-6, Example 8-10'],
      ['Off-design turboprop: gas generator, free power turbine and propeller', 'Sec. 8-7, Example 8-11'],
      ['Propeller efficiency near Mach 0.7', 'Sec. 8-7'],
      ['Engine components', 'Sec. 4-4, ch. 9, 10'],
      ['Afterburner parts: spray bars, flameholders, liner, variable-area nozzle', 'Sec. 10-8'],
      ['Pressure ratio of one compressor stage', 'Sec. 6-5, pp. 357–358'],
      ['Standard atmosphere', 'Sec. 1-3, App. A'],
    ],
  },
  {
    ref: 'NASA Glenn Research Center. _Beginner’s Guide to Propulsion_.',
    url: 'https://www.grc.nasa.gov/www/k-12/airplane/bgp.html',
    what: [
      ['Introductory explanations of thrust and engine parts', ''],
      ['Afterburner: more thrust for much more fuel; the nozzle area must grow', 'Afterburning Jet Thrust'],
      ['Ramjet: no thrust at rest, combustion at subsonic speed', 'Ramjet Propulsion'],
      ['Turboprop: power turbine, gearbox, low-speed use', 'Turboprop Engine'],
      ['Fighters use afterburners on low-bypass turbofans', 'Beginner’s Guide to Propulsion'],
    ],
  },
  {
    ref: 'NOAA, NASA and USAF. _U.S. Standard Atmosphere, 1976_. 1976.',
    url: 'https://ntrs.nasa.gov/citations/19770009539',
    what: [['ISA: 216.65 K from 11 to 20 km, sound speed 295.07 m/s there', 'Part 4, tables']],
  },
  {
    ref: 'ASTM International. _Standard Specification for Aviation Turbine Fuels_, D1655.',
    what: [['Net heat of combustion of Jet A and Jet A-1: at least 42.8 MJ/kg', 'Table 1']],
  },
  {
    ref: 'SAE International. _Aircraft Propulsion System Performance Station Designation_. AS755G, 2024.',
    what: [['Industry standard for station numbering', '']],
  },
  {
    ref: 'Turboprop reduction gearboxes. FAA type certificate data sheets E4EA (PT6A) and A41NM (Jetstream 4101, TPE331-14), and an FAA document on the Allison 501-D13, the civil T56 (faa.gov/sites/faa.gov/files/DC250_new7572.pdf).',
    what: [
      ['PT6A-20A, -27, -28, -34: reduction gear ratio 0.0668:1 and 0.0663:1, about 15 to 1', 'TCDS E4EA'],
      ['T56 (501-D13): reduction gear ratio 13.54:1', 'FAA 501-D13 document'],
      ['TPE331-14GR, -14HR: reduction gear ratio 22.97:1 and 22.93:1', 'TCDS A41NM'],
    ],
  },
  {
    ref: 'Turboprop propellers. FAA propeller type certificate data sheets P8BO (Hamilton Sundstrand 568F) and P7NE (Hamilton Sundstrand 14SF).',
    what: [
      ['568F: six blades; fitted to the ATR 42-500 and ATR 72-212A', 'TCDS P8BO'],
      ['14SF: four blades; fitted to the Dash 8-100, -200 and -300', 'TCDS P7NE'],
    ],
  },
  {
    ref: 'ICAO Aircraft Engine Emissions Databank, issue 32B. EASA, 11 November 2026.',
    url: 'https://www.easa.europa.eu/en/domains/environment/icao-aircraft-engine-emissions-databank',
    what: [['Bypass ratio of current airliner turbofans: 4.7 (PW4056) to 12.3 (PW1127G-JM)', 'Gaseous Emissions and Smoke']],
  },
  {
    ref: 'Daggett, D. L., Brown, S. T. and Kawai, R. T. _Ultra-Efficient Engine Diameter Study_. NASA/CR-2003-212309, 2003.',
    url: 'https://ntrs.nasa.gov/citations/20030061085',
    what: [['Fan pressure ratio of current-technology airliner engines: 1.46 to 1.6', 'p. 50']],
  },
  {
    ref: 'Hughes, C. E., Van Zante, D. E. and Heidmann, J. D. _Aircraft Engine Technology for Green Aviation to Reduce Fuel Burn_. NASA/TM-2013-217690, 2013.',
    url: 'https://ntrs.nasa.gov/citations/20140003870',
    what: [['Geared turbofan: bypass ratio 12 or more, fan pressure ratio 1.3 to 1.4', 'p. 4']],
  },
  {
    ref: 'Purdue University, School of Aeronautics and Astronautics. _F100 Family (Pratt & Whitney)_.',
    url: 'https://engineering.purdue.edu/AAE/research/propulsion/Info/flow/jets/tfans/f100',
    what: [['Fighter turbofan: F100-220 bypass ratio 0.6, F100-229 0.35', 'Engine statistics']],
  },
  {
    ref: 'Cherry, D. G., Gay, C. H. and Lenahan, D. T. _Energy Efficient Engine: Low Pressure Turbine Test Hardware Detailed Design Report_. NASA CR-167956, 1982.',
    url: 'https://ntrs.nasa.gov/citations/19850002686',
    what: [['Turbine case cooled with fan air so the case shrinks and the tip clearance closes', 'Active clearance control']],
  },
  {
    ref: 'Ruiz, R., Albers, B., Sak, W., Seitzer, K. and Steinetz, B. M. _Benefits of Improved HP Turbine Active Clearance Control_. NASA/CP-2007-214995/VOL1, 2007.',
    url: 'https://ntrs.nasa.gov/citations/20080003837',
    what: [['High-pressure turbine case cooled with engine bleed air to close the tip clearance', 'p. 109']],
  },
];
