# Propulsion Lab

**See how a jet engine works, from parts to performance.**
An open-source, interactive lab for jet engine cycles. Pick an engine, read it through three lenses (**Anatomy**, **Cycle**, **Performance**) and move the parameters: the 3D engine, the T–s diagram and the performance curves follow every move. Then put every engine on one chart and see where each one wins.

**[Open the lab → aero-engines.vercel.app](https://aero-engines.vercel.app)**

![A cutaway turbojet with its parts labeled by station temperatures, next to the lab's side panel](docs/images/overview.jpg)

## Why

Propulsion is usually taught with equations on a page and a few static figures. This lab shows the same cycle analysis on an engine you can take apart, so the numbers have a place: the compressor stages follow the pressure ratio, the parts take the color of the gas temperature, and a click on a part or on a point of the T–s diagram opens its explanation.

It is made for:

- **students** learning gas turbine propulsion, who want to see what each equation does to the engine;
- **professors**, who can share any screen as a link (the URL carries the engine, the item and every parameter) and export the numbers as CSV;
- **university teams** (rocketry, aero design, ramjet projects), for quick design trade-offs before a detailed model.

## What it does

- **Engines:** ramjet, turbojet (with an afterburner you can add), turbofan (separate exhausts, or add a mixer and an afterburner: the fan resizes with the bypass ratio) and turboprop, in an ISA atmosphere from 0 to 20 km.
- **Ideal or real cycle:** one switch, on the Components group in Design (and on the Compare engines bar). The ideal cycle (Mattingly, ch. 5) gets the trends right; the real one (ch. 7) gives every component a figure of merit: inlet and burner pressure losses, polytropic efficiencies for the compressor, fan and turbine, burner and shaft efficiencies, a constant-area mixer and nozzle losses, with separate gas properties before and after the burner. Each step of the Cycle lens says what the real cycle changes, and the figures can be changed in the panel.
- **Learn, Design, Fly:** each engine's panel has three tabs. Learn walks through its anatomy and cycle, with the sliders at hand to try things. Design sets the parameters and components and sweeps the performance. Fly takes the built engine: its areas stay fixed, and the flight, the throttle and the afterburner set the pressure ratio, the air flow, the bypass ratio and the thrust (ch. 8). Charts of thrust against speed and altitude, the throttle and the operating line, with the compressor and turbine limits.
- **Options, not tabs:** an engine's variants are switches on its own page, so the same model, cycle and charts change in place.
- **Anatomy (Learn):** a procedural 3D model of each engine (cutaway, exploded view, real part names), every term defined where it appears.
- **Cycle (Learn):** stations, ram compression, heat addition, turbine work and the Brayton cycle on a live T–s diagram.
- **Performance (Design):** sweeps of specific thrust, fuel consumption and efficiencies against any parameter, with the optimum marked.
- **Pinned reference:** pin a design, change it, and the pinned one stays as a ghost on the charts and the T–s diagram, with each readout's change in percent (the pin goes in the link too). Pin the ideal cycle and switch to Real to see what the losses cost.
- **Compare engines:** every engine on one chart at one flight condition: thrust against fuel, the effect of flight Mach, and where efficiency comes from (ηT against ηP). The table below is the legend, and each engine's design can be changed there.
- **Theory:** one page with the equations, the assumptions of the ideal model, what the real cycle adds, symbols and sources.
- **Shareable state, CSV export, absolute thrust and fuel flow for a chosen air flow, exact values typed into any slider, SI or imperial units, English and Portuguese, light and dark themes.**

| Performance | Cycle |
|---|---|
| ![Specific thrust and fuel consumption against the compressor pressure ratio, with a pinned design at a lower turbine temperature drawn dashed behind it](docs/images/perf.jpg) | ![The ramjet cycle on a T–s diagram, heat addition highlighted](docs/images/ts.jpg) |

![The turbojet in the real cycle, pinned against its ideal cycle: the T–s diagram leans right in the real compression and expansion, the ideal cycle drawn dashed behind it, and each readout shows the change from the ideal one](docs/images/real.jpg)

![Compare: fuel consumption against specific thrust for the ramjet, turbojet and turbofan at Mach 0.8 and 11 km, with a table of their efficiencies below](docs/images/compare.jpg)

## Roadmap

Next: rocket engines. Every engine with a turbine already flies off its design point, in the Fly tab.

## Run it locally

```sh
npm install
npm run dev        # http://127.0.0.1:5173
npm run check      # types + unit and property tests
npm run build && npm run preview
```

Browser checks (need a Chromium binary in `CHROME`):

```sh
BASE=http://127.0.0.1:4173 CHROME=/path/to/chrome npm run smoke     # every screen, zero console errors
BASE=http://127.0.0.1:4173 CHROME=/path/to/chrome npm run interact  # picking, keyboard, URL, CSV, theme, language
BASE=http://127.0.0.1:4173 CHROME=/path/to/chrome npm run measure   # lazy loading, bundle size, slider cost per frame
```

## How it is built

Vite, TypeScript, Three.js and Zustand, with the UI written in React and shipped on Preact (the same API in about 4 kB). No backend: a static site. Visits are counted with Vercel Web Analytics, which sets no cookies and stores no personal data.

| Module | Folder | Does |
|---|---|---|
| Physics | `src/physics` | Pure functions: inputs → station temperatures, thrust, fuel consumption, efficiencies, validity. |
| Content | `src/content` | Engines, lenses, items, glossary, Theory and sources, as typed data (English and Portuguese). |
| Navigator | `src/navigator` | One store for the app state; the URL mirrors it. |
| Views | `src/views` | React panel and SVG charts; the 3D engine is plain Three.js, loaded on demand. |
| Shell | `src/shell` | Header, theme, language. |

The physics is checked against J. D. Mattingly, *Elements of Gas Turbine Propulsion* (McGraw-Hill, 1996): closed forms, the textbook's worked examples for the ideal (ch. 5) and real (ch. 7) cycles, points read from its graphs, and consistency properties over thousands of random designs (fast-check).

## Contributing

Issues and pull requests are welcome: a physics error, a confusing explanation, a translation, a new engine. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Support

Propulsion Lab is free and stays free. If it helped you study, teach or design, you can help it grow:

- star the repository and share the app with your class or team;
- open an issue when something is wrong or unclear;
- or buy me a coffee:

<a href="https://buymeacoffee.com/p_dro"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy me a coffee" height="41" width="146"></a>

## License

[MIT](LICENSE): use it, change it, teach with it; keep the copyright notice.
The name "Propulsion Lab" and its logo identify the original project and are not covered by the license.

Format inspired by Dilum Sanjaya's interactive primers ([dilum.dev](https://dilum.dev)). Made by [P-dro](https://x.com/p_droaraujo).
