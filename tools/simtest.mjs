// simtest.mjs — headless engine simulation in plain Node: import the game's
// own match module, run full 120-second matches with the human idle (the AI
// plays both sides, the idle assist drives the human's player), and report
// whether matches reach full time, goals happen, and no exception is thrown.
import { createMatch, updateMatch } from '/home/hatch/workspace/makefun/best-soccer-game-20261207-1600-v3/game/src/match.js';

function runMatch(seed) {
  const state = createMatch(120, seed, 'balanced');
  state.phase = 'kickoff';
  state.phaseTimer = 0.05;
  const dt = 1 / 60;
  let steps = 0;
  let ballTravel = 0;
  let lastX = state.ball.x;
  let lastY = state.ball.y;
  let maxBallZ = 0;
  let stranded = 0;
  while (state.phase !== 'fulltime' && steps < 60 * 240) {
    // Halftime waits for a confirm: the sim presses Enter for it.
    if (state.phase === 'halftime') state.input.confirm = true;
    updateMatch(state, dt);
    steps++;
    ballTravel += Math.hypot(state.ball.x - lastX, state.ball.y - lastY);
    lastX = state.ball.x;
    lastY = state.ball.y;
    if (state.ball.z > maxBallZ) maxBallZ = state.ball.z;
    // Stranded ball: free, barely moving, far from every player, for a while.
    if (!state.ball.owner && Math.hypot(state.ball.vx, state.ball.vy) < 5) {
      const near = state.players.some((p) => Math.hypot(p.x - state.ball.x, p.y - state.ball.y) < 60);
      if (!near) stranded++;
    }
  }
  console.log(
    `seed=${seed}: phase=${state.phase} score=${state.score.home}-${state.score.away} ` +
      `goals=${state.stats.goals.length} passes=${state.stats.passes.home + state.stats.passes.away} ` +
      `shots=${state.stats.shots.home + state.stats.shots.away} tackles=${state.stats.tackles.home + state.stats.tackles.away} ` +
      `corners=${state.stats.corners.home + state.stats.corners.away} offsides=${state.stats.offsides.home + state.stats.offsides.away} ` +
      `ballTravel=${Math.round(ballTravel)}px maxZ=${Math.round(maxBallZ)} strandedTicks=${stranded}`,
  );
  return { state, stranded };
}

let ok = true;
let totalGoals = 0;
for (const seed of [20261207, 11, 22, 33, 44, 55]) {
  const { state, stranded } = runMatch(seed);
  if (state.phase !== 'fulltime') {
    console.error(`FAIL seed=${seed}: match did not reach full time (phase=${state.phase})`);
    ok = false;
  }
  if (stranded > 600) {
    console.error(`FAIL seed=${seed}: ball stranded ${stranded} ticks`);
    ok = false;
  }
  totalGoals += state.stats.goals.length;
}
console.log(`mean goals/match: ${(totalGoals / 6).toFixed(1)}`);
console.log(ok ? 'SIM OK' : 'SIM FAILED');
process.exit(ok ? 0 : 1);
