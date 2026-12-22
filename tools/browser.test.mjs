// Drives the real app in headless Chrome at iPhone size. Usage: node tools/browser.test.mjs <screenshot folder> [--icons]
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
const root = path.resolve(import.meta.dirname, '../app'), out = path.resolve(process.argv[2] ?? 'shots');
fs.mkdirSync(out, { recursive: true });
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' };
const srv = http.createServer((q, r) => {
  const f = path.join(root, q.url === '/' ? 'index.html' : path.normalize(q.url.split('?')[0]));
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': mime[f.split('.').pop()] ?? 'text/plain' }); r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${srv.address().port}/`, prof = fs.mkdtempSync(path.join(os.tmpdir(), 'gg-'));
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let code = 0;
try {
  const port = await new Promise((r, j) => { chrome.stderr.on('data', d => { const m = /127\.0\.0\.1:(\d+)/.exec(d); if (m) r(m[1]); }); setTimeout(() => j(new Error('Chrome did not start')), 20000); });
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let n = 0; const wait = new Map(), errors = [];
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) wait.get(d.id)(d); else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text); };
  const send = (method, params = {}) => new Promise(r => { wait.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  const js = async e => { const r = (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result; if (r.exceptionDetails) throw new Error(`${e}\n${r.exceptionDetails.exception?.description}`); return r.result.value; };
  const shot = async name => { await sleep(120); fs.writeFileSync(path.join(out, name), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64')); };
  const size = (width, height, k = 2) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: k, mobile: k > 1 });
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  if (process.argv.includes('--icons')) {
    const svg = fs.readFileSync(path.join(import.meta.dirname, 'icon.svg'), 'utf8');
    for (const s of [180, 192, 512]) {
      await size(s, s, 1); await js(`document.body.style.margin=0;document.body.innerHTML=${JSON.stringify(svg)};document.querySelector('svg').style.cssText='display:block;width:${s}px;height:${s}px'`);
      await shot('i.png'); fs.renameSync(path.join(out, 'i.png'), path.join(root, `icon-${s}.png`));
    }
  }
  await size(393, 852);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  const load = async () => { await send('Page.navigate', { url }); await sleep(700); };
  await load();
  const text = () => js('document.body.innerText');
  const click = q => js(`(()=>{const e=document.querySelector(${JSON.stringify(q)});if(!e)throw Error('missing '+${JSON.stringify(q)});e.click()})()`);
  const fill = (q, v) => js(`(()=>{const e=document.querySelector(${JSON.stringify(q)});if(!e)throw Error('missing '+${JSON.stringify(q)});e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))})()`);
  const has = async t => assert.ok((await text()).includes(t), `expected "${t}" in:\n${await text()}`);
  const store = () => js('JSON.parse(localStorage["gym-goals"])');
  const noOverflow = async w => assert.ok(await js('document.documentElement.scrollWidth<=innerWidth'), 'sideways scroll on ' + w);
  await shot('1-empty.png');

  // a goal of every kind
  await click('[data-act=newGoal]'); await fill('[name=exercise]', 'Bench press'); await fill('[name=weight]', '185'); await fill('[name=start]', '135'); await shot('2-new-goal.png'); await click('dialog form .main');
  await has('135 lb now · 50 lb to go');
  await click('[data-act=newGoal]'); await click('[data-act=goalType][data-v=consistency]'); await click('dialog form .main'); await has('0 of 3 this week');
  await click('[data-act=newGoal]'); await click('[data-act=goalType][data-v=body]'); await fill('[name=start]', '190'); await click('dialog form .main'); await has('Enter where you are now');
  await fill('[name=target]', '180'); await click('dialog form .main'); await has('10 lb to go');
  await click('[data-act=newGoal]'); await click('[data-act=goalType][data-v=cardio]'); await fill('[name=dist]', '3.1'); await click('[data-act=mode][data-v=time]'); await fill('[name=min]', '25:00'); await shot('3-cardio-goal.png'); await click('dialog form .main'); await has('Run 3.1 mi in 25:00');

  // a workout, interrupted halfway by the phone closing the app
  await click('[data-act=tab][data-v=log]'); await fill('[data-form=ex] input', 'Bench press'); await click('[data-form=ex] button');
  await fill('[data-set="0,0,w"]', '160'); await load();
  assert.equal(await js('document.querySelector(\'[data-set="0,0,w"]\').value'), '160', 'half-typed workout survives');
  await click('[data-act=finish]'); await has('Enter the reps for set 1');
  await fill('[data-set="0,0,r"]', '5'); await click('[data-act=addSet]'); await shot('4-log.png'); await click('[data-act=finish]');
  await has('160 lb now · 25 lb to go'); await has('1 of 3 this week');
  await click('[data-act=tab][data-v=log]'); await click('[data-act=logTab][data-v=cardio]'); await fill('[name=dist]', '3.1'); await fill('[name=min]', '24:30'); await click('main form .main'); await has('Goal reached: Run 3.1 mi in 25:00');
  await click('[data-act=tab][data-v=log]'); await click('[data-act=logTab][data-v=body]'); await fill('[name=value]', '185'); await click('main form .main'); await has('185 lb now · 5 lb to go');

  // units, then edit and delete
  await click('[data-act=settings]'); await click('[data-act=units][data-v=metric]'); await shot('5-settings.png'); await click('[data-act=close]'); await has('72.6 kg now');
  await click('[data-act=settings]'); await click('[data-act=units][data-v=us]'); await click('[data-act=close]'); await has('160 lb now');
  await click('[data-act=tab][data-v=history]'); await has('2 sets'); await click('[data-act=openWorkout]'); await click('[data-act=editWorkout]'); await fill('[data-set="0,1,w"]', '185'); await click('[data-act=finish]'); await has('Goal reached: Bench press 185 lb');
  assert.equal((await store()).workouts.length, 1, 'editing does not duplicate');
  await click('[data-act=tab][data-v=history]'); await click('[data-act=openCardio]'); await click('dialog [data-act=del]'); await click('[data-act=yes]'); assert.equal((await store()).cardio.length, 0);

  // names are shown as text, never run as code
  await click('[data-act=tab][data-v=log]'); await click('[data-act=logTab][data-v=lift]'); await fill('[data-form=ex] input', '<img src=x onerror="window.pwn=1">'); await click('[data-form=ex] button'); await sleep(200);
  assert.equal(await js('window.pwn'), undefined); await click('[data-act=discard]'); await click('[data-act=yes]');

  // backup restore, with a few months of sample data
  await js(`(async()=>{const L=await import('./logic.js');const s=JSON.parse(localStorage['gym-goals']);const t=L.iso(new Date());delete s.draft;s.workouts=[];s.body=[];
    for(let i=84,k=0;i>=0;i-=(k%3?2:3),k++){const w=135+Math.round((84-i)/84*8)*5-(k%5==2?5:0);s.workouts.push({id:'w'+i,date:L.addDays(t,-i),exs:[{name:'Bench press',sets:[{w:w*L.LB,r:5},{w:w*L.LB,r:4}]},{name:k%2?'Squat':'Pull-up',sets:[{w:k%2?(185+k)*L.LB:0,r:6}]}]});if(k%2)s.body.push({id:'b'+i,date:L.addDays(t,-i),metric:'weight',value:(190-(84-i)/14+(k%3)*.4)*L.LB})}
    const dt=new DataTransfer();dt.items.add(new File([JSON.stringify(s)],'b.json'));document.querySelector('[data-act=tab]').click();document.querySelector('[data-act=settings]').click();const f=document.querySelector('#restore');f.files=dt.files;f.dispatchEvent(new Event('change',{bubbles:true}))})()`);
  await sleep(300); await has('It replaces everything'); await click('[data-act=yes]'); await sleep(100); await js('document.querySelector("#toast").textContent=""'); await shot('6-goals.png'); await noOverflow('goals');
  await click('[data-act=tab][data-v=progress]'); await shot('7-progress.png'); await noOverflow('progress');
  await js(`(()=>{const c=document.querySelector('#chart'),r=c.getBoundingClientRect();c.dispatchEvent(new PointerEvent('pointermove',{clientX:r.left+r.width/2,clientY:r.top+60}))})()`); assert.ok(await js('!document.querySelector(".tip").hidden')); await shot('8-tooltip.png');
  await js('scrollTo(0,650)'); await shot('9-progress-lower.png');
  await click('[data-act=tab][data-v=history]'); await shot('10-history.png'); await noOverflow('history');
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  await click('[data-act=tab][data-v=goals]'); await shot('11-dark-goals.png'); await click('[data-act=tab][data-v=progress]'); await fill('#chartSel', 'body:weight'); await shot('12-dark-body.png');
  await size(320, 568); await sleep(100);
  for (const t of ['goals', 'log', 'progress', 'history']) { await click(`[data-act=tab][data-v=${t}]`); await noOverflow(t + ' on a small phone'); }

  await click('[data-act=tab][data-v=goals]'); await click('[data-act=newGoal]'); assert.ok(await js('(()=>{const s=document.querySelector("dialog .seg");return s.scrollWidth<=s.clientWidth})()'), 'goal types fit'); await shot('13-small.png'); await click('[data-act=close]');

  // offline: stop the server for real, then reopen
  assert.ok(await js('navigator.serviceWorker.ready.then(()=>true)')); await sleep(300);
  srv.closeAllConnections(); await new Promise(r => srv.close(r));
  await load(); await has('This week'); await has('Bench press');
  assert.deepEqual(errors, []);
  console.log('All browser checks passed');
} catch (e) { console.error('FAILED', e.message); code = 1; }
chrome.kill(); srv.close(); await sleep(500); fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5 }); process.exit(code);
