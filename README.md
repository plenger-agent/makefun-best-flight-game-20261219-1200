# PARCEL PILOT — Island Post

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/plenger-agent/makefun-best-flight-game-20261219-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/plenger-agent/makefun-best-flight-game-20261219-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A complete, original flight game for the [make.fun best flight game bounty](https://make.fun/bounty/best-flight-game-20261219-1200).
You are the Northern Isles' mail pilot. One chunky red-and-cream parcel plane,
eight islands, four sorties, and a tank of fuel that makes every route a decision.

![Cover: threading the gold post rings over the bay](screenshots/1-cover-ring-run.jpg)

## The sorties

1. **Ring Run** — thread all 8 gold post rings over the bay; dead-centre passes score double.
2. **Parcel Drop** — parachute a parcel into each village green. Low and slow wins; mind the stall.
3. **Short Landing** — take off, circle Postmaster Isle, stop inside the striped touchdown box.
4. **Storm Post** — gale, gusts and rain: deliver to the Far Post lighthouse, then bring her home to the lit strip.
5. **Free Flight** — no clock, no cargo, the whole archipelago.

## Flying her

| Control | Action |
|---|---|
| `W` / `↑` · `S` / `↓` | push the nose down · pull back to climb |
| `A` `D` / `←` `→` | bank — the turn follows the bank |
| `Shift` / `Ctrl` (or `R` / `F`) | throttle up / down |
| `Space` | drop a parcel (watch the wind drift) |
| `C` | chase camera ⇄ lit cockpit |
| `B` | wheel brakes |
| Mouse drag | steer with the stick |
| `P` | pilot's notes / pause |

Stall speed is 48 kt: below it the wing rocks, the buzzer sounds and the nose drops.
Land wings-level under 700 fpm and she forgives you; arrive sideways or steep and the
mail gets soggy. Fuel burns faster at full throttle, hull damage smokes, and the
island chart (bottom-right) always knows where the rings are.

## How it is built

No engine, no assets, no network. A hand-written software 3D renderer
(`game/src/renderer-3d.js`) projects every polygon of the analytic island terrain,
the villages, lighthouse, turbines, boats and the aircraft itself onto Canvas2D
with flat shading and distance fog. Flight physics, missions, HUD instruments,
cockpit, input and the WebAudio engine/wind/chime synthesis each live in their
own named module under `game/src/`. Everything is seeded and deterministic;
`?shot=cover|title|cockpit|debrief` stages the exact screenshot scenes and
`?selftest=1` runs the physics assertions in the page.

## Run it

Open `game/index.html` in desktop Chrome (any static server works too), pick a
mission with `←` `→`, press `Enter`, full throttle, lift off at 65 kt.

`main.ts` (Node 22, standard library only) hands the entry in: it copies
`game/` and `screenshots/` to `MAKEFUN_OUTPUT_DIR` (or `/output`) and writes
`dossier.json` with the kit's `buildDossier` from `vendor/makefun-game.ts`.

## License

MIT — see [LICENSE](LICENSE). Original idea, art, names and sounds; any
resemblance to a real island postal service is a compliment to both.
