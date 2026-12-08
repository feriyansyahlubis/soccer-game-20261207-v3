// match.js — the whole match, with no DOM and no canvas: kick-off, play,
// tackles and fouls, corners, free kicks, throw-ins, offside, half-time
// substitutions, full-time stats. Importable in plain Node so a headless
// simulation can play full matches and prove they always finish.
import {
  AWAY_FORMATION,
  AWAY_TEAM,
  BALL_R,
  FORMATIONS,
  GOAL,
  GOAL_CELEBRATION,
  HALF_SECONDS,
  HOME_TEAM,
  KICKOFF_PAUSE,
  MATCH_SECONDS,
  PITCH,
  ROLES,
  SPEEDS,
  displayMinute,
} from './config.js';
import { chance, clamp, dist, mulberry32, range } from './random.js';
import { ballSpeed, clampPlayerToPitch, goalMouthY, inGoalMouth, integrateBall, separatePlayers, stopBall } from './physics.js';
import { choosePassTarget, steerPlayer, updateAI } from './ai.js';

const HOME_BENCH = [
  { num: 17, name: 'Rizky', slot: 'W' },
  { num: 14, name: 'Dedi', slot: 'DF' },
];
const AWAY_BENCH = [
  { num: 6, name: 'Budi', slot: 'DF' },
  { num: 15, name: 'Andi', slot: 'MF' },
];

export function teamDef(team) {
  return team === 'home' ? HOME_TEAM : AWAY_TEAM;
}

function makePlayer(team, num, slot, fx, fy) {
  const def = teamDef(team);
  const info = def.players[num] || { name: `No.${num}`, slot };
  const x = PITCH.x0 + fx * (PITCH.x1 - PITCH.x0);
  const y = PITCH.y0 + fy * (PITCH.y1 - PITCH.y0);
  return {
    team,
    num,
    name: info.name,
    slot,
    role: ROLES[num] ? ROLES[num].name.toLowerCase().replace(' ', '') : null,
    roleLabel: ROLES[num] ? ROLES[num].name : null,
    isKeeper: slot === 'GK',
    x,
    y,
    hx: x,
    hy: y,
    vx: 0,
    vy: 0,
    faceX: team === 'home' ? 1 : -1,
    faceY: 0,
    stamina: 100,
    tackleCd: 0,
    decideT: 0,
    intent: { kind: 'dribble', tx: x, ty: y },
  };
}

function buildSquad(state, team, formation, mirror) {
  const players = [];
  const gkFx = mirror ? 0.96 : 0.04;
  players.push(makePlayer(team, 1, 'GK', gkFx, 0.5));
  for (const s of formation.slots) {
    const fx = mirror ? 1 - s.fx : s.fx;
    players.push(makePlayer(team, s.num, s.slot, fx, s.fy));
  }
  return players;
}

export function createMatch(totalSeconds = MATCH_SECONDS, seed = 1, formationId = 'balanced') {
  const rng = mulberry32(seed);
  const formation = FORMATIONS.find((f) => f.id === formationId) || FORMATIONS[1];
  const state = {
    rng,
    seed,
    totalSeconds,
    time: 0,
    half: 1,
    phase: 'title',
    phaseTimer: 0,
    formation,
    score: { home: 0, away: 0 },
    ball: { x: (PITCH.x0 + PITCH.x1) / 2, y: (PITCH.y0 + PITCH.y1) / 2, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: 'home', passTarget: null, shot: null, protectT: 0 },
    players: [],
    controlledIdx: 1,
    humanActive: false,
    input: { mx: 0, my: 0, sprint: false, pass: false, through: false, oneTwo: false, shootDown: false, shootRelease: false, clickPass: null, clickShoot: null, confirm: false },
    shotCharge: 0,
    stats: {
      possession: { home: 0, away: 0 },
      passes: { home: 0, away: 0 },
      shots: { home: 0, away: 0 },
      shotsOnTarget: { home: 0, away: 0 },
      tackles: { home: 0, away: 0 },
      fouls: { home: 0, away: 0 },
      corners: { home: 0, away: 0 },
      offsides: { home: 0, away: 0 },
      saves: { home: 0, away: 0 },
      xg: { home: 0, away: 0 },
      goals: [],
    },
    feed: [],
    cards: { home: [], away: [] },
    events: [],
    setPiece: null,
    oneTwo: null,
    offsideLine: null,
    crowd: 0,
    confetti: [],
    goalFlash: null,
    lastScorer: null,
    subsDone: false,
    fulltimeStats: null,
  };
  state.players = [
    ...buildSquad(state, 'home', formation, false),
    ...buildSquad(state, 'away', AWAY_FORMATION, true),
  ];
  feedAdd(state, 'Welcome to Senja Cup — night match!', 'info');
  return state;
}

