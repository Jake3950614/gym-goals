import * as L from './logic.js';
import { bodyMap, startOrb, crystal, dial, burst } from './visuals.js';
const KEY = 'gym-goals';
const $ = (q, el = document) => el.querySelector(q);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const now = () => L.iso(new Date());
const view = $('#view'), sheet = $('#sheet');

// ---------- saving ----------
let S = L.emptyState(), broken = null;
const raw = localStorage.getItem(KEY);
try { if (raw) S = L.upgrade(JSON.parse(raw)); } catch { broken = raw; localStorage.setItem(KEY + '-damaged', raw); }
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); return true; }
  catch { toast('Could not save. Your phone may be out of storage.'); return false; }
}
let toastTimer;
function toast(t) { $('#toast').textContent = t; clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').textContent = '', 3000); }

// ---------- small pieces ----------
const icon = d => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const I = {
  home: icon('<path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 1.5-2 .5-6 2-9.5z"/>'),
  weight: icon('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8 10a5.5 5.5 0 0 1 8 0M12 11l1.5-3"/>'),
  creatine: icon('<path d="M12 2l5 7-5 13-5-13zM7 9h10"/>'),
  workouts: icon('<path d="M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12"/>'),
  gear: icon('<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'),
  x: icon('<path d="M6 6l12 12M18 6L6 18"/>'), up: icon('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  minus: icon('<path d="M6 12h12"/>'), plus: icon('<path d="M12 6v12M6 12h12"/>'), check: icon('<path d="M5 13l5 5 9-11"/>'),
};
const w8 = v => `${L.num(L.fromStore(v, S.units))} ${L.unit(S.units)}`;
const nice = (d, o = { month: 'short', day: 'numeric' }) => d === now() ? 'Today' : d === L.addDays(now(), -1) ? 'Yesterday' : L.toDate(d).toLocaleDateString('en-US', d.slice(0, 4) === now().slice(0, 4) ? o : { ...o, year: 'numeric' });
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const list = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`;
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const isRest = d => L.DAYS[d].kind === 'rest';
// Reps stay in the saved data but are not shown, by the user's choice. On rest days they are minutes, which are.
const dose = (e, d) => isRest(d) ? (e.sets > 1 ? `${e.sets} × ${e.reps} minutes` : `${e.reps} minutes`) : plural(e.sets, 'set');
const elapsed = () => L.clock(Date.now() - S.active.start);

// ---------- screens ----------
const TABS = { home: 'Home', weight: 'Weight', creatine: 'Creatine', workouts: 'Workouts' };
const ui = { tab: S.active ? 'workouts' : 'home', day: null, edit: false, range: '90' };
const theDay = () => S.active?.day ?? ui.day ?? L.today(S, now()).day;
let stopOrb = () => {}, plot = null;

function render() {
  stopOrb(); stopOrb = () => {}; plot = null;
  view.className = ui.tab;
  view.innerHTML = { home, weight, creatine, workouts }[ui.tab]();
  tabs();
  if (ui.tab === 'home' && !document.hidden) stopOrb = startOrb($('#orb'), L.heat(S, now()));
  if (plot) wireChart();
}
function tabs() {
  const d = new Date(), due = { creatine: d.getHours() >= 16 || d.getHours() < 4 ? !S.creatine.includes(L.creatineDay(d)) : false, weight: L.weighInDue(S, now()) };
  $('#tabs').innerHTML = Object.entries(TABS).map(([k, v]) => `<button data-act="tab" data-v="${k}"${k === ui.tab ? ' aria-current="page"' : ''}><span class="ti">${I[k]}${due[k] ? '<i class="due" aria-label="due"></i>' : ''}</span>${k === 'workouts' && S.active ? `<span data-timer>${elapsed()}</span>` : v}</button>`).join('');
}
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const isPhone = /iPhone|iPad|iPod/.test(navigator.userAgent);
const gear = `<button class="icon" data-act="settings" aria-label="Settings">${I.gear}</button>`;

function home() {
  const t = L.today(S, now()), d = t.day, m = L.dayMuscles(S, d), h = L.heat(S, now()), n = L.weekWorkouts(S, now()), names = [...new Set(m.map(x => L.MUSCLES[x]))];
  const sub = t.done ? `Done for today. Next up: ${L.DAYS[(d + 1) % 7].name}` : isRest(d) ? 'Recover today. Cardio is optional.' : cap(list(names));
  return `<div class="head"><div><h1>${L.DAYS[d].name}</h1><p class="sub">${sub}</p></div>${gear}</div>
  ${isPhone && !installed ? '<div class="card"><h3>Put this on your Home Screen first</h3><p class="sub">In Safari, tap Share, then Add to Home Screen, then open Gym Goals from its icon. Anything you log here in Safari stays in Safari.</p></div>' : ''}
  <div class="stage"><canvas id="orb" aria-hidden="true"></canvas>${bodyMap(m, t.done, names.length ? `Front and back body map. Today: ${list(names)}` : 'Front and back body map. Rest day.')}</div>
  <div class="heat"><b>${Math.round(h * 100)}°</b><div><h3>${L.heatWord(h)}</h3><p class="sub">${n ? `${plural(n, 'workout')} in the last 7 days` : 'Finish a workout to light it up'}</p></div></div>
  ${S.active ? `<button class="btn main wide" data-act="tab" data-v="workouts">Back to workout <span data-timer>${elapsed()}</span></button>` : t.done ? '' : `<button class="btn main wide" data-act="start">Start ${isRest(d) ? 'cardio' : L.DAYS[d].name}</button>`}`;
}

function workouts() {
  const d = theDay(), t = L.today(S, now()), exs = S.routine[d], a = S.active, rest = isRest(d);
  const top = a ? (() => { const { done, total } = L.tally(S); return `<div class="live"><div class="row between"><div><p class="sub">${L.DAYS[d].name}</p><b class="timer" data-timer role="timer">${elapsed()}</b></div><button class="btn" data-act="end">End workout</button></div><div class="bar"><i style="width:${total ? done / total * 100 : 0}%"></i></div><p class="sub">${done} of ${plural(total, 'set')} done</p></div>`; })()
    : `<div class="head"><h1>Workouts</h1>${gear}</div><div class="days">${L.DAYS.map((x, i) => `<button data-act="day" data-v="${i}" aria-pressed="${i === d}">${x.name}<small>${i === t.day ? (t.done ? 'Done today' : 'Today') : ''}</small></button>`).join('')}</div>${exs.length ? `<button class="btn main wide" data-act="start">Start ${rest ? 'cardio' : L.DAYS[d].name}</button>` : ''}`;
  const cards = exs.map((e, i) => {
    const done = L.doneSets(S, e), full = a && done.length === e.sets;
    const step = (k, label) => `<div class="step"><span>${label}</span><button data-act="step" data-i="${i}" data-k="${k}" data-v="-1" aria-label="Fewer ${label.toLowerCase()}">${I.minus}</button><b>${e[k]}</b><button data-act="step" data-i="${i}" data-k="${k}" data-v="1" aria-label="More ${label.toLowerCase()}">${I.plus}</button></div>`;
    if (ui.edit) return `<section class="card"><div class="row"><input data-name="${i}" value="${esc(e.name)}" maxlength="60" aria-label="Exercise name" autocomplete="off">${i ? `<button class="icon" data-act="up" data-i="${i}" aria-label="Move ${esc(e.name)} up">${I.up}</button>` : ''}<button class="icon" data-act="rm" data-i="${i}" aria-label="Remove ${esc(e.name)}">${I.x}</button></div><div class="steps${rest ? '' : ' one'}">${step('sets', 'Sets')}${rest ? step('reps', 'Minutes') : ''}</div></section>`;
    return `<section class="card ex${full ? ' full' : ''}" data-ex="${i}"><div class="row between"><div><h3>${esc(e.name)}</h3><p class="sub">${dose(e, d)}</p></div>${full ? `<span class="tick">${I.check}</span>` : ''}</div>
    ${a ? `<div class="sets">${Array.from({ length: e.sets }, (_, j) => `<button class="set" data-act="set" data-i="${i}" data-j="${j}" aria-pressed="${done.includes(j)}" aria-label="${esc(e.name)} set ${j + 1}${rest ? `, ${e.reps} minutes` : ''}"><span>${rest ? e.reps : j + 1}</span>${I.check}</button>`).join('')}</div>` : ''}</section>`;
  }).join('');
  const past = [...S.workouts].reverse().sort((x, y) => y.date.localeCompare(x.date)).slice(0, 20);
  return `${top}<div class="row between lst"><h2>${a ? 'Exercises' : L.DAYS[d].name}</h2><button class="link" data-act="edit">${ui.edit ? 'Done editing' : 'Edit'}</button></div>
  ${cards || '<p class="sub" style="margin-bottom:12px">No exercises yet. Add the first one below.</p>'}
  <form class="card" data-form="add"><h3>Add an exercise</h3><input name="name" placeholder="Exercise name" aria-label="Exercise name" autocomplete="off" autocapitalize="sentences" maxlength="60">
  <div class="three${rest ? '' : ' two'}"><label>Sets<input name="sets" inputmode="numeric" value="${rest ? 1 : 2}"></label>${rest ? '<label>Minutes<input name="reps" inputmode="numeric" value="20"></label>' : '<input type="hidden" name="reps" value="10">'}<button class="btn">Add</button></div><p class="err"></p></form>
  ${a ? '<button class="link" data-act="cancel">Cancel without saving</button>' : ''}
  ${!a && past.length ? `<h2>Past workouts</h2><div class="card list">${past.map(w => `<button class="item" data-act="past" data-id="${esc(w.id)}"><span>${esc(w.name ?? w.exs.map(e => e.name).join(', '))}<br><span class="sub">${nice(w.date)}</span></span><span class="sub">${plural(w.exs.reduce((n, e) => n + e.sets.length, 0), 'set')}${w.ms ? `<br>${L.clock(w.ms)}` : ''}</span></button>`).join('')}</div>` : ''}`;
}

function creatine() {
  const day = L.creatineDay(new Date()), on = S.creatine.includes(day), n = L.creatineStreak(S, day), best = L.creatineBest(S);
  const week = Array.from({ length: 7 }, (_, i) => L.addDays(day, i - 6));
  return `<div class="head"><h1>Creatine</h1>${gear}</div>${crystal(n, on)}
  <div class="streak"><b>${n}</b><h3>day streak</h3><p class="sub">${n > 30 ? 'Fully grown. Keep it glowing.' : on ? `Today's shard is in. Best: ${plural(best, 'day')}` : n ? 'Take it today to grow the next shard' : 'Each day in a row grows a shard'}</p></div>
  <button class="take" data-act="take" data-v="${day}" role="checkbox" aria-checked="${on}"><span class="box">${I.check}</span><span>${on ? 'Taken today' : 'I took my creatine'}</span></button>
  <div class="card"><h3>Last 7 days</h3><p class="sub">Forgot to check one off? Tap that day.</p><div class="week">${week.map(x => `<button data-act="take" data-v="${x}" aria-pressed="${S.creatine.includes(x)}" aria-label="${L.toDate(x).toDateString()}">${L.toDate(x).toLocaleDateString('en-US', { weekday: 'narrow' })}<b>${+x.slice(8)}</b></button>`).join('')}</div></div>
  ${reminder('creatine', 'Creatine reminders', 'Every day at 4, 6, 8 and 10 PM and midnight.')}`;
}
const reminder = (file, title, when) => `<div class="card"><h3>${title}</h3><p class="sub">${when} They go in your iPhone Calendar, which sends the alerts.</p><a class="btn wide" href="${file}.ics" target="_blank" rel="noopener">Add to Calendar</a></div>`;

function weight() {
  const all = L.weights(S), last = all.at(-1), due = L.weighInDue(S, now());
  const pts = all.filter(p => ui.range === 'all' || p.date >= L.addDays(now(), -ui.range)), ch = pts.length > 1 ? pts.at(-1).v - pts[0].v : null;
  plot = pts.length ? pts : null;
  const g = L.goalProgress(S), n = v => L.num(L.fromStore(v, S.units)), change = last ? last.v - (g?.from ?? all[0].v) : 0;
  const dir = Math.abs(L.fromStore(change, S.units)) < 0.05 ? 'Changed' : change > 0 ? 'Gained' : 'Lost';
  const move = ch == null ? '' : `${Math.abs(L.fromStore(ch, S.units)) < 0.05 ? 'No change' : `${ch > 0 ? 'Up' : 'Down'} ${w8(Math.abs(ch))}`} since ${nice(pts[0].date)}`;
  return `<div class="head"><h1>Weight</h1>${gear}</div>
  ${last ? `${dial({ pct: g?.pct, now: n(last.v), unit: L.unit(S.units), start: g && n(g.from), goal: g && n(S.target), note: g ? (g.pct === 1 ? 'Goal reached' : `${Math.floor(g.pct * 100)}% there`) : nice(last.date) })}
  ${g ? `<div class="facts"><div><b>${w8(Math.abs(change))}</b><span class="sub">${dir}</span></div><div><b>${w8(g.left)}</b><span class="sub">To go</span></div><div><b>${all.length}</b><span class="sub">${all.length === 1 ? 'Weigh-in' : 'Weigh-ins'}</span></div></div>` : '<p class="sub" style="text-align:center;margin-bottom:12px">Set a goal and the dial fills with gold as you get closer.</p><button class="btn main wide" data-act="target">Set a goal weight</button>'}
  <h2>Trend</h2><p class="sub">${move || 'One more weigh-in draws your trend line'}</p>
  <div class="chart" id="chart" tabindex="0" aria-label="Body weight chart. Use the arrow keys to read values.">${pts.length ? '' : '<p class="sub">Nothing in this range</p>'}</div>
  <div class="seg">${Object.entries({ 30: '30 days', 90: '90 days', 365: '1 year', all: 'All' }).map(([k, v]) => `<button data-act="range" data-v="${k}" aria-pressed="${k === ui.range}">${v}</button>`).join('')}</div>` : ''}
  <form class="card${due ? ' hot' : ''}" data-form="weight"><h3>${due ? (last ? 'Time for your weekly weigh-in' : 'Log your first weigh-in') : 'Log a weigh-in'}</h3>
  <div class="pair"><label>Weight (${L.unit(S.units)})<input name="v" inputmode="decimal" placeholder="${last ? L.num(L.fromStore(last.v, S.units)) : ''}" autocomplete="off"></label><label>Date<input name="date" type="date" value="${now()}" max="${now()}" required></label></div><button class="btn main wide">Save weigh-in</button><p class="err"></p></form>
  ${last ? `<div class="card list">${[...all].reverse().slice(0, 30).map(p => `<button class="item" data-act="weighed" data-id="${esc(p.id)}"><span>${nice(p.date)}</span><b>${w8(p.v)}</b></button>`).join('')}</div>` : ''}
  ${S.target ? `<button class="link" data-act="target">Change goal weight (${w8(S.target)})</button>` : ''}
  ${reminder('weigh-in', 'Weekly weigh-in reminder', 'Every Sunday at 10 AM.')}`;
}
function wireChart() {
  const el = $('#chart'), pts = plot, W = Math.max(280, el.clientWidth), H = 230, T = 16, B = 26, Lf = 40, R = 12;
  const vals = pts.map(p => L.fromStore(p.v, S.units)), tv = S.target ? L.fromStore(S.target, S.units) : null, all = tv == null ? vals : [...vals, tv];
  const tk = L.ticks(Math.min(...all), Math.max(...all)), lo = tk[0], hi = tk.at(-1), t0 = L.toDate(pts[0].date), span = L.toDate(pts.at(-1).date) - t0;
  const x = p => span ? Lf + (L.toDate(p.date) - t0) / span * (W - Lf - R) : (Lf + W - R) / 2, y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const xy = pts.map((p, i) => [x(p), y(vals[i])]), [ex, ey] = xy.at(-1), line = `M${xy.map(p => p.join()).join('L')}`;
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Line chart of body weight"><defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--gold)" stop-opacity=".28"/><stop offset="1" stop-color="var(--gold)" stop-opacity="0"/></linearGradient></defs>
  ${tk.map(v => `<line x1="${Lf}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${Lf - 8}" y="${y(v) + 4}" text-anchor="end">${L.num(v)}</text>`).join('')}
  ${tv == null ? '' : `<line x1="${Lf}" x2="${W - R}" y1="${y(tv)}" y2="${y(tv)}" stroke="var(--ink2)" stroke-width="1.5" stroke-dasharray="6 4"/><text x="${Lf + 4}" y="${y(tv) + (y(tv) < T + 12 ? 14 : -6)}">Goal ${w8(S.target)}</text>`}
  ${xy.length > 1 ? `<path d="${line}L${ex},${H - B}L${xy[0][0]},${H - B}Z" fill="url(#fill)"/><path d="${line}" pathLength="1" class="draw" fill="none" stroke="var(--gold)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
  <line id="cross" y1="${T}" y2="${H - B}" stroke="var(--ink2)" visibility="hidden"/><circle id="mark" cx="${ex}" cy="${ey}" r="6" fill="var(--gold)" stroke="var(--bg)" stroke-width="2"/>
  <text x="${span ? Lf : (Lf + W - R) / 2}" y="${H - 6}" text-anchor="${span ? 'start' : 'middle'}">${nice(pts[0].date)}</text>${span ? `<text x="${W - R}" y="${H - 6}" text-anchor="end">${nice(pts.at(-1).date)}</text>` : ''}</svg><div class="tip" hidden></div>`;
  const tip = $('.tip', el), cross = $('#cross', el), mark = $('#mark', el); let at = pts.length - 1;
  const at_ = i => { const [px, py] = xy[i]; cross.setAttribute('x1', px); cross.setAttribute('x2', px); mark.setAttribute('cx', px); mark.setAttribute('cy', py); return [px, py]; };
  const show = i => {
    at = i; const [px, py] = at_(i), k = el.clientWidth / W; cross.setAttribute('visibility', 'visible'); tip.hidden = false; tip.innerHTML = `<b>${w8(pts[i].v)}</b>${nice(pts[i].date)}`;
    tip.style.left = `${Math.max(0, Math.min(el.clientWidth - tip.offsetWidth, px * k - tip.offsetWidth / 2))}px`; tip.style.top = py * k < 76 ? `${py * k + 16}px` : '0';
  };
  const hide = () => { tip.hidden = true; at_(pts.length - 1); cross.setAttribute('visibility', 'hidden'); };
  el.onpointerdown = el.onpointermove = e => { const px = (e.clientX - el.getBoundingClientRect().left) * W / el.clientWidth; show(xy.reduce((b, p, i) => Math.abs(p[0] - px) < Math.abs(xy[b][0] - px) ? i : b, 0)); };
  el.onpointerleave = el.onpointercancel = el.onblur = hide;
  el.onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); show(Math.max(0, Math.min(pts.length - 1, at + d))); } };
}

// ---------- sheets ----------
function open(title, html) {
  sheet.innerHTML = `<div class="head"><h2>${title}</h2><button class="icon" data-act="close" aria-label="Close">${I.x}</button></div>${html}`;
  if (!sheet.open) sheet.showModal();
}
let yes = null;
function ask(title, text, label, fn, no = 'Cancel') {
  open(title, `<p class="sub" style="margin-bottom:16px">${text}</p><button class="btn main wide" data-act="yes">${label}</button><button class="btn wide" style="margin-top:10px" data-act="close">${no}</button>`); yes = fn;
}
function settings() {
  open('Settings', `<h3 style="margin-bottom:8px">Units</h3><div class="seg">${Object.entries({ us: 'Pounds', metric: 'Kilograms' }).map(([k, v]) => `<button data-act="units" data-v="${k}" aria-pressed="${k === S.units}">${v}</button>`).join('')}</div>
  <h3>Backup</h3><p class="sub" style="margin:4px 0 12px">Everything lives only on this phone. Deleting the app deletes it, so save a backup to Files now and then.</p>
  <button class="btn main wide" data-act="backup">Save a backup</button><label class="btn wide" style="margin-top:10px">Restore a backup<input type="file" id="restore" accept=".json,application/json"></label>`);
}

// ---------- actions ----------
const go = tab => { ui.tab = tab; ui.edit = false; if (tab !== 'workouts') ui.day = null; render(); scrollTo(0, 0); };
const exs = () => S.routine[theDay()];
function endWorkout() {
  const w = L.finish(S, uid(), Date.now()), was = L.heat({ ...S, active: null }, now());
  S.workouts.push(w); S.active = null; if (!save()) return;
  go('home');
  const h = L.heat(S, now()), n = w.exs.reduce((t, e) => t + e.sets.length, 0);
  open(`${w.name} done`, `<div class="sum"><div><b>${L.clock(w.ms)}</b><span class="sub">Time</span></div><div><b>${n}</b><span class="sub">${n === 1 ? 'Set' : 'Sets'}</span></div><div><b>+${Math.max(0, Math.round(h * 100) - Math.round(was * 100))}°</b><span class="sub">Heat</span></div></div><button class="btn main wide" data-act="close">See it burn</button>`);
  setTimeout(() => burst($('.sum', sheet), true), 250);
}
const A = {
  tab: b => go(b.dataset.v), close: () => sheet.close(), settings,
  yes: () => { const f = yes; sheet.close(); f(); },
  day: b => { ui.day = +b.dataset.v; ui.edit = false; const x = $('.days').scrollLeft; render(); $('.days').scrollLeft = x; },
  edit: () => { ui.edit = !ui.edit; render(); },
  range: b => { ui.range = b.dataset.v; render(); },
  start: () => {
    const d = theDay(); if (!S.routine[d].length) return go('workouts');
    S.active = { day: d, start: Date.now(), last: Date.now(), done: {} }; save(); go('workouts');
  },
  set: b => {
    const e = exs()[+b.dataset.i], j = +b.dataset.j, had = L.doneSets(S, e), on = !had.includes(j);
    S.active.done[e.id] = on ? [...had, j] : had.filter(x => x !== j); S.active.last = Date.now(); save(); render();
    if (!on) return;
    const btn = $(`[data-act=set][data-i="${b.dataset.i}"][data-j="${j}"]`), { done, total } = L.tally(S), full = had.length + 1 === e.sets;
    btn.classList.add('pop'); burst(btn); if (full) { const c = btn.closest('.ex'); c.classList.add('flash'); burst($('.tick', c), done === total); }
    if (done === total) { setTimeout(() => { if (S.active && !sheet.open) ask('Every set done', 'That is the whole workout.', 'End workout', endWorkout, 'Keep going'); }, 900); }
    btn.focus({ preventScroll: true });
  },
  step: b => { const e = exs()[+b.dataset.i], k = b.dataset.k; e[k] = Math.max(1, Math.min(k === 'sets' ? 12 : 200, e[k] + +b.dataset.v)); save(); const sel = `[data-act=step][data-i="${b.dataset.i}"][data-k=${k}][data-v="${b.dataset.v}"]`; render(); $(sel).focus({ preventScroll: true }); },
  up: b => { const l = exs(), i = +b.dataset.i; [l[i - 1], l[i]] = [l[i], l[i - 1]]; save(); render(); },
  rm: b => { const l = exs(), i = +b.dataset.i, e = l[i]; ask(`Remove ${esc(e.name)}?`, `It comes off ${L.DAYS[theDay()].name}. Past workouts keep it.`, 'Remove', () => { l.splice(l.indexOf(e), 1); if (S.active) delete S.active.done[e.id]; save(); render(); }); },
  end: () => {
    const { done, total } = L.tally(S);
    if (!done) return ask('End without any sets?', 'Nothing is checked off, so there is nothing to save.', 'End and discard', () => { S.active = null; save(); go('home'); }, 'Keep going');
    if (done < total) return ask('End workout?', `${plural(total - done, 'set')} left. The sets you checked off are saved.`, 'End workout', endWorkout, 'Keep going');
    endWorkout();
  },
  cancel: () => ask('Cancel this workout?', 'The timer and checked sets are thrown away. Your exercise list stays.', 'Cancel workout', () => { S.active = null; save(); go('workouts'); }, 'Keep going'),
  past: b => { const w = S.workouts.find(x => x.id === b.dataset.id); open(`${esc(w.name ?? 'Workout')}, ${nice(w.date)}`, `<div class="card list">${w.exs.map(e => `<div class="item"><span>${esc(e.name)}</span><span class="sub">${plural(e.sets.length, 'set')}${w.day === 6 ? ` of ${[...new Set(e.sets.map(x => x.r))].join(', ')} minutes` : ''}</span></div>`).join('')}</div><button class="link" data-act="del" data-k="workouts" data-id="${esc(w.id)}">Delete workout</button>`); },
  weighed: b => { const x = S.body.find(p => p.id === b.dataset.id); open(w8(x.value), `<p class="sub">Logged ${nice(x.date).toLowerCase()}. To fix it, save a new weight for the same date.</p><button class="link" data-act="del" data-k="body" data-id="${esc(x.id)}">Delete weigh-in</button>`); },
  del: b => { const { k, id } = b.dataset; ask('Delete this entry?', 'This cannot be undone.', 'Delete', () => { const date = S[k].find(x => x.id === id).date; S[k] = S[k].filter(x => x.id !== id && !(k === 'body' && x.metric === 'weight' && x.date === date)); save(); render(); toast('Deleted'); }); },
  target: () => open('Goal weight', `<form data-form="target"><label class="f">Goal (${L.unit(S.units)})<input name="v" inputmode="decimal" value="${S.target ? Number(L.fromStore(S.target, S.units).toFixed(1)) : ''}" autocomplete="off"></label><p class="sub" style="margin:0 0 14px">Leave it empty for no goal.</p><p class="err"></p><button class="btn main wide">Save</button></form>`),
  take: b => {
    const d = b.dataset.v, on = !S.creatine.includes(d); S.creatine = on ? [...S.creatine, d] : S.creatine.filter(x => x !== d); save(); render();
    if (on) burst(d === L.creatineDay(new Date()) ? $('.take .box') : $(`.week [data-v="${d}"] b`), d === L.creatineDay(new Date()), 'ice');
  },
  units: b => { S.units = b.dataset.v; save(); render(); settings(); },
  backup: async () => {
    const { active: _, draft: __, ...data } = S, name = `gym-goals-${now()}.json`, file = new File([JSON.stringify(data)], name, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
  },
};
const F = {
  add: (fd, err) => {
    const name = fd.get('name').trim(), sets = L.parseNum(fd.get('sets')), reps = L.parseNum(fd.get('reps'));
    if (!name) return err('Type the exercise name.');
    if (!Number.isInteger(sets) || sets < 1 || sets > 12) return err('Sets must be a whole number from 1 to 12.');
    if (!Number.isInteger(reps) || reps < 1 || reps > 200) return err(`${isRest(theDay()) ? 'Minutes' : 'Reps'} must be a whole number from 1 to 200.`);
    exs().push({ id: uid(), name, sets, reps }); save(); const y = scrollY; render(); scrollTo(0, y); toast(`${name} added to ${L.DAYS[theDay()].name}`);
  },
  weight: (fd, err) => {
    const v = L.parseNum(fd.get('v')), date = fd.get('date');
    if (!v) return err('Enter your weight as a number.');
    if (!date || date > now()) return err('Pick a date that is today or earlier.');
    const quarter = () => Math.floor((L.goalProgress(S)?.pct ?? 0) * 4), was = quarter();
    S.body = S.body.filter(b => !(b.metric === 'weight' && b.date === date)); S.body.push({ id: uid(), date, metric: 'weight', value: L.toStore(v, S.units) });
    if (save()) { document.activeElement?.blur(); render(); scrollTo(0, 0); const up = quarter() > was; burst($('.dial'), up); toast(up ? (quarter() === 4 ? 'Goal weight reached' : `${quarter() * 25}% of the way there`) : 'Weigh-in saved'); }
  },
  target: (fd, err) => { const t = fd.get('v').trim(), v = L.parseNum(t); if (t && !v) return err('Enter the goal as a number.'); const goal = t ? L.toStore(v, S.units) : null;
    if (goal == null || S.target == null || Math.abs(goal - S.target) > 0.01) { S.target = goal; S.targetFrom = goal == null ? null : L.weights(S).at(-1)?.v ?? null; } // a new goal starts from today's weight
    save(); sheet.close(); render(); },
};
document.addEventListener('click', e => { if (e.target === sheet) return sheet.close(); const b = e.target.closest('[data-act]'); if (b) A[b.dataset.act](b); });
document.addEventListener('submit', e => { e.preventDefault(); const f = e.target; F[f.dataset.form](new FormData(f), t => { $('.err', f).textContent = t; }); });
document.addEventListener('input', e => { const i = e.target.dataset?.name; if (i != null && e.target.value.trim()) { exs()[+i].name = e.target.value.trim(); save(); } });
document.addEventListener('change', async e => {
  const t = e.target; if (t.id !== 'restore' || !t.files[0]) return;
  let d; try { d = L.readBackup(await t.files[0].text()); } catch { t.value = ''; return toast('That file is not a Gym Goals backup.'); }
  ask('Restore this backup?', `It has ${plural(d.workouts.length, 'workout')}, ${plural(L.weights(d).length, 'weigh-in')} and ${plural(d.creatine.length, 'creatine day')}. It replaces everything on this phone now.`, 'Replace and restore', () => { S = d; if (save()) toast('Backup restored'); go('home'); });
});
setInterval(() => { if (S.active) for (const x of document.querySelectorAll('[data-timer]')) x.textContent = elapsed(); }, 1000);
// Pause the fire in the background; coming back refreshes "today" unless you are typing.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { stopOrb(); stopOrb = () => {}; }
  else if (!sheet.open && !/INPUT/.test(document.activeElement?.tagName)) render();
});
let width = innerWidth; addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; render(); } });

render();
if (broken) toast('Your saved data could not be read. A copy was kept.');
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
