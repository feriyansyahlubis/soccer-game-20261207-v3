// shots.mjs — take the 4 screenshots of Senja Cup in headless Chromium.
// Each shot is a deterministic staged scene rendered by the game's own
// code (?shot=... freezes one frame). Cover first by name: 1-cover.jpg.
import { statSync } from 'node:fs';
import { join } from 'node:path';
import {
  CHROME, GAME_DIR, SHOTS_DIR, connect, evaluate, launchChrome, navigate,
  screenshot, setViewport, sleep, startServer, stop,
} from './cdp.mjs';

const SHOTS = [
  { name: '1-cover.jpg', shot: 'cover' },
  { name: '2-action.jpg', shot: 'action' },
  { name: '3-goal.jpg', shot: 'goal' },
  { name: '4-fulltime.jpg', shot: 'fulltime' },
];

const SPORT = 8900 + (process.pid % 100);
const CPORT = 9200 + (process.pid % 100);
const server = await startServer(SPORT);
const chrome = await launchChrome(CPORT);
let client = null;
try {
  client = await connect(CPORT);
  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await setViewport(client);
  for (const { name, shot } of SHOTS) {
    await navigate(client, `http://127.0.0.1:${SPORT}/?shot=${shot}&mute=1`);
    await sleep(600);
    const state = await evaluate(
      client,
      `({ phase: window.__night.state.phase, score: window.__night.state.score, clock: window.__night.state.time })`,
    );
    console.log(`${name}: phase=${state.phase} score=${state.score.home}-${state.score.away} clock=${state.clock}`);
    await screenshot(client, join(SHOTS_DIR, name), 82);
    const bytes = statSync(join(SHOTS_DIR, name)).size;
    console.log(`  wrote ${name}: ${bytes} bytes (${bytes <= 262144 ? 'OK <=256KiB' : 'TOO BIG'})`);
  }
} finally {
  if (client) client.ws.close();
  stop(chrome);
  stop(server);
}
console.log('SHOTS DONE');
process.exit(0);