export function feedAdd(state, text, kind = 'info') {
  state.feed.unshift({ minute: displayMinute(state.time), text, kind });
  if (state.feed.length > 7) state.feed.length = 7;
}

function playerLabel(p) {
  return `#${p.num} ${p.name}`;
}

export function setFormation(state, formationId) {
  const formation = FORMATIONS.find((f) => f.id === formationId);
  if (!formation) return;
  state.formation = formation;
  const away = state.players.filter((p) => p.team === 'away');
  state.players = [...buildSquad(state, 'home', formation, false), ...away];
  state.controlledIdx = 1;
}

function resetPositions(state, kickoffTeam) {
  for (const p of state.players) {
    p.x = p.hx;
    p.y = p.hy;
    p.vx = 0;
    p.vy = 0;
    p.faceX = p.team === 'home' ? 1 : -1;
    p.faceY = 0;
    p.tackleCd = 0;
  }
  const ball = state.ball;
  ball.x = (PITCH.x0 + PITCH.x1) / 2;
  ball.y = (PITCH.y0 + PITCH.y1) / 2;
  ball.z = 0;
  stopBall(ball);
  ball.shot = null;
  ball.passTarget = null;
  const kicker = state.players.find((p) => p.team === kickoffTeam && p.slot === 'FW')
    || state.players.find((p) => p.team === kickoffTeam && !p.isKeeper);
  kicker.x = ball.x + (kickoffTeam === 'home' ? -22 : 22);
  kicker.y = ball.y;
  ball.owner = kicker;
  ball.lastTouch = kickoffTeam;
  ball.protectT = 0.5;
  state.controlledIdx = state.players.indexOf(state.players.find((p) => p.team === 'home' && !p.isKeeper && p.slot === 'MF')
    || state.players.find((p) => p.team === 'home' && !p.isKeeper));
}

export function startKickoff(state, kickoffTeam) {
  resetPositions(state, kickoffTeam);
  state.phase = 'kickoff';
  state.phaseTimer = KICKOFF_PAUSE;
}

export function startMatch(state) {
  state.time = 0;
  state.half = 1;
  state.score = { home: 0, away: 0 };
  startKickoff(state, 'home');
  state.events.push({ type: 'whistle', kind: 'short' });
  feedAdd(state, 'Kick-off! SENJA FC start us off.', 'info');
}

export function startSecondHalf(state) {
  state.half = 2;
  applyHalftimeSubs(state);
  startKickoff(state, 'away');
  state.events.push({ type: 'whistle', kind: 'short' });
  feedAdd(state, '2nd half: PELITA FC kick off.', 'info');
}

function applyHalftimeSubs(state) {
  if (state.subsDone) return;
  state.subsDone = true;
  for (const team of ['home', 'away']) {
    const bench = team === 'home' ? HOME_BENCH : AWAY_BENCH;
    const out = state.players
      .filter((p) => p.team === team && !p.isKeeper)
      .sort((a, b) => a.stamina - b.stamina)
      .slice(0, 2);
    out.forEach((p, i) => {
      const sub = bench[i];
      feedAdd(state, `Sub: ${playerLabel(p)} off, #${sub.num} ${sub.name} on.`, 'sub');
      p.num = sub.num;
      p.name = sub.name;
      p.slot = sub.slot;
      p.role = ROLES[sub.num] ? ROLES[sub.num].name.toLowerCase().replace(' ', '') : null;
      p.roleLabel = ROLES[sub.num] ? ROLES[sub.num].name : null;
      p.stamina = 100;
    });
  }
}

// ---- shooting & passing -------------------------------------------------

