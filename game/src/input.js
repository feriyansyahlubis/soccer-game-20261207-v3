// input.js — keyboard and mouse, translated into logical 1280x800 canvas
// coordinates. Keeps raw state only; main.js decides what a press means.
export function createInput(canvas) {
  const input = {
    keys: new Set(),
    pressed: new Set(),
    mouse: { x: 640, y: 400, inside: false },
    clicks: [],
    lastActivity: 0,
  };

  function logical(e) {
    const r = canvas.getBoundingClientRect();
    const scale = Math.min(r.width / 1280, r.height / 800);
    const ox = (r.width - 1280 * scale) / 2;
    const oy = (r.height - 800 * scale) / 2;
    return { x: (e.clientX - r.left - ox) / scale, y: (e.clientY - r.top - oy) / scale };
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (!e.repeat) {
      input.keys.add(e.code);
      input.pressed.add(e.code);
    }
    input.lastActivity = performance.now();
  });
  window.addEventListener('keyup', (e) => {
    input.keys.delete(e.code);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
  });
  canvas.addEventListener('mousemove', (e) => {
    const p = logical(e);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    input.mouse.inside = true;
    input.lastActivity = performance.now();
  });
  canvas.addEventListener('mousedown', (e) => {
    const p = logical(e);
    input.clicks.push({ x: p.x, y: p.y, button: e.button });
    input.lastActivity = performance.now();
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return input;
}

export function drainPressed(input) {
  const out = new Set(input.pressed);
  input.pressed.clear();
  return out;
}

export function drainClicks(input) {
  const out = input.clicks;
  input.clicks = [];
  return out;
}
