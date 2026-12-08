// shots.js — deterministic staged scenes for the screenshots (?shot=...).
// Each one builds a real match state with the game's own code and freezes a
// single frame: cover, action, goal celebration, full-time stats.
import { PITCH } from './config.js';
import { createMatch, feedAdd } from './match.js';

function place(state, team, num, x, y, stamina = 100) {
  const p = state.players.find((q) => q.team === team && q.num === num);
  if (!p) return null;
  p.x = x;
  p.y = y;
  p.hx = x;
  p.hy = y;
  p.stamina = stamina;
  p.faceX = team === 'home' ? 1 : -1;
  p.faceY = 0;
  return p;
}

function setFeed(state, entries) {
  state.feed.length = 0;
  for (const [minute, text, kind] of entries) {
    state.feed.push({ minute, text, kind });
  }
}

function baseState(scoreHome, scoreAway, timeSeconds, half) {
  const state = createMatch(120, 7, 'balanced');
  state.phase = 'play';
  state.time = timeSeconds;
  state.half = half;
  state.score = { home: scoreHome, away: scoreAway };
  return state;
}

export function stageShot(name) {
  if (name === 'cover') {
    const s = baseState(2, 1, 89.3, 2);
    // Mid-second-half: playmaker on the ball at midfield, winger making the
    // run, target man in the box, offside line up, feed full of events.
    place(s, 'home', 1, 70, 410);
    place(s, 'home', 4, 330, 250, 82);
    const carrier = place(s, 'home', 10, 520, 380, 76);
    place(s, 'home', 7, 640, 180, 58);
    place(s, 'home', 9, 830, 430, 88);
    place(s, 'away', 1, 968, 410);
    place(s, 'away', 5, 700, 300, 71);
    place(s, 'away', 8, 590, 480, 64);
    place(s, 'away', 3, 760, 560, 79);
    place(s, 'away', 11, 480, 300, 91);
    s.ball.owner = carrier;
    s.ball.lastTouch = 'home';
    s.ball.x = carrier.x + 16;
    s.ball.y = carrier.y;
    s.offsideLine = 700;
    s.stats.possession = { home: 52, away: 48 };
    s.stats.passes = { home: 41, away: 35 };
    s.stats.shots = { home: 9, away: 6 };
    s.stats.shotsOnTarget = { home: 5, away: 3 };
    s.stats.xg = { home: 1.84, away: 0.92 };
    s.stats.goals = [
      { team: 'home', scorer: '#9 Guntur', minute: '12:00' },
      { team: 'away', scorer: '#11 Eko', minute: '34:00' },
      { team: 'home', scorer: '#10 Arya', minute: '58:00' },
    ];
    s.controlledIdx = s.players.indexOf(carrier);
    setFeed(s, [
      ['67:00', 'Through ball #10 → #7 Seno.', 'info'],
      ['58:00', 'GOAL! #10 Arya (SEN)', 'goal'],
      ['52:00', 'Save! #1 Dimas denies it.', 'save'],
      ['41:00', 'Foul #5 Wira — yellow card.', 'foul'],
      ['34:00', 'GOAL! #11 Eko (PEL)', 'goal'],
      ['12:00', 'GOAL! #9 Guntur (SEN)', 'goal'],
    ]);
    return s;
  }

  if (name === 'action') {
    const s = baseState(1, 1, 70, 2);
    // A through ball in flight toward the winger, defenders chasing, the
    // target man arriving in the box, stamina bars showing.
    place(s, 'home', 1, 70, 410);
    place(s, 'home', 4, 380, 300, 66);
    place(s, 'home', 10, 470, 420, 44);
    const runner = place(s, 'home', 7, 780, 200, 38);
    place(s, 'home', 9, 860, 470, 72);
    place(s, 'away', 1, 968, 400);
    place(s, 'away', 5, 740, 260, 52);
    place(s, 'away', 8, 640, 500, 47);
    place(s, 'away', 3, 820, 600, 81);
    place(s, 'away', 11, 430, 260, 90);
    s.ball.owner = null;
    s.ball.x = 640;
    s.ball.y = 300;
    s.ball.z = 12;
    s.ball.vx = 520;
    s.ball.vy = -140;
    s.ball.vz = 40;
    s.ball.lastTouch = 'home';
    s.ball.passTarget = runner;
    s.stats.possession = { home: 48, away: 52 };
    s.stats.passes = { home: 33, away: 38 };
    s.stats.shots = { home: 6, away: 7 };
    s.stats.shotsOnTarget = { home: 3, away: 4 };
    s.stats.xg = { home: 1.12, away: 1.31 };
    s.controlledIdx = s.players.indexOf(runner);
    setFeed(s, [
      ['52:00', 'Through ball #10 → #7 Seno.', 'info'],
      ['47:00', 'Corner — SENJA FC.', 'info'],
      ['41:00', 'Foul #5 Wira — yellow card.', 'foul'],
      ['34:00', 'GOAL! #11 Eko (PEL)', 'goal'],
      ['12:00', 'GOAL! #9 Guntur (SEN)', 'goal'],
    ]);
    return s;
  }

  if (name === 'goal') {
    const s = baseState(2, 1, 96.5, 2);
    // The ball is in the net, the crowd is up, confetti is falling.
    place(s, 'home', 1, 70, 410);
    place(s, 'home', 4, 420, 280, 80);
    place(s, 'home', 10, 700, 500, 74);
    place(s, 'home', 7, 880, 260, 66);
    const scorer = place(s, 'home', 9, 905, 410, 84);
    place(s, 'away', 1, 955, 470);
    place(s, 'away', 5, 780, 320, 70);
    place(s, 'away', 8, 640, 520, 60);
    place(s, 'away', 3, 840, 590, 77);
    place(s, 'away', 11, 520, 300, 88);
    s.ball.owner = null;
    s.ball.x = 985;
    s.ball.y = 415;
    s.ball.z = 0;
    s.ball.vx = 0;
    s.ball.vy = 0;
    s.ball.lastTouch = 'home';
    s.phase = 'goal';
    s.phaseTimer = 2.4;
    s.goalFlash = { team: 'home', timer: 2.4 };
    s.lastScorer = { team: 'home', label: '#9 Guntur' };
    s.crowd = 1;
    s.stats.goals = [
      { team: 'home', scorer: '#9 Guntur', minute: '12:00' },
      { team: 'away', scorer: '#11 Eko', minute: '34:00' },
      { team: 'home', scorer: '#9 Guntur', minute: '72:00' },
    ];
    s.stats.possession = { home: 54, away: 46 };
    s.stats.passes = { home: 46, away: 38 };
    s.stats.shots = { home: 11, away: 7 };
    s.stats.shotsOnTarget = { home: 6, away: 3 };
    s.stats.xg = { home: 2.21, away: 0.95 };
    for (let i = 0; i < 90; i++) {
      s.confetti.push({
        x: PITCH.x1 - 40 + ((i * 37) % 120) - 60,
        y: 200 + ((i * 53) % 260),
        vx: -30 + ((i * 11) % 60),
        vy: -60 - ((i * 7) % 80),
        c: ['#f5a623', '#2e86de', '#ffffff', '#ff5a5a', '#7ee787'][i % 5],
        t: 0.8 + ((i * 13) % 80) / 100,
      });
    }
    s.controlledIdx = s.players.indexOf(scorer);
    setFeed(s, [
      ['72:00', 'GOAL! #9 Guntur (SEN)', 'goal'],
      ['58:00', 'GOAL! #10 Arya (SEN)', 'goal'],
      ['52:00', 'Save! #1 Dimas denies it.', 'save'],
      ['41:00', 'Foul #5 Wira — yellow card.', 'foul'],
      ['34:00', 'GOAL! #11 Eko (PEL)', 'goal'],
      ['12:00', 'GOAL! #9 Guntur (SEN)', 'goal'],
    ]);
    return s;
  }

  // fulltime
  const s = baseState(3, 2, 120, 2);
  s.phase = 'fulltime';
  s.stats.possession = { home: 68, away: 62 };
  s.stats.passes = { home: 58, away: 49 };
  s.stats.shots = { home: 13, away: 9 };
  s.stats.shotsOnTarget = { home: 8, away: 5 };
  s.stats.tackles = { home: 14, away: 17 };
  s.stats.xg = { home: 2.64, away: 1.58 };
  s.stats.goals = [
    { team: 'home', scorer: '#9 Guntur', minute: '12:00' },
    { team: 'away', scorer: '#11 Eko', minute: '34:00' },
    { team: 'home', scorer: '#10 Arya', minute: '58:00' },
    { team: 'home', scorer: '#9 Guntur', minute: '72:00' },
    { team: 'away', scorer: '#8 Joko', minute: '84:00' },
  ];
  s.cards = { home: [], away: [{ num: 5, minute: '41:00' }] };
  s.fulltimeStats = {
    score: { home: 3, away: 2 },
    possession: { home: 52, away: 48 },
    shots: { home: 13, away: 9 },
    shotsOnTarget: { home: 8, away: 5 },
    passes: { home: 58, away: 49 },
    tackles: { home: 14, away: 17 },
    xg: { home: '2.64', away: '1.58' },
    goals: s.stats.goals,
    cards: s.cards,
  };
  place(s, 'home', 1, 70, 410);
  place(s, 'home', 4, 330, 250, 70);
  place(s, 'home', 10, 520, 380, 62);
  place(s, 'home', 7, 640, 180, 55);
  place(s, 'home', 9, 830, 430, 68);
  place(s, 'away', 1, 968, 410);
  place(s, 'away', 5, 700, 300, 60);
  place(s, 'away', 8, 590, 480, 58);
  place(s, 'away', 3, 760, 560, 66);
  place(s, 'away', 11, 480, 300, 74);
  s.ball.owner = null;
  s.ball.x = 520;
  s.ball.y = 410;
  setFeed(s, [
    ['90:00', 'Full-time: SENJA 3–2 PELITA.', 'info'],
    ['84:00', 'GOAL! #8 Joko (PEL)', 'goal'],
    ['72:00', 'GOAL! #9 Guntur (SEN)', 'goal'],
    ['58:00', 'GOAL! #10 Arya (SEN)', 'goal'],
    ['41:00', 'Foul #5 Wira — yellow card.', 'foul'],
    ['34:00', 'GOAL! #11 Eko (PEL)', 'goal'],
  ]);
  return s;
}
