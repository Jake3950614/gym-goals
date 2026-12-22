// All the maths, with no screen code. Weights are stored in kg, distances in km,
// lengths in cm, so switching units never changes the saved data.
export const LB = 0.45359237, MI = 1.609344, IN = 2.54;
const EPS = 1e-6;

export const BODY = {
  weight: { name: 'Body weight', kind: 'mass' },
  fat: { name: 'Body fat', kind: 'pct' },
  waist: { name: 'Waist', kind: 'len' },
  chest: { name: 'Chest', kind: 'len' },
  arms: { name: 'Arms', kind: 'len' },
  thighs: { name: 'Thighs', kind: 'len' },
  hips: { name: 'Hips', kind: 'len' },
};
export const CARDIO = ['Run', 'Walk', 'Bike', 'Row', 'Swim', 'Elliptical', 'Stairs'];
export const TYPES = { strength: 'Strength', consistency: 'Consistency', body: 'Body', cardio: 'Cardio' };

export const emptyState = () => ({ v: 1, units: 'us', goals: [], workouts: [], cardio: [], body: [], draft: null });

// ---------- dates: plain 'YYYY-MM-DD' strings in the phone's own time zone ----------
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
export const weekStart = s => addDays(s, -((toDate(s).getDay() + 6) % 7)); // Monday
export const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);

// ---------- units ----------
const factor = (kind, units) => units !== 'us' ? 1 : kind === 'mass' ? LB : kind === 'dist' ? MI : kind === 'len' ? IN : 1;
export const toStore = (v, kind, units) => v * factor(kind, units);
export const fromStore = (v, kind, units) => v / factor(kind, units);
export const unitName = (kind, units) => kind === 'pct' ? '%' : ({ mass: ['lb', 'kg'], dist: ['mi', 'km'], len: ['in', 'cm'] })[kind]?.[units === 'us' ? 0 : 1] ?? kind;
export const num = (v, places = 1) => { const r = Number(v.toFixed(places)); return (Object.is(r, -0) ? 0 : r).toLocaleString('en-US', { maximumFractionDigits: places }); };
export const fmt = (v, kind, units) => {
  if (kind === 'time') return clock(v);
  if (kind === 'reps') return `${num(v, 0)} ${Math.round(v) === 1 ? 'rep' : 'reps'}`;
  const n = num(fromStore(v, kind, units), kind === 'dist' ? 2 : 1);
  return kind === 'pct' ? `${n}%` : `${n} ${unitName(kind, units)}`;
};
export const clock = min => {
  const t = Math.round(min * 60), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = String(t % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
};
export const parseNum = s => {
  const t = String(s ?? '').trim().replace(',', '.');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  return Number(t);
};
// '25' = 25 minutes, '25:30' = 25 min 30 s, '1:05:00' = 1 h 5 min. Returns minutes.
export const parseTime = s => {
  const p = String(s ?? '').trim().split(':');
  if (p.length === 1) return parseNum(p[0]);
  if (p.length > 3 || !p.every(x => /^\d+$/.test(x)) || p.slice(1).some(x => +x > 59)) return null;
  const n = p.map(Number);
  return p.length === 2 ? n[0] + n[1] / 60 : n[0] * 60 + n[1] + n[2] / 60;
};

// ---------- looking things up ----------
export const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const trainingDays = s => new Set([...s.workouts, ...s.cardio].map(x => x.date));

export function exerciseNames(s) {
  const seen = new Map();
  for (const w of [...s.workouts].sort((a, b) => b.date.localeCompare(a.date)))
    for (const e of w.exs) if (!seen.has(e.name.toLowerCase())) seen.set(e.name.toLowerCase(), e.name);
  return [...seen.values()];
}
const setsOf = (s, name) => s.workouts.flatMap(w => w.exs.filter(e => same(e.name, name)).flatMap(e => e.sets.map(x => ({ ...x, date: w.date }))));

export function lastTime(s, name, exceptId) {
  const w = s.workouts.filter(w => w.id !== exceptId && w.exs.some(e => same(e.name, name)))
    .reduce((a, b) => !a || b.date >= a.date ? b : a, null);
  return w && { date: w.date, sets: w.exs.filter(e => same(e.name, name)).flatMap(e => e.sets) };
}
export function best(s, name) {
  return setsOf(s, name).reduce((a, x) => !a || x.w > a.w + EPS || (Math.abs(x.w - a.w) < EPS && x.r > a.r) ? x : a, null);
}

export function weekCount(s, anyDay) {
  const a = weekStart(anyDay), days = trainingDays(s);
  let n = 0;
  for (let i = 0; i < 7; i++) if (days.has(addDays(a, i))) n++;
  return n;
}
// Weeks in a row that hit the target. The current week adds one once it is hit,
// but does not break the streak while there is still time left.
export function streak(s, perWeek, now) {
  let w = weekStart(now), n = weekCount(s, w) >= perWeek ? 1 : 0;
  for (w = addDays(w, -7); weekCount(s, w) >= perWeek; w = addDays(w, -7)) n++;
  return n;
}

// ---------- goals ----------
// Returns { pct 0..1, now (or null), target, kind, done }
export function progress(s, g, now) {
  const clamp = x => Math.max(0, Math.min(1, x));
  const up = (cur, start, target, kind) => {
    const from = start != null && start < target ? start : 0;
    return { now: cur, target, kind, done: cur != null && cur >= target - EPS, pct: cur == null ? 0 : clamp((cur - from) / (target - from)) };
  };
  if (g.type === 'consistency') {
    const n = weekCount(s, now);
    return { now: n, target: g.perWeek, kind: 'days', done: n >= g.perWeek, pct: clamp(n / g.perWeek) };
  }
  if (g.type === 'strength') {
    const sets = setsOf(s, g.exercise);
    const byReps = !g.weight;
    const vals = byReps ? sets.map(x => x.r) : sets.filter(x => x.r >= g.reps).map(x => x.w);
    if (g.start != null) vals.push(g.start);
    return up(vals.length ? Math.max(...vals) : null, g.start, byReps ? g.reps : g.weight, byReps ? 'reps' : 'mass');
  }
  if (g.type === 'body') {
    const kind = BODY[g.metric].kind;
    const cur = series(s, `body:${g.metric}`).points.at(-1)?.v ?? g.start;
    const down = g.target < g.start;
    const span = g.target - g.start;
    return { now: cur, target: g.target, kind, done: down ? cur <= g.target + EPS : cur >= g.target - EPS, pct: span ? clamp((cur - g.start) / span) : 1 };
  }
  const own = s.cardio.filter(c => c.kind === g.kind);
  if (g.mode === 'weekly') {
    const a = weekStart(now), b = addDays(a, 6);
    return up(own.filter(c => c.date >= a && c.date <= b).reduce((t, c) => t + c.dist, 0), null, g.dist, 'dist');
  }
  if (g.mode === 'time') { // fastest: average pace of any session at least this long
    const times = own.filter(c => c.dist >= g.dist - EPS && c.min > 0).map(c => c.min * g.dist / c.dist);
    if (g.start != null) times.push(g.start);
    const cur = times.length ? Math.min(...times) : null;
    const done = cur != null && cur <= g.min + EPS;
    const pct = cur == null ? 0 : done ? 1 : g.start > g.min ? clamp((g.start - cur) / (g.start - g.min)) : clamp(g.min / cur);
    return { now: cur, target: g.min, kind: 'time', done, pct };
  }
  return up(own.length ? Math.max(...own.map(c => c.dist)) : null, null, g.dist, 'dist');
}

// ---------- chart data: one point per day ----------
export function series(s, key) {
  const [t, name] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
  const day = new Map();
  let kind, label;
  if (t === 'lift') {
    const sets = setsOf(s, name), reps = sets.every(x => !x.w);
    kind = reps ? 'reps' : 'mass'; label = reps ? 'Most reps in a set' : 'Heaviest set';
    for (const x of sets) day.set(x.date, Math.max(day.get(x.date) ?? 0, reps ? x.r : x.w));
  } else if (t === 'body') {
    kind = BODY[name].kind; label = BODY[name].name;
    for (const x of s.body) if (x.metric === name) day.set(x.date, x.value); // latest entry wins
  } else {
    kind = 'dist'; label = 'Distance per day';
    for (const x of s.cardio) if (x.kind === name) day.set(x.date, (day.get(x.date) ?? 0) + x.dist);
  }
  return { kind, label, points: [...day].map(([date, v]) => ({ date, v })).sort((a, b) => a.date.localeCompare(b.date)) };
}

export function ticks(lo, hi, n = 4) {
  if (hi - lo < EPS) { const p = Math.max(1, Math.abs(hi) * 0.05); lo = Math.max(0, lo - p); hi += p; }
  const raw = (hi - lo) / n, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].find(m => m * mag >= raw - EPS) * mag;
  const out = [];
  for (let k = Math.floor(lo / step + EPS); ; k++) { out.push(Number((k * step).toFixed(6))); if (k * step >= hi - EPS) break; }
  return out;
}

