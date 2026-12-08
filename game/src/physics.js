// physics.js — ball flight (with height, so a shot rises and a pass travels)
// and the gentle player-player separation that keeps the pitch readable.
import { BALL_R, GOAL, PITCH, PLAYER_R } from './config.js';
import { clamp } from './random.js';

export function integrateBall(ball, dt) {
  if (ball.owner) return;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  // Air drag on the ground game, stronger drag while the ball is up.
  const drag = ball.z > 1 ? 0.55 : 0.9;
  const f = Math.exp(-drag * dt);
  ball.vx *= f;
  ball.vy *= f;
  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= 980 * dt;
    if (ball.z <= 0 && ball.vz < 0) {
      ball.z = 0;
      ball.vz = -ball.vz * 0.42;
      if (Math.abs(ball.vz) < 60) ball.vz = 0;
      ball.vx *= 0.72;
      ball.vy *= 0.72;
    }
  }
  if (ball.z < 0) ball.z = 0;
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

export function stopBall(ball) {
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
}

// Keep players from stacking on one spot; keepers and outfielders alike.
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_R * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

export function clampPlayerToPitch(p) {
  p.x = clamp(p.x, PITCH.x0 + PLAYER_R, PITCH.x1 - PLAYER_R);
  p.y = clamp(p.y, PITCH.y0 + PLAYER_R, PITCH.y1 - PLAYER_R);
}

export function goalMouthY() {
  const cy = (PITCH.y0 + PITCH.y1) / 2;
  return { top: cy - GOAL.halfHeight, bottom: cy + GOAL.halfHeight, cy };
}

export function inGoalMouth(y) {
  const { top, bottom } = goalMouthY();
  return y > top && y < bottom;
}

export function ballRadius() {
  return BALL_R;
}
