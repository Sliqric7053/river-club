# River Club ♠

**Learn Texas Hold'em by playing, not by memorizing a rulebook.**

[Play River Club](https://sliqric7053.github.io/river-club/) · [Gameplay walkthrough](docs/demo.mp4) · [Verification](#verification)

![River Club at the table, in a desktop browser](docs/table-1440x900.jpg)

River Club is an immersive, mobile-first poker learning game. A virtual table, tactile cards and chips, a responsive side-by-side landscape layout, and a coach that understands the actual hand make learning feel like playing. Everything runs with virtual chips; there are no payments, prizes, accounts or real-money wagering.

| Phone | Landscape | Context-aware review |
|---|---|---|
| ![Portrait table](docs/table-393x852.jpg) | ![Landscape table](docs/table-844x390.jpg) | ![Coach explaining a hand won by folds](docs/coach-result.jpg) |

## What it does

- Guided Play introduces concepts progressively and fades support with practice.
- Practice Table supports two to six seats; Quick Challenges teach hand strength, position, odds and decisions; Poker Night tests independent play.
- Understand the result with a verified payout and hand breakdown, or rewind a decision to try a different path.
- A rules-backed conversational guide answers questions from the actual public position, including cases where nobody needs to show cards. Optional Chrome browser-local AI can interpret or scaffold questions when available. It cannot change the rules or execute an unchecked move.
- WebGL card meshes and original SVG artwork create dimensional cards, chip stacks and a responsive table, with a fallback where WebGL is unavailable.
- The adaptive learning journal, hand history and preferences are stored locally.

## Architecture and privacy

No framework, backend, package install or API key is required. Native JavaScript modules separate the game engine and evaluator, bot policies, learning evidence, view rendering, and coaching. Game legality and payouts are computed by the engine, not by a language model. The coach receives a seat-specific public projection and never needs hidden opponent cards for an uncontested result.

This portfolio edition is derived from the private River Club learning app. It **does not contain or connect to its hosted conversational service**. The built-in guide is deterministic, not a hosted LLM. Optional native browser-local inference is off until explicitly enabled, subject to browser/model availability. The browser may need to download a model; this game has no remote inference fallback or billable API. Content Security Policy blocks app network connections, and the public edition has its own local storage namespace.

## Run locally

Requires Node.js 24 for tests and Python 3 for the included static file server.

```sh
npm test
npm start
# Open http://localhost:8080
```

All client source lives in `dist/`. The standalone bundle helper also creates an optional offline HTML (run `node bundle.mjs ../River-Club.html`). For browser tests, `?practice=1` starts a disposable game without reading or writing persisted game state.

## Verification

- 582 automated checks cover card evaluation, pot settlement, legal actions, coaching, learning, visual projections and simulated interactions.
- Seven real Chromium viewports exercised a synthetic complete hand won by folds, the exact 10-chip payout explanation, a normal reload, and resetting the learning journal without modifying unrelated same-origin keys. No unexpected outbound requests or page errors were seen; service workers were blocked during the request audit.
- See [browser acceptance results](docs/browser-checks.json). The screenshots and video show a fresh synthetic game, not a personal saved session.

Native inference and physical iPhone Safari behavior were not independently verified in this portfolio release. Software-rendered browser tests are not hardware performance measurements.

## Artwork and third-party notices

Table scenes, card faces, chips and portraits are procedural SVG/WebGL artwork implemented in the game source. No remote image, audio or font service is required. The interface includes Lucide icons; see [their license notice](dist/LICENSE-icons.txt). The public source is provided for portfolio viewing; no blanket open-source license is asserted.

**Practice only. Virtual chips have no monetary value.**