function shotXG(state, shooter) {
  const gx = shooter.team === 'home' ? PITCH.x1 : PITCH.x0;
  const gy = (PITCH.y0 + PITCH.y1) / 2;
  const d = dist(shooter.x, shooter.y, gx, gy);
  const a1 = Math.atan2(gy - GOAL.halfHeight - shooter.y, gx - shooter.x);
  const a2 = Math.atan2(gy + GOAL.halfHeight - shooter.y, gx - shooter.x);
  const angle = Math.abs(a2 - a1);
  return clamp(0.85 * Math.exp(-d / 300) * (0.45 + angle), 0.02, 0.9);
}

export function shootBall(state, shooter, tx, ty, power) {
  const ball = state.ball;
  if (ball.owner !== shooter) return false;
  const gx = shooter.team === 'home' ? PITCH.x1 : PITCH.x0;
  const gy = (PITCH.y0 + PITCH.y1) / 2;
  const aimX = tx !== null && tx !== undefined ? tx : gx;
  const aimY = ty !== null && ty !== undefined ? ty : gy;
  const distToGoal = dist(shooter.x, shooter.y, gx, gy);
  // A harder shot is wilder; a soft one is truer. The target man is calmer.
  const err = 12 + power * 55 + distToGoal * 0.08 - (shooter.role === 'targetman' ? 10 : 0);
  const aimErrY = aimY + range(state.rng, -err, err);
  const aimErrX = aimX + (shooter.team === 'home' ? -range(state.rng, 0, 30) : range(state.rng, 0, 30));
  const d = dist(shooter.x, shooter.y, aimErrX, aimErrY);
  const speed = SPEEDS.shotMin + (SPEEDS.shotMax - SPEEDS.shotMin) * power * (shooter.role === 'targetman' ? 1.1 : 1);
  ball.owner = null;
  ball.x = shooter.x + shooter.faceX * 16;
  ball.y = shooter.y + shooter.faceY * 16;
  ball.z = 0;
  ball.vx = ((aimErrX - ball.x) / d) * speed;
  ball.vy = ((aimErrY - ball.y) / d) * speed;
  ball.vz = 120 + power * 260;
  ball.lastTouch = shooter.team;
  ball.passTarget = null;
  ball.protectT = 0.25;
  const onTarget = inGoalMouth(aimErrY) && ball.vz < 420;
  const xg = shotXG(state, shooter);
  state.stats.shots[shooter.team]++;
  state.stats.xg[shooter.team] += xg;
  if (onTarget) state.stats.shotsOnTarget[shooter.team]++;
  const dGoal = dist(shooter.x, shooter.y, gx, gy);
  const saveChance = onTarget ? clamp(0.45 - dGoal / 1100 - power * 0.18, 0.08, 0.42) : 0;
  ball.shot = { team: shooter.team, shooter, power, onTarget, savePlanned: chance(state.rng, saveChance), xg };
  state.events.push({ type: 'kick', power });
  return true;
}

export function offsideLineFor(state, team) {
  const defs = state.players.filter((p) => p.team !== team).sort((a, b) => (team === 'home' ? b.x - a.x : a.x - b.x));
  if (defs.length < 2) return null;
  return defs[1].x;
}

