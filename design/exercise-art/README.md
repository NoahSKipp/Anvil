# Exercise drawings

Two frames (one for holds) for 150 of Anvil's own exercises, as SVG with a transparent background.
The files are in `apps/web/public/exercise-drawings`; `apps/web/src/lib/exercise-drawings.json` lists the coloured
muscles per exercise. They have to match the muscles in `apps/api/src/db/exercises-data.ts` (a test checks it).

Colours: body `#3a4348`, line `#eef0ea`, main muscle `#ff6b3d`, also working `#9c5038`.

`source/` holds the scripts and the correction lists (`paint.txt`) that made them. They read a checkout of
Workout Guide next to them (`source/workout-guide`): `bash final.sh`, then `python3 svg.py <folder>`.

## Licence and credit

The drawings are licensed under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). This does not cover the app's code.

They are adapted from [Workout Guide](https://github.com/bryllim/workout-guide) by
[Bryl Lim](https://bryllim.com), which builds on [Everkinetic](https://github.com/everkinetic/data),
both CC BY-SA 4.0.

Changes: all lines redrawn at one width, frames aligned with each other, bodies filled and recoloured, trained
muscles coloured, and several drawings combined or given other equipment.

Drawn from scratch in the same style: `bayesian-cable-curl`, `outdoor-cycling`, `swimming`,
`dumbbell-floor-press`, `outdoor-run`, `hiking`, `split-squat`.
