# Conduit Planisphere

Action, medium. In a substation relay trench you spin stacked star-wheel masks over plasma-conduit planispheres. Where the windows of every wheel line up, stars show. Match the pattern on the far-side indicator, hold it, and a sky portal opens. Open every portal before the fog hides the indicators, the timer runs out, or the arcing surges destroy the conduit.

## Run it
ES modules do not load from `file://`, so serve the folder:

    python3 -m http.server 8000      # then open http://localhost:8000
    # or VS Code Live Server, or: npx serve

## Rules
- Each chart is a stack of wheels. A star is revealed only if every wheel has a window over it. A wheel's angle is always 0 to 360 degrees.
- Spin a selected wheel in 15 degree steps (A/D), or drag its rim for a free spin with momentum. Space snaps to the 15 degree grid; pressing it (or releasing a drag) within 4 degrees of the grid is an exact snap and scores a bonus.
- A pattern that matches the indicator and holds still for 0.45 s completes that constellation (+100). Finishing a chart's last constellation opens its portal (+250). Each completed constellation pushes the fog back.
- Fog sweeps across the indicator row. An indicator fully covered before its portal is open means the portal is lost and the run ends. F flushes the fog back (6 s cooldown).
- Surges show a warning arc and ring on a wheel, then strike it only if your cursor is still on that wheel: kick it off its angle, jam it for a couple of seconds, or damage the conduit (3 integrity). Move off a warned wheel to dodge.
- Score: +25 per exact snap, +5 per second left, +150 per conduit left at the end of a level.

## Controls
Tab, Q/E or Up/Down select a wheel. A/D or Left/Right spin it. Drag a wheel rim to spin it, click to select. Space or Enter snaps. F flushes fog. R resets the level. Esc pauses. Touch devices get Wheel-/Wheel+, spin and Snap buttons plus drag-to-spin.

## Levels
| # | Name | Charts | Wheels | Challenge |
|---|------|--------|--------|-----------|
| 1 | Spin Up | 1 | 2 | One constellation, no fog, no surges, 180 s |
| 2 | First Haze | 1 | 3 | Very slow fog, no surges |
| 3 | Twin Portals | 2 | 4 | Two portals, normal fog, slow kick surges |
| 4 | Sequence | 1 | 3 | Two constellations in a row, faster fog, jamming surges |
| 5 | Shared Shafts | 3 | 5 | Wheels shared between charts, fog covers several indicators at once, faster kick surges |
| 6 | Grand Planisphere | 4 | 7 | All mechanics; the master chart (4 wheels, 5 stars) stays sealed until the other three portals are open |

## Structure
    index.html            markup, screens and overlays
    styles/main.css       styling, per-level themes, responsive, reduced motion
    src/main.js           entry: DOM lookup, HUD/overlay adapter, creates Game, listeners once
    src/game.js           state, scenes, the single rAF loop, score, health, timer, restart
    src/levels.js         the 6 levels as data
    src/input.js          keyboard / pointer drag / button actions
    src/renderer.js       canvas drawing, arcs, fog, particles, shake
    src/wheels.js  src/constellations.js  src/fog.js  src/surges.js    rules
    tests/run-tests.mjs   headless tests      tools/gen-levels.mjs   optional level generator
    package.json          only sets "type": "module" so Node can run the tests

## Tests
`node tests/run-tests.mjs` (Node 18+). Last run: 55 passed, 0 failed. It covers syntax and import paths, reveal logic and portal opening, all 6 levels cleared in order by a scripted solver that also dodges surges (the run finishes with full health), a slow-paced run of the same solver, game over by health, fog and time, pause freezing spin, fog and surges, level reset, restart, menu, one rAF chain, delta cap, angle normalization, jammed wheels, pointer drag and snap, and the renderer drawing every level against a mock canvas.

Not tested: the real look and feel in a browser, real keyboard, mouse and touch events (input.js is only syntax- and import-checked), DOM overlays and focus, and performance. The solver is far faster than a person (a level takes it 1 to 10 s), so human difficulty and fog speeds are untuned estimates.
