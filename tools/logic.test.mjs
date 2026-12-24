import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../app/logic.js';
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} vs ${b}`);
const S = o => ({ ...L.emptyState(), ...o });
const W = (date, day, o = {}) => ({ id: date + day, date, day, exs: [], ...o });
const T = '2026-12-22';

test('the split runs in order and rest passes by itself', () => {
  assert.deepEqual(L.today(S(), T), { day: 0, done: false });
  assert.deepEqual(L.today(S({ workouts: [W(T, 0)] }), T), { day: 0, done: true });
  for (let d = 0; d < 5; d++) assert.equal(L.today(S({ workouts: [W('2026-12-10', d)] }), T).day, d + 1, 'a missed day waits');
  const legs2 = S({ workouts: [W('2026-12-21', 5)] });
  assert.equal(L.today(legs2, T).day, 6); assert.equal(L.today(legs2, '2026-12-23').day, 0);
  assert.equal(L.today(S({ workouts: [W('2026-12-21', 6)] }), T).day, 0);
  assert.equal(L.today(S({ workouts: [{ id: 'old', date: T, exs: [] }] }), T).day, 0, 'version 1 workouts have no day');
});
test('every preset exercise maps to real muscles', () => {
  L.DAYS.forEach((d, i) => { const m = L.dayMuscles(S(), i); assert.ok(m.every(x => L.MUSCLES[x])); assert.equal(m.length > 0, d.kind !== 'rest'); });
  const m = (n, k = 'push') => L.musclesFor(n, k).join(' ');
  assert.equal(m('Leg curl', 'legs'), 'hams'); assert.equal(m('Biceps Curl', 'pull'), 'biceps'); assert.equal(m('Triceps pushdown'), 'triceps');
  assert.equal(m('Leg press', 'legs'), 'quads glutes adductors'); assert.equal(m('Overhead triceps extension'), 'triceps'); assert.equal(m('Rear delt fly', 'pull'), 'rear upper');
  assert.equal(m('Pull-up', 'pull'), 'lats biceps'); assert.equal(m('Seated cable row', 'pull'), 'upper lats biceps'); assert.equal(m('Zorgon', 'legs'), 'quads hams glutes calves');
  assert.equal(m('Dumbbell shoulder press'), 'delts triceps'); assert.equal(m('Romanian deadlift', 'legs'), 'hams glutes lower');
});
test('heat rises with training, cools when you stop', () => {
  assert.equal(L.heat(S(), T), 0);
  const run = n => S({ workouts: Array.from({ length: n }, (_, i) => W(L.addDays(T, -i), 0)) });
  assert.ok(L.heat(run(1), T) > 0.25 && L.heat(run(1), T) < 0.35); assert.equal(L.heat(run(5), T), 1);
  near(L.heat(run(1), L.addDays(T, 3)), L.heat(run(1), T) / 2);
  near(L.heat(S({ workouts: [W(T, 0), W(T, 1)] }), T), L.heat(run(1), T));
});
test('checked sets, shrinking an exercise, and finishing', () => {
  const s = S(), [a, b] = s.routine[0], start = new Date(2026, 11, 22, 18).getTime();
  s.active = { day: 0, start, last: start + 6e5, done: { [a.id]: [0, 1, 3], [b.id]: [0] } };
  assert.equal(L.tally(s).done, 4); a.sets = 2; assert.equal(L.tally(s).done, 3);
  const w = L.finish(s, 'x', start + 9e5);
  assert.equal(w.date, T); assert.equal(w.ms, 9e5); near(w.share, 3 / 14); assert.deepEqual(w.exs.map(e => e.sets.length), [2, 1]);
  assert.equal(L.finish(s, 'x', start + 9e7).ms, 6e5, 'forgotten timer stops at the last set');
});
test('creatine streak and the after-midnight tick', () => {
  assert.equal(L.creatineDay(new Date(2026, 11, 23, 0, 5)), T); assert.equal(L.creatineDay(new Date(2026, 11, 22, 4)), T);
  const s = S({ creatine: ['2026-12-20', '2026-12-21', '2026-12-10', '2026-12-11', '2026-12-12'] });
  assert.equal(L.creatineStreak(s, T), 2); s.creatine.push(T); assert.equal(L.creatineStreak(s, T), 3); assert.equal(L.creatineStreak(s, '2026-12-24'), 0); assert.equal(L.creatineBest(s), 3);
});
test('weigh-in is due after a week', () => {
  const s = S({ body: [{ id: 'a', date: '2026-12-16', metric: 'weight', value: 80 }, { id: 'b', date: T, metric: 'waist', value: 80 }] });
  assert.equal(L.weighInDue(S(), T), true); assert.equal(L.weighInDue(s, T), false); assert.equal(L.weighInDue(s, '2026-12-23'), true);
});
test('version 1 data is kept, and backups round trip', () => {
  const v1 = { v: 1, units: 'us', goals: [{ id: 'g', type: 'body', metric: 'weight', start: 90, target: 80 }], workouts: [{ id: 'w', date: T, exs: [{ name: 'Squat', sets: [{ w: 100, r: 5 }] }] }], cardio: [{ id: 'c', date: T, kind: 'Run', dist: 5, min: 25 }], body: [{ id: 'b', date: T, metric: 'weight', value: 85 }], draft: null };
  const s = L.readBackup(JSON.stringify(v1));
  assert.equal(s.target, 80); assert.deepEqual(s.workouts, v1.workouts); assert.deepEqual(s.cardio, v1.cardio); assert.equal(s.routine.length, 7);
  assert.deepEqual(L.readBackup(JSON.stringify(s)), s);
  for (const bad of ['{}', 'null', '[]', '{"v":1}', JSON.stringify({ ...s, creatine: ['x'] }), JSON.stringify({ ...s, routine: [[]] })]) assert.throws(() => L.readBackup(bad));
});
test('the chosen Pull 1 reaches phones once and leaves the rest alone', () => {
  const names = s => s.routine[1].map(e => e.name), old = L.emptyState(), want = names(old); delete old.plan;
  old.routine[1] = [{ id: 'd1e0', name: 'Pull-up', sets: 4, reps: 8 }]; old.routine[0][0].name = 'My press'; old.workouts = [W(T, 1)];
  const s = L.upgrade(old); assert.equal(want.length, 6); assert.deepEqual(names(s), want); assert.equal(s.routine[0][0].name, 'My press'); assert.deepEqual(s.workouts, old.workouts);
  s.routine[1].pop(); assert.equal(L.upgrade(s).routine[1].length, 5, 'later edits stick');
  const busy = L.upgrade({ ...old, active: { day: 1, start: 0, done: { d1e0: [0] } } }); assert.deepEqual(names(busy), ['Pull-up']); assert.deepEqual(names(L.upgrade({ ...busy, active: null })), want);
  assert.deepEqual(s.routine[1].map(e => L.musclesFor(e.name, 'pull').join(' ')), ['lats biceps', 'biceps', 'rear upper', 'upper lats biceps', 'biceps']);
  assert.equal(L.musclesFor(want[5], 'pull').join(' '), 'rear upper lats');
});
test('clock and ticks', () => {
  assert.equal(L.clock(65e3), '1:05'); assert.equal(L.clock(3725e3), '1:02:05');
  for (const [a, b] of [[180, 190.4], [80, 80], [99.9, 100]]) { const t = L.ticks(a, b); assert.ok(t[0] <= a && t.at(-1) >= b && t.length < 9); }
});
test('weight goal progress, losing and gaining', () => {
  const b = (date, value) => ({ id: date, date, metric: 'weight', value }), body = [b('2026-12-01', 90), b('2026-12-08', 85)];
  near(L.goalProgress(S({ body, target: 80 })).pct, 0.5); near(L.goalProgress(S({ body, target: 80 })).left, 5);
  near(L.goalProgress(S({ body, target: 95, targetFrom: 75 })).pct, 0.5);
  assert.equal(L.goalProgress(S({ body, target: 86 })).pct, 1); assert.equal(L.goalProgress(S({ body, target: 86 })).left, 0);
  assert.equal(L.goalProgress(S({ body, target: 95 })).pct, 0, 'wrong way is 0, not negative');
  assert.equal(L.goalProgress(S({ body, target: 85, targetFrom: 85 })).pct, 1); assert.equal(L.goalProgress(S({ target: 80 })), null); assert.equal(L.goalProgress(S({ body })), null);
});
