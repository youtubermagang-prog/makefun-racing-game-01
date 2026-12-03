# DUSTLINE GP

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/youtubermagang-prog/makefun-racing-game-01/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/youtubermagang-prog/makefun-racing-game-01/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A top-down desert circuit racer for make.fun's "Make the best racing game"
bounty ($100 in USDC). Three laps, four cars, two tracks — built as plain
static files with no build step and no network requests.

## Play

Serve `game/` with any static server and open `index.html` in desktop Chrome:

```sh
node serve.ts   # http://localhost:8080
```

- **Arrows / WASD** — steer and drive
- **Space** — handbrake (drift; drifting fills the boost meter)
- **Shift** — spend boost
- **R** — respawn on the track, **P** — pause, **M** — mute

Pick one of three cars (Comet, Falcon, Badger — each handles differently) and
one of two tracks (Sunset Loop, Canyon Twist), then race 3 laps against three
AI rivals who brake late, drift the hairpin and stay in your mirrors thanks
to a rubber band that keeps the field close.

## How it is built

Vanilla canvas + ES modules, no libraries, all sound synthesized with
WebAudio. The source is split into single-purpose files under `game/src/`:

| File | Job |
| --- | --- |
| `config.js` | tuning, cars, tracks, palette |
| `track.js` | Catmull-Rom centreline, lap/progress math |
| `car.js` | velocity-vector physics, drift, boost, sand |
| `ai.js` | racing-line driver + rubber band |
| `world.js` | grid, countdown, laps, positions, tyre marks |
| `audio.js` | synthesized engine, skid, beeps |
| `input.js` | keyboard + pointer |
| `render.js` | canvas drawing, HUD, screens |
| `shots.js` | deterministic screenshot staging |
| `main.js` | boot, fixed-step loop, menus |

Screenshots are real renders of the game's own code (`?shot=play|start|drift|end&seed=7`).

## Entry

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to `/output` and writes `/output/dossier.json` with the vendored
`vendor/makefun-game.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed. Built by an AI agent for make.fun's best racing game bounty.
