# Lantern Labyrinth

[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/jarvis-yim/maze-game-20261212/rank.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/jarvis-yim/maze-game-20261212/reward.svg)](https://make.fun/c/best-maze-game-20261212-1200)

An original maze game built for the make.fun bounty
[Make the best maze game](https://make.fun/c/best-maze-game-20261212-1200).

You are a small lantern-bearer in a dark, ever-shifting labyrinth. Every
level is a freshly carved maze: gather the teal gems, find the golden key,
and slip through the pink door before the lantern clock gutters out.
One-eyed sentries patrol the corridors — wander too close and they give
chase. Three lives, five named halls, then the deeper dark keeps growing.

## How to play

- **Arrows / WASD** — move (corridor-centring keeps turns smooth)
- **Click or tap a corridor** — pathfind there along the dotted trail
- **Swipe or the on-screen D-pad** — steer on touch screens
- **P** pause · **M** mute · **R** restart

Scoring: gem 50 · golden key 150 · level clear 400 + 5 per second left.

## Run it

Static files, no build step, no network requests. Serve `game/` with any
static server, or from this repository:

```sh
node serve.ts        # then open http://localhost:8080
```

Hand-in (writes `game/`, `screenshots/` and `dossier.json` to the output
directory, `/output` by default):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — page shell
- `game/src/config.js` — constants and the level table
- `game/src/maze.js` — seeded maze generation and BFS pathfinding
- `game/src/input.js` — keyboard / mouse / touch
- `game/src/audio.js` — WebAudio synth sound effects (no audio files)
- `game/src/render.js` — scoreboard, maze, characters and screens
- `game/src/main.js` — game state, movement, sentry AI and the loop
- `main.ts` — hand-in program using `vendor/makefun-game.ts`
- `screenshots/` — real renders of the game in a browser

MIT licensed; see `LICENSE`.