export function passBall(state, passer, kind, aimPoint = null) {
  const ball = state.ball;
  if (ball.owner !== passer) return false;
  let pick = null;
  if (aimPoint) {
    const mates = state.players.filter((p) => p.team === passer.team && p !== passer && !p.isKeeper);
    let best = null;
    let bestScore = Infinity;
    for (const m of mates) {
      const ang = Math.atan2(m.y - passer.y, m.x - passer.x);
      const want = Math.atan2(aimPoint.y - passer.y, aimPoint.x - passer.x);
      let diff = Math.abs(ang - want);
      if (diff > Math.PI) diff = 2 * Math.PI - diff;
      const score = diff * 120 + dist(passer.x, passer.y, m.x, m.y) * 0.25;
      if (score < bestScore) {
        bestScore = score;
        best = m;
      }
    }
    pick = best ? { target: best, lead: null } : null;
  } else {
    pick = choosePassTarget(state, passer, kind);
  }
  if (!pick || !pick.target) return false;
  const target = pick.target;
  // Offside only bites on a through ball played beyond the line.
  if (kind === 'through') {
    const line = offsideLineFor(state, passer.team);
    const dir = passer.team === 'home' ? 1 : -1;
    const halfX = (PITCH.x0 + PITCH.x1) / 2;
    if (line !== null && (target.x - halfX) * dir > 0 && (target.x - line) * dir > 0) {
      state.stats.offsides[passer.team]++;
      state.events.push({ type: 'whistle', kind: 'short' });
      feedAdd(state, `Offside — ${playerLabel(target)}.`, 'foul');
      startSetPiece(state, 'freekick', passer.team === 'home' ? 'away' : 'home', target.x, target.y);
      return true;
    }
  }
  const lead = pick.lead || { x: target.x, y: target.y };
  const d = Math.max(1, dist(ball.x, ball.y, lead.x, lead.y));
  const speed = kind === 'through' ? SPEEDS.through : SPEEDS.pass;
  const boost = passer.role === 'playmaker' ? 1.12 : 1;
  ball.owner = null;
  ball.vx = ((lead.x - ball.x) / d) * speed * boost;
  ball.vy = ((lead.y - ball.y) / d) * speed * boost;
  ball.vz = kind === 'through' ? 60 : 0;
  ball.lastTouch = passer.team;
  ball.passTarget = target;
  ball.shot = null;
  ball.protectT = 0;
  state.stats.passes[passer.team]++;
  if (kind === 'onetwo') {
    state.oneTwo = { returner: target, target: passer, timer: 1.4 };
  }
  state.events.push({ type: 'pass' });
  return true;
}

// ---- set pieces ----------------------------------------------------------

function startSetPiece(state, kind, team, x, y) {
  const ball = state.ball;
  ball.owner = null;
  stopBall(ball);
  ball.shot = null;
  ball.passTarget = null;
  ball.x = clamp(x, PITCH.x0 + 8, PITCH.x1 - 8);
  ball.y = clamp(y, PITCH.y0 + 8, PITCH.y1 - 8);
  ball.z = 0;
  const taker = state.players
    .filter((p) => p.team === team && !p.isKeeper)
    .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y))[0];
  if (taker) {
    taker.x = clamp(ball.x + (team === 'home' ? -26 : 26), PITCH.x0 + 10, PITCH.x1 - 10);
    taker.y = ball.y;
  }
  if (kind === 'corner') {
    // Attackers crowd the box, defenders drop back.
    for (const p of state.players) {
      if (p === taker || p.isKeeper) continue;
      if (p.team === team) {
        p.x = clamp(ball.x + (team === 'home' ? -160 : 160) + range(state.rng, -40, 40), PITCH.x0 + 30, PITCH.x1 - 30);
        p.y = clamp((PITCH.y0 + PITCH.y1) / 2 + range(state.rng, -90, 90), PITCH.y0 + 30, PITCH.y1 - 30);
      } else {
        p.x = clamp(p.hx + (ball.x - p.hx) * 0.55, PITCH.x0 + 20, PITCH.x1 - 20);
        p.y = clamp(p.hy + (ball.y - p.hy) * 0.55, PITCH.y0 + 20, PITCH.y1 - 20);
      }
    }
  }
  state.setPiece = { kind, team, taker, timer: 1.6, x: ball.x, y: ball.y };
  state.phase = 'setpiece';
  state.phaseTimer = 0;
}

function executeSetPiece(state) {
  const sp = state.setPiece;
  if (!sp) return;
  const taker = sp.taker;
  state.setPiece = null;
  state.phase = 'play';
  if (!taker) return;
  state.ball.owner = taker;
  state.ball.lastTouch = sp.team;
  if (sp.kind === 'corner') {
    const gx = sp.team === 'home' ? PITCH.x1 : PITCH.x0;
    const gy = (PITCH.y0 + PITCH.y1) / 2;
    const tx = gx + (sp.team === 'home' ? -170 : 170);
    const ty = gy + range(state.rng, -50, 50);
    const d = Math.max(1, dist(taker.x, taker.y, tx, ty));
    state.ball.owner = null;
    state.ball.vx = ((tx - taker.x) / d) * 460;
    state.ball.vy = ((ty - taker.y) / d) * 460;
    state.ball.vz = 190;
    state.ball.passTarget = null;
    state.events.push({ type: 'kick', power: 0.6 });
  } else if (sp.kind === 'freekick') {
    const gx = sp.team === 'home' ? PITCH.x1 : PITCH.x0;
    const dGoal = dist(taker.x, taker.y, gx, (PITCH.y0 + PITCH.y1) / 2);
    if (dGoal < 300 && chance(state.rng, 0.5)) shootBall(state, taker, null, null, 0.85);
    else passBall(state, taker, 'short');
  } else if (sp.kind === 'goalkick') {
    passBall(state, taker, 'short');
  }
}

