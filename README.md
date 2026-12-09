# Neon Tide Pinball

A complete, original pinball game on a bioluminescent deep-sea reef table:
jellyfish pop bumpers, coral ramps, a trench drain, and an Abyss Lock that
starts multiball. All art is drawn on canvas, all sound is synthesised
WebAudio — no image or audio files, no network requests, no libraries.

## How to play

- **Z / Left Shift** — left flipper. **/ / Right Shift** — right flipper.
  The on-screen flipper buttons work with mouse or touch too.
- **Hold Space (or Down)** to charge the plunger, **release** to launch.
- **N** — nudge the table. Three nudges within two seconds is a TILT and the
  flippers go dead for three seconds.
- **P** — pause. **M** — mute. **R** — restart after game over.
- Click anywhere on the table (or press Z) to start from the title screen.

## Rules worth chasing

- **Jellyfish bumpers** +100 each, with a kick.
- **Coral Ramp and Trench Ramp** +500 each. Ride one ramp and then the other
  within 8 seconds for a **COMBO** (double ramp points + 500) that lights the
  **JACKPOT**.
- **T-I-D-E targets** on the left wall, +250 each. Light all four to raise
  the score multiplier by 1 (up to x5).
- **N-E-O rollover lanes** across the top arch: light all three for a
  **SKILL SHOT** +1000 and another multiplier step.
- **Inlane rollovers** +150; **slingshots** +50.
- **Abyss Lock** scoop: park a slow ball in it three times to start
  **3-ball MULTIBALL**. While multiball runs, the lit JACKPOT star pays 5000.
- **Ball save** runs for 8 seconds after every launch — drain during it and
  the ball comes back.
- **3 balls per game.** Your best score and top 5 are kept in this browser's
  local storage.

## How to run it

Serve `game/` with any static server (for example `node serve.ts` from the
kit, or `python3 -m http.server` inside `game/`) and open `index.html` in a
desktop browser. Everything loads from files under `game/`.

## How to verify it

`main.ts` (Node 22, standard library only) imports the game's pure physics
module and runs scripted checks — plunge, bumper +100, ramp sensor +500,
drain losing a ball, game over after 3 drains, T-I-D-E raising the
multiplier — then copies `game/` and `screenshots/` to `/output` and writes
`/output/dossier.json`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Files

- `game/index.html` — canvas + HUD, loads `src/main.js`.
- `game/src/config.js` — all tuning constants, named.
- `game/src/random.js` — seeded RNG (cosmetic jitter only).
- `game/src/table.js` — table geometry: walls, ramps, bumpers, targets, lanes.
- `game/src/physics.js` — pure rules: step, collisions, scoring, multiball.
- `game/src/render.js` — canvas drawing: reef, lights, HUD, screens.
- `game/src/input.js` — keyboard, mouse and touch.
- `game/src/audio.js` — synthesised WebAudio sounds.
- `game/src/shots.js` — the four deterministic `?shot=` screenshot scenes.
- `game/src/main.js` — game loop and wiring.
- `main.ts` — Node hand-in program and scripted verification.
- `shots.json` — the four screenshot definitions.
