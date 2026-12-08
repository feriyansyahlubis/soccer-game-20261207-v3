// debug sim: log every goal and every kickoff to find the scoring bug.
import { createMatch, updateMatch } from '/home/hatch/workspace/makefun/soccer-game-20261207/game/src/match.js';

const state = createMatch(120);
state.phase = 'kickoff';
state.phaseTimer = 0.05;
const dt = 1 / 60;
let steps = 0;
let lastPhase = state.phase;
let lastScore = 0;
while (state.phase !== 'fulltime' && steps < 60 * 180) {
  updateMatch(state, dt);
  steps++;
  if (state.phase !== lastPhase) {
    console.log(
      `t=${state.clock.toFixed(2)} phase ${lastPhase} -> ${state.phase} score=${state.score.home}-${state.score.away} ` +
        `ball=(${Math.round(state.ball.x)},${Math.round(state.ball.y)}) owner=${state.ball.owner ? state.ball.owner.team + '#' + state.ball.owner.number + ':' + state.ball.owner.role : 'none'} ` +
        `lastTouch=${state.ball.lastTouch ? state.ball.lastTouch.team + '#' + state.ball.lastTouch.number : 'none'}`,
    );
    lastPhase = state.phase;
  }
  if (state.score.home + state.score.away !== lastScore) lastScore = state.score.home + state.score.away;
}
console.log(`end: phase=${state.phase} clock=${state.clock.toFixed(1)} score=${state.score.home}-${state.score.away}`);
