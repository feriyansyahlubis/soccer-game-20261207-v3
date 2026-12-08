// ai.js — the brains of all ten players: pressing, support runs, the keeper,
// and the carrier's decisions (dribble, pass, shoot). The human's player uses
// the same carrier brain whenever the human gives no input (idle assist), so
// a full match can be simulated in Node with nobody at the keyboard.
import { GOAL, PITCH, SPEEDS } from './config.js';
import { chance, clamp, dist, range } from './random.js';
import { goalMouthY } from './physics.js';

function goalX(team) {
  return team === 'home' ? PITCH.x1 : PITCH.x0;
}

function attackDir(team) {
  return team === 'home' ? 1 : -1;
}

function opponents(state, team) {
  return state.players.filter((p) => p.team !== team);
}

function teammates(state, team) {
  return state.players.filter((p) => p.team === team);
}

function nearestPlayer(list, x, y) {
  let best = null;
  let bd = Infinity;
  for (const p of list) {
    const d = dist(p.x, p.y, x, y);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  return { player: best, dist: bd };
}

// Pick a pass target for a carrier. 'short' favours open, forward teammates;
// 'through' picks a runner ahead of the ball and leads him; 'onetwo' is the
// nearest teammate for a quick wall pass.
export function choosePassTarget(state, carrier, kind) {
  const mates = teammates(state, carrier.team).filter((p) => p !== carrier && !p.isKeeper);
  if (mates.length === 0) return null;
  const dir = attackDir(carrier.team);
  const gx = goalX(carrier.team);
  if (kind === 'onetwo') {
    return { target: nearestPlayer(mates, carrier.x, carrier.y).player, lead: null };
  }
  if (kind === 'through') {
    let best = null;
    let bestScore = -Infinity;
    for (const m of mates) {
      const ahead = (m.x - carrier.x) * dir;
      if (ahead < 10) continue;
      const opp = nearestPlayer(opponents(state, carrier.team), m.x, m.y);
      const space = opp.dist;
      const score = ahead * 0.6 + space * 1.4 - Math.abs(m.y - carrier.y) * 0.3;
      if (score > bestScore) {
        bestScore = score;
        best = m;
      }
    }
    if (!best) return choosePassTarget(state, carrier, 'short');
    const lead = { x: clamp(best.x + dir * 70, PITCH.x0 + 20, PITCH.x1 - 20), y: clamp(best.y, PITCH.y0 + 20, PITCH.y1 - 20) };
    return { target: best, lead };
  }
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    const forward = (m.x - carrier.x) * dir;
    const opp = nearestPlayer(opponents(state, carrier.team), m.x, m.y);
    const d = dist(carrier.x, carrier.y, m.x, m.y);
    const score = forward * 1.6 + opp.dist * 1.2 - d * 0.5 + (m.role === 'playmaker' ? 25 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return { target: best, lead: null };
}

// What the carrier wants to do right now. Recomputed a few times a second.
export function carrierIntent(state, carrier) {
  const rng = state.rng;
  // A keeper with the ball never dribbles: he distributes at once.
  if (carrier.isKeeper) return { kind: 'pass' };
  const gx = goalX(carrier.team);
  const gy = (PITCH.y0 + PITCH.y1) / 2;
  const dGoal = dist(carrier.x, carrier.y, gx, gy);
  const dir = attackDir(carrier.team);
  const press = nearestPlayer(opponents(state, carrier.team), carrier.x, carrier.y);
  const laneOpen = Math.abs(carrier.y - gy) < 130 || dGoal > 320;

  // Just received the ball: take a touch and dribble before deciding.
  if (carrier.holdT > 0) {
    return { kind: 'dribble', tx: clamp(carrier.x + dir * 120, PITCH.x0 + 20, PITCH.x1 - 20), ty: clamp(carrier.y, PITCH.y0 + 30, PITCH.y1 - 30) };
  }
  if (dGoal < 340 && laneOpen && chance(rng, carrier.num === 9 ? 0.66 : 0.46)) {
    return { kind: 'shoot', power: clamp(0.55 + (340 - dGoal) / 400, 0.5, 1) };
  }
  if (press.dist < 34) {
    if (carrier.role === 'playmaker' && chance(rng, 0.45)) return { kind: 'through' };
    return { kind: 'pass' };
  }
  if (dGoal < 380 && chance(rng, 0.08)) return { kind: 'shoot', power: 0.85 };
  // Dribble upfield, bending toward the open lane.
  const targetY = clamp(carrier.y + (gy - carrier.y) * 0.25 + range(rng, -30, 30), PITCH.y0 + 30, PITCH.y1 - 30);
  return { kind: 'dribble', tx: clamp(carrier.x + dir * 160, PITCH.x0 + 20, PITCH.x1 - 20), ty: targetY };
}

// Where a player without the ball should be.
function offBallTarget(state, p) {
  const ball = state.ball;
  const dir = attackDir(p.team);
  const hasBall = ball.owner && ball.owner.team === p.team;
  const gx = goalX(p.team);
  if (p.isKeeper) return null;
  if (hasBall) {
    // Support shape: shift home position toward the ball, attackers push up.
    const push = p.slot === 'FW' || p.slot === 'W' ? 150 : p.slot === 'MF' ? 70 : 20;
    const runPush = ball.owner && ball.owner.role === 'playmaker' && (p.slot === 'FW' || p.slot === 'W') ? 70 : 0;
    return {
      x: clamp(p.hx + (ball.x - p.hx) * 0.55 + dir * (push + runPush) * 0.4, PITCH.x0 + 20, PITCH.x1 - 20),
      y: clamp(p.hy + (ball.y - p.hy) * 0.55, PITCH.y0 + 20, PITCH.y1 - 20),
    };
  }
  // Defending: closest outfielder presses, next one cuts the lane, rest hold shape.
  const mates = teammates(state, p.team).filter((m) => !m.isKeeper);
  const sorted = [...mates].sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
  if (sorted[0] === p) return { x: ball.x, y: ball.y };
  if (sorted[1] === p) {
    const carrier = ball.owner;
    if (carrier) {
      const near = nearestPlayer(teammates(state, carrier.team).filter((m) => m !== carrier && !m.isKeeper), carrier.x, carrier.y).player;
      if (near) return { x: (carrier.x + near.x) / 2, y: (carrier.y + near.y) / 2 };
    }
    return { x: ball.x - dir * 60, y: ball.y };
  }
  return {
    x: clamp(p.hx + (ball.x - p.hx) * 0.3, PITCH.x0 + 20, PITCH.x1 - 20),
    y: clamp(p.hy + (ball.y - p.hy) * 0.3, PITCH.y0 + 20, PITCH.y1 - 20),
  };
}

function keeperTarget(state, keeper) {
  const ball = state.ball;
  const { top, bottom } = goalMouthY();
  const gx = keeper.team === 'home' ? PITCH.x0 + 16 : PITCH.x1 - 16;
  // A shot is coming: dive for the line it will cross.
  if (ball.shot && ball.shot.team !== keeper.team && !ball.owner) {
    const dirX = ball.vx;
    if ((keeper.team === 'home' && dirX < 0) || (keeper.team === 'away' && dirX > 0)) {
      const t = Math.abs((gx - ball.x) / (dirX || 1));
      const crossY = clamp(ball.y + ball.vy * t, top - 10, bottom + 10);
      return { x: gx, y: crossY, dive: true };
    }
  }
  const ty = clamp(ball.y * 0.55 + ((PITCH.y0 + PITCH.y1) / 2) * 0.45, top + 8, bottom - 8);
  return { x: gx, y: ty, dive: false };
}

export function playerSpeed(p, sprinting) {
  let base = SPEEDS.jog;
  if (p.isKeeper) base = SPEEDS.keeper;
  if (sprinting) base = SPEEDS.sprint * (p.role === 'winger' ? 1.15 : 1);
  if (p.stamina < 25) base = Math.min(base, SPEEDS.tired);
  return base * (0.82 + (p.stamina / 100) * 0.18);
}

// Steer one player toward (tx, ty) this tick; returns nothing, mutates p.
export function steerPlayer(p, tx, ty, dt, sprinting, speedMul = 1) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) {
    p.vx *= 0.8;
    p.vy *= 0.8;
    return;
  }
  const sp = playerSpeed(p, sprinting) * speedMul;
  p.vx = (dx / d) * sp;
  p.vy = (dy / d) * sp;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.faceX = dx / d;
  p.faceY = dy / d;
  if (sprinting && !p.isKeeper) p.stamina = Math.max(0, p.stamina - 24 * dt);
  else p.stamina = Math.min(100, p.stamina + 9 * dt);
}

