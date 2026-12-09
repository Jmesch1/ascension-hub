// Dev tool: phone-sized screenshots without extra installs (uses Chrome + Node's built-in WebSocket).
// Usage: node tools/shot.mjs <url> <out.png> [width=375] [light|dark] [height=812] [fullPage]
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [url, out, w = '375', scheme = 'light', h = '812', full] = process.argv.slice(2);
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9300 + Math.floor(Math.random() * 500);
const profile = mkdtempSync(join(tmpdir(), 'shot-'));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));

let target;
for (let i = 0; i < 50 && !target; i++) {
  await sleep(150);
  try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch {}
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 0; const pending = new Map();
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') console.log('PAGE ERROR', m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') console.log('PAGE console.error', m.params.args.map(a => a.value ?? a.description).join(' ')); });
const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: +w, height: +h, deviceScaleFactor: 2, mobile: +w < 600 });
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
await send('Page.navigate', { url });
await sleep(2000);
// Optional steps before the screenshot:
//   CLICK="css selector"           taps an element
//   UPLOAD="css selector|/path"    picks a file in a file input
//   EVAL="js"                      runs JS in the page
const evalJs = async js => { const r = await send('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) console.log('EVAL error', r.exceptionDetails.text); return r; };
if (process.env.CLICK) { await evalJs(`document.querySelector(${JSON.stringify(process.env.CLICK)}).click()`); await sleep(600); }
if (process.env.UPLOAD) {
  const [sel, path] = process.env.UPLOAD.split('|');
  await send('DOM.enable');
  const { root } = await send('DOM.getDocument');
  const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: sel });
  await send('DOM.setFileInputFiles', { nodeId, files: [path] });
  await sleep(1500);
}
// EVAL scripts can use $w(ms) to wait and $q(selector) to wait up to 3s for an element
const HELP = `const $w = ms => new Promise(r => setTimeout(r, ms)); const $q = async s => { for (let i = 0; i < 30; i++) { const e = document.querySelector(s); if (e) return e; await $w(100); } throw new Error('not found: ' + s); };`;
if (process.env.EVAL) { const r = await evalJs(`(async () => { ${HELP} return await (${process.env.EVAL})(); })()`); if (r.result && r.result.value !== undefined) console.log('EVAL ->', r.result.value); await sleep(600); }
const metrics = await send('Runtime.evaluate', { expression: 'JSON.stringify({sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, sh: document.documentElement.scrollHeight})', returnByValue: true });
const m = JSON.parse(metrics.result.value);
if (full) await send('Emulation.setDeviceMetricsOverride', { width: +w, height: m.sh, deviceScaleFactor: 2, mobile: +w < 600 });
const shot = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync(out, Buffer.from(shot.data, 'base64'));
console.log(out, m.sw > m.cw ? `HORIZONTAL OVERFLOW: ${m.sw} > ${m.cw}` : `no horizontal overflow (${m.cw}px)`);
ws.close(); chrome.kill();
