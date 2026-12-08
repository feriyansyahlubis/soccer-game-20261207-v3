[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/feriyansyahlubis/soccer-game-20261207-v3/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/feriyansyahlubis/soccer-game-20261207-v3/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

# Senja Cup: Tactics Night

A complete 5v5 night soccer game under the floodlights, built for the
[make.fun](https://make.fun) bounty
[best-soccer-game-20261207-1600](https://make.fun/bounty/best-soccer-game-20261207-1600).
SENJA FC vs PELITA FC, two 60-second halves on a 90-minute clock, played
offline in a desktop browser from static files — no engine, no network.

## What makes it Tactics Night

- **Pick your tactics before kick-off:** three formations (2-2 Serang,
  1-2-1 Seimbang, 3-1 Bertahan) and three roles on the pitch — #10 Playmaker
  (passing +25%), #9 Target Man (shooting +25%), #7 Winger (sprint +15%).
- **Real football depth:** short passes, through balls, one-two wall passes,
  charged shots that rise, sprint stamina (bars above every player),
  pressing and tackles, fouls and yellow cards, offside line shown while you
  attack, corners, free kicks, goal kicks and throw-ins.
- **A match that ends:** half-time with substitutions, full-time with a
  stats table (possession %, shots, shots on target, passes, tackles, xG)
  and the goal scorers, then play again.
- **Feel:** goal celebrations with confetti, a crowd that jumps when the
  ball crosses the line, a live match feed (goals, cards, saves, subs), and
  synthesized WebAudio sounds (whistles, boot thumps, crowd roar) — no audio
  files.

## Controls

- **WASD / arrows** — move (the ring marks the player you control)
- **Shift** — sprint (drains stamina)
- **Z** — short pass · **X** — through ball · **C** — one-two
- **Hold Space** — charge a shot, release to shoot
- **Mouse** — click a teammate to pass to him, right-click to shoot at the goal
- **P** pause · **M** mute · **R** restart from full-time

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and
writes `dossier.json` with the vendored make.fun library. The game itself is
vanilla JavaScript on a 2D canvas, split into one file per job (`config`,
`random`, `physics`, `ai`, `match`, `render`, `input`, `shots`, `main`).

## License

MIT
