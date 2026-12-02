# Security

Propulsion Lab is a static site: no server, no accounts, no data leaves the browser.
The only thing it stores is your last screen, theme and language, in localStorage.

## Reporting a vulnerability

Please report privately through GitHub: **Security → Report a vulnerability** on this repository.
Do not open a public issue. You will get an answer, and credit if you want it, once it is fixed.

## What protects the site

- Every change reaches `main` through a pull request that passes the `check` workflow (types, tests, build).
- Production is deployed from `main` only. Pull requests from forks need approval before they build.
- The site sends a strict Content-Security-Policy: scripts only from its own origin, no inline scripts,
  no framing. See `vercel.json`.
- Dependencies and workflow actions are watched by Dependabot; actions are pinned to a commit.
