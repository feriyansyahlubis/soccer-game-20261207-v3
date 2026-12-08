// debugshot.mjs — trace one scripted corner shot frame by frame: ball and
// goalkeeper positions, to find why the keeper saves it.
import {
  clickAt, connect, evaluate, keyDown, keyUp, launchChrome, navigate,
  sleep, startServer, stop, tapKey,
} from './cdp.mjs';

const server = await startServer(8903);
const chrome = await launchChrome(9226);
try {
  const client = await connect(9226);
  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await navigate(client, 'http://127.0.0.1:8903/?seconds=120&mute=1');
  await tapKey(client, 'Enter');
  await sleep(1500);
  await evaluate(client, `(() => {
    const s = window.__senja.state;
    const carrier = s.players.find(p => p.team === 'home' && p.slot === 3);
    carrier.x = 1050; carrier.y = 384; carrier.facing = 0;
    carrier.kickCooldown = 0;
    s.ball.owner = carrier;
    for (const p of s.players) {
      if (p.team === 'away' && p.role !== 'gk') { p.x = 420; p.pressTimer = 0; }
    }
    s.phase = 'play';
    window.__trace = [];
    window.__tracing = true;
  })()`);
  // Record positions every animation frame for 1.2s.
  await evaluate(client, `(() => {
    const s = window.__senja.state;
    const gk = s.players.find(p => p.team === 'away' && p.role === 'gk');
    const rec = () => {
      if (!window.__tracing) return;
      window.__trace.push({
        t: s.clock.toFixed(3),
        bx: Math.round(s.ball.x), by: Math.round(s.ball.y), bz: Math.round(s.ball.z),
        bvx: Math.round(s.ball.vx), bvy: Math.round(s.ball.vy),
        owner: s.ball.owner ? s.ball.owner.team + '#' + s.ball.owner.number : null,
        gx: Math.round(gk.x), gy: Math.round(gk.y),
        phase: s.phase, ev: s.lastEvent,
      });
      requestAnimationFrame(rec);
    };
    requestAnimationFrame(rec);
  })()`);
  await keyDown(client, ' ');
  await sleep(500);
  await clickAt(client, 1216, 322);
  await sleep(120);
  await keyUp(client, ' ');
  await sleep(1200);
  await evaluate(client, `window.__tracing = false`);
  const trace = await evaluate(client, `window.__trace`);
  // Print every 3rd frame plus the last 10.
  const show = trace.filter((_, i) => i % 3 === 0 || i > trace.length - 10);
  for (const r of show) console.log(JSON.stringify(r));
  console.log(`frames: ${trace.length}`);
} finally {
  stop(chrome);
  stop(server);
}
process.exit(0);
