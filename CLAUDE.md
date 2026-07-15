# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

"Puzzle Plaza" — a playful, English-language jigsaw puzzle web app. Users see a welcome splash screen, upload an image, and it is cut into draggable jigsaw pieces at a selectable difficulty (3×3 up to 10×7). Built with Vite + vanilla ES modules (no framework); the puzzle engine is the `headbreaker` npm package. The original single-file draft this project was refactored from is `jigsaw-puzzle.html` (kept for reference; Chinese UI, CDN dependencies — do not extend it).

## Commands

- `npm run dev` — dev server (localhost:5173)
- `npm run build` — production build to `dist/`
- `npm run preview` — serve the production build locally
- `npm run deploy` — build and deploy to Cloudflare Workers via wrangler (requires `npx wrangler login`; config in `wrangler.jsonc`)

There is no test suite or linter.

## Architecture

The core rule: **modules never import each other's UI/logic directly — all cross-module communication goes through the pub/sub event bus** (`src/core/event-bus.js`). The full catalog of event names and payloads is documented in a comment at the top of that file; keep it updated when adding events.

- `src/main.js` — composition root. Wires all modules to the bus and owns the game flow: any of image upload / difficulty change / "Shuffle Again" / debounced window resize triggers `rebuild()`, which discards the current puzzle, builds a new one, and restarts the timer.
- `src/core/puzzle.js` — `PuzzleController`, the only file that touches headbreaker. It translates engine callbacks (`onConnect`, `onValid`) into bus events (`puzzle:progress`, `puzzle:solved`). UI modules must not know headbreaker exists.
- `src/ui/*` — each `init*(bus)` function binds to its static DOM section in `index.html` and reacts to bus events: `intro.js` (welcome splash), `toolbar.js` (upload/difficulty/shuffle/peek + timer/progress badges), `stage.js` (empty state, solved banner, confetti, peek overlay, canvas sizing), `sidebar.js` (reference photo + lightbox).
- `src/config.js` — all tunable constants: difficulty presets (the `<select>` is populated from here, not hard-coded in HTML), stage sizing strategy, headbreaker engine parameters.
- `src/styles/` — one CSS file per UI area; theme design tokens (candy-color palette, chunky border/offset-shadow card style) live in `tokens.css`.

`headbreaker` is CJS (`module.exports`); import it as a default import (`import headbreaker from 'headbreaker'`) — Vite's interop handles it.

## Conventions

- UI copy is English, playful in tone. Code comments are in Chinese.
- The "peek" feature works by holding the button: toolbar emits `peek:pressed`/`peek:released`, stage renders/removes the overlay — follow this pattern (emitter and renderer decoupled) for new interactions.
