// render.js — everything the judge sees: the night pitch under floodlights,
// the crowd, the players with stamina bars, the ball with its shadow and
// trail, the big scoreboard, the side panel (feed, live stats, tactics) and
// every screen (title, tactics, half-time, full-time). One job: draw.
import { GOAL, GOAL_CELEBRATION, PANEL, PITCH, VIEW_H, VIEW_W, displayMinute, formatClock } from './config.js';
import { goalMouthY } from './physics.js';
import { mulberry32 } from './random.js';

// Deterministic crowd dots, generated once: two stands of coloured specks.
const crowdDots = (() => {
  const rng = mulberry32(20261208);
  const dots = [];
  for (let i = 0; i < 420; i++) {
    dots.push({
      x: 30 + rng() * (VIEW_W - 60),
      top: rng() < 0.5,
      c: ['#f5d76e', '#e8e8e8', '#7fb3e8', '#e88a8a', '#9be89b', '#d6a4e8'][Math.floor(rng() * 6)],
      ph: rng() * Math.PI * 2,
      s: 2 + rng() * 2.4,
    });
  }
  return dots;
})();

const ballTrail = [];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSky(ctx, t) {
  const g = ctx.createLinearGradient(0, 0, 0, 120);
  g.addColorStop(0, '#070d1f');
  g.addColorStop(1, '#0d1b3a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, PITCH.y0);
  // Stars above the stands.
  const rng = mulberry32(7);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 60; i++) {
    const x = rng() * VIEW_W;
    const y = rng() * 46;
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.4 + i));
    ctx.globalAlpha = tw * 0.8;
    ctx.fillRect(x, y, 1.6, 1.6);
  }
  ctx.globalAlpha = 1;
  // Floodlight towers at the four corners, with light cones.
  const towers = [
    [PITCH.x0 - 6, PITCH.y0 - 4],
    [PITCH.x1 + 6, PITCH.y0 - 4],
    [PITCH.x0 - 6, PITCH.y1 + 4],
    [PITCH.x1 + 6, PITCH.y1 + 4],
  ];
  for (const [tx, ty] of towers) {
    ctx.strokeStyle = '#3a4a6b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx + (tx < 520 ? -14 : 14), ty + (ty < 400 ? -34 : 34));
    ctx.stroke();
    ctx.fillStyle = '#fff8d0';
    ctx.beginPath();
    ctx.arc(tx + (tx < 520 ? -14 : 14), ty + (ty < 400 ? -34 : 34), 5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Soft light wash over the pitch.
  const wash = ctx.createRadialGradient(520, 410, 80, 520, 410, 620);
  wash.addColorStop(0, 'rgba(255,246,200,0.10)');
  wash.addColorStop(1, 'rgba(255,246,200,0)');
  ctx.fillStyle = wash;
  ctx.fillRect(PITCH.x0, PITCH.y0, PITCH.x1 - PITCH.x0, PITCH.y1 - PITCH.y0);
}

function drawCrowd(ctx, state, t) {
  const jump = state.crowd;
  for (const d of crowdDots) {
    const yBase = d.top ? PITCH.y0 - 16 : PITCH.y1 + 18;
    const bounce = jump > 0.05 ? Math.abs(Math.sin(t * 9 + d.ph)) * 10 * jump : 0;
    ctx.fillStyle = d.c;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(d.x, yBase - bounce, d.s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawPitch(ctx) {
  // Mowing stripes, darker at night.
  const stripes = 12;
  const w = (PITCH.x1 - PITCH.x0) / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1e6b31' : '#1a5e2b';
    ctx.fillRect(PITCH.x0 + i * w, PITCH.y0, w + 1, PITCH.y1 - PITCH.y0);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 2;
  ctx.strokeRect(PITCH.x0, PITCH.y0, PITCH.x1 - PITCH.x0, PITCH.y1 - PITCH.y0);
  const cx = (PITCH.x0 + PITCH.x1) / 2;
  const cy = (PITCH.y0 + PITCH.y1) / 2;
  // Halfway line and centre circle + spot.
  ctx.beginPath();
  ctx.moveTo(cx, PITCH.y0);
  ctx.lineTo(cx, PITCH.y1);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(cx, cy, 3, 0, Math.PI * 2);
  ctx.fill();
  // Boxes, six-yard boxes, penalty spots and arcs, both ends.
  for (const side of [0, 1]) {
    const xEdge = side === 0 ? PITCH.x0 : PITCH.x1;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(xEdge, xEdge + dir * 118), cy - 132, 118, 264);
    ctx.strokeRect(Math.min(xEdge, xEdge + dir * 52), cy - 74, 52, 148);
    const px = xEdge + dir * 82;
    ctx.beginPath();
    ctx.arc(px, cy, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px, cy, 62, side === 0 ? -0.9 : Math.PI - 0.9, side === 0 ? 0.9 : Math.PI + 0.9);
    ctx.stroke();
  }
  // Goals: posts and net, drawn outside the pitch edge.
  const { top, bottom } = goalMouthY();
  for (const side of [0, 1]) {
    const xEdge = side === 0 ? PITCH.x0 : PITCH.x1;
    const dir = side === 0 ? -1 : 1;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(Math.min(xEdge, xEdge + dir * GOAL.depth), top, GOAL.depth, bottom - top);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const gx = xEdge + (dir * GOAL.depth * i) / 4;
      ctx.beginPath();
      ctx.moveTo(gx, top);
      ctx.lineTo(gx, bottom);
      ctx.stroke();
    }
    for (let i = 1; i < 6; i++) {
      const gy = top + ((bottom - top) * i) / 6;
      ctx.beginPath();
      ctx.moveTo(xEdge, gy);
      ctx.lineTo(xEdge + dir * GOAL.depth, gy);
      ctx.stroke();
    }
    ctx.fillStyle = '#fff';
    ctx.fillRect(xEdge - 3, top - 3, 6, 6);
    ctx.fillRect(xEdge - 3, bottom - 3, 6, 6);
  }
}

function keeperColor(p) {
  return p.team === 'home' ? '#ff5a8a' : '#c8f542';
}

function drawPlayers(ctx, state, view) {
  const controlled = state.players[state.controlledIdx];
  // Offside line, shown while the home side attacks.
  if (state.offsideLine !== null && state.offsideLine !== undefined) {
    ctx.save();
    ctx.strokeStyle = 'rgba(245,166,35,0.95)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(state.offsideLine, PITCH.y0 + 6);
    ctx.lineTo(state.offsideLine, PITCH.y1 - 6);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#f5a623';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('OFFSIDE LINE', state.offsideLine, PITCH.y0 + 20);
    ctx.restore();
  }
  for (const p of state.players) {
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(p.x + 2, p.y + 4, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Controlled-player ring + arrow.
    if (p === controlled && state.phase !== 'title') {
      ctx.strokeStyle = '#ffe27a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffe27a';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 26);
      ctx.lineTo(p.x - 6, p.y - 34);
      ctx.lineTo(p.x + 6, p.y - 34);
      ctx.closePath();
      ctx.fill();
    }
    // Ball carrier gets a white halo.
    if (state.ball.owner === p) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 15.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    const color = p.isKeeper ? keeperColor(p) : p.team === 'home' ? '#f5a623' : '#2e86de';
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = p.team === 'home' ? '#8a5a00' : '#0d3f73';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + p.faceX * 10, p.y + p.faceY * 10);
    ctx.stroke();
    // Shirt number.
    ctx.fillStyle = p.isKeeper ? '#1c1030' : '#fff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
    // Stamina bar above the player when it matters.
    if (p.stamina < 99) {
      const w = 26;
      const frac = p.stamina / 100;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(p.x - w / 2, p.y - 24, w, 4);
      ctx.fillStyle = frac > 0.5 ? '#7ee787' : frac > 0.25 ? '#f5a623' : '#ff5a5a';
      ctx.fillRect(p.x - w / 2, p.y - 24, w * frac, 4);
    }
    // Role tag under the playmaker / target man / winger.
    if (p.roleLabel && p.team === 'home') {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = '8px system-ui, sans-serif';
      ctx.fillText(p.roleLabel.toUpperCase(), p.x, p.y + 22);
    }
  }
  void view;
}

function drawBall(ctx, state) {
  const ball = state.ball;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 420) {
    ballTrail.push({ x: ball.x, y: ball.y - ball.z, a: 0.5 });
    if (ballTrail.length > 7) ballTrail.shift();
  } else if (ballTrail.length > 0) {
    ballTrail.shift();
  }
  for (let i = 0; i < ballTrail.length; i++) {
    const tr = ballTrail[i];
    ctx.fillStyle = `rgba(255,255,255,${(tr.a * i) / ballTrail.length})`;
    ctx.beginPath();
    ctx.arc(tr.x, tr.y, 4 + i, 0, Math.PI * 2);
    ctx.fill();
  }
  const sx = ball.x;
  const sy = ball.y;
  // Shadow grows smaller as the ball rises.
  const shScale = Math.max(0.4, 1 - ball.z / 220);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(sx + 2, sy + 5, 8 * shScale, 3.5 * shScale, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = sy - ball.z;
  // A soft glow so the ball reads at speed and at its owner's feet.
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath();
  ctx.arc(sx, by, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(sx, by, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(sx - 2, by - 1, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(sx + 3, by + 2.5, 1.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(sx + 2, by - 3.5, 1.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawConfetti(ctx, state) {
  for (const c of state.confetti) {
    ctx.globalAlpha = Math.max(0, Math.min(1, c.t));
    ctx.fillStyle = c.c;
    ctx.fillRect(c.x, c.y, 5, 8);
  }
  ctx.globalAlpha = 1;
}

function drawScoreboard(ctx, state) {
  const x0 = 300;
  const w = 440;
  const y0 = 8;
  const h = 62;
  ctx.fillStyle = 'rgba(5,10,24,0.92)';
  roundRect(ctx, x0, y0, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(245,166,35,0.6)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textBaseline = 'middle';
  // Team names.
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f5a623';
  ctx.fillText('SENJA FC', x0 + 138, y0 + 24);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#5aa2f0';
  ctx.fillText('PELITA FC', x0 + w - 138, y0 + 24);
  // Score, big.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`${state.score.home} – ${state.score.away}`, x0 + w / 2, y0 + 24);
  // Clock + half + progress to full time.
  const halfLabel = state.phase === 'fulltime' ? 'FULL-TIME' : state.half === 1 ? '1ST HALF' : '2ND HALF';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillStyle = '#ffe27a';
  ctx.fillText(`${formatClock(state.time)}  •  ${halfLabel}`, x0 + w / 2, y0 + 50);
  const frac = Math.min(1, state.time / 120);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(x0 + 14, y0 + h - 5, w - 28, 3);
  ctx.fillStyle = '#f5a623';
  ctx.fillRect(x0 + 14, y0 + h - 5, (w - 28) * frac, 3);
}

function drawSidePanel(ctx, state) {
  const { x0, y0, x1, y1 } = PANEL;
  ctx.fillStyle = 'rgba(5,10,24,0.9)';
  roundRect(ctx, x0, y0, x1 - x0, y1 - y0, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
  let y = y0 + 12;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f5a623';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('SENJA CUP', x0 + 14, y);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText('TACTICS NIGHT • 5v5', x0 + 14, y + 16);
  y += 40;

  // --- Match feed.
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('MATCH FEED', x0 + 14, y);
  y += 20;
  ctx.font = '12px system-ui, sans-serif';
  const feed = state.feed.length > 0 ? state.feed : [{ minute: '00:00', text: 'Kick-off coming up…', kind: 'info' }];
  for (const e of feed.slice(0, 5)) {
    const dot = e.kind === 'goal' ? '#7ee787' : e.kind === 'foul' ? '#ff5a5a' : e.kind === 'save' ? '#5aa2f0' : e.kind === 'sub' ? '#f5a623' : '#8a94a6';
    ctx.fillStyle = dot;
    ctx.beginPath();
    ctx.arc(x0 + 18, y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillText(e.minute, x0 + 28, y);
    ctx.fillStyle = '#fff';
    wrapText(ctx, e.text, x0 + 74, y, x1 - x0 - 88, 12);
    y += 24;
  }
  y += 4;
  divider(ctx, x0 + 14, x1 - 14, y);
  y += 14;

  // --- Live stats.
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('LIVE STATS', x0 + 14, y);
  y += 20;
  const s = state.stats;
  const totalPoss = Math.max(0.01, s.possession.home + s.possession.away);
  const ph = Math.round((s.possession.home / totalPoss) * 100);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText(`Possession  ${ph}% – ${100 - ph}%`, x0 + 14, y);
  y += 14;
  ctx.fillStyle = '#f5a623';
  ctx.fillRect(x0 + 14, y, (x1 - x0 - 28) * (ph / 100), 7);
  ctx.fillStyle = '#2e86de';
  ctx.fillRect(x0 + 14 + (x1 - x0 - 28) * (ph / 100), y, (x1 - x0 - 28) * ((100 - ph) / 100), 7);
  y += 24;
  statRow(ctx, x0, y, 'Shots', s.shots.home, s.shots.away);
  y += 20;
  statRow(ctx, x0, y, 'On target', s.shotsOnTarget.home, s.shotsOnTarget.away);
  y += 20;
  statRow(ctx, x0, y, 'Passes', s.passes.home, s.passes.away);
  y += 20;
  statRow(ctx, x0, y, 'xG', s.xg.home.toFixed(2), s.xg.away.toFixed(2));
  y += 22;
  divider(ctx, x0 + 14, x1 - 14, y);
  y += 14;

  // --- Tactics.
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('TACTICS', x0 + 14, y);
  y += 20;
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = '#ffe27a';
  ctx.fillText(`Formation: ${state.formation.name}`, x0 + 14, y);
  y += 20;
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText('#10 Arya — Playmaker (passing +25%)', x0 + 14, y);
  y += 18;
  ctx.fillText('#9 Guntur — Target Man (shooting +25%)', x0 + 14, y);
  y += 18;
  ctx.fillText('#7 Seno — Winger (sprint +15%)', x0 + 14, y);
  y += 22;
  divider(ctx, x0 + 14, x1 - 14, y);
  y += 14;

  // --- Controlled player + shot power.
  const controlled = state.players[state.controlledIdx];
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('YOU CONTROL', x0 + 14, y);
  y += 20;
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = '#ffe27a';
  ctx.fillText(`#${controlled.num} ${controlled.name}  •  stamina ${Math.round(controlled.stamina)}%`, x0 + 14, y);
  y += 12;
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(x0 + 14, y, x1 - x0 - 28, 6);
  ctx.fillStyle = controlled.stamina > 50 ? '#7ee787' : controlled.stamina > 25 ? '#f5a623' : '#ff5a5a';
  ctx.fillRect(x0 + 14, y, (x1 - x0 - 28) * (controlled.stamina / 100), 6);
  y += 22;
  if (state.shotCharge > 0) {
    ctx.fillStyle = '#fff';
    ctx.fillText('SHOT POWER', x0 + 14, y);
    y += 12;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(x0 + 14, y, x1 - x0 - 28, 8);
    ctx.fillStyle = state.shotCharge > 0.7 ? '#ff5a5a' : '#f5a623';
    ctx.fillRect(x0 + 14, y, (x1 - x0 - 28) * state.shotCharge, 8);
    y += 20;
  }
  // --- Controls.
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText('WASD move • Shift sprint • Z pass', x0 + 14, y + 8);
  ctx.fillText('X through • C one-two • SPACE shoot', x0 + 14, y + 24);
  ctx.fillText('Click pass • Right-click shoot • P / M', x0 + 14, y + 40);
}

function divider(ctx, x0, x1, y) {
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x0, y);
  ctx.lineTo(x1, y);
  ctx.stroke();
}

function statRow(ctx, x0, y, label, home, away) {
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x0 + 14, y);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f5a623';
  ctx.fillText(String(home), x0 + 150, y);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.fillText('–', x0 + 165, y);
  ctx.fillStyle = '#5aa2f0';
  ctx.fillText(String(away), x0 + 185, y);
  ctx.textAlign = 'left';
}

function wrapText(ctx, text, x, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '';
  let ly = y;
  let lines = 0;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, ly);
      line = w;
      ly += lineH;
      lines++;
      if (lines >= 1) break;
    } else {
      line = test;
    }
  }
  if (line && lines < 2) ctx.fillText(line, x, ly);
}

function centerPanel(ctx, x, y, w, h, title, lines, accent = '#f5a623') {
  ctx.fillStyle = 'rgba(4,8,20,0.88)';
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = accent;
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(title, x + w / 2, y + 36);
  ctx.fillStyle = '#fff';
  ctx.font = '15px system-ui, sans-serif';
  lines.forEach((ln, i) => {
    ctx.fillText(ln, x + w / 2, y + 78 + i * 26);
  });
}

export function render(ctx, state, view, t) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#070d1f';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawSky(ctx, t);
  drawPitch(ctx);
  drawCrowd(ctx, state, t);
  drawPlayers(ctx, state, view);
  drawBall(ctx, state);
  drawConfetti(ctx, state);
  drawScoreboard(ctx, state);
  drawSidePanel(ctx, state);

  // Goal banner.
  if (state.goalFlash && state.lastScorer) {
    const pop = 1 + 0.25 * Math.sin((GOAL_CELEBRATION - state.goalFlash.timer) * 6);
    ctx.save();
    ctx.translate(520, 330);
    ctx.scale(pop, pop);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillText('GOOOL!', 4, 4);
    ctx.fillStyle = '#ffe27a';
    ctx.fillText('GOOOL!', 0, 0);
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText(`${state.lastScorer.label}  •  ${state.lastScorer.team === 'home' ? 'SENJA FC' : 'PELITA FC'}`, 0, 52);
    ctx.restore();
  }

  if (view.screen === 'title') {
    ctx.fillStyle = 'rgba(4,8,20,0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f5a623';
    ctx.font = 'bold 78px system-ui, sans-serif';
    ctx.fillText('SENJA CUP', 640, 220);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('TACTICS NIGHT  •  5v5 UNDER THE FLOODLIGHTS', 640, 282);
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('Pick a formation and roles, then play the night match:', 640, 340);
    ctx.fillText('through balls, one-twos, corners, free kicks, offside line, stamina.', 640, 366);
    ctx.fillText('Beat PELITA FC before the 90th minute. The crowd is waiting.', 640, 392);
    const blink = Math.sin(t * 4) > -0.2;
    if (blink) {
      ctx.fillStyle = '#ffe27a';
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillText('CLICK OR PRESS ENTER TO PICK YOUR TACTICS', 640, 470);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('WASD / arrows move  •  Z pass  •  X through ball  •  C one-two  •  hold SPACE to shoot  •  Shift sprint', 640, 540);
    ctx.fillText('Mouse: click a teammate to pass to him, right-click to shoot at the goal', 640, 564);
  }

  if (view.screen === 'tactics') {
    ctx.fillStyle = 'rgba(4,8,20,0.78)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f5a623';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText('PICK YOUR TACTICS', 640, 110);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('Formation and roles shape every run your team makes. Choose, then kick off.', 640, 150);
    view.hotspots = [];
    const cards = [
      { id: 'attack', x: 130, y: 200, w: 320, h: 260 },
      { id: 'balanced', x: 480, y: 200, w: 320, h: 260 },
      { id: 'defend', x: 830, y: 200, w: 320, h: 260 },
    ];
    const names = { attack: '2-2 SERANG', balanced: '1-2-1 SEIMBANG', defend: '3-1 BERTAHAN' };
    const blurbs = {
      attack: 'Two up top. Wingers stretch,\ntarget man holds the box.',
      balanced: 'Playmaker pulls the strings,\nwinger and striker run off him.',
      defend: 'Three at the back, one striker\nto spring on the counter.',
    };
    for (const c of cards) {
      const sel = view.selectedFormation === c.id;
      ctx.fillStyle = sel ? 'rgba(245,166,35,0.22)' : 'rgba(255,255,255,0.06)';
      roundRect(ctx, c.x, c.y, c.w, c.h, 12);
      ctx.fill();
      ctx.strokeStyle = sel ? '#f5a623' : 'rgba(255,255,255,0.3)';
      ctx.lineWidth = sel ? 3 : 1.5;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillText(names[c.id], c.x + c.w / 2, c.y + 40);
      ctx.font = '14px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      blurbs[c.id].split('\n').forEach((ln, i) => ctx.fillText(ln, c.x + c.w / 2, c.y + 84 + i * 22));
      // Mini formation dots.
      const dots = {
        attack: [[0.3, 0.3], [0.3, 0.7], [0.65, 0.2], [0.65, 0.6]],
        balanced: [[0.3, 0.5], [0.5, 0.35], [0.6, 0.8], [0.68, 0.45]],
        defend: [[0.3, 0.25], [0.28, 0.5], [0.3, 0.75], [0.62, 0.5]],
      }[c.id];
      ctx.fillStyle = '#f5a623';
      for (const [fx, fy] of dots) {
        ctx.beginPath();
        ctx.arc(c.x + 40 + fx * (c.w - 80), c.y + 130 + fy * 100, 9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#1c5a2e';
      ctx.beginPath();
      ctx.arc(c.x + 40 + 0.08 * (c.w - 80), c.y + 130 + 0.5 * 100, 9, 0, Math.PI * 2);
      ctx.fill();
      if (sel) {
        ctx.fillStyle = '#ffe27a';
        ctx.font = 'bold 15px system-ui, sans-serif';
        ctx.fillText('✓ SELECTED — press 1 / 2 / 3 to change', c.x + c.w / 2, c.y + 238);
      }
      view.hotspots.push({ kind: 'formation', id: c.id, ...c });
    }
    // Roles row.
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText('ROLES ON THE PITCH', 640, 510);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('#10 Arya — Playmaker, passing +25%    •    #9 Guntur — Target Man, shooting +25%    •    #7 Seno — Winger, sprint +15%', 640, 540);
    // Kick-off button.
    const bx = 490;
    const by = 590;
    const bw = 300;
    const bh = 64;
    ctx.fillStyle = '#f5a623';
    roundRect(ctx, bx, by, bw, bh, 12);
    ctx.fill();
    ctx.fillStyle = '#1c1030';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('KICK OFF  ▶', bx + bw / 2, by + bh / 2 + 1);
    view.hotspots.push({ kind: 'kickoff', x: bx, y: by, w: bw, h: bh });
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('or press ENTER', 640, by + bh + 28);
  }

  if (state.phase === 'halftime' && view.screen === 'game') {
    const countdown = Math.max(0, Math.ceil(15 - state.phaseTimer));
    centerPanel(ctx, 340, 250, 600, 260, 'HALF-TIME', [
      `SENJA FC  ${state.score.home}  –  ${state.score.away}  PELITA FC`,
      'Fresh legs are on: two substitutions made.',
      `Press ENTER for the second half — or wait ${countdown}s.`,
    ]);
  }

  if (state.phase === 'fulltime' && view.screen === 'game' && state.fulltimeStats) {
    const st = state.fulltimeStats;
    ctx.fillStyle = 'rgba(4,8,20,0.8)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const x = 330;
    const y = 120;
    const w = 620;
    const h = 540;
    ctx.fillStyle = 'rgba(5,10,24,0.96)';
    roundRect(ctx, x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = '#f5a623';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f5a623';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('FULL-TIME', x + w / 2, y + 40);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`SENJA FC  ${st.score.home} – ${st.score.away}  PELITA FC`, x + w / 2, y + 84);
    const rows = [
      ['Possession', `${st.possession.home}%`, `${st.possession.away}%`],
      ['Shots', st.shots.home, st.shots.away],
      ['Shots on target', st.shotsOnTarget.home, st.shotsOnTarget.away],
      ['Passes', st.passes.home, st.passes.away],
      ['Tackles', st.tackles.home, st.tackles.away],
      ['xG', st.xg.home, st.xg.away],
    ];
    ctx.font = '16px system-ui, sans-serif';
    rows.forEach((r, i) => {
      const ry = y + 132 + i * 30;
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.textAlign = 'left';
      ctx.fillText(r[0], x + 60, ry);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f5a623';
      ctx.fillText(String(r[1]), x + w / 2 - 90, ry);
      ctx.fillStyle = '#5aa2f0';
      ctx.fillText(String(r[2]), x + w / 2 + 90, ry);
    });
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('GOALS', x + w / 2, y + 330);
    ctx.font = '15px system-ui, sans-serif';
    if (st.goals.length === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fillText('No goals — a goalless night under the lights.', x + w / 2, y + 360);
    } else {
      st.goals.forEach((g, i) => {
        ctx.fillStyle = g.team === 'home' ? '#f5a623' : '#5aa2f0';
        ctx.fillText(`${g.minute}′  ${g.scorer}`, x + w / 2, y + 360 + i * 24);
      });
    }
    const gy = y + 360 + Math.max(1, st.goals.length) * 24 + 16;
    ctx.fillStyle = '#ffe27a';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('Press R to play again', x + w / 2, Math.min(gy, y + h - 30));
  }

  if (view.paused && view.screen === 'game') {
    ctx.fillStyle = 'rgba(4,8,20,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText('PAUSED', 640, 380);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('Press P to resume', 640, 424);
  }
}
