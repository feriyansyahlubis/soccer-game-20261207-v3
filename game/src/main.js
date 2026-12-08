// main.js — boots Senja Cup: Tactics Night, runs the loop, wires keyboard
// and mouse into the match, drains sound events, and owns the screens
// (title -> tactics -> match -> half-time -> full-time -> tactics again).
import { FORMATIONS } from './config.js';
import { createMatch, setFormation, startMatch, updateMatch } from './match.js';
import { render } from './render.js';
import { createInput, drainClicks, drainPressed } from './input.js';
import { setMuted, sfx } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seedParam = Number(params.get('seed') || '20261208');
const mutedParam = params.get('mute') === '1';
if (mutedParam) setMuted(true);

const input = createInput(canvas);
const view = {
  screen: 'title',
  selectedFormation: 'balanced',
  hotspots: [],
  paused: false,
};

let state = createMatch(120, Number.isFinite(seedParam) ? seedParam : 20261208, view.selectedFormation);

// Deterministic staged screenshot mode: ?shot=cover|action|goal|fulltime
// renders exactly one frozen frame of the game's own code.
const shotName = params.get('shot');
let staged = false;
if (shotName) {
  state = stageShot(shotName);
  view.screen = 'game';
  staged = true;
}

function playSoundEvents() {
  for (const ev of state.events) {
    if (ev.type === 'kick') sfx.kick(ev.power || 0.5);
    else if (ev.type === 'pass') sfx.pass();
    else if (ev.type === 'tackle') sfx.tackle();
    else if (ev.type === 'save') sfx.save();
    else if (ev.type === 'goal') {
      sfx.whistle('short');
      sfx.cheer();
    } else if (ev.type === 'whistle') sfx.whistle(ev.kind || 'short');
    else if (ev.type === 'card') sfx.click();
  }
}

function inHotspot(h, x, y) {
  return x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h;
}

function handleClicks() {
  for (const c of drainClicks(input)) {
    if (view.screen === 'title') {
      view.screen = 'tactics';
      sfx.click();
      continue;
    }
    if (view.screen === 'tactics') {
      let hit = false;
      for (const h of view.hotspots || []) {
        if (!inHotspot(h, c.x, c.y)) continue;
        hit = true;
        if (h.kind === 'formation') {
          view.selectedFormation = h.id;
          setFormation(state, h.id);
          sfx.click();
        } else if (h.kind === 'kickoff') {
          setFormation(state, view.selectedFormation);
          startMatch(state);
          view.screen = 'game';
          sfx.whistle('short');
        }
      }
      void hit;
      continue;
    }
    if (view.screen === 'game') {
      if (state.phase === 'halftime') {
        state.input.confirm = true;
        continue;
      }
      if (state.phase === 'fulltime') {
        state.input.confirm = true;
        view.screen = 'tactics';
        continue;
      }
      const ball = state.ball;
      if (ball.owner && ball.owner.team === 'home') {
        if (c.button === 2) {
          state.input.clickShoot = { x: c.x, y: c.y };
          state.input.shootRelease = true;
        } else {
          state.input.clickPass = { x: c.x, y: c.y };
          state.input.pass = true;
        }
      } else if (c.button === 0) {
        // Click a teammate to take control of him.
        let best = null;
        let bd = Infinity;
        for (const p of state.players) {
          if (p.team !== 'home' || p.isKeeper) continue;
          const d = Math.hypot(p.x - c.x, p.y - c.y);
          if (d < bd) {
            bd = d;
            best = p;
          }
        }
        if (best && bd < 90) state.controlledIdx = state.players.indexOf(best);
      }
    }
  }
}

function handleKeys(pressed) {
  for (const code of pressed) {
    if (code === 'KeyM') {
      toggleMute();
    }
    if (view.screen === 'title' && (code === 'Enter' || code === 'Space')) {
      view.screen = 'tactics';
      sfx.click();
      continue;
    }
    if (view.screen === 'tactics') {
      if (code === 'Digit1') {
        view.selectedFormation = 'attack';
        setFormation(state, 'attack');
        sfx.click();
      } else if (code === 'Digit2') {
        view.selectedFormation = 'balanced';
        setFormation(state, 'balanced');
        sfx.click();
      } else if (code === 'Digit3') {
        view.selectedFormation = 'defend';
        setFormation(state, 'defend');
        sfx.click();
      } else if (code === 'Enter') {
        setFormation(state, view.selectedFormation);
        startMatch(state);
        view.screen = 'game';
        sfx.whistle('short');
      }
      continue;
    }
    if (view.screen === 'game') {
      if (code === 'KeyP' && (state.phase === 'play' || state.phase === 'setpiece')) {
        view.paused = !view.paused;
        sfx.click();
      } else if (code === 'KeyR' && state.phase === 'fulltime') {
        state.input.confirm = true;
        view.screen = 'tactics';
      } else if (code === 'Enter' && (state.phase === 'halftime' || state.phase === 'fulltime')) {
        state.input.confirm = true;
        if (state.phase === 'fulltime') view.screen = 'tactics';
      }
    }
  }
}

let mutedState = mutedParam;
function toggleMute() {
  mutedState = !mutedState;
  setMuted(mutedState);
}

function pollInput() {
  const k = input.keys;
  const mx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
  const my = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
  const moving = mx !== 0 || my !== 0 || k.has('ShiftLeft') || k.has('ShiftRight');
  const recentMouse = performance.now() - input.lastActivity < 600;
  state.humanActive = view.screen === 'game' && (moving || recentMouse);
  state.input.mx = mx;
  state.input.my = my;
  state.input.sprint = k.has('ShiftLeft') || k.has('ShiftRight');
  state.input.shootDown = k.has('Space');
  const pressed = drainPressed(input);
  if (pressed.has('KeyZ')) state.input.pass = true;
  if (pressed.has('KeyX')) state.input.through = true;
  if (pressed.has('KeyC')) state.input.oneTwo = true;
  if (pressed.has('Space')) state.input.shootDown = true;
  if (!k.has('Space') && state.shotCharge > 0 && state.ball.owner && state.ball.owner.team === 'home') {
    state.input.shootRelease = true;
  }
  handleKeys(pressed);
  handleClicks();
}

let lastT = performance.now();
let elapsed = 0;
function frame(now) {
  // Schedule the next frame first: a render error must never freeze the game.
  requestAnimationFrame(frame);
  const dt = Math.min(1 / 30, Math.max(0, (now - lastT) / 1000));
  lastT = now;
  elapsed += dt;
  if (!staged) {
    pollInput();
    if (view.screen === 'game' && !view.paused) {
      updateMatch(state, dt);
      playSoundEvents();
    } else if (view.screen === 'tactics' || view.screen === 'title') {
      // Idle drift behind the menus: players hold kick-off shape, ball still.
      state.events.length = 0;
    }
  }
  render(ctx, state, view, elapsed);
}

// Exposed for the local play-test / screenshot harness.
window.__night = { state, view, input, FORMATIONS };
requestAnimationFrame(frame);