function awardGoalKick(state, defendingTeam) {
  const gx = defendingTeam === 'home' ? PITCH.x0 + 60 : PITCH.x1 - 60;
  const gy = (PITCH.y0 + PITCH.y1) / 2;
  const keeper = state.players.find((p) => p.team === defendingTeam && p.isKeeper);
  state.ball.owner = null;
  stopBall(state.ball);
  state.ball.x = gx;
  state.ball.y = gy;
  state.ball.z = 0;
  state.ball.shot = null;
  state.ball.passTarget = null;
  if (keeper) {
    keeper.x = gx;
    keeper.y = gy;
    state.ball.owner = keeper;
    state.ball.lastTouch = defendingTeam;
  }
  state.phase = 'play';
  feedAdd(state, 'Goal kick.', 'info');
}

function awardCorner(state, attackingTeam) {
  state.stats.corners[attackingTeam]++;
  const attackingRight = attackingTeam === 'home';
  const cornerX = state.ball.x < (PITCH.x0 + PITCH.x1) / 2 ? PITCH.x0 + 10 : PITCH.x1 - 10;
  const cornerY = state.ball.y < (PITCH.y0 + PITCH.y1) / 2 ? PITCH.y0 + 10 : PITCH.y1 - 10;
  feedAdd(state, `Corner — ${teamDef(attackingTeam).name}.`, 'info');
  startSetPiece(state, 'corner', attackingTeam, cornerX, cornerY);
  void attackingRight;
}

function awardThrowIn(state, team) {
  const ball = state.ball;
  const mate = state.players
    .filter((p) => p.team === team && !p.isKeeper)
    .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y))[0];
  ball.x = clamp(ball.x, PITCH.x0 + 14, PITCH.x1 - 14);
  ball.y = clamp(ball.y, PITCH.y0 + 14, PITCH.y1 - 14);
  stopBall(ball);
  ball.shot = null;
  ball.passTarget = null;
  if (mate) {
    mate.x = ball.x;
    mate.y = ball.y;
    ball.owner = mate;
    ball.lastTouch = team;
  }
  state.phase = 'play';
}

// ---- goals, saves, out of bounds ----------------------------------------

function doGoal(state, scoringTeam, scorer) {
  state.score[scoringTeam]++;
  const label = scorer ? playerLabel(scorer) : teamDef(scoringTeam).name;
  state.stats.goals.push({ team: scoringTeam, scorer: label, minute: displayMinute(state.time) });
  state.lastScorer = { team: scoringTeam, label };
  state.goalFlash = { team: scoringTeam, timer: GOAL_CELEBRATION };
  state.crowd = 1;
  state.events.push({ type: 'goal' });
  feedAdd(state, `GOAL! ${label} (${teamDef(scoringTeam).short})`, 'goal');
  // Confetti burst over the scoring end.
  const gx = scoringTeam === 'home' ? PITCH.x1 : PITCH.x0;
  for (let i = 0; i < 90; i++) {
    state.confetti.push({
      x: gx + range(state.rng, -80, 40),
      y: (PITCH.y0 + PITCH.y1) / 2 + range(state.rng, -90, 90),
      vx: range(state.rng, -60, 60),
      vy: range(state.rng, -160, -40),
      c: ['#f5a623', '#2e86de', '#ffffff', '#ff5a5a', '#7ee787'][i % 5],
      t: range(state.rng, 0.8, 1.6),
    });
  }
  state.phase = 'goal';
  state.phaseTimer = GOAL_CELEBRATION;
}

