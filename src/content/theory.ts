import type { TheorySection } from './types';

/* Theory: one page, no course and no progress. Strings use the same marks as the engines ([[term]], $math$). */
export const THEORY: TheorySection[] = [
  { id: 'thrust', title: 'Thrust', body: [
    'A jet engine pushes the aircraft by throwing air backwards. Air enters at the flight speed [[V0]] and leaves at the jet speed [[V9]]. The force is the momentum the air gains each second: $$F = \\dot m_0\\,(V_9 - V_0)$$',
    'This form assumes the nozzle expands the gas to the outside pressure and that the fuel adds negligible mass. Divided by the air flow, it gives the number engines are compared by, [[F:specific thrust]]: $$\\frac{F}{\\dot m_0} = V_9 - V_0$$',
    'The cycle sets the thrust per kilogram per second. The air flow $\\dot m_0$ sets the engine size, and with it the absolute thrust.',
  ], see: [['ramjet/cycle/thrust', 'Thrust on the ramjet']] },
  { id: 'stations', title: 'Stations', body: [
    'Points along an engine are numbered by a common convention (the industry standard is SAE AS755), so a symbol means the same place in every engine. A subscript t marks a total quantity: $T_{t4}$ is the total temperature at station 4.',
    { head: ['Station', 'Where'], table: [['0', 'Free stream, ahead of the engine'], ['2', 'Inlet exit, compressor entry'], ['3', 'Compressor exit, combustor entry'], ['4', 'Combustor exit, turbine entry'], ['5', 'Turbine exit'], ['6', 'Mixer exit (mixed turbofan; 6A in Mattingly)'], ['7', 'Afterburner exit'], ['9', 'Nozzle exit'], ['13', 'Fan exit, bypass stream'], ['19', 'Fan nozzle exit']] },
    'A ramjet has no compressor and no turbine, so it skips 3 and 5. Stations 6, 7, 13 and 19 appear only in engines that have a mixer, an afterburner or a fan.',
  ], see: [['ramjet/cycle/stations', 'Stations on the ramjet'], ['turbojet/anatomy/overview', 'Turbojet parts']] },
  { id: 'total', title: 'Total temperature and pressure', body: [
    'Moving air carries kinetic energy. Brought to rest without losses, that energy becomes heat: the [[Tt:total temperature]] is the temperature the gas reaches then. $$T_t = T\\left(1 + \\frac{\\gamma-1}{2}M^2\\right)$$',
    'Total pressure follows from the isentropic relation: $$\\frac{P_t}{P} = \\left(\\frac{T_t}{T}\\right)^{\\gamma/(\\gamma-1)}$$',
    'In the free stream, the rise from flight speed alone is the ram ratio [[tau_r:τr]]. At Mach 2 and {{h:11:0}} it takes the air from {{T:217}} to {{T:390}} before any part of the engine does work. $$\\tau_r = \\frac{T_{t0}}{T_0} = 1 + \\frac{\\gamma-1}{2}M_0^2$$',
  ], see: [['ramjet/cycle/total', 'Ram compression on the ramjet']] },
  { id: 'brayton', title: 'The Brayton cycle', body: [
    'Every jet engine runs the same four processes. In the ideal cycle, compression and expansion lose nothing: they are isentropic.',
    { head: ['Process', 'Where it happens'], table: [['Compression', '0 → 2 → 3: ram in the inlet, then the compressor'], ['Heat addition', '3 → 4: the combustor, at constant pressure'], ['Expansion', '4 → 5 → 9: the turbine, then the nozzle'], ['Heat rejection', '9 → 0: the hot jet cools in the atmosphere, at constant pressure']] },
    'On a [[ts:T–s diagram]], isentropic steps are vertical lines and constant-pressure heating is a rising curve. The area the cycle encloses is the net work per kilogram of air.',
    'In the ideal cycle, thermal efficiency depends only on the total temperature ratio of the compression. For a ramjet, $\\tau_c = 1$. $$\\eta_T = 1 - \\frac{1}{\\tau_r\\,\\tau_c}$$',
  ], see: [['ramjet/cycle/brayton', 'Brayton on the ramjet'], ['turbojet/cycle/brayton', 'Brayton on the turbojet']] },
  { id: 'heat', title: 'Fuel and heat', body: [
    'The combustor raises the total temperature to [[Tt4]], the hottest point of the cycle and its main design limit. The energy balance gives the [[f:fuel–air ratio]], with $h_{PR}$ the heating value of the fuel ({{H:42.8}}, the least net heat of combustion Jet A and Jet A-1 may have): $$f = \\frac{c_p\\,(T_{t4}-T_{t3})}{h_{PR}}$$',
    'Cycle analysis measures Tt4 against the free stream. This ratio says how much energy the engine can put into each kilogram of air: $$\\tau_\\lambda = \\frac{T_{t4}}{T_0}$$',
    'In a turbojet, the turbine then takes exactly the work the compressor needs: $$T_{t4}-T_{t5} = T_{t3}-T_{t2}$$',
  ], see: [['ramjet/cycle/heat', 'Heat addition on the ramjet'], ['turbojet/cycle/turbine', 'Turbine on the turbojet']] },
  { id: 'efficiency', title: 'Efficiency and fuel consumption', body: [
    'Fuel becomes thrust in two steps, and each has an efficiency. [[etaT:Thermal efficiency]] is the share of the fuel energy that becomes kinetic energy of the gas. [[etaP:Propulsive efficiency]] is the share of that kinetic energy that becomes thrust work: $$\\eta_P = \\frac{2}{1 + V_9/V_0}$$',
    'A fast jet gives a lot of thrust per kilogram of air but leaves energy behind in the wake. A large, slow jet is more efficient, which is why airliners use turbofans. The overall efficiency is the product: $$\\eta_O = \\eta_T\\,\\eta_P$$',
    'Engineers compare fuel use through the [[S:specific fuel consumption]], fuel burned per unit of thrust: $$S = \\frac{f}{F/\\dot m_0}$$',
  ], see: [['ramjet/perf/efficiency', 'Efficiency on the ramjet'], ['turbojet/perf/efficiency', 'Efficiency on the turbojet']] },
  { id: 'tradeoffs', title: 'Design trade-offs', body: [
    'Compression raises efficiency but also heats the air before the combustor. With Tt4 fixed, less fuel fits, so specific thrust peaks at a middle value of compression.',
    'In a ramjet, all compression comes from flight speed. Specific thrust peaks at $$\\tau_r = \\tau_\\lambda^{1/3}$$ At low speed it makes almost no thrust, so something else has to get it moving.',
    'In a turbojet, the compressor adds what speed does not. For a given flight Mach, specific thrust peaks at $$\\tau_c = \\frac{\\sqrt{\\tau_\\lambda}}{\\tau_r}$$ As M0 rises, the best πc falls. When ram compression alone reaches $\\tau_r = \\sqrt{\\tau_\\lambda}$ (about Mach 3 for Tt4 = {{T:1670}}), the best πc is 1: any compressor only lowers specific thrust, and the ramjet is the better engine.',
  ], see: [['ramjet/perf/mach', 'Ramjet vs. Mach'], ['turbojet/perf/pic', 'Turbojet vs. πc']] },
  { id: 'afterburner', title: 'Afterburning', body: [
    'After the turbine the gas still holds most of its oxygen. An [[afterburner]] burns more fuel in it, at constant pressure, up to [[Tt7]], and the nozzle expands it from there. No turbine follows, so Tt7 can run far hotter than Tt4.',
    'All the fuel of the engine, per kilogram of air, then depends only on the start and the end of the heating: $$f = \\frac{c_p\\,T_0\\,(\\tau_{\\lambda AB}-\\tau_r)}{h_{PR}} \\qquad \\tau_{\\lambda AB} = \\frac{T_{t7}}{T_0}$$',
    'The heat goes in at the lowest pressure of the engine, so less of it becomes jet energy: thrust rises and [[etaT:thermal efficiency]] falls, so every newton costs more fuel. Lit, the turbojet makes the most thrust at a much higher compression, $$\\tau_c = \\frac{1}{2}\\left(\\frac{\\tau_\\lambda}{\\tau_r}+1\\right)$$',
  ], see: [['turbojet/cycle/reheat?ab=1', 'Afterburning on the turbojet'], ['turbojet/perf/abcost?ab=1', 'Thrust for fuel']] },
  { id: 'turbofan', title: 'Turbofan: more air, more slowly', body: [
    'A turbofan sends part of the air around the core. The [[alpha:bypass ratio]] α counts the kilograms of bypass air per kilogram of core air. One turbine pays for the compressor and for the fan: $$\\tau_t = 1-\\frac{\\tau_r}{\\tau_\\lambda}\\left[(\\tau_c-1)+\\alpha(\\tau_f-1)\\right]$$',
    'Two jets leave the engine, the hot core jet at [[V9]] and the cool fan jet at [[V19]]. Per kilogram of all the air, $$\\frac{F}{\\dot m_0} = \\frac{a_0}{1+\\alpha}\\left[\\left(\\frac{V_9}{a_0}-M_0\\right)+\\alpha\\left(\\frac{V_{19}}{a_0}-M_0\\right)\\right]$$',
    'The fuel depends on the core only, so moving the same energy into more, slower air raises [[etaP:propulsive efficiency]] and lowers fuel per newton. Two optima follow: for a given α, the best fan pressure ratio makes both jets equal, $V_{19} = V_9$; for a given fan, the lowest fuel per newton comes at the bypass ratio where $V_9 = (V_{19}+V_0)/2$.',
  ], see: [['turbofan/cycle/jets', 'Two jets'], ['turbofan/perf/alpha', 'Bypass ratio sweep']] },
  { id: 'mixing', title: 'Mixed exhausts', body: [
    'A mixer joins the two streams before one nozzle. They can only meet at the same total pressure, so the turbine must bring the core down to the fan\'s: $\\pi_t = \\pi_f/\\pi_c$. The turbine balance then fixes the bypass ratio instead of leaving it free.',
    'The mixed stream takes the mass-weighted mean temperature, $$T_{t6} = \\frac{T_{t5}+\\alpha\\,T_{t13}}{1+\\alpha}$$ Mixing two streams at different temperatures creates entropy, even with no friction.',
    'Since the streams meet behind the turbine, the bypass duct must wrap the whole core. That costs weight and drag on an airliner, which is why most keep separate exhausts; on a fighter the engine sits inside the fuselage anyway, and the afterburner burns the mixed stream.',
  ], see: [['turbofan/cycle/mixing?mix=1', 'Mixing on the turbofan']] },
  { id: 'turboprop', title: 'Turboprop: work coefficients', body: [
    'A turboprop takes almost all the energy out of the gas as shaft power. The gas generator turbine pays the compressor; a free power turbine drives the propeller through a reduction gearbox. Thrust comes mostly from the propeller, so the cycle is written as work per kilogram of air, in units of cp·T0: $$C = \\frac{F\\,V_0}{\\dot m_0\\,c_p\\,T_0}$$',
    'The propeller turns shaft power into thrust power with efficiency [[etaProp:ηprop]], and the core jet adds a little: $$C_{prop} = \\eta_{prop}\\,\\tau_\\lambda\\,\\tau_{tH}\\,(1-\\tau_{tL}) \\qquad C_{core} = (\\gamma-1)\\,M_0\\left(\\frac{V_9}{a_0}-M_0\\right)$$',
    'Thrust is power over speed, $F/\\dot m_0 = (C_{prop}+C_{core})\\,c_p\\,T_0/V_0$, so a turboprop is strongest when slow. The best split of power leaves the core jet at $V_9 = V_0/\\eta_{prop}$.',
  ], see: [['turboprop/cycle/propeller', 'Propeller'], ['turboprop/perf/tt', 'Power split sweep']] },
  { id: 'ideal', title: 'The ideal model', body: [
    'In the Ideal mode, every number comes from the ideal cycle. It gets the trends and the limits of each engine right, and it overestimates real efficiency. Its assumptions:',
    { list: [
      'Air is a perfect gas with constant properties: $\\gamma = 1.4$, $c_p$ = {{s:1004}}.',
      'Inlet, compressor, turbine and nozzle are isentropic: no losses.',
      'Combustion happens at constant total pressure, and the fuel mass is neglected ($f \\ll 1$).',
      'The nozzle expands the gas to the outside pressure: $P_9 = P_0$.',
      'Flight in the standard atmosphere (ISA). The altitude sets $T_0$: at {{h:11:0}}, $T_0$ = {{T:216.65:2}} and $a_0$ = {{V:295}}.',
      'Fuel heating value $h_{PR}$ = {{H:42.8}}.',
      'Streams mix completely at constant pressure, and the propeller efficiency ηprop is given, not computed.',
    ] },
    'Real engines lose some of this in every component. Component efficiencies and pressure losses turn the ideal cycle into the real one.',
  ] },
  { id: 'real', title: 'The real cycle', body: [
    'The Real mode keeps the same stations and the same design choices, and gives every component a figure of merit: 1 for a perfect component, a little less for a real one. The values are typical of current engines, and the Components group of the panel changes them.',
    { head: ['Figure', 'What it measures', 'Typical'], table: [
      ['[[pid:πd]]', 'Inlet: total pressure kept. Above Mach 1 the shocks take more: $\\eta_r = 1 - 0.075\\,(M_0-1)^{1.35}$', '0.96 ramjet and turbojet (supersonic installation), 0.995 turbofan and turboprop (subsonic nacelle)'],
      ['[[ec:ec]], [[ef:ef]]', 'Compressor and fan: polytropic efficiency', '0.90, 0.89'],
      ['[[pib:πb]], [[etab:ηb]]', 'Burner: total pressure kept, share of the fuel energy released', '0.95, 0.99'],
      ['[[et:et]], [[etL:etL]]', 'Turbine and the turboprop power turbine: polytropic efficiency', '0.89, 0.90'],
      ['[[etam:ηm]], [[etg:ηg]]', 'Shaft and the turboprop gearbox: power passed on', '0.99, 0.99'],
      ['[[piM:πM]], [[M6:M6]]', 'Mixer: total pressure its walls keep, and the core Mach number at its entry, which sets the mixing loss', '0.98, 0.4'],
      ['[[piAB:πAB]], [[etaAB:ηAB]]', 'Afterburner: total pressure kept, share of the fuel energy released', '0.95, 0.99'],
      ['[[pin:πn]], [[pifn:πfn]]', 'Nozzles: total pressure kept', '0.97 ramjet and turbojet, 0.995 turbofan and turboprop'],
    ] },
    'A polytropic efficiency describes each small step of a compression or expansion. Below 1, the compressor heats the air more for the same pressure ratio, and the turbine needs a larger pressure drop for the same work: $$\\tau_c = \\pi_c^{(\\gamma-1)/(\\gamma\\,e_c)} \\qquad \\pi_t = \\tau_t^{\\gamma/((\\gamma-1)\\,e_t)}$$',
    'The gas changes too. Air before the burner keeps $\\gamma = 1.4$ and $c_p$ = {{s:1004}}; the combustion gas after it has $\\gamma = 1.3$ and $c_p$ = {{s:1239}}. The fuel mass is no longer neglected: $1 + f$ kilograms leave the engine for each kilogram of air. The mixed turbofan mixes its two streams in a duct of constant area: the faster the core gas enters it, the more total pressure the mixing costs. The nozzle still expands the gas to the outside pressure; a fixed convergent nozzle would choke instead, and at the turbofan\'s default design give about 3 % less thrust.',
    'On the T–s diagram, real compression and expansion lean to the right: entropy rises where the ideal steps are vertical. In the mixed turbofan the step from 5 to 6 runs left: the mixture\'s entropy per kilogram is an average with the cold bypass air, though mixing adds entropy to that average. At typical figures the real cycle burns more fuel per newton; for the turboprop, when each cycle runs at its own best τt. Its specific thrust can still match or pass the ideal one: at the same Tt4 the combustion gas holds more energy per kilogram, the fuel mass leaves with the jet, and the burner needs more fuel to get there. The best designs move too, so the Real mode finds each peak numerically. At the turboprop\'s default design, the best τt rises from 0.45 to 0.57, and the same τt is a larger pressure drop in the hotter gas: the Real mode starts at 0.6, where the ideal one starts at 0.5.',
  ], see: [['turbojet/cycle/compression?cycle=real', 'Real compression on the turbojet'], ['turboprop/perf/tt?cycle=real', 'Real power split sweep']] },
  { id: 'offdesign', title: 'Flying a fixed engine', body: [
    'The Design mode sizes a new engine for every set of values. The Fly mode keeps one engine: its areas and component efficiencies stay those of the design point, and only the flight, the throttle and the afterburner change. πc, air flow and thrust become results.',
    'Two throats decide how it responds: the turbine inlet and the nozzle. While both are choked, the turbine keeps its ratios τt and πt whatever the flight. The shaft balance then ties the compressor to one number. With R for the design point: $$\\tau_c = 1 + (\\tau_c-1)_R\\,\\frac{T_{t4}/T_{t2}}{(T_{t4}/T_{t2})_R}$$',
    'The choked turbine inlet also sets the air flow. It grows with the pressure that reaches the turbine, and hotter gas takes more room: $$\\frac{\\dot m_0}{\\dot m_{0R}} = \\frac{P_0\\,\\pi_r\\,\\pi_d\\,\\pi_c}{(P_0\\,\\pi_r\\,\\pi_d\\,\\pi_c)_R}\\,\\sqrt{\\frac{T_{t4R}}{T_{t4}}}$$',
    'Two limits protect the engine. When the air at the inlet is cold, in slow or high flight, $T_{t4}/T_{t2}$ is high and the [[pic:compressor]] reaches its limit first, so the control eases the throttle. When the air is hot, in fast flight, the turbine limit comes first: [[Tt4]] stays at its maximum and πc falls.',
    'At low throttle and low speed the nozzle is no longer choked. The turbine then expands the gas less, and the compressor slows further. Below that, the turbine cannot keep the engine turning.',
    'A turbofan has two shafts, and each finds its own balance. The high-pressure one behaves like the turbojet above. The low-pressure turbine drives the fan, and the [[alpha:bypass ratio]] follows from two throats, the core turbine\'s inlet and the fan nozzle. In flight with less throttle, the core\'s air falls more than the fan nozzle\'s, so α rises while [[pif:πf]] and πc fall.',
    'With mixed exhausts, the mixer takes the place of the fan nozzle. Core and bypass meet there at one static pressure, so the mixer\'s areas and the single nozzle set α together. If the core arrives at a higher pressure than the fan\'s, no bypass air can enter, and the engine does not hold that point.',
    'A turboprop has a gas generator, which behaves like the turbojet with both throats choked, and a free power turbine that drives only the propeller. The shaft power grows only slowly with speed, so the thrust falls almost as $1/V_0$. The [[etaProp:propeller efficiency]] is constant up to Mach 0.7 and then drops.',
    'An [[afterburner]] does not disturb this balance. When it lights, the [[varnozzle:variable nozzle]] opens just enough to keep the pressure behind the turbine, and the core runs as if nothing had changed.',
    'The model keeps the component efficiencies constant. Far from the design point, above all at low throttle, a real engine loses more than shown here.',
  ], see: [['turbojet/perf/flight?cycle=real&fly', 'Thrust against speed and altitude'], ['turbojet/perf/throttle?cycle=real&fly', 'The throttle hook'], ['turbojet/cycle/matching?cycle=real&fly', 'Matching'], ['turbofan/cycle/matching?cycle=real&fly', 'Matching in a turbofan'], ['turbofan/cycle/matchmix?cycle=real&mix=1&fly', 'Matching at the mixer'], ['turboprop/perf/flight?cycle=real&fly', 'Thrust of a turboprop against speed']] },
];
