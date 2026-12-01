# Propulsion Lab

An interactive lab for jet engine cycles. Pick an engine, read it through three lenses — **Anatomy**, **Cycle**, **Performance** — and move the parameters: the 3D engine, the T–s diagram and the performance curves follow every move. A **Theory** page covers the ideal cycle analysis behind every number.

- Engines: ramjet and turbojet (ideal cycle, ISA atmosphere 0–20 km).
- Every screen is a link: the URL carries the engine, the item and the parameters.
- CSV export of inputs, station temperatures and results.

## Run

```sh
npm install
npm run dev        # http://127.0.0.1:5173
npm run check      # types + unit and property tests
npm run build && npm run preview   # production build on http://127.0.0.1:4173
```

Browser checks (need a Chromium; pass its path in `CHROME`):

```sh
BASE=http://127.0.0.1:4173 CHROME=/path/to/chrome npm run smoke     # every item and Theory section, zero console errors
BASE=http://127.0.0.1:4173 CHROME=/path/to/chrome npm run interact  # picking, keyboard, URL, back, CSV, theme
BASE=http://127.0.0.1:4173 CHROME=/path/to/chrome npm run measure   # lazy loading and slider cost per frame
```

## How it is built

| Module | Folder | Does |
|---|---|---|
| Physics | `src/physics` | Pure functions: inputs → station temperatures, thrust, fuel consumption, efficiencies, validity. |
| Content | `src/content` | Engines, lenses, items, glossary, Theory and sources, as typed data. |
| Navigator | `src/navigator` | One Zustand store; the URL mirrors it. |
| Views | `src/views` | React panel and SVG charts; the 3D engine is plain Three.js, loaded on demand. |
| Shell | `src/shell` | Header, theme, UI strings. |

Physics references: J. D. Mattingly, *Elements of Gas Turbine Propulsion*, McGraw-Hill, 1996 (ch. 5 for the ideal cycles). The tests check closed forms, consistency properties over thousands of random designs, and points read from the textbook's graphs.

Made by [P-dro](https://x.com/p_droaraujo).
