import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../app/logic.js';
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} vs ${b}`);
const lb = x => x * L.LB;
const S = o => ({ ...L.emptyState(), ...o });
const lift = (date, w, r, name = 'Bench press') => ({ id: date + w, date, exs: [{ name, sets: [{ w: lb(w), r }] }] });
const now = '2026-12-22'; // a Tuesday

test('weeks start Monday, across year ends', () => {
  assert.equal(L.weekStart(now), '2026-12-21'); assert.equal(L.weekStart('2026-12-27'), '2026-12-21');
  assert.equal(L.weekStart('2027-01-01'), '2026-12-28'); assert.equal(L.addDays('2026-03-07', 2), '2026-03-09');
});
test('units survive a round trip', () => { assert.equal(L.fmt(lb(185), 'mass', 'us'), '185 lb'); assert.equal(L.fmt(lb(1.25), 'mass', 'us'), '1.3 lb'); });
test('time and number parsing', () => {
  assert.equal(L.parseTime('25:30'), 25.5); assert.equal(L.parseTime('1:05:00'), 65); assert.equal(L.parseTime('25'), 25);
  assert.equal(L.parseTime('25:75'), null); assert.equal(L.parseTime(''), null); assert.equal(L.parseNum('72,5'), 72.5);
  assert.equal(L.parseNum('-5'), null); assert.equal(L.clock(59.999), '1:00:00');
});
test('strength counts only sets with enough reps', () => {
  const g = { type: 'strength', exercise: 'bench PRESS', weight: lb(200), reps: 5, start: lb(100) };
  const p = L.progress(S({ workouts: [lift('2026-12-01', 150, 5), lift('2026-12-02', 200, 1)] }), g, now);
  near(p.pct, 0.5); assert.equal(p.done, false);
  assert.equal(L.progress(S({ workouts: [lift('2026-12-01', 200, 5)] }), g, now).done, true);
});
test('strength with no weight is a rep goal', () => {
  const p = L.progress(S({ workouts: [lift('2026-12-01', 0, 8, 'Pull-up')] }), { type: 'strength', exercise: 'Pull-up', weight: 0, reps: 10 }, now);
  near(p.pct, 0.8); assert.equal(p.kind, 'reps');
});
test('streak: a day counts once, unfinished week does not break it', () => {
  const s = S({ workouts: ['2026-12-14', '2026-12-16', '2026-12-07', '2026-12-09', now].map(d => lift(d, 100, 5)), cardio: [{ id: 'c', date: now, kind: 'Run', dist: 1, min: 9 }] });
  assert.equal(L.weekCount(s, now), 1); assert.equal(L.streak(s, 2, now), 2);
  s.workouts.push(lift('2026-12-21', 100, 5)); assert.equal(L.streak(s, 2, now), 3);
});
test('body goals work down and up, and use the latest date', () => {
  const s = S({ body: [{ id: 'a', date: '2026-12-20', metric: 'weight', value: 85 }, { id: 'b', date: '2026-12-01', metric: 'weight', value: 88 }] });
  near(L.progress(s, { type: 'body', metric: 'weight', start: 90, target: 80 }, now).pct, 0.5);
  near(L.progress(s, { type: 'body', metric: 'weight', start: 80, target: 90 }, now).pct, 0.5);
});
test('cardio goals', () => {
  const s = S({ cardio: [{ id: '1', date: now, kind: 'Run', dist: 10, min: 60 }, { id: '2', date: '2026-12-13', kind: 'Run', dist: 4, min: 16 }, { id: '3', date: now, kind: 'Bike', dist: 40, min: 90 }] });
  const g = x => L.progress(s, { type: 'cardio', kind: 'Run', ...x }, now);
  near(g({ mode: 'longest', dist: 20 }).pct, 0.5); near(g({ mode: 'weekly', dist: 20 }).now, 10);
  near(g({ mode: 'time', dist: 5, min: 25 }).now, 30); near(g({ mode: 'time', dist: 5, min: 25, start: 35 }).pct, 0.5);
});
test('chart ticks cover the data', () => {
  for (const [a, b] of [[135, 185], [0, 3.1], [80, 80], [0, 0], [99.9, 100]]) { const t = L.ticks(a, b); assert.ok(t[0] <= a && t.at(-1) >= b && t.length < 9, JSON.stringify(t)); }
});
test('backups round trip and junk is refused', () => {
  const s = S({ workouts: [lift(now, 100, 5)], goals: [{ id: 'g', type: 'consistency', perWeek: 3 }] });
  assert.deepEqual(L.readBackup(JSON.stringify(s)), s);
  for (const bad of ['{}', 'null', '[]', '{"v":1}', JSON.stringify({ ...s, workouts: [{ id: 'x', date: 'soon', exs: [] }] })]) assert.throws(() => L.readBackup(bad));
});
