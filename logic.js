// All the rules, with no screen code. Weights are stored in kg.
export const LB = 0.45359237;
const EPS = 1e-6;

const ex = (name, sets, reps) => ({ name, sets, reps });
export const DAYS = [
  { name: 'Push 1', kind: 'push', exs: [ex('Bench press', 4, 8), ex('Incline dumbbell press', 3, 10), ex('Overhead press', 3, 8), ex('Lateral raise', 3, 15), ex('Triceps pushdown', 3, 12)] },
  { name: 'Pull 1', kind: 'pull', exs: [ex('Assisted pull-up', 2, 8), ex('Cable biceps curl', 2, 12), ex('Rear delt reverse fly machine', 2, 15), ex('Seated cable row, V-grip', 2, 10), ex('Preacher curl machine', 2, 12), ex('Iso-lateral row machine', 2, 10)] },
  { name: 'Legs 1', kind: 'legs', exs: [ex('Squat', 4, 8), ex('Romanian deadlift', 3, 10), ex('Leg press', 3, 12), ex('Leg curl', 3, 12), ex('Calf raise', 4, 15)] },
  { name: 'Push 2', kind: 'push', exs: [ex('Incline bench press', 4, 8), ex('Dumbbell shoulder press', 3, 10), ex('Cable fly', 3, 12), ex('Lateral raise', 3, 15), ex('Overhead triceps extension', 3, 12)] },
  { name: 'Pull 2', kind: 'pull', exs: [ex('Deadlift', 3, 5), ex('Seated cable row', 4, 10), ex('Chin-up', 3, 8), ex('Rear delt fly', 3, 15), ex('Hammer curl', 3, 12)] },
  { name: 'Legs 2', kind: 'legs', exs: [ex('Front squat', 4, 8), ex('Hip thrust', 3, 10), ex('Walking lunge', 3, 12), ex('Leg extension', 3, 15), ex('Calf raise', 4, 15)] },
  { name: 'Rest / Cardio', kind: 'rest', exs: [ex('Easy cardio', 1, 20)] }, // reps are minutes here
];
export const newRoutine = () => DAYS.map((d, i) => d.exs.map((e, j) => ({ id: `d${i}e${j}`, ...e })));
const PLAN = 1; // raised when the user picks new preset exercises, so upgrade() swaps them in once
export const emptyState = () => ({ v: 1, plan: PLAN, units: 'us', goals: [], workouts: [], cardio: [], body: [], routine: newRoutine(), active: null, creatine: [], target: null, targetFrom: null });

// Brings data from the first version of the app forward. Old entries are kept, never dropped.
export function upgrade(old) {
  const s = { ...emptyState(), ...old };
  if (old.target === undefined) s.target = s.goals.find(g => g.type === 'body' && g.metric === 'weight')?.target ?? null;
  // Plan 1: the user's own Pull 1. Waits if a Pull 1 workout is running, so checked sets are not lost.
  if ((old.plan ?? 0) < 1) {
    if (s.active?.day === 1) s.plan = 0;
    else s.routine = s.routine.map((l, i) => i === 1 ? newRoutine()[1] : l);
  }
  return s;
}

// ---------- dates: plain 'YYYY-MM-DD' strings in the phone's own time zone ----------
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
export const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
// The last creatine reminder is at midnight, so until 4 am a tick still counts for the evening before.
export const creatineDay = d => d.getHours() < 4 ? addDays(iso(d), -1) : iso(d);

