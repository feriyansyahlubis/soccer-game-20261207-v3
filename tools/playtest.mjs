// playtest.mjs — drive Senja Cup: Tactics Night in headless Chromium like a
// player: title -> tactics -> kick-off, move, pass, shoot, pause/resume,
// fast-forward to full time, restart. Fails loudly on console errors.
import {
  clickAt, connect, consoleErrors, evaluate, keyDown, keyUp, launchChrome, navigate,
  rightClickAt, setViewport, sleep, startServer, stop, tapKey,
} from './cdp.mjs';

const server = await startServer(8900 + (process.pid % 100));
const chrome = await launchChrome(9200 + (process.pid % 100));
const failures = [];
try {
  const client = await connect(9200 + (process.pid % 100));
  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await client.send('Log.enable');
  await setViewport(client);

  await navigate(client, `http://127.0.0.1:${8900 + (process.pid % 100)}/?mute=1`);
  const title = await evaluate(client, `window.__night.state.phase`);
  console.log(`title phase: ${title}`);
  if (title !== 'title') failures.push(`expected title phase, got ${title}`);

  // Enter -> tactics screen.
  await tapKey(client, 'Enter');
  await sleep(800);
  let screen = await evaluate(client, `window.__night.view.screen`);
  console.log(`after Enter: screen=${screen}`);
  if (screen !== 'tactics') failures.push(`expected tactics screen, got ${screen}`);

  // Pick formation 1 (attack) then Enter -> kick-off.
  await tapKey(client, '1');
  await sleep(300);
  await tapKey(client, 'Enter');
  await sleep(800);
  let phase = await evaluate(client, `window.__night.state.phase`);
  console.log(`after kick-off: phase=${phase}`);
  if (phase !== 'kickoff' && phase !== 'play') failures.push(`match did not start, phase=${phase}`);

  // Play a little: move, sprint, pass, charge a shot.
  await sleep(1500);
  await keyDown(client, 'ArrowRight');
  await sleep(1000);
  await keyDown(client, 'ArrowUp');
  await sleep(700);
  await keyUp(client, 'ArrowUp');
  await keyUp(client, 'ArrowRight');
  await tapKey(client, 'z'); // pass
  await sleep(600);
  await keyDown(client, ' ');
  await sleep(450);
  await keyUp(client, ' '); // release: shot
  await sleep(800);
  const mid = await evaluate(
    client,
    `({ phase: window.__night.state.phase, time: Math.round(window.__night.state.time * 10) / 10, score: window.__night.state.score, passes: window.__night.state.stats.passes, shots: window.__night.state.stats.shots, ball: { x: Math.round(window.__night.state.ball.x), y: Math.round(window.__night.state.ball.y) } })`,
  );
  console.log(`mid-match: ${JSON.stringify(mid)}`);

  // Pause and resume.
  await tapKey(client, 'p');
  await sleep(400);
  const paused = await evaluate(client, `window.__night.view.paused`);
  console.log(`paused: ${paused}`);
  if (!paused) failures.push('P did not pause the match');
  const tPaused = await evaluate(client, `window.__night.state.time`);
  await sleep(1200);
  const tStill = await evaluate(client, `window.__night.state.time`);
  if (Math.abs(tStill - tPaused) > 0.05) failures.push('clock advanced while paused');
  await tapKey(client, 'p');
  await sleep(400);
  const resumed = await evaluate(client, `!window.__night.view.paused`);
  if (!resumed) failures.push('P did not resume the match');

  // A goal must be reachable: place the home striker point-blank and shoot
  // at the low far corner. Keeper is pinned to the high post.
  let scored = false;
  for (let attempt = 0; attempt < 3 && !scored; attempt++) {
    await evaluate(client, `(() => {
      const s = window.__night.state;
      const striker = s.players.find(p => p.team === 'home' && p.num === 9);
      striker.x = 900; striker.y = 400;
      s.ball.owner = striker;
      s.ball.x = 916; s.ball.y = 400;
      // Clear the shooting lane so no defender can foul the striker first.
      for (const p of s.players) {
        if (p.team === 'away' && !p.isKeeper) { p.x = 420; p.y = 300 + Math.random() * 200; }
      }
      const gk = s.players.find(p => p.team === 'away' && p.isKeeper);
      gk.x = 984; gk.y = 330;
      s.phase = 'play';
    })()`);
    await keyDown(client, ' ');
    await sleep(150);
    await rightClickAt(client, 995, 465); // low corner, inside the goal mouth
    await sleep(120);
    await keyUp(client, ' ');
    await sleep(1200);
    const afterShot = await evaluate(
      client,
      `({ phase: window.__night.state.phase, score: window.__night.state.score })`,
    );
    console.log(`after scripted shot #${attempt + 1}: ${JSON.stringify(afterShot)}`);
    if (afterShot.phase === 'goal' || afterShot.score.home > 0) scored = true;
  }
  if (!scored) failures.push('scripted close-range corner shots did not produce a goal');

  // Fast-forward: jump the clock to the end of the second half.
  await evaluate(client, `(() => { const s = window.__night.state; s.half = 2; s.time = 119.2; s.phase = 'play'; })()`);
  let end = null;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    end = await evaluate(
      client,
      `({ phase: window.__night.state.phase, score: window.__night.state.score, stats: window.__night.state.fulltimeStats })`,
    );
    if (end.phase === 'fulltime') break;
  }
  console.log(`end: ${JSON.stringify(end)}`);
  if (!end || end.phase !== 'fulltime') failures.push('match never reached full time');
  if (end && end.stats && end.stats.shots.home + end.stats.shots.away === 0) failures.push('no shots recorded');

  // Restart from full time with R -> back to tactics.
  await tapKey(client, 'r');
  await sleep(1000);
  const backTo = await evaluate(client, `window.__night.view.screen`);
  console.log(`after restart R: screen=${backTo}`);
  if (backTo !== 'tactics') failures.push('R did not return to tactics from full time');

  const errors = consoleErrors(client);
  console.log(`console errors: ${errors.length}`);
  for (const e of errors) console.log(`  ERROR: ${e}`);
  if (errors.length > 0) failures.push(`${errors.length} console error(s)`);
} finally {
  stop(chrome);
  stop(server);
}

if (failures.length > 0) {
  console.error(`PLAYTEST FAILED (${failures.length}):`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log('PLAYTEST OK');
process.exit(0);