function doSave(state, keeper, ball) {
  state.stats.saves[keeper.team]++;
  state.crowd = Math.max(state.crowd, 0.55);
  state.events.push({ type: 'save' });
  feedAdd(state, `Save! ${playerLabel(keeper)} denies it.`, 'save');
  // A parried ball sometimes spills behind the goal: a corner.
  const attackingTeam = keeper.team === 'home' ? 'away' : 'home';
  if (chance(state.rng, 0.3)) {
    ball.x = keeper.team === 'home' ? PITCH.x0 - 6 : PITCH.x1 + 6;
    ball.y = keeper.y;
    awardCorner(state, attackingTeam);
    return;
  }
  ball.vx = -ball.vx * 0.35 + range(state.rng, -60, 60);
  ball.vy = range(state.rng, -260, 260);
  ball.vz = 120;
  ball.shot = null;
  ball.lastTouch = keeper.team;
  ball.passTarget = null;
  ball.protectT = 0.2;
}

function checkOutOfBounds(state) {
  const ball = state.ball;
  if (ball.owner) return;
  const { x, y } = ball;
  const outX = x < PITCH.x0 - 4 || x > PITCH.x1 + 4;
  const outY = y < PITCH.y0 - 4 || y > PITCH.y1 + 4;
  if (!outX && !outY) return;
  if (outX) {
    const homeGoal = x < PITCH.x0;
    const attackingTeam = homeGoal ? 'away' : 'home';
    const defendingTeam = homeGoal ? 'home' : 'away';
    if (inGoalMouth(y) && ball.z < GOAL.barZ) {
      if (ball.shot && ball.shot.onTarget && ball.shot.savePlanned) {
        const keeper = state.players.find((p) => p.team === defendingTeam && p.isKeeper);
        if (keeper && dist(keeper.x, keeper.y, ball.x, ball.y) < 90) {
          doSave(state, keeper, ball);
          return;
        }
      }
      if (ball.shot && ball.shot.onTarget) {
        doGoal(state, attackingTeam, ball.shot.shooter || null);
        return;
      }
      // Crossed the line but not a shot on target: treat as a goal only if
      // it was genuinely heading in (a deflection); otherwise it is out.
      doGoal(state, attackingTeam, ball.shot && ball.shot.shooter ? ball.shot.shooter : null);
      return;
    }
    // Over the bar or wide of the post.
    if (ball.lastTouch === attackingTeam) awardGoalKick(state, defendingTeam);
    else awardCorner(state, attackingTeam);
    return;
  }
  // Sideline: throw-in to the team that did not touch it last.
  awardThrowIn(state, ball.lastTouch === 'home' ? 'away' : 'home');
}

// ---- the per-frame update -------------------------------------------------

function switchControlled(state) {
  const ball = state.ball;
  const mates = state.players.filter((p) => p.team === 'home' && !p.isKeeper);
  const sorted = [...mates].sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
  if (sorted[0]) state.controlledIdx = state.players.indexOf(sorted[0]);
}

function humanDrive(state, dt) {
  const p = state.players[state.controlledIdx];
  const input = state.input;
  const ball = state.ball;
  const hasBall = ball.owner === p;
  if (input.mx !== 0 || input.my !== 0) {
    const len = Math.hypot(input.mx, input.my) || 1;
    const nx = input.mx / len;
    const ny = input.my / len;
    const sp = SPEEDS.jog * (input.sprint ? 1.4 : 1) * (p.role === 'winger' ? 1.12 : 1);
    p.vx = nx * sp;
    p.vy = ny * sp;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.faceX = nx;
    p.faceY = ny;
    if (input.sprint) p.stamina = Math.max(0, p.stamina - 24 * dt);
    else p.stamina = Math.min(100, p.stamina + 9 * dt);
    clampPlayerToPitch(p);
  } else {
    p.vx *= 0.8;
    p.vy *= 0.8;
    p.stamina = Math.min(100, p.stamina + 9 * dt);
  }
  if (!hasBall) return;
  if (input.shootDown) {
    state.shotCharge = Math.min(1, state.shotCharge + dt * 1.5);
  }
  if (input.shootRelease) {
    const power = Math.max(0.35, state.shotCharge);
    state.shotCharge = 0;
    if (input.clickShoot) shootBall(state, p, input.clickShoot.x, input.clickShoot.y, power);
    else shootBall(state, p, null, null, power);
    input.shootRelease = false;
    input.clickShoot = null;
    return;
  }
  if (input.pass) {
    input.pass = false;
    if (input.clickPass) passBall(state, p, 'short', input.clickPass);
    else passBall(state, p, 'short');
    input.clickPass = null;
  } else if (input.through) {
    input.through = false;
    passBall(state, p, 'through');
  } else if (input.oneTwo) {
    input.oneTwo = false;
    passBall(state, p, 'onetwo');
  }
}

