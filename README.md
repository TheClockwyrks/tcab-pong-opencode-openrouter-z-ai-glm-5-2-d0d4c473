# Carom

**Carom** is a neon, top-down paddle duel that runs entirely in the browser. Two
paddles face each other across a dark field; a ball ricochets between them, off
the top and bottom walls, and off a pair of fixed obstacles in the middle of the
field. A player scores when the ball passes the far edge behind their opponent's
paddle.

Its defining mechanic is **spin**: the motion of a paddle at the moment it
strikes the ball curves the ball's flight afterward, so skilled play is about
shaping the ball's path, not just blocking it. The fixed obstacles turn the
field into a bank-shot puzzle.

## How to play

- **Solo** — you control the left paddle (player one) and face a beatable AI on
  the right.
- **Versus** — two local players share the keyboard: player one (left) and
  player two (right).

First to **11 points** wins, and the winner must **lead by at least 2**.

### Controls

Keyboard only.

- **Menus / pause / match-over:** `Up`/`Down` (or `W`/`S`) move the selection,
  `Enter` or `Space` confirms, `Esc` goes back.
- **Solo:** move player one with `W`/`S` **or** `Up`/`Down`.
- **Versus:** player one uses `W`/`S`; player two uses `Up`/`Down`.
- **In match:** `Esc` or `P` pauses. `M` toggles sound.

## Install

```bash
npm install
```

Dependencies are installed with `npm ci` from the committed `package-lock.json`.

## Development

```bash
npm run dev
```

Starts the Vite dev server (default http://localhost:5173) with hot reload.

## Production build

```bash
npm run build
```

Produces the complete static site in `dist/`, with `index.html` at its root.
Serve that directory at the root of any static file server and the game runs as-is — no backend, no network calls, no API keys.

```bash
npm run preview   # serves dist/ for a local check
```

## Tech

- Plain TypeScript with Canvas 2D for rendering (no framework required).
- [Vite](https://vitejs.dev/) as the bundler/dev server, producing a static `dist/`.
- Web Audio API for synthesized sound (no audio files).
- Fixed-timestep physics (120 Hz), decoupled from the render loop.

## Project layout

```
index.html          # HTML entry (canvas + module script)
src/
  main.ts           # entry point
  game.ts           # engine: state machine, match flow, controls, loop
  physics.ts        # fixed-timestep sim, collision, paddle bounce & spin
  entities.ts       # paddle, ball, obstacles
  render.ts         # canvas 2D drawing (field, ball trail, menus, HUD)
  ai.ts             # Solo AI opponent
  audio.ts          # synthesized Web Audio blips
  input.ts          # keyboard input
  constants.ts      # palette, geometry, tuning (from the spec)
specs/              # authoritative game specification
reference/          # illustrative screenshots
proof/              # captured proof of implementation (screenshots + clip)
```

## Notes

- The whole field (`1280 × 720`) is fitted and centered at any window size and
  pixel density; nothing is clipped.
- All graphics are drawn in code — no art files or runtime fetches.
- Audio never starts until the player interacts (browsers block autoplay), and
  the game remains fully playable while muted.
