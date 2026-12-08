// titlecheck.mjs — screenshot the title screen to verify it reads well.
import { connect, evaluate, launchChrome, navigate, screenshot, setViewport, sleep, startServer, stop } from './cdp.mjs';

const server = await startServer(8905);
const chrome = await launchChrome(9228);
try {
  const client = await connect(9228);
  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await setViewport(client);
  await navigate(client, 'http://127.0.0.1:8905/?mute=1');
  await sleep(800);
  const phase = await evaluate(client, `window.__senja.state.phase`);
  console.log('phase:', phase);
  await screenshot(client, '/tmp/title-check.jpg', 82);
  console.log('wrote /tmp/title-check.jpg');
} finally {
  stop(chrome);
  stop(server);
}
process.exit(0);
