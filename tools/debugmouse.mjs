// debugmouse.mjs — probe what the game sees when we click the top corner.
import {
  clickAt, connect, evaluate, keyDown, keyUp, launchChrome, navigate,
  sleep, startServer, stop, tapKey,
} from './cdp.mjs';

const server = await startServer(8904);
const chrome = await launchChrome(9227);
try {
  const client = await connect(9227);
  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await navigate(client, 'http://127.0.0.1:8904/?seconds=120&mute=1');
  await evaluate(client, `(() => {
    window.__probe = null;
    window.__moves = [];
    const c = document.getElementById('game');
    c.addEventListener('mousedown', e => { window.__probe = { x: e.clientX, y: e.clientY, button: e.button }; });
    c.addEventListener('mousemove', e => { window.__moves.push({ x: e.clientX, y: e.clientY }); });
    window.__rect = JSON.stringify(c.getBoundingClientRect());
    window.__inner = JSON.stringify({ w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio });
  })()`);
  console.log('rect:', await evaluate(client, `window.__rect`));
  console.log('inner:', await evaluate(client, `window.__inner`));
  await tapKey(client, 'Enter');
  await sleep(1200);
  await clickAt(client, 1216, 322);
  await sleep(300);
  console.log('probe:', JSON.stringify(await evaluate(client, `window.__probe`)));
  console.log('moves:', JSON.stringify(await evaluate(client, `window.__moves`)));
} finally {
  stop(chrome);
  stop(server);
}
process.exit(0);
