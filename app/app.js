import * as L from './logic.js';
const KEY = 'gym-goals';
const $ = (q, el = document) => el.querySelector(q);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const now = () => L.iso(new Date());
const view = $('#view'), sheet = $('#sheet');

// ---------- saving ----------
let S = L.emptyState(), broken = null;
try {
  const raw = localStorage.getItem(KEY);
  if (raw) { S = { ...S, ...JSON.parse(raw) }; }
} catch { broken = localStorage.getItem(KEY); }
if (broken) localStorage.setItem(KEY + '-damaged', broken); // never overwrite the only copy
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); return true; }
  catch { toast('Could not save. Your phone may be out of storage.'); return false; }
}
let toastTimer;
function toast(t) { $('#toast').textContent = t; clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').textContent = '', 3000); }

// ---------- small pieces ----------
const icon = d => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const I = {
  goals: icon('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/>'),
  log: icon('<path d="M12 5v14M5 12h14"/>'),
  progress: icon('<path d="M4 18l5-6 4 3 7-9"/>'),
  history: icon('<path d="M4 6h16M4 12h16M4 18h10"/>'),
  gear: icon('<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'),
  x: icon('<path d="M6 6l12 12M18 6L6 18"/>'),
  left: icon('<path d="M15 5l-7 7 7 7"/>'), right: icon('<path d="M9 5l7 7-7 7"/>'),
};
const u = kind => L.unitName(kind, S.units);
const f = (v, kind) => L.fmt(v, kind, S.units);
const inp = (v, kind) => v == null ? '' : String(Number(L.fromStore(v, kind, S.units).toFixed(2)));
const nice = (d, o = { month: 'short', day: 'numeric' }) => {
  if (d === now()) return 'Today';
  if (d === L.addDays(now(), -1)) return 'Yesterday';
  return L.toDate(d).toLocaleDateString('en-US', d.slice(0, 4) === now().slice(0, 4) ? o : { ...o, year: 'numeric' });
};
const seg = (act, opts, cur) => `<div class="seg">${Object.entries(opts).map(([k, v]) => `<button type="button" data-act="${act}" data-v="${k}" aria-pressed="${k === String(cur)}">${v}</button>`).join('')}</div>`;
const options = (list, cur) => list.map(([v, t]) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(t)}</option>`).join('');
const setText = x => x.w ? `${L.num(L.fromStore(x.w, 'mass', S.units))} × ${x.r}` : `${x.r} ${x.r === 1 ? 'rep' : 'reps'}`;
const cardioText = c => [c.dist && f(c.dist, 'dist'), c.min && L.clock(c.min)].filter(Boolean).join(' in ');

function goalTitle(g) {
  if (g.type === 'strength') return `${g.exercise} ${g.weight ? f(g.weight, 'mass') + (g.reps > 1 ? ` × ${g.reps}` : '') : f(g.reps, 'reps')}`;
  if (g.type === 'consistency') return `Train ${g.perWeek} ${g.perWeek === 1 ? 'day' : 'days'} a week`;
  if (g.type === 'body') return `${L.BODY[g.metric].name} ${f(g.target, L.BODY[g.metric].kind)}`;
  return g.mode === 'weekly' ? `${g.kind} ${f(g.dist, 'dist')} a week` : g.mode === 'time' ? `${g.kind} ${f(g.dist, 'dist')} in ${L.clock(g.min)}` : `${g.kind} ${f(g.dist, 'dist')} in one go`;
}
function goalStatus(g, p) {
  if (g.type === 'consistency') {
    const n = L.streak(S, g.perWeek, now());
    return `${p.now} of ${g.perWeek} this week${n ? ` · ${n}-week streak` : ''}`;
  }
  if (p.now == null) return 'Nothing logged yet';
  if (g.mode === 'weekly') return `${f(p.now, 'dist')} this week`;
  if (p.done) return `Reached: ${f(p.now, p.kind)}`;
  return `${f(p.now, p.kind)} now · ${f(Math.abs(p.target - p.now), p.kind)} to go`;
}
function due(g, p) {
  if (!g.due || (p.done && g.type !== 'consistency' && g.mode !== 'weekly')) return '';
  const n = L.daysBetween(now(), g.due);
  return n > 1 ? `${n} days left` : n === 1 ? '1 day left' : n === 0 ? 'Due today' : `Was due ${nice(g.due)}`;
}
function plate(p) { // progress drawn as a weight plate filling up around its hub
  const r = 31, c = 2 * Math.PI * r, pct = p.done ? 100 : Math.min(99, Math.floor(p.pct * 100));
  return `<svg class="plate" viewBox="0 0 76 76" role="img" aria-label="${pct} percent"><circle cx="38" cy="38" r="${r}" fill="none" stroke="var(--c)" stroke-opacity=".2" stroke-width="12"/>
  ${pct ? `<circle cx="38" cy="38" r="${r}" fill="none" stroke="var(--c)" stroke-width="12" stroke-dasharray="${c * pct / 100} ${c}" transform="rotate(-90 38 38)"/>` : ''}
  ${p.done ? '<path d="M29 39l6 6 12-13" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>' : `<text x="38" y="38">${pct}</text>`}</svg>`;
}

// ---------- screens ----------
const ui = { tab: S.draft ? 'log' : 'goals', log: 'lift', chart: null, range: '90', month: now().slice(0, 7), goal: null, more: 30 };
const TABS = { goals: 'Goals', log: 'Log', progress: 'Progress', history: 'History' };

function render() {
  view.innerHTML = { goals: goalsView, log: logView, progress: progressView, history: historyView }[ui.tab]();
  $('#tabs').innerHTML = Object.entries(TABS).map(([k, v]) => `<button data-act="tab" data-v="${k}"${k === ui.tab ? ' aria-current="page"' : ''}>${I[k]}${v}</button>`).join('');
  if (ui.tab === 'progress') wireChart();
}
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const isPhone = /iPhone|iPad|iPod/.test(navigator.userAgent);

function goalsView() {
  const t = now(), a = L.weekStart(t), days = L.trainingDays(S), n = L.weekCount(S, t);
  const week = [...'MTWTFSS'].map((d, i) => { const x = L.addDays(a, i); return `<div>${d}<b class="${days.has(x) ? 'on' : ''} ${x === t ? 'today' : ''}" aria-label="${L.toDate(x).toDateString()}${days.has(x) ? ', trained' : ''}">${+x.slice(8)}</b></div>`; }).join('');
  const goals = S.goals.map(g => ({ g, p: L.progress(S, g, t) })).sort((x, y) => x.p.done - y.p.done);
  return `<div class="head"><h1>Goals</h1><button class="icon" data-act="settings" aria-label="Settings">${I.gear}</button></div>
  ${isPhone && !installed ? `<div class="card"><h3>Put this on your Home Screen first</h3><p class="sub">In Safari, tap Share, then Add to Home Screen, then open Gym Goals from its icon. Anything you log here in Safari stays in Safari.</p></div>` : ''}
  <div class="card"><div class="row between"><h3>This week</h3><span class="sub">${n} ${n === 1 ? 'day' : 'days'} trained</span></div><div class="week">${week}</div></div>
  ${goals.map(({ g, p }) => `<button class="card goal ${g.type}" data-act="editGoal" data-id="${esc(g.id)}">${plate(p)}<span><span class="kind">${L.TYPES[g.type]}${due(g, p) ? ' · ' + due(g, p) : ''}</span><h3>${esc(goalTitle(g))}</h3><span class="sub">${goalStatus(g, p)}</span></span></button>`).join('')
    || '<div class="card"><h3>Set your first goal</h3><p class="sub">A lift to hit, days to train each week, a body weight, or a distance to run. Each one fills in as you log.</p></div>'}
  <button class="btn main wide" data-act="newGoal">Add a goal</button>`;
}

const draft = () => S.draft ??= { id: null, date: now(), exs: [] };
function logView() {
  const top = `<div class="head"><h1>Log</h1></div>${seg('logTab', { lift: 'Workout', cardio: 'Cardio', body: 'Body' }, ui.log)}`;
  if (ui.log === 'cardio') return top + `<form class="card" data-form="cardio">${cardioFields()}<button class="btn main wide">Save cardio</button></form>`;
  if (ui.log === 'body') return top + `<form class="card" data-form="body">${bodyFields()}<button class="btn main wide">Save measurement</button></form>`;
  const d = S.draft ?? { date: now(), exs: [] };
  const used = d.exs.map(e => e.name.toLowerCase());
  const known = [...new Map([...L.exerciseNames(S), ...S.goals.filter(g => g.type === 'strength').map(g => g.exercise), ...(S.workouts.length ? [] : ['Squat', 'Bench press', 'Deadlift', 'Overhead press', 'Pull-up'])].map(n => [n.toLowerCase(), n])).values()].filter(n => !used.includes(n.toLowerCase())).slice(0, 10);
  return top + `${d.id ? '<p class="sub" style="margin-bottom:10px">Editing a saved workout</p>' : ''}
  <label class="f">Date<input type="date" id="wdate" value="${d.date}" max="${now()}"></label>
  ${d.exs.map((e, i) => {
    const last = L.lastTime(S, e.name, d.id);
    return `<section class="card"><div class="row between"><h3>${esc(e.name)}</h3><button class="icon" data-act="rmEx" data-i="${i}" aria-label="Remove ${esc(e.name)}">${I.x}</button></div>
    ${last ? `<p class="sub">Last time (${nice(last.date)}): ${last.sets.map(setText).join(', ')}</p>` : ''}
    <div class="set th"><span>Set</span><span>${u('mass')}</span><span>Reps</span></div>
    ${e.sets.map((x, j) => `<div class="set"><span>${j + 1}</span><input inputmode="decimal" data-set="${i},${j},w" value="${esc(x.w)}" placeholder="0" aria-label="Set ${j + 1} weight"><input inputmode="numeric" data-set="${i},${j},r" value="${esc(x.r)}" placeholder="0" aria-label="Set ${j + 1} reps"><button class="icon" data-act="rmSet" data-i="${i}" data-j="${j}" aria-label="Remove set ${j + 1}">${I.x}</button></div>`).join('')}
    <button class="link" data-act="addSet" data-i="${i}">Add set</button></section>`;
  }).join('')}
  <div class="card"><h3>Add an exercise</h3>${known.length ? `<div class="chips">${known.map(n => `<button data-act="addEx" data-v="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''}
  <form class="row" data-form="ex"><input name="name" placeholder="Or type a name" aria-label="Exercise name" autocomplete="off" autocapitalize="sentences" maxlength="60"><button class="btn" style="margin-top:6px">Add</button></form></div>
  ${d.exs.length ? `<p class="err" id="werr"></p><button class="btn main wide" data-act="finish">Save workout</button><button class="link" data-act="discard">${d.id ? 'Cancel editing' : 'Discard workout'}</button>` : ''}`;
}
const dateField = d => `<label class="f">Date<input type="date" name="date" value="${d ?? now()}" max="${now()}" required></label><p class="err"></p>`;
const cardioFields = (c = {}) => `<label class="f">Activity<select name="kind">${options(L.CARDIO.map(k => [k, k]), c.kind ?? S.cardio.at(-1)?.kind)}</select></label>
  <div class="two"><label class="f">Distance <small>${u('dist')}</small><input name="dist" inputmode="decimal" value="${inp(c.dist || null, 'dist')}" placeholder="3.1"></label>
  <label class="f">Time <small>min:sec</small><input name="min" inputmode="text" value="${c.min ? L.clock(c.min) : ''}" placeholder="25:30" autocomplete="off"></label></div>${dateField(c.date)}`;
const bodyFields = (b = {}) => {
  const m = b.metric ?? S.body.at(-1)?.metric ?? 'weight';
  return `<div class="two"><label class="f">Measurement<select name="metric">${options(Object.entries(L.BODY).map(([k, v]) => [k, v.name]), m)}</select></label>
  <label class="f">Value <small data-unit>${u(L.BODY[m].kind)}</small><input name="value" inputmode="decimal" value="${inp(b.value, L.BODY[m].kind)}"></label></div>${dateField(b.date)}`;
};

function chartKeys() {
  return [...L.exerciseNames(S).map(n => [`lift:${n}`, n]),
    ...Object.entries(L.BODY).filter(([k]) => S.body.some(b => b.metric === k)).map(([k, v]) => [`body:${k}`, v.name]),
    ...L.CARDIO.filter(k => S.cardio.some(c => c.kind === k && c.dist)).map(k => [`cardio:${k}`, k])];
}
let plot = null;
function progressView() {
  const keys = chartKeys();
  if (!keys.some(([k]) => k === ui.chart)) ui.chart = keys[0]?.[0];
  let body = '<div class="card"><h3>No progress to chart yet</h3><p class="sub">Log a workout, some cardio or a measurement and it shows up here.</p></div>';
  plot = null;
  if (keys.length) {
    const all = L.series(S, ui.chart), from = ui.range === 'all' ? '' : L.addDays(now(), -ui.range);
    const pts = all.points.filter(p => p.date >= from);
    const [t, name] = [ui.chart.split(':')[0], ui.chart.slice(ui.chart.indexOf(':') + 1)];
    const goal = S.goals.find(g => t === 'lift' ? g.type === 'strength' && L.same(g.exercise, name) && (all.kind === 'reps') === !g.weight : t === 'body' && g.type === 'body' && g.metric === name);
    const target = goal && (t === 'body' ? goal.target : goal.weight || goal.reps);
    const type = { lift: 'strength', body: 'body', cardio: 'cardio' }[t];
    const change = pts.length > 1 ? pts.at(-1).v - pts[0].v : null;
    plot = { pts, kind: all.kind, target };
    body = `<label class="f">Show<select id="chartSel">${options(keys, ui.chart)}</select></label>${seg('range', { 30: '30 days', 90: '90 days', 365: '1 year', all: 'All' }, ui.range)}
    <section class="card ${type}"><div class="row between"><h3>${all.label}</h3>${pts.length ? `<b class="latest"><span class="dot"></span>${f(pts.at(-1).v, all.kind)}</b>` : ''}</div><p class="sub">${change == null ? (pts.length ? 'One entry in this range' : 'Nothing in this range') : `${change > 0 ? 'Up' : change < 0 ? 'Down' : 'No change'}${change ? ' ' + f(Math.abs(change), all.kind) : ''} since ${nice(pts[0].date)}`}</p>
    ${pts.length ? `<div class="chart" id="chart" tabindex="0" aria-label="Chart. Use the arrow keys to read values."></div>
    <details><summary>Show as a table</summary><table><tr><th>Date</th><th>${all.label}</th></tr>${target ? `<tr><td>Goal</td><td>${f(target, all.kind)}</td></tr>` : ''}${[...pts].reverse().map(p => `<tr><td>${nice(p.date)}</td><td>${f(p.v, all.kind)}</td></tr>`).join('')}</table></details>` : ''}</section>`;
  }
  const names = L.exerciseNames(S);
  return `<div class="head"><h1>Progress</h1></div>${body}${calendar()}
  ${names.length ? `<h2>Personal bests</h2><div class="card list">${names.map(n => { const b = L.best(S, n); return `<div class="item"><span>${esc(n)}<br><span class="sub">${nice(b.date)}</span></span><b>${b.w ? `${f(b.w, 'mass')} × ${b.r}` : f(b.r, 'reps')}</b></div>`; }).join('')}</div>` : ''}`;
}
function calendar() {
  const first = `${ui.month}-01`, days = L.trainingDays(S), d = L.toDate(first), len = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: len }, (_, i) => { const x = `${ui.month}-${String(i + 1).padStart(2, '0')}`; return `<b class="${days.has(x) ? 'on' : ''} ${x === now() ? 'today' : ''}">${i + 1}</b>`; });
  const n = [...days].filter(x => x.startsWith(ui.month)).length;
  return `<h2>Training days</h2><div class="card"><div class="row between"><button class="icon" data-act="month" data-v="-1" aria-label="Previous month">${I.left}</button><div style="text-align:center"><h3>${d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</h3><span class="sub">${n} ${n === 1 ? 'day' : 'days'} trained</span></div><button class="icon" data-act="month" data-v="1" aria-label="Next month">${I.right}</button></div>
  <div class="cal" style="margin-top:8px">${[...'MTWTFSS'].map(x => `<i>${x}</i>`).join('')}${'<span></span>'.repeat((d.getDay() + 6) % 7)}${cells.join('')}</div></div>`;
}

function wireChart() {
  const el = $('#chart'); if (!el || !plot) return;
  const { pts, kind, target } = plot, W = Math.max(280, el.clientWidth), H = 220, T = 24, B = 26, Lf = 44, R = 14;
  const conv = v => kind === 'reps' ? v : L.fromStore(v, kind, S.units);
  const vals = pts.map(p => conv(p.v)), tv = target ? conv(target) : null, all = tv == null ? vals : [...vals, tv];
  const tk = L.ticks(kind === 'dist' ? 0 : Math.min(...all), Math.max(...all)), lo = tk[0], hi = tk.at(-1);
  const t0 = L.toDate(pts[0].date), span = L.toDate(pts.at(-1).date) - t0;
  const x = p => span ? Lf + (L.toDate(p.date) - t0) / span * (W - Lf - R) : (Lf + W - R) / 2;
  const y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const xy = pts.map((p, i) => [x(p), y(vals[i])]), [ex, ey] = xy.at(-1);
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Line chart">
  ${tk.map(v => `<line x1="${Lf}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${Lf - 8}" y="${y(v) + 4}" text-anchor="end">${L.num(v, 2)}</text>`).join('')}
  ${tv == null ? '' : `<line x1="${Lf}" x2="${W - R}" y1="${y(tv)}" y2="${y(tv)}" stroke="var(--ink2)" stroke-width="1.5" stroke-dasharray="6 4"/><text x="${Lf + 4}" y="${y(tv) - 6}">Goal ${f(target, kind)}</text>`}
  ${xy.length > 1 ? `<path d="M${xy.map(p => p.join()).join('L')}" fill="none" stroke="var(--c)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
  <line id="cross" y1="${T}" y2="${H - B}" stroke="var(--ink2)" visibility="hidden"/>
  <circle id="mark" cx="${ex}" cy="${ey}" r="5" fill="var(--c)" stroke="var(--card)" stroke-width="2"/>
  <text x="${span ? Lf : (Lf + W - R) / 2}" y="${H - 6}" text-anchor="${span ? 'start' : 'middle'}">${nice(pts[0].date)}</text>${span ? `<text x="${W - R}" y="${H - 6}" text-anchor="end">${nice(pts.at(-1).date)}</text>` : ''}</svg><div class="tip" hidden></div>`;
  const tip = $('.tip', el), cross = $('#cross', el), mark = $('#mark', el);
  let at = pts.length - 1;
  const show = i => {
    at = i; const [px, py] = xy[i], k = el.clientWidth / W;
    cross.setAttribute('x1', px); cross.setAttribute('x2', px); cross.setAttribute('visibility', 'visible');
    mark.setAttribute('cx', px); mark.setAttribute('cy', py);
    tip.hidden = false; tip.innerHTML = `<b>${f(pts[i].v, kind)}</b>${nice(pts[i].date)}`;
    tip.style.left = `${Math.max(0, Math.min(el.clientWidth - tip.offsetWidth, px * k - tip.offsetWidth / 2))}px`;
    tip.style.top = py * k < 80 ? `${py * k + 14}px` : '0';
  };
  const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); mark.setAttribute('cx', ex); mark.setAttribute('cy', ey); };
  const move = e => { const px = (e.clientX - el.getBoundingClientRect().left) * W / el.clientWidth; show(xy.reduce((b, p, i) => Math.abs(p[0] - px) < Math.abs(xy[b][0] - px) ? i : b, 0)); };
  el.onpointerdown = el.onpointermove = move; el.onpointerleave = el.onpointercancel = el.onblur = hide;
  el.onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); show(Math.max(0, Math.min(pts.length - 1, at + d))); } };
}

const sets = n => `${n} ${n === 1 ? 'set' : 'sets'}`;
function historyView() {
  const rows = [...S.workouts.map(x => ({ t: 'strength', act: 'openWorkout', x, title: x.exs.map(e => e.name).join(', '), side: sets(x.exs.reduce((n, e) => n + e.sets.length, 0)) })),
    ...S.cardio.map(x => ({ t: 'cardio', act: 'openCardio', x, title: x.kind, side: cardioText(x) })),
    ...S.body.map(x => ({ t: 'body', act: 'openBody', x, title: L.BODY[x.metric].name, side: f(x.value, L.BODY[x.metric].kind) }))]
    .sort((a, b) => b.x.date.localeCompare(a.x.date));
  let day = '', html = '';
  for (const r of rows.slice(0, ui.more)) {
    if (r.x.date !== day) { html += `${day ? '</div>' : ''}<h2>${nice(r.x.date, { weekday: 'long', month: 'short', day: 'numeric' })}</h2><div class="card list">`; day = r.x.date; }
    const name = { strength: 'Workout', cardio: 'Cardio', body: 'Body' }[r.t];
    html += `<button class="item" data-act="${r.act}" data-id="${esc(r.x.id)}"><span><span class="kind ${r.t}"><span class="dot"></span>${name}</span>${esc(r.title)}</span><span class="sub">${r.side}</span></button>`;
  }
  return `<div class="head"><h1>History</h1></div>${rows.length ? html + '</div>' : '<div class="card"><h3>Nothing logged yet</h3><p class="sub">Everything you log is kept here. Tap an entry to fix or delete it.</p></div>'}
  ${rows.length > ui.more ? '<button class="btn wide" data-act="more">Show more</button>' : ''}`;
}

// ---------- sheets ----------
function open(title, html) {
  sheet.innerHTML = `<div class="head"><h2>${title}</h2><button class="icon" data-act="close" aria-label="Close">${I.x}</button></div>${html}`;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}
function goalSheet() {
  const g = ui.goal, isNew = !g.id;
  const start = (label, kind) => `<label class="f">${label} <small>${u(kind)}</small><input name="start" inputmode="decimal" value="${inp(g.start, kind)}"></label>`;
  let x = '';
  if (g.type === 'strength') x = `<label class="f">Exercise<input name="exercise" list="exlist" value="${esc(g.exercise)}" placeholder="Bench press" autocomplete="off" maxlength="60"><datalist id="exlist">${L.exerciseNames(S).map(n => `<option value="${esc(n)}">`).join('')}</datalist></label>
    <div class="two"><label class="f">Target weight <small>${u('mass')}</small><input name="weight" inputmode="decimal" value="${inp(g.weight || null, 'mass')}"></label><label class="f">For how many reps<input name="reps" inputmode="numeric" value="${g.reps ?? 1}"></label></div>
    <p class="sub" style="margin:-4px 0 14px">For a rep goal like 10 pull-ups, leave the weight empty.</p>
    <label class="f">Your best now <small>optional, ${u('mass')} or reps</small><input name="start" inputmode="decimal" value="${g.start == null ? '' : g.weight ? inp(g.start, 'mass') : g.start}"></label>`;
  if (g.type === 'consistency') x = `<label class="f">Days a week<select name="perWeek">${options([1, 2, 3, 4, 5, 6, 7].map(n => [String(n), String(n)]), String(g.perWeek ?? 3))}</select></label><p class="sub" style="margin-bottom:14px">A day with a workout or cardio counts once. Weeks start on Monday.</p>`;
  if (g.type === 'body') {
    const m = g.metric ?? 'weight', k = L.BODY[m].kind, latest = L.series(S, `body:${m}`).points.at(-1)?.v;
    x = `<label class="f">Measurement<select name="metric">${options(Object.entries(L.BODY).map(([a, v]) => [a, v.name]), m)}</select></label>
    <div class="two"><label class="f">Now <small data-unit>${u(k)}</small><input name="start" inputmode="decimal" value="${inp(g.start ?? latest, k)}"></label><label class="f">Target <small data-unit>${u(k)}</small><input name="target" inputmode="decimal" value="${inp(g.target, k)}"></label></div>`;
  }
  if (g.type === 'cardio') {
    const m = g.mode ??= 'longest';
    x = `<label class="f">Activity<select name="kind">${options(L.CARDIO.map(k => [k, k]), g.kind)}</select></label>${seg('mode', { longest: 'One go', weekly: 'Per week', time: 'Timed' }, m)}
    <div class="two"><label class="f">Distance <small>${u('dist')}</small><input name="dist" inputmode="decimal" value="${inp(g.dist, 'dist')}"></label>${m === 'time' ? `<label class="f">Target time <small>min:sec</small><input name="min" value="${g.min ? L.clock(g.min) : ''}" placeholder="25:00" autocomplete="off"></label>` : ''}</div>
    ${m === 'time' ? `<label class="f">Your best time now <small>optional</small><input name="start" value="${g.start ? L.clock(g.start) : ''}" placeholder="29:30" autocomplete="off"></label><p class="sub" style="margin-bottom:14px">Uses your average pace on any session at least this long.</p>` : ''}`;
  }
  open(isNew ? 'New goal' : 'Edit goal', `<form data-form="goal">${isNew ? seg('goalType', L.TYPES, g.type) : ''}${x}
  <label class="f">Finish by <small>optional</small><input type="date" name="due" value="${g.due ?? ''}"></label><p class="err"></p>
  <button class="btn main wide">${isNew ? 'Add goal' : 'Save goal'}</button></form>${isNew ? '' : `<button class="link" data-act="del" data-list="goals" data-id="${esc(g.id)}">Delete goal</button>`}`);
}
function settings() {
  open('Settings', `<h3 style="margin-bottom:8px">Units</h3>${seg('units', { us: 'lb, mi, in', metric: 'kg, km, cm' }, S.units)}
  <h3>Backup</h3><p class="sub" style="margin:4px 0 12px">Your log lives only on this phone. Deleting the app deletes it, so save a backup to Files now and then.</p>
  <button class="btn main wide" data-act="backup">Save a backup</button>
  <label class="btn wide" style="display:grid;place-items:center;margin-top:10px">Restore a backup<input type="file" id="restore" accept=".json,application/json" style="position:absolute;width:1px;height:1px;opacity:0"></label>`);
}
function confirmSheet(title, text, yes, fn) {
  open(title, `<p style="margin-bottom:16px">${text}</p><button class="btn main wide" data-act="yes">${yes}</button><button class="btn wide" style="margin-top:10px" data-act="close">Cancel</button>`);
  confirmSheet.fn = fn;
}

// ---------- actions ----------
const go = tab => { ui.tab = tab; render(); scrollTo(0, 0); };
const pick = (id, list) => S[list].find(x => x.id === id);
const entrySheet = (title, form, fields, x, list) => open(title, `<form data-form="${form}" data-id="${esc(x.id)}">${fields}<button class="btn main wide">Save changes</button></form><button class="link" data-act="del" data-list="${list}" data-id="${esc(x.id)}">Delete entry</button>`);
function addExercise(name) {
  name = name.trim(); if (!name) return;
  const d = draft();
  if (d.exs.some(e => L.same(e.name, name))) return toast(`${name} is already in this workout`);
  name = L.exerciseNames(S).find(n => L.same(n, name)) ?? name;
  const last = L.lastTime(S, name, d.id)?.sets[0];
  d.exs.push({ name, sets: [{ w: last?.w ? inp(last.w, 'mass') : '', r: '' }] });
  save(); render();
}
const A = {
  tab: b => go(b.dataset.v),
  logTab: b => { ui.log = b.dataset.v; render(); },
  range: b => { ui.range = b.dataset.v; render(); },
  month: b => { const d = L.toDate(ui.month + '-01'); d.setMonth(d.getMonth() + +b.dataset.v); ui.month = L.iso(d).slice(0, 7); const y = scrollY; render(); scrollTo(0, y); },
  more: () => { ui.more += 30; render(); },
  close: () => sheet.close(),
  settings,
  newGoal: () => { ui.goal = { type: 'strength' }; goalSheet(); },
  editGoal: b => { ui.goal = { ...pick(b.dataset.id, 'goals') }; goalSheet(); },
  goalType: b => { ui.goal = { type: b.dataset.v }; goalSheet(); },
  mode: b => { const fd = new FormData($('form', sheet)); ui.goal = { ...ui.goal, kind: fd.get('kind'), dist: toStore(fd.get('dist'), 'dist'), mode: b.dataset.v, start: null, due: fd.get('due') }; goalSheet(); },
  addEx: b => addExercise(b.dataset.v),
  rmEx: b => { S.draft.exs.splice(+b.dataset.i, 1); if (!S.draft.exs.length && !S.draft.id) S.draft = null; save(); render(); },
  addSet: b => { const s = S.draft.exs[+b.dataset.i].sets; s.push({ ...(s.at(-1) ?? { w: '', r: '' }) }); save(); render(); },
  rmSet: b => { S.draft.exs[+b.dataset.i].sets.splice(+b.dataset.j, 1); save(); render(); },
  discard: () => confirmSheet(S.draft.id ? 'Cancel editing?' : 'Discard this workout?', S.draft.id ? 'The saved workout stays as it was.' : 'The sets you entered will be lost.', S.draft.id ? 'Stop editing' : 'Discard workout', () => { S.draft = null; save(); render(); }),
  finish,
  openWorkout: b => {
    const w = pick(b.dataset.id, 'workouts');
    open(nice(w.date), `${w.exs.map(e => `<div class="card"><h3>${esc(e.name)}</h3><p class="sub">${e.sets.map(setText).join(', ')}</p></div>`).join('')}<button class="btn main wide" data-act="editWorkout" data-id="${esc(w.id)}">Edit workout</button><button class="link" data-act="del" data-list="workouts" data-id="${esc(w.id)}">Delete workout</button>`);
  },
  editWorkout: b => {
    const w = pick(b.dataset.id, 'workouts');
    const start = () => { S.draft = { id: w.id, date: w.date, exs: w.exs.map(e => ({ name: e.name, sets: e.sets.map(x => ({ w: x.w ? inp(x.w, 'mass') : '', r: String(x.r) })) })) }; save(); ui.log = 'lift'; go('log'); };
    if (S.draft?.exs.length) confirmSheet('Replace the open workout?', 'You have an unsaved workout on the Log tab. Editing this one discards it.', 'Discard it and edit', start);
    else { sheet.close(); start(); }
  },
  openCardio: b => { const c = pick(b.dataset.id, 'cardio'); entrySheet('Edit cardio', 'cardio', cardioFields(c), c, 'cardio'); },
  openBody: b => { const x = pick(b.dataset.id, 'body'); entrySheet('Edit measurement', 'body', bodyFields(x), x, 'body'); },
  del: b => {
    const { list, id } = b.dataset;
    confirmSheet(list === 'goals' ? 'Delete this goal?' : 'Delete this entry?', list === 'goals' ? 'Your logged workouts and measurements stay.' : 'Goals and charts update without it. This cannot be undone.', 'Delete', () => {
      S[list] = S[list].filter(x => x.id !== id); if (S.draft?.id === id) S.draft = null; save(); render(); toast('Deleted');
    });
  },
  yes: () => { const fn = confirmSheet.fn; sheet.close(); fn(); },
  units: b => {
    if (b.dataset.v === S.units) return;
    const old = S.units; S.units = b.dataset.v;
    for (const e of S.draft?.exs ?? []) for (const x of e.sets) { const v = L.parseNum(x.w); if (v != null) x.w = inp(L.toStore(v, 'mass', old), 'mass'); }
    save(); render(); settings();
  },
  backup: async () => {
    const { draft: _, ...data } = S, name = `gym-goals-${now()}.json`, file = new File([JSON.stringify(data)], name, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
  },
};
function toStore(text, kind) { const v = L.parseNum(text); return v == null ? null : L.toStore(v, kind, S.units); }

function finish() {
  const d = S.draft, err = t => $('#werr').textContent = t;
  const exs = [];
  for (const e of d.exs) {
    const sets = [];
    for (const [j, x] of e.sets.entries()) {
      if (!x.r.trim()) { if (!x.w.trim()) continue; return err(`Enter the reps for set ${j + 1} of ${e.name}, or remove it.`); }
      const r = L.parseNum(x.r), w = x.w.trim() ? toStore(x.w, 'mass') : 0;
      if (!Number.isInteger(r) || r < 1 || w == null) return err(`Check set ${j + 1} of ${e.name}: weight and reps need to be plain numbers.`);
      sets.push({ w, r });
    }
    if (sets.length) exs.push({ name: e.name, sets });
  }
  if (!exs.length) return err('Enter the reps for at least one set.');
  if (!d.date || d.date > now()) return err('Pick a date that is today or earlier.');
  log('workouts', { id: d.id ?? uid(), date: d.date, exs }, () => S.draft = null, 'Workout saved');
}
// Save an entry, and say so if it just finished a goal.
function log(list, entry, after, msg) {
  const t = now(), before = new Set(S.goals.filter(g => L.progress(S, g, t).done).map(g => g.id));
  const i = S[list].findIndex(x => x.id === entry.id);
  if (i < 0) S[list].push(entry); else S[list][i] = entry;
  after?.();
  const ok = save(), hit = S.goals.find(g => !before.has(g.id) && L.progress(S, g, t).done);
  if (sheet.open) { sheet.close(); render(); } else go('goals');
  if (ok) toast(hit ? `Goal reached: ${goalTitle(hit)}` : msg);
}

const F = {
  ex: fd => addExercise(fd.get('name')),
  cardio: (fd, err, id) => {
    const dt = fd.get('dist').trim(), mt = fd.get('min').trim(), dist = dt ? toStore(dt, 'dist') : 0, min = mt ? L.parseTime(mt) : 0;
    if (dist == null) return err('Distance needs to be a number, like 3.1.');
    if (min == null) return err('Write the time like 25:30, or 1:05:00 for over an hour.');
    if (!dist && !min) return err('Enter a distance, a time, or both.');
    if (fd.get('date') > now()) return err('Pick a date that is today or earlier.');
    log('cardio', { id: id ?? uid(), date: fd.get('date'), kind: fd.get('kind'), dist, min }, null, 'Cardio saved');
  },
  body: (fd, err, id) => {
    const metric = fd.get('metric'), value = toStore(fd.get('value'), L.BODY[metric].kind);
    if (!value) return err('Enter the value as a number.');
    if (fd.get('date') > now()) return err('Pick a date that is today or earlier.');
    log('body', { id: id ?? uid(), date: fd.get('date'), metric, value }, null, 'Measurement saved');
  },
  goal: (fd, err) => {
    const g = { id: ui.goal.id ?? uid(), type: ui.goal.type, due: fd.get('due') || null }, has = k => (fd.get(k) ?? '').trim();
    if (g.type === 'strength') {
      g.exercise = has('exercise'); g.weight = has('weight') ? toStore(has('weight'), 'mass') : 0; g.reps = L.parseNum(has('reps'));
      if (!g.exercise) return err('Name the exercise.');
      if (g.weight == null || !Number.isInteger(g.reps) || g.reps < 1) return err('Weight and reps need to be plain numbers.');
      g.start = has('start') ? (g.weight ? toStore(has('start'), 'mass') : L.parseNum(has('start'))) : null;
      if (has('start') && g.start == null) return err('Your best now needs to be a number.');
    } else if (g.type === 'consistency') g.perWeek = +fd.get('perWeek');
    else if (g.type === 'body') {
      g.metric = fd.get('metric'); const k = L.BODY[g.metric].kind; g.start = toStore(has('start'), k); g.target = toStore(has('target'), k);
      if (!g.start || !g.target) return err('Enter where you are now and your target.');
      if (Math.abs(g.start - g.target) < 1e-6) return err('Your target is the same as where you are now.');
    } else {
      g.kind = fd.get('kind'); g.mode = ui.goal.mode; g.dist = toStore(has('dist'), 'dist');
      if (!g.dist) return err('Enter a distance.');
      if (g.mode === 'time') {
        g.min = L.parseTime(has('min')); g.start = has('start') ? L.parseTime(has('start')) : null;
        if (!g.min || (has('start') && !g.start)) return err('Write times like 25:30, or 1:05:00 for over an hour.');
      }
    }
    const i = S.goals.findIndex(x => x.id === g.id);
    if (i < 0) S.goals.push(g); else S.goals[i] = g;
    const ok = save(); sheet.close(); go('goals'); if (ok) toast(i < 0 ? 'Goal added' : 'Goal saved');
  },
};

document.addEventListener('click', e => {
  if (e.target === sheet) return sheet.close();
  const b = e.target.closest('[data-act]'); if (b) A[b.dataset.act](b);
});
document.addEventListener('submit', e => {
  e.preventDefault(); const form = e.target;
  F[form.dataset.form](new FormData(form), t => { $('.err', form).textContent = t; }, form.dataset.id);
});
document.addEventListener('input', e => {
  const k = e.target.dataset?.set;
  if (k) { const [i, j, p] = k.split(','); S.draft.exs[i].sets[j][p] = e.target.value; save(); }
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'wdate') { if (t.value) { draft().date = t.value; save(); } }
  else if (t.id === 'chartSel') { ui.chart = t.value; render(); }
  else if (t.name === 'metric') {
    for (const x of t.form.querySelectorAll('[data-unit]')) x.textContent = u(L.BODY[t.value].kind);
    if (t.form.dataset.form === 'goal') { const v = L.series(S, `body:${t.value}`).points.at(-1)?.v; t.form.elements.start.value = inp(v, L.BODY[t.value].kind); }
  } else if (t.id === 'restore' && t.files[0]) {
    let d; try { d = L.readBackup(await t.files[0].text()); } catch { t.value = ''; return toast('That file is not a Gym Goals backup.'); }
    confirmSheet('Restore this backup?', `It has ${d.goals.length} goals and ${d.workouts.length + d.cardio.length + d.body.length} logged entries. It replaces everything on this phone now.`, 'Replace and restore', () => { S = d; if (save()) toast('Backup restored'); go('goals'); });
  }
});
// Coming back the next day: refresh "today", unless you are mid-typing.
let shown = now();
document.addEventListener('visibilitychange', () => {
  if (document.hidden || shown === now()) return;
  shown = now(); ui.month = shown.slice(0, 7);
  if (S.draft && !S.draft.exs.length) S.draft = null;
  if (!sheet.open) render();
});
let width = innerWidth; addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; if (ui.tab === 'progress') render(); } });

if (S.draft && !S.draft.exs.length) S.draft = null;
render();
if (broken) toast('Your saved log could not be read. A copy was kept.');
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
