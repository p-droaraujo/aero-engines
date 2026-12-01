# Contributing to Propulsion Lab

Thank you for helping. Small, focused changes are the easiest to review.

## Good first contributions

- **A physics or wording error.** Open an issue with the screen's link (the URL reproduces it) and what you expected.
- **A translation fix.** Portuguese text lives in `src/content/pt.ts` and `src/i18n/pt.ts`.
- **A new explanation or glossary term.** Content is typed data in `src/content/`.

## Rules for physics

- Every relation needs a source: a textbook section, an equation number or a published reference. Add it to the code comment and, for tests, the reference value.
- New behavior comes with a test in `src/physics/physics.test.ts`; if it can be stated as a property over many inputs, write it as one (fast-check).
- Physics returns codes, never sentences; the text belongs in Content.

## Before a pull request

```sh
npm run check   # types + tests
npm run build
```

The same two commands run on every pull request (the `check` workflow); `main` only accepts pull requests that pass it.

If you change the interface, run the browser checks described in the README and attach a screenshot.

Found a security problem? Report it privately, as described in [SECURITY.md](SECURITY.md), not in an issue.

By contributing, you agree that your contribution is licensed under the MIT license of this project.
