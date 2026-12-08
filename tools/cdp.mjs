// cdp.mjs — tiny Chrome DevTools driver on Node's built-in WebSocket, no
// dependencies. Serves game/ locally, drives headless Chromium, collects
// console errors, and takes screenshots.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

// The Playwright-bundled Chromium: the Hatch chromium at /opt/meta-chromium
// refuses to start outside its sandbox wrapper, this one works headless.
export const CHROME = '/home/hatch/.cache/ms-playwright/chromium-1148/chrome-linux/chrome';
export const GAME_DIR = '/home/hatch/workspace/makefun/best-soccer-game-20261207-1600-v3';
export const SHOTS_DIR = '/home/hatch/workspace/makefun/best-soccer-game-20261207-1600-v3/screenshots';

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      // not up yet
    }
    await sleep(200);
  }
  throw new Error(`timed out waiting for ${url}`);
}

export async function startServer(port) {
  const proc = spawn('node', ['serve.ts', '--port', String(port)], {
    cwd: GAME_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await waitFor(`http://127.0.0.1:${port}/index.html`);
  return proc;
}

export async function launchChrome(port) {
  const profile = `/tmp/senja-chrome-${port}`;
  const { rmSync } = await import('node:fs');
  rmSync(profile, { recursive: true, force: true });
  const proc = spawn(CHROME, [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    `--window-size=1280,800`,
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  await waitFor(`http://127.0.0.1:${port}/json/version`);
  return proc;
}

export async function connect(port) {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const page = targets.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let id = 0;
  const pending = new Map();
  const events = [];
  ws.onmessage = (msg) => {
    const data = JSON.parse(msg.data);
    if (data.id && pending.has(data.id)) {
      const { resolve, reject } = pending.get(data.id);
      pending.delete(data.id);
      if (data.error) reject(new Error(JSON.stringify(data.error)));
      else resolve(data.result);
    } else if (data.method) {
      events.push(data);
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const mid = ++id;
      const timer = setTimeout(() => {
        if (pending.has(mid)) {
          pending.delete(mid);
          reject(new Error(`CDP timeout after 30s: ${method}`));
        }
      }, 30000);
      pending.set(mid, {
        resolve: (v) => {
          clearTimeout(timer);
          resolve(v);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      });
      ws.send(JSON.stringify({ id: mid, method, params }));
    });
  return { ws, send, events };
}

export async function evaluate(client, expression) {
  const res = await client.send('Runtime.evaluate', { expression, returnByValue: true });
  if (res.exceptionDetails) throw new Error(`evaluate failed: ${JSON.stringify(res.exceptionDetails)}`);
  return res.result.value;
}

export async function navigate(client, url) {
  await client.send('Page.navigate', { url });
  await sleep(1500);
}

/** Force an exact 1280x800 viewport so screenshots are exactly 1280x800. */
export async function setViewport(client, width = 1280, height = 800) {
  await client.send('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: 1, mobile: false,
  });
  await sleep(300);
}

export async function screenshot(client, path, quality = 82) {
  const res = await client.send('Page.captureScreenshot', { format: 'jpeg', quality });
  writeFileSync(path, Buffer.from(res.data, 'base64'));
}

const KEYCODES = {
  Enter: 13,
  ' ': 32,
  ArrowUp: 38,
  ArrowDown: 40,
  ArrowLeft: 37,
  ArrowRight: 39,
  z: 90,
  x: 88,
  c: 67,
  p: 80,
  r: 82,
  m: 77,
};

export async function keyDown(client, key) {
  await client.send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key,
    code: key === ' ' ? 'Space' : key.length === 1 ? `Key${key.toUpperCase()}` : key,
    windowsVirtualKeyCode: KEYCODES[key] ?? 0,
  });
}

export async function keyUp(client, key) {
  await client.send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key,
    code: key === ' ' ? 'Space' : key.length === 1 ? `Key${key.toUpperCase()}` : key,
    windowsVirtualKeyCode: KEYCODES[key] ?? 0,
  });
}

export async function tapKey(client, key, holdMs = 80) {
  await keyDown(client, key);
  await sleep(holdMs);
  await keyUp(client, key);
}

/** Convert logical 1280x800 game coordinates to viewport pixels: the canvas
 * letterboxes to the window, so a click must be mapped through its rect. */
export async function logicalToViewport(client, lx, ly) {
  const rect = await evaluate(client, `JSON.stringify(document.getElementById('game').getBoundingClientRect())`);
  const r = JSON.parse(rect);
  const scale = Math.min(r.width / 1280, r.height / 800);
  const ox = (r.width - 1280 * scale) / 2;
  const oy = (r.height - 800 * scale) / 2;
  return { x: Math.round(r.left + ox + lx * scale), y: Math.round(r.top + oy + ly * scale) };
}

/** Click at LOGICAL game coordinates (the canvas fills the window, letterboxed). */
export async function clickAt(client, lx, ly) {
  const { x, y } = await logicalToViewport(client, lx, ly);
  // Move first: the game tracks the pointer from mousemove, and the click
  // itself reads the tracked position.
  await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
  await sleep(50);
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}

/** Right-click at LOGICAL game coordinates (shoot in Senja Cup). */
export async function rightClickAt(client, lx, ly) {
  const { x, y } = await logicalToViewport(client, lx, ly);
  await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
  await sleep(50);
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'right', clickCount: 1 });
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'right', clickCount: 1 });
}

/** Console errors / page exceptions collected since connect. */
export function consoleErrors(client) {
  return client.events
    .filter((e) => {
      if (e.method === 'Log.entryAdded' && e.params.entry.level === 'error') return true;
      if (e.method === 'Runtime.exceptionThrown') return true;
      if (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error') return true;
      return false;
    })
    .map((e) => JSON.stringify(e.params).slice(0, 400));
}

export function stop(proc) {
  try {
    proc.kill('SIGTERM');
  } catch {
    // already gone
  }
}
