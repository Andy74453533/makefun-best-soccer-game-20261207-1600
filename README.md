[![make.fun — best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Andy74453533/makefun-best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Andy74453533/makefun-best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

# Sunset Strikers — a 5-a-side soccer game

A 2D arcade soccer game built for the [make.fun best soccer game bounty](https://make.fun/bounty/best-soccer-game-20261207-1600). Ember FC take on Harbor Rovers in a two-minute sunset derby: five players a side, a striped pitch with two goals, a live scoreboard and clock, and a match that ends at full time.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any static server — `node serve.ts` serves it on http://localhost:8080). No network, no build step — every file the game loads lives under `game/`, and the sound is synthesised with Web Audio.

- **Move** — WASD or arrow keys. You play the gold-ringed striker.
- **Sprint** — hold Shift. Sprinting drains stamina (the bar under your player); tired legs run slower, so spend it on the break.
- **Pass** — tap Space to pass to the best teammate ahead of you.
- **Shoot** — hold Space to charge, release to shoot at the goal. The longer the hold, the harder the shot — and the higher it rises.
- **Aim a kick** — click anywhere on the pitch to kick the ball toward that spot.
- **Switch player** — Tab or Q hands you the teammate nearest the ball.
- **Pause** — P or Esc · **Restart** — R · **Mute** — M

## The match

- **Two teams of five** — a goalkeeper, two defenders and two forwards each, in original red (Ember FC) and teal (Harbor Rovers) kits with names and shirt numbers.
- **Real football shape** — teammates hold a formation that slides toward the play, the nearest player presses the ball carrier, defenders drop when the ball is lost, and the goalkeeper guards the line and rushes a loose ball.
- **Passing, pressing and shooting** — dribble upfield, pass when pressed, shoot when in range; the keeper can be beaten, and a shot that rises can dip under the bar.
- **A crowd that reacts** — the stands bounce and the goal banner goes up every time the ball crosses the line, with a synthesised cheer.
- **A match that ends** — two minutes on the clock, a goal celebration and a fresh kick-off after every goal, and a full-time panel with the result and a rematch.

## How it runs

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to the output directory and writes `output/dossier.json` with `buildDossier` from `vendor/makefun-game.ts`:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

The source is split by job: `config.js` (tuning and colours), `random.js` (seeded play), `input.js` (keyboard and mouse), `teams.js` (squads and formations), `physics.js` (ball, trapping, collisions), `ai.js` (pressing, passing, shooting, goalkeeping), `world.js` (clock, score, stamina, kicks), `audio.js` (synthesised sound), `render.js` (pitch, crowd, players, HUD) and `shots.js` (the staged screenshot scenes).
