# Aerolith: Stormfall

An original 3D open-world superhero flying game for desktop and mobile browsers. Open `index.html` to play. The whole game is that one file: no downloads, no server and no outside assets.

## Controls

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Move or steer | WASD and mouse | Left stick, drag the right side |
| Take off or rise | Space or G | FLY |
| Super speed or boost | Shift | BOOST |
| Descend, land | Ctrl or C, L | DOWN, LAND |
| Punch combo or throw | Left click | PUNCH |
| Flare beams | Right click | FLARE |
| Frost, Gale | Q, E | FROST, GALE |
| Lift, slam, smash | F | STRENGTH |
| Stormheart (when charged) | R | STORM |
| Storm Sense, lock on | V, T | SENSE, LOCK |
| Barrel roll | X, or double-tap A or D | ROLL |
| Map, pause | M, Esc | II |

In a normal browser tab, Ctrl+W can close the page, so use C to descend while moving forward.

## Working on it

The source is in `src/`. After a change, rebuild `index.html`:

```
node tools/build.mjs
```

Files in `src/` are joined in name order and inlined with `vendor/three.min.js` (three.js r160, MIT license, see `vendor/THREE-LICENSE`).

For automated tests, set `window.__AEROLITH_TEST = {}` before the page loads. The game then stops running by itself and exposes `step(dt)`, `renderFrame(dt)` and its main objects on that name.