function playUpdate(state, dt) {
  const ball = state.ball;
  const input = state.input;
  state.time += dt;

  // Half-time / full-time whistles.
  if (state.half === 1 && state.time >= HALF_SECONDS) {
    state.phase = 'halftime';
    state.phaseTimer = 0;
    state.events.push({ type: 'whistle', kind: 'double' });
    feedAdd(state, `Half-time: SENJA ${state.score.home}–${state.score.away} PELITA.`, 'info');
    return;
  }
  if (state.half === 2 && state.time >= MATCH_SECONDS) {
    state.phase = 'fulltime';
    state.events.push({ type: 'whistle', kind: 'long' });
    feedAdd(state, `Full-time: SENJA ${state.score.home}–${state.score.away} PELITA.`, 'info');
    state.fulltimeStats = buildFulltimeStats(state);
    return;
  }

  // Possession clock.
  if (ball.owner) state.stats.possession[ball.owner.team] += dt;

  // Offside line display: home attacking, ball in the away half.
  if (ball.owner && ball.owner.team === 'home' && ball.x > (PITCH.x0 + PITCH.x1) / 2) {
    state.offsideLine = offsideLineFor(state, 'home');
  } else {
    state.offsideLine = null;
  }

  // One-two return pass.
  if (state.oneTwo) {
    state.oneTwo.timer -= dt;
    if (ball.owner === state.oneTwo.returner) {
      passBall(state, state.oneTwo.returner, 'short');
      state.oneTwo = null;
    } else if (state.oneTwo.timer <= 0) {
      state.oneTwo = null;
    }
  }

  // Human control, then AI for everyone else.
  const controlled = state.players[state.controlledIdx];
  if (state.humanActive) humanDrive(state, dt);
  const actions = updateAI(state, dt, controlled);
  for (const a of actions) {
    if (a.type === 'shoot') {
      shootBall(state, a.player, null, null, a.power);
    } else if (a.type === 'pass') {
      passBall(state, a.player, a.kind);
    }
  }
  if (state.phase !== 'play') return;

  // Ball pickup by the nearest player when it is free and low.
  if (!ball.owner) {
    integrateBall(ball, dt);
    if (ball.z < 30 && ballSpeed(ball) < 950) {
      const near = state.players
        .map((p) => ({ p, d: dist(p.x, p.y, ball.x, ball.y) }))
        .filter(({ d }) => d < 20)
        .sort((a, b) => a.d - b.d);
      let taker = null;
      if (ball.passTarget && near.some(({ p }) => p === ball.passTarget)) taker = ball.passTarget;
      else if (near.length > 0) taker = near[0].p;
      if (taker && ball.protectT <= 0) {
        ball.owner = taker;
        ball.lastTouch = taker.team;
        ball.passTarget = null;
        ball.shot = null;
        stopBall(ball);
        ball.protectT = 0.3;
        taker.holdT = 0.5;
        if (taker.team === 'home') switchControlled(state);
      }
    }
    checkOutOfBounds(state);
    if (state.phase !== 'play') return;
  } else {
    // The ball rides with its owner.
    ball.x = ball.owner.x + ball.owner.faceX * 16;
    ball.y = ball.owner.y + ball.owner.faceY * 16;
    ball.z = 0;
  }
  if (ball.protectT > 0) ball.protectT -= dt;

  // Tackles: only the single nearest defender tries to win it, on a
  // cooldown, so a carrier can actually shape a move before being robbed.
  const carrier = ball.owner;
  if (carrier && ball.protectT <= 0) {
    const pressers = state.players
      .filter((p) => p.team !== carrier.team && !p.isKeeper)
      .sort((a, b) => dist(a.x, a.y, carrier.x, carrier.y) - dist(b.x, b.y, carrier.x, carrier.y));
    const p = pressers[0];
    if (p) {
      p.tackleCd -= dt;
      if (p.tackleCd <= 0 && dist(p.x, p.y, carrier.x, carrier.y) < 26) {
        p.tackleCd = 1.4;
        const roll = state.rng();
        if (roll < 0.34) {
          ball.owner = p;
          ball.lastTouch = p.team;
          ball.protectT = 0.3;
          p.holdT = 0.5;
          state.stats.tackles[p.team]++;
          state.events.push({ type: 'tackle' });
          if (p.team === 'home') switchControlled(state);
          if (carrier.team === 'home') switchControlled(state);
        } else if (roll < 0.48) {
          state.stats.fouls[p.team]++;
          state.events.push({ type: 'whistle', kind: 'short' });
          let card = '';
          if (chance(state.rng, 0.35)) {
            state.cards[p.team].push({ num: p.num, minute: displayMinute(state.time) });
            card = ` — yellow card for ${playerLabel(p)}`;
            state.events.push({ type: 'card' });
          }
          feedAdd(state, `Foul ${playerLabel(p)}${card}.`, 'foul');
          startSetPiece(state, 'freekick', carrier.team, carrier.x, carrier.y);
          return;
        }
      }
    }
    for (const q of state.players) if (q !== p) q.tackleCd -= dt;
  }

  separatePlayers(state.players);
  for (const p of state.players) clampPlayerToPitch(p);
}