// One AI tick for every player except the human-controlled one (the caller
// decides that). Returns carrier actions the match engine must execute.
export function updateAI(state, dt, controlled) {
  const actions = [];
  const ball = state.ball;
  for (const p of state.players) {
    if (p.holdT > 0) p.holdT -= dt;
    if (p === controlled && state.humanActive) continue;
    p.decideT -= dt;
    if (p.isKeeper) {
      const t = keeperTarget(state, p);
      steerPlayer(p, t.x, t.y, dt, t.dive);
      continue;
    }
    if (ball.owner === p) {
      if (p.decideT <= 0) {
        p.decideT = 0.22 + state.rng() * 0.1;
        p.intent = carrierIntent(state, p);
      }
      const it = p.intent;
      if (it.kind === 'shoot') {
        actions.push({ type: 'shoot', player: p, power: it.power });
        p.intent = { kind: 'dribble', tx: p.x, ty: p.y };
        p.decideT = 0.3;
      } else if (it.kind === 'pass') {
        actions.push({ type: 'pass', player: p, kind: 'short' });
        p.intent = { kind: 'dribble', tx: p.x, ty: p.y };
        p.decideT = 0.3;
      } else if (it.kind === 'through') {
        actions.push({ type: 'pass', player: p, kind: 'through' });
        p.intent = { kind: 'dribble', tx: p.x, ty: p.y };
        p.decideT = 0.3;
      } else steerPlayer(p, it.tx, it.ty, dt, state.rng() < 0.25);
      continue;
    }
    const t = offBallTarget(state, p);
    if (t) {
      // The presser chases at slightly less than full pace, so a dribbler
      // who picks his lane can beat the press and reach the final third.
      const pressing = ball.owner && ball.owner.team !== p.team && dist(p.x, p.y, ball.x, ball.y) < 130;
      const sprint = pressing && p.stamina > 30;
      steerPlayer(p, t.x, t.y, dt, sprint, pressing ? 0.88 : 1);
    }
  }
  return actions;
}
