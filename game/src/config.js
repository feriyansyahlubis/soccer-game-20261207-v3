// config.js — every tunable number and the two squads of Senja Cup: Tactics Night.
// One job: constants. No DOM, no canvas, no imports, so match.js can use it in Node too.
export const VIEW_W = 1280;
export const VIEW_H = 800;

// The pitch lives left of the side panel; the panel holds feed, stats, tactics.
export const PITCH = { x0: 40, y0: 92, x1: 1000, y1: 728 };
export const PANEL = { x0: 1020, y0: 92, x1: 1260, y1: 728 };
export const GOAL = { halfHeight: 70, depth: 26, barZ: 46 };
export const PLAYER_R = 13;
export const BALL_R = 7;

export const HALF_SECONDS = 60; // two 60 s halves -> a 2-minute night match
export const MATCH_SECONDS = HALF_SECONDS * 2;
export const GOAL_CELEBRATION = 3.0;
export const KICKOFF_PAUSE = 1.2;

export const SPEEDS = {
  jog: 150,
  sprint: 212,
  tired: 108,
  keeper: 165,
  pass: 430,
  through: 520,
  shotMin: 470,
  shotMax: 760,
};

// A 5v5 side is a keeper plus four outfielders. Formations pick which four
// outfield shirts start, by their formation slot (x, y are fractions of the pitch).
export const FORMATIONS = [
  {
    id: 'attack',
    name: '2-2 SERANG',
    blurb: 'Two up top. Wingers stretch, target man holds the box.',
    slots: [
      { num: 2, slot: 'DF', fx: 0.30, fy: 0.24 },
      { num: 4, slot: 'DF', fx: 0.30, fy: 0.76 },
      { num: 7, slot: 'W', fx: 0.62, fy: 0.18 },
      { num: 9, slot: 'FW', fx: 0.66, fy: 0.55 },
    ],
  },
  {
    id: 'balanced',
    name: '1-2-1 SEIMBANG',
    blurb: 'Playmaker pulls the strings, winger and striker run off him.',
    slots: [
      { num: 4, slot: 'DF', fx: 0.28, fy: 0.50 },
      { num: 10, slot: 'MF', fx: 0.50, fy: 0.38 },
      { num: 7, slot: 'W', fx: 0.58, fy: 0.82 },
      { num: 9, slot: 'FW', fx: 0.68, fy: 0.45 },
    ],
  },
  {
    id: 'defend',
    name: '3-1 BERTAHAN',
    blurb: 'Three at the back, one striker to spring on the counter.',
    slots: [
      { num: 2, slot: 'DF', fx: 0.30, fy: 0.22 },
      { num: 4, slot: 'DF', fx: 0.26, fy: 0.50 },
      { num: 10, slot: 'MF', fx: 0.30, fy: 0.78 },
      { num: 9, slot: 'FW', fx: 0.62, fy: 0.50 },
    ],
  },
];

// Role boosts: the playmaker passes truer, the target man shoots harder,
// the winger sprints faster. Shown on the tactics screen and in the feed.
export const ROLES = {
  10: { name: 'Playmaker', boost: 'passing +25%' },
  9: { name: 'Target Man', boost: 'shooting +25%' },
  7: { name: 'Winger', boost: 'sprint +15%' },
};

export const HOME_TEAM = {
  key: 'home',
  name: 'SENJA FC',
  short: 'SEN',
  color: '#f5a623',
  dark: '#8a5a00',
  trim: '#fff3d6',
  players: {
    1: { name: 'Dimas', slot: 'GK' },
    2: { name: 'Raka', slot: 'DF' },
    4: { name: 'Bima', slot: 'DF' },
    7: { name: 'Seno', slot: 'W' },
    9: { name: 'Guntur', slot: 'FW' },
    10: { name: 'Arya', slot: 'MF' },
  },
};

export const AWAY_TEAM = {
  key: 'away',
  name: 'PELITA FC',
  short: 'PEL',
  color: '#2e86de',
  dark: '#0d3f73',
  trim: '#d6ecff',
  players: {
    1: { name: 'Fajar', slot: 'GK' },
    3: { name: 'Tono', slot: 'DF' },
    5: { name: 'Wira', slot: 'DF' },
    8: { name: 'Joko', slot: 'MF' },
    11: { name: 'Eko', slot: 'FW' },
  },
};

export const AWAY_FORMATION = {
  id: 'balanced',
  name: '1-2-1 SEIMBANG',
  slots: [
    { num: 5, slot: 'DF', fx: 0.28, fy: 0.50 },
    { num: 8, slot: 'MF', fx: 0.50, fy: 0.38 },
    { num: 3, slot: 'DF', fx: 0.58, fy: 0.82 },
    { num: 11, slot: 'FW', fx: 0.68, fy: 0.45 },
  ],
};

// Match-minute display: the 120 s match is shown on a 90-minute clock.
export function displayMinute(elapsedSeconds) {
  const m = (elapsedSeconds / MATCH_SECONDS) * 90;
  const mm = Math.floor(m);
  const ss = Math.floor((m - mm) * 60);
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function formatClock(elapsedSeconds) {
  return displayMinute(elapsedSeconds);
}