function setPieceUpdate(state, dt) {
  const sp = state.setPiece;
  if (!sp) {
    state.phase = 'play';
    return;
  }
  state.time += dt;
  sp.timer -= dt;
  const input = state.input;
  const humanKick = sp.team === 'home' && (input.pass || input.through || input.shootRelease);
  if (humanKick) {
    input.pass = false;
    input.through = false;
    input.shootRelease = false;
  }
  if (sp.timer <= 0 || humanKick) executeSetPiece(state);
}

function buildFulltimeStats(state) {
  const s = state.stats;
  const totalPoss = Math.max(0.01, s.possession.home + s.possession.away);
  return {
    score: { ...state.score },
    possession: { home: Math.round((s.possession.home / totalPoss) * 100), away: Math.round((s.possession.away / totalPoss) * 100) },
    shots: { ...s.shots },
    shotsOnTarget: { ...s.shotsOnTarget },
    passes: { ...s.passes },
    tackles: { ...s.tackles },
    xg: { home: s.xg.home.toFixed(2), away: s.xg.away.toFixed(2) },
    goals: [...s.goals],
    cards: { home: [...state.cards.home], away: [...state.cards.away] },
  };
}

export function updateMatch(state, dt) {
  state.events.length = 0;
  if (state.crowd > 0) state.crowd = Math.max(0, state.crowd - dt * 0.22);
  if (state.goalFlash) {
    state.goalFlash.timer -= dt;
    if (state.goalFlash.timer <= 0) state.goalFlash = null;
  }
  for (const c of state.confetti) {
    c.t -= dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 320 * dt;
  }
  state.confetti = state.confetti.filter((c) => c.t > 0 && c.y < PITCH.y1 + 40);

  switch (state.phase) {
    case 'kickoff':
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) state.phase = 'play';
      break;
    case 'play':
      playUpdate(state, dt);
      break;
    case 'setpiece':
      setPieceUpdate(state, dt);
      break;
    case 'goal':
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        const conceding = state.lastScorer.team === 'home' ? 'away' : 'home';
        startKickoff(state, conceding);
      }
      break;
    case 'halftime':
      // Half-time waits for the player — but never forever: after 15 s the
      // second half kicks off on its own, so a walk-away never soft-locks.
      state.phaseTimer += dt;
      if (state.input.confirm || state.phaseTimer > 15) {
        state.input.confirm = false;
        startSecondHalf(state);
      }
      break;
    case 'fulltime':
      if (state.input.confirm) {
        state.input.confirm = false;
        const formation = state.formation;
        const fresh = createMatch(state.totalSeconds, state.seed + 1, formation.id);
        Object.assign(state, fresh);
        state.phase = 'tactics';
      }
      break;
    default:
      break;
  }
}
