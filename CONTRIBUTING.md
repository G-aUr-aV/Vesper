# Contributing to Vesper

Start from main with Node.js 24. Run `npm ci`, then `npm run dev` to play locally. See the [development guide](docs/Development.md) for browser tests and artwork regeneration.

Add a regression test when changing combat or controls. Run `npm test`, `node tools/soak.mjs` and `npm run package`. Include the rebuilt `release/Vesper.html` when the game changes. Keep ZIPs, recordings, local environments and benchmarks out of commits.

In your pull request describe the change for players, list tested browsers and controls, and include a screenshot for visible changes. Only submit artwork you have permission to share. Report security issues [privately](SECURITY.md).