// ---------- numbers ----------
export const toStore = (v, units) => units === 'us' ? v * LB : v;
export const fromStore = (v, units) => units === 'us' ? v / LB : v;
export const num = (v, places = 1) => { const r = Number(v.toFixed(places)); return (Object.is(r, -0) ? 0 : r).toLocaleString('en-US', { maximumFractionDigits: places }); };
export const unit = units => units === 'us' ? 'lb' : 'kg';
export const parseNum = s => { const t = String(s ?? '').trim().replace(',', '.'); return /^(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : null; };
export const clock = ms => {
  const t = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = String(t % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
};

// ---------- which day it is ----------
// Push 1, Pull 1, Legs 1, Push 2, Pull 2, Legs 2, rest. A missed day waits for you.
// The rest day passes by itself, because resting is nothing you need to log.
export function today(s, date) {
  if (s.active) return { day: s.active.day, done: false };
  const last = s.workouts.filter(w => Number.isInteger(w.day)).reduce((a, w) => !a || w.date >= a.date ? w : a, null);
  if (!last) return { day: 0, done: false };
  if (last.date >= date) return { day: last.day, done: true };
  if (last.day === 5) return { day: daysBetween(last.date, date) === 1 ? 6 : 0, done: false };
  return { day: (last.day + 1) % 7, done: false };
}

// ---------- muscles ----------
export const MUSCLES = { chest: 'chest', delts: 'shoulders', rear: 'rear delts', triceps: 'triceps', biceps: 'biceps', forearms: 'forearms', traps: 'traps', upper: 'upper back', lats: 'lats', lower: 'lower back', abs: 'abs', obliques: 'obliques', glutes: 'glutes', quads: 'quads', adductors: 'inner thighs', hams: 'hamstrings', calves: 'calves' };
const RULES = [ // first match wins, so specific names come first
  [/iso.?lat\w*.*\brow/, 'rear upper lats'], [/face pull|rear delt|reverse (fly|pec)/, 'rear upper'], [/leg curl|hamstring|nordic/, 'hams'],
  [/leg ext/, 'quads'], [/leg raise|crunch|sit.?up|plank|\babs?\b|ab wheel|hollow/, 'abs'], [/russian twist|oblique|side bend|woodchop/, 'obliques abs'],
  [/calf|calves/, 'calves'], [/hip thrust|glute|kickback.*(leg|glute)/, 'glutes hams'], [/adduct/, 'adductors'], [/abduct/, 'glutes'],
  [/romanian|\brdl|stiff.?leg|good ?morning/, 'hams glutes lower'], [/dead ?lift/, 'lower glutes hams traps lats'], [/back ext|hyperext/, 'lower glutes'],
  [/squat|lunge|leg press|step.?up/, 'quads glutes adductors'],
  [/tri(cep)?s?\b|skull|push.?down|close.?grip bench/, 'triceps'], [/\bdips?\b/, 'triceps chest'],
  [/hammer|reverse curl/, 'biceps forearms'], [/wrist|forearm|farmer/, 'forearms'], [/curl|bicep/, 'biceps'],
  [/shrug/, 'traps'], [/lateral|side raise|front raise/, 'delts'], [/upright row/, 'delts traps'], [/shoulder|overhead press|military|arnold|\bohp\b/, 'delts triceps'],
  [/pull.?up|chin.?up|pull.?down/, 'lats biceps'], [/pull.?over/, 'lats'], [/\brows?\b/, 'upper lats biceps'],
  [/fly|flye|pec/, 'chest'], [/bench|press|push.?up/, 'chest delts triceps'],
];
const BY_KIND = { push: 'chest delts triceps', pull: 'lats upper biceps', legs: 'quads hams glutes calves', rest: '' };
export function musclesFor(name, kind) {
  if (kind === 'rest') return [];
  const n = name.toLowerCase(), hit = RULES.find(([re]) => re.test(n));
  return (hit ? hit[1] : BY_KIND[kind]).split(' ').filter(Boolean);
}
export const dayMuscles = (s, day) => [...new Set(s.routine[day].flatMap(e => musclesFor(e.name, DAYS[day].kind)))];

// ---------- the running workout ----------
export const doneSets = (s, e) => (s.active?.done[e.id] ?? []).filter(i => i < e.sets);
export function tally(s) {
  const list = s.routine[s.active.day];
  return { done: list.reduce((n, e) => n + doneSets(s, e).length, 0), total: list.reduce((n, e) => n + e.sets, 0) };
}
export function finish(s, id, nowMs) {
  const a = s.active, t = tally(s);
  // Forgot to press End? After 2 idle hours the clock stops at the last set instead.
  const end = a.last && nowMs - a.last > 72e5 ? a.last : nowMs;
  return {
    id, date: iso(new Date(a.start)), day: a.day, name: DAYS[a.day].name, ms: Math.max(0, end - a.start), share: t.total ? t.done / t.total : 0,
    exs: s.routine[a.day].map(e => ({ name: e.name, sets: doneSets(s, e).map(() => ({ w: 0, r: e.reps })) })).filter(e => e.sets.length),
  };
}

// ---------- heat: recent training, halving every 3 days. About 5 days in a row is full heat ----------
export function heat(s, date) {
  const days = new Map();
  const add = (d, x) => days.set(d, Math.min(1, (days.get(d) ?? 0) + x));
  for (const w of s.workouts) add(w.date, (w.share ?? 1) * (w.day === 6 ? 0.6 : 1));
  if (s.active) { const t = tally(s); if (t.total) add(date, t.done / t.total); }
  let sum = 0;
  for (const [d, x] of days) { const ago = daysBetween(d, date); if (ago >= 0 && ago < 21) sum += x * 0.5 ** (ago / 3); }
  return Math.min(1, sum / 3.3);
}
export const heatWord = h => h < 0.1 ? 'Cold' : h < 0.35 ? 'Warming up' : h < 0.7 ? 'Hot' : 'On fire';
export const weekWorkouts = (s, date) => s.workouts.filter(w => { const n = daysBetween(w.date, date); return n >= 0 && n < 7; }).length;

// ---------- creatine ----------
export function creatineStreak(s, day) {
  const have = new Set(s.creatine);
  let d = have.has(day) ? day : addDays(day, -1), n = 0; // today still open does not break it
  for (; have.has(d); d = addDays(d, -1)) n++;
  return n;
}
export function creatineBest(s) {
  let best = 0, run = 0, prev = null;
  for (const d of [...new Set(s.creatine)].sort()) { run = prev && addDays(prev, 1) === d ? run + 1 : 1; best = Math.max(best, run); prev = d; }
  return best;
}

// ---------- body weight ----------
export function weights(s) {
  const day = new Map();
  for (const b of s.body) if (b.metric === 'weight') day.set(b.date, { id: b.id, date: b.date, v: b.value }); // latest entry of a day wins
  return [...day.values()].sort((a, b) => a.date.localeCompare(b.date));
}
// How far from the starting weight to the goal, whether that is up or down.
export function goalProgress(s) {
  const all = weights(s), cur = all.at(-1)?.v;
  if (!s.target || cur == null) return null;
  const from = s.targetFrom ?? all[0].v, span = s.target - from;
  const pct = Math.abs(span) < 0.05 ? (Math.abs(cur - s.target) < 0.5 ? 1 : 0) : Math.max(0, Math.min(1, (cur - from) / span));
  return { pct: pct > 1 - EPS ? 1 : pct, from, left: pct > 1 - EPS ? 0 : Math.abs(s.target - cur) };
}
export function weighInDue(s, date) { const last = weights(s).at(-1); return !last || daysBetween(last.date, date) >= 7; }

export function ticks(lo, hi, n = 4) {
  if (hi - lo < EPS) { const p = Math.max(1, Math.abs(hi) * 0.02); lo = Math.max(0, lo - p); hi += p; }
  const raw = (hi - lo) / n, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].find(m => m * mag >= raw - EPS) * mag, out = [];
  for (let k = Math.floor(lo / step + EPS); ; k++) { out.push(Number((k * step).toFixed(6))); if (k * step >= hi - EPS) break; }
  return out;
}

// ---------- backup files ----------
export function readBackup(text) {
  const d = JSON.parse(text), isDate = x => /^\d{4}-\d\d-\d\d$/.test(x), n = x => typeof x === 'number' && isFinite(x);
  const count = x => Number.isInteger(x) && x > 0 && x < 1000;
  const ok = d && d.v === 1 && ['us', 'metric'].includes(d.units) &&
    ['goals', 'workouts', 'cardio', 'body'].every(k => Array.isArray(d[k]) && d[k].every(x => x && typeof x.id === 'string')) &&
    d.workouts.every(w => isDate(w.date) && (w.day === undefined || DAYS[w.day]) && ['ms', 'share'].every(k => w[k] === undefined || n(w[k])) &&
      Array.isArray(w.exs) && w.exs.every(e => typeof e.name === 'string' && Array.isArray(e.sets) && e.sets.every(x => n(x.r)))) &&
    d.body.every(b => isDate(b.date) && typeof b.metric === 'string' && n(b.value)) &&
    (d.creatine === undefined || Array.isArray(d.creatine) && d.creatine.every(isDate)) && ['target', 'targetFrom'].every(k => d[k] == null || n(d[k])) &&
    (d.routine === undefined || Array.isArray(d.routine) && d.routine.length === 7 && d.routine.every(l => Array.isArray(l) && l.every(e => typeof e.id === 'string' && typeof e.name === 'string' && count(e.sets) && count(e.reps))));
  if (!ok) throw new Error('not a backup');
  const { draft: _, active: __, ...rest } = d;
  return upgrade(rest);
}
