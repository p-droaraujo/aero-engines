# AGENTS.md — aero-engines (Propulsion Lab)

## Project
Propulsion Lab: a static, interactive web lab for jet engine cycles, ideal and real (ramjet, turbojet, turbofan, turboprop), live at https://aero-engines.vercel.app.
Stack: Vite + TypeScript, Three.js (3D, lazy-loaded), Zustand (state), UI written in React and shipped on Preact. No backend. Deployed on Vercel.

| Module | Folder | Does |
|---|---|---|
| Physics | `src/physics` | Pure functions: inputs → station temps, thrust, fuel use, efficiencies, validity |
| Content | `src/content` | Engines, lenses, glossary, theory, sources as typed data (EN + PT) |
| Navigator | `src/navigator` | One store for app state; the URL mirrors it |
| Views | `src/views` | Panel, SVG charts, Three.js scene |
| Shell | `src/shell` | Header, theme, language |
| i18n | `src/i18n` | UI strings (`en.ts`, `pt.ts`) |

## Commands
```sh
npm install
npm run dev          # http://127.0.0.1:5173
npm run check        # tsc -b + vitest run (required before a PR; CI runs it)
npm run build        # tsc -b && vite build
npm run preview      # http://127.0.0.1:4173
# Browser checks (need Chromium in CHROME, a running preview in BASE):
BASE=http://127.0.0.1:4173 CHROME=/path/to/chrome npm run smoke | interact | measure
```

## Code style
- TypeScript, ES modules, small focused files; tests live next to code (`*.test.ts`, vitest).
- Physics is pure and returns codes, never sentences; text belongs in `src/content`.
- Every physics relation cites a source (Mattingly, *Elements of Gas Turbine Propulsion*, 1996, or another reference) in a comment; new behavior needs a test in `src/physics/physics.test.ts`, as a fast-check property when possible.
- Any user-facing text exists in English and Portuguese (`src/content/pt.ts`, `src/i18n/pt.ts`).
- UI changes: run the browser checks and attach a screenshot. See CONTRIBUTING.md.

## Task coordination
Task coordination lives on the project's GitHub board; follow its README.