// ---------- backup files ----------
export function readBackup(text) {
  const d = JSON.parse(text), isDate = x => /^\d{4}-\d\d-\d\d$/.test(x), n = x => typeof x === 'number' && isFinite(x);
  const opt = x => x == null || n(x);
  const ok = d && d.v === 1 && ['us', 'metric'].includes(d.units) &&
    ['goals', 'workouts', 'cardio', 'body'].every(k => Array.isArray(d[k]) && d[k].every(x => x && typeof x.id === 'string')) &&
    d.workouts.every(w => isDate(w.date) && Array.isArray(w.exs) && w.exs.every(e => typeof e.name === 'string' && Array.isArray(e.sets) && e.sets.every(x => n(x.w) && n(x.r)))) &&
    d.cardio.every(c => isDate(c.date) && CARDIO.includes(c.kind) && n(c.dist) && n(c.min)) &&
    d.body.every(b => isDate(b.date) && Object.hasOwn(BODY, b.metric) && n(b.value)) &&
    d.goals.every(g => opt(g.start) && (!g.due || isDate(g.due)) && (
      g.type === 'strength' ? typeof g.exercise === 'string' && n(g.weight) && n(g.reps)
        : g.type === 'consistency' ? n(g.perWeek) && g.perWeek > 0
        : g.type === 'body' ? Object.hasOwn(BODY, g.metric) && n(g.target) && n(g.start)
        : g.type === 'cardio' && CARDIO.includes(g.kind) && ['weekly', 'time', 'longest'].includes(g.mode) && n(g.dist) && (g.mode !== 'time' || n(g.min))));
  if (!ok) throw new Error('not a backup');
  return { ...emptyState(), units: d.units, goals: d.goals, workouts: d.workouts, cardio: d.cardio, body: d.body };
}
