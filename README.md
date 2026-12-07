# Propulsion Lab

**See how a jet engine works, from parts to performance.**
An open-source, interactive lab for jet engine cycles. Pick an engine, read it through three lenses (**Anatomy**, **Cycle**, **Performance**) and move the parameters: the 3D engine, the T–s diagram and the performance curves follow every move. Then put every engine on one chart and see where each one wins.

**[Open the lab → aero-engines.vercel.app](https://aero-engines.vercel.app)**

![A cutaway turbojet with its parts labeled by station temperatures, next to the lab's side panel](docs/images/overview.jpg)

## Why

Propulsion is usually taught with equations on a page and a few static figures. This lab shows the same ideal-cycle analysis on an engine you can take apart, so the numbers have a place: the compressor stages follow the pressure ratio, the parts take the color of the gas temperature, and a click on a part or on a point of the T–s diagram opens its explanation.

It is made for:

- **students** learning gas turbine propulsion, who want to see what each equation does to the engine;
- **professors**, who can share any screen as a link (the URL carries the engine, the item and every parameter) and export the numbers as CSV;
- **university teams** (rocketry, aero design, ramjet projects), for quick design trade-offs before a detailed model.

## What it does

- **Engines:** ramjet, turbojet (with an afterburner you can add), turbofan (separate exhausts, or add a mixer and an afterburner: the fan resizes with the bypass ratio) and turboprop; ideal cycle (Mattingly, ch. 5), ISA atmosphere from 0 to 20 km.
- **Options, not tabs:** an engine's variants are switches on its own page, so the same model, cycle and charts change in place.
- **Anatomy:** a procedural 3D model of each engine (cutaway, exploded view, real part names), every term defined where it appears.
- **Cycle:** stations, ram compression, heat addition, turbine work and the Brayton cycle on a live T–s diagram.
- **Performance:** sweeps of specific thrust, fuel consumption and efficiencies against any parameter, with the optimum marked.
- **Pinned reference:** pin a design, change it, and the pinned one stays as a ghost on the charts and the T–s diagram, with each readout's change in percent (the pin goes in the link too).
- **Compare:** every engine on one chart at one flight condition: thrust against fuel, the effect of flight Mach, and where efficiency comes from (ηT against ηP). The table below is the legend, and each engine's design can be changed there.
- **Theory:** one page with the equations, the assumptions of the ideal model, symbols and sources.
- **Shareable state, CSV export, SI or imperial units, English and Portuguese, light and dark themes.**

| Performance | Cycle |
|---|---|
| ![Specific thrust and fuel consumption against the compressor pressure ratio, with a pinned design at a lower turbine temperature drawn dashed behind it](docs/images/perf.jpg) | ![The ramjet cycle on a T–s diagram, heat addition highlighted](docs/images/ts.jpg) |

![Compare: fuel consumption against specific thrust for the ramjet, turbojet and turbofan at Mach 0.8 and 11 km, with a table of their efficiencies below](docs/images/compare.jpg)

## Roadmap

Next: pin a reference design to compare against, absolute thrust, SI or imperial units, a projector mode for class, and exact numeric entry. Then real cycles with component efficiencies and pressure losses, off-design performance, and rocket engines.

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

The physics is checked against J. D. Mattingly, *Elements of Gas Turbine Propulsion* (McGraw-Hill, 1996): closed forms, consistency properties over thousands of random designs (fast-check), and points read from the textbook's graphs.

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
