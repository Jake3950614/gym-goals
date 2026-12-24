// Drives the real app in headless Chrome at iPhone size. Usage: node tools/browser.test.mjs <screenshot folder> [--icons]
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
const root = path.resolve(import.meta.dirname, '../app'), out = path.resolve(process.argv[2] ?? 'shots');
fs.mkdirSync(out, { recursive: true });
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', ics: 'text/calendar', webmanifest: 'application/manifest+json' };
const srv = http.createServer((q, r) => {
  const f = path.join(root, q.url === '/' ? 'index.html' : path.normalize(q.url.split('?')[0]));
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': mime[f.split('.').pop()] ?? 'text/plain' }); r.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${srv.address().port}/`, prof = fs.mkdtempSync(path.join(os.tmpdir(), 'gg-'));
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--hide-scrollbars', '--enable-unsafe-swiftshader', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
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
  const load = async () => { await send('Page.navigate', { url }); await sleep(700); };
  await load();
  const text = () => js('document.body.innerText');
  const click = q => js(`(()=>{const e=document.querySelector(${JSON.stringify(q)});if(!e)throw Error('missing '+${JSON.stringify(q)});e.click()})()`);
  const fill = (q, v) => js(`(()=>{const e=document.querySelector(${JSON.stringify(q)});if(!e)throw Error('missing '+${JSON.stringify(q)});e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))})()`);
  const has = async t => assert.ok((await text()).includes(t), `expected "${t}" in:\n${await text()}`);
  const store = () => js('JSON.parse(localStorage["gym-goals"])');
  const noOverflow = async w => assert.ok(await js('document.documentElement.scrollWidth<=innerWidth'), 'sideways scroll on ' + w);
  const tab = t => click(`[data-act=tab][data-v=${t}]`);
  const at = (h, m = 0) => send('Page.addScriptToEvaluateOnNewDocument', { source: `{const D=Date,o=new D(2026,11,22,${h},${m}).getTime()-D.now();window.Date=class extends D{constructor(...a){a.length?super(...a):super(D.now()+o+(window.skip||0))}static now(){return D.now()+o+(window.skip||0)}}}` });
  // version 1 data, the kind already on the phone
  await at(18); await load();
  await js(`localStorage['gym-goals']=JSON.stringify({v:1,units:'us',goals:[{id:'g',type:'body',metric:'weight',start:86,target:81.6466266}],workouts:[{id:'w1',date:'2026-12-15',exs:[{name:'Bench press',sets:[{w:60,r:5}]}]}],cardio:[],body:[{id:'b',date:'2026-12-14',metric:'weight',value:84.8217732}],draft:null})`);
  await load(); await has('Push 1'); await has('Chest, shoulders and triceps'); await sleep(2500); await shot('1-home-cold.png');
  assert.equal(await js('document.querySelectorAll(".due").length'), 2, 'creatine and weigh-in are due');

  // plan: edit, add, adjust
  await tab('workouts'); await shot('2-plan.png'); await click('[data-act=day][data-v="1"]'); await has('Assisted pull-up'); await has('Iso-lateral row machine'); assert.equal((await text()).match(/^2 sets$/gm).length, 6); assert.doesNotMatch(await text(), /\breps?\b|sets? of \d/i); await click('[data-act=day][data-v="6"]'); await has('20 minutes'); await click('[data-act=day][data-v="1"]'); await shot('2-pull1.png'); await click('[data-act=day][data-v="0"]'); await click('[data-act=edit]');
  await click('[data-k=sets][data-v="-1"]'); await click('[data-k=sets][data-v="-1"]'); await fill('[data-name="0"]', 'Flat bench press'); await shot('3-edit.png');
  await click('[data-act=edit]'); await has('Flat bench press'); await has('2 sets'); assert.doesNotMatch(await text(), /\breps?\b|sets? of \d/i);
  await fill('[data-form=add] [name=sets]', '0'); await fill('[data-form=add] [name=name]', '<img src=x onerror="window.pwn=1">'); await click('[data-form=add] .btn'); await has('Sets must be');
  await fill('[data-form=add] [name=sets]', '2'); await click('[data-form=add] .btn'); await sleep(150); assert.equal(await js('window.pwn'), undefined);
  await click('[data-act=edit]'); await click('[data-act=rm][data-i="5"]'); await click('[data-act=yes]'); await click('[data-act=edit]');

  // workout: timer survives a restart, sets check off and undo
  await click('[data-act=start]'); await js('skip=754000'); await sleep(1100); await has('12:3');
  await click('[data-act=set][data-i="0"][data-j="0"]'); await sleep(90); await shot('4-set-burst.png');
  await click('[data-act=set][data-i="0"][data-j="1"]'); await sleep(60); await shot('5-exercise-burst.png'); await has('2 of 14 sets done');
  await click('[data-act=set][data-i="1"][data-j="0"]'); await click('[data-act=set][data-i="1"][data-j="0"]'); await has('2 of 14 sets done');
  await load(); await has('2 of 14 sets done'); await js('skip=1500000'); await sleep(1100); assert.match(await js('document.querySelector(".timer").textContent'), /^2[45]:/);
  for (let i = 1; i < 5; i++) for (let j = 0; j < 3; j++) await click(`[data-act=set][data-i="${i}"][data-j="${j}"]`);
  await sleep(1000); await has('Every set done'); await click('[data-act=yes]'); await sleep(450); await has('Push 1 done'); await shot('6-summary.png'); await click('[data-act=close]');
  await has('Next up: Pull 1'); assert.equal((await store()).workouts.length, 2); assert.equal((await store()).active, null);

  // creatine and weight
  await tab('creatine'); await has('Each day in a row'); await click('.take'); await sleep(100); assert.equal(await js('document.querySelector(".streak b").textContent'), '1');
  await click('.take'); assert.equal((await store()).creatine.length, 0, 'uncheck works');
  await tab('weight'); await has('187'); await has('0% there'); await has('7 lb\nTo go'); await fill('[name=v]', 'abc'); await click('[data-form=weight] .btn'); await has('as a number');
  await fill('[name=v]', '185.5'); await click('[data-form=weight] .btn'); await has('Down 1.5 lb'); await has('21% there'); await fill('[name=v]', '183'); await click('[data-form=weight] .btn'); await has('50% of the way there'); await click('[data-act=target]'); await fill('dialog [name=v]', ''); await click('dialog form .btn'); await has('Set a goal and the dial'); await shot('12-no-goal.png'); await click('[data-act=target]'); await fill('dialog [name=v]', '180'); await click('dialog form .btn'); await has('0% there'); assert.equal(await js('document.querySelectorAll(".due").length'), 1);
  await js('fetch("creatine.ics").then(r=>r.text())').then(t => assert.equal(t.match(/BEGIN:VEVENT/g).length, 5));

  // restore a backup with weeks of sample data
  await js(`(async()=>{const L=await import('./logic.js');const s=JSON.parse(localStorage['gym-goals']),t='2026-12-22';delete s.active;delete s.targetFrom;s.workouts=[];s.body=[];s.creatine=[];
    for(let i=1;i<14;i++)s.creatine.push(L.addDays(t,-i));for(let i=12;i>=0;i--)s.body.push({id:'b'+i,date:L.addDays(t,-i*7),metric:'weight',value:(183+i*.75+(i%3)*.6)*L.LB});
    [[8,3],[7,4],[6,5],[4,0],[3,1],[2,2],[1,3]].forEach(([a,d])=>s.workouts.push({id:'x'+a,date:L.addDays(t,-a),day:d,name:L.DAYS[d].name,ms:3300000+a*61000,share:1,exs:[{name:'Row',sets:[{w:0,r:8}]}]}));
    const dt=new DataTransfer();dt.items.add(new File([JSON.stringify(s)],'b.json'));document.querySelector('[data-act=settings]').click();const f=document.querySelector('#restore');f.files=dt.files;f.dispatchEvent(new Event('change',{bubbles:true}))})()`);
  await sleep(250); await has('13 creatine days'); await click('[data-act=yes]'); await js('document.querySelector("#toast").textContent=""'); await has('Pull 2'); await sleep(2500); await shot('7-home-hot.png');
  await tab('creatine'); await shot('8-creatine-due.png'); await click('.take'); await sleep(1500); await shot('9-creatine-taken.png');
  await tab('weight'); await sleep(1100); await shot('10-weight.png');
  await js(`(()=>{const c=document.querySelector('#chart'),r=c.getBoundingClientRect();c.dispatchEvent(new PointerEvent('pointermove',{clientX:r.left+200,clientY:r.top+60}))})()`); assert.ok(await js('!document.querySelector(".tip").hidden'));
  await size(320, 568); await sleep(100);
  for (const t of ['home', 'weight', 'creatine', 'workouts']) { await tab(t); await noOverflow(t + ' on a small phone'); if (t === 'home') { await sleep(300); await shot('11-small.png'); } }
  await size(393, 852);

  // offline: stop the server for real, then reopen
  assert.ok(await js('navigator.serviceWorker.ready.then(()=>true)')); await sleep(300);
  srv.closeAllConnections(); await new Promise(r => srv.close(r));
  await load(); await has('Workouts'); await has('Creatine');
  assert.deepEqual(errors, []);
  console.log('All browser checks passed');
} catch (e) { console.error('FAILED', e.message); code = 1; }
chrome.kill(); srv.close(); await sleep(500); fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5 }); process.exit(code);
