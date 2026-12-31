import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEngine, CONFIG, GameError } from '../src/engine/index.js';
import { saving } from '../src/engine/rules.js';

const load = (n) => JSON.parse(readFileSync(new URL(`../data/${n}.json`, import.meta.url)));
const data = Object.fromEntries(['areas', 'mountains', 'locations', 'births', 'careers', 'events'].map((n) => [n, load(n)]));

// Fixed stories, so the rules are tested rather than whatever the content says today.
const barrier = { id: 'b', when: {}, text: 'A permit.', pay: { label: 'Pay', result: 'Paid.' }, wait: { label: 'Wait', result: 'Waited.' } };
const life = { id: 'l', when: {}, text: 'Boiler.', choices: [{ label: 'Fix', result: 'Fixed.', cash: -500 }, { label: 'Shiver', result: 'Cold.', cash: 0 }] };
const engine = createEngine({ ...data, events: { barriers: [barrier], life: [life] } });
const quiet = createEngine({ ...data, events: { barriers: [barrier], life: [] } });

const freeze = (o) => {
  if (o && typeof o === 'object') {
    Object.values(o).forEach(freeze);
    Object.freeze(o);
  }
  return o;
};
freeze(data);

const born = (over = {}, seed = 1) => ({
  ...quiet.newLife({ seed }), location: 'sheffield', career: 'warehouse', cash: 10000, deathAge: 90, ...over,
});
const peak = (id) => data.mountains.find((m) => m.id === id);
const grade = (g, n) => data.mountains.filter((m) => m.grade === g).slice(0, n).map((m) => m.id);

function script(seed) {
  let s = engine.newLife({ seed });
  for (let i = 0; i < 100 && s.phase !== 'dead'; i++) {
    if (s.phase === 'event') s = engine.answerEvent(s, 0);
    else if (s.phase === 'barrier') s = engine.answerBarrier(s, 'wait');
    else if (s.phase === 'summit') s = engine.continue(s);
    else {
      const id = engine.suggestGoals(s).reach;
      s = id && engine.quote(s, id).status === 'ok' ? engine.go(s, id) : engine.restYear(s);
    }
  }
  return s;
}

test('same seed and actions give the same life', () => {
  assert.deepEqual(script(42), script(42));
  assert.notDeepEqual(script(42), script(43));
  assert.equal(script(42).phase, 'dead');
});

test('actions do not mutate their input', () => {
  const s = freeze(born());
  engine.suggestGoals(s);
  engine.jobs(s);
  engine.go(s, 'ben-nevis');
  engine.takeJob(s, 'electrician');
  engine.restYear(s);
});

test('every birth can start a mountain and a job straight away', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const s = engine.newLife({ seed });
    assert.equal(s.phase, 'hub');
    assert.equal(s.cash, s.birth.cash);
    assert.ok(s.deathAge >= CONFIG.death.from && s.deathAge <= CONFIG.death.certain);
    const { reach, stretch, dream } = engine.suggestGoals(s);
    const q = engine.quote(s, reach);
    assert.deepEqual([q.status, q.years], ['ok', 1], `seed ${seed}: ${reach}`);
    assert.equal(engine.quote(s, stretch).status, 'ok');
    assert.equal(new Set([reach, stretch, dream]).size, 3);
    assert.ok(peak(dream).grade >= 5);
    assert.ok(engine.jobs(s).filter((j) => j.status === 'now').length >= 4);
  }
});

test('years are the longer of preparation and saving up', () => {
  const rich = born({ cash: 100000 });
  assert.equal(quiet.quote(rich, 'ben-nevis').years, CONFIG.climb.years[2]);
  const poor = born({ cash: 0 });
  const q = quiet.quote(poor, 'kosciuszko');
  assert.ok(q.years >= Math.ceil(1700 / saving(data, poor)));
  const after = quiet.go(poor, 'kosciuszko');
  assert.equal(after.phase, 'summit');
  assert.equal(after.age - 18, q.years);
  assert.deepEqual([after.passed.from, after.passed.to, after.passed.years.length], [18, after.age, q.years]);
  assert.equal(after.cash, q.years * saving(data, poor) - 1700);
  assert.equal(after.summit.cost, 1700);
  assert.equal(quiet.continue(after).phase, 'hub');
});

test('gear is bought once, only from grade 4', () => {
  const s = born({ cash: 90000, ticked: grade(3, 2) });
  assert.equal(quiet.quote(s, 'ben-nevis').gear, 0);
  const q = quiet.quote(s, 'mont-blanc');
  assert.deepEqual([q.price, q.gear, q.cost], [2300, CONFIG.climb.gearPrice, 2300 + CONFIG.climb.gearPrice]);
  const up = quiet.continue(quiet.answerBarrier(quiet.go(s, 'mont-blanc'), 'pay'));
  assert.equal(up.gear, true);
  assert.equal(quiet.quote(up, 'rainier').gear, 0);
});

test('harder grades are worked up to', () => {
  const s = born({ cash: 90000 });
  assert.equal(quiet.quote(s, 'kilimanjaro').status, 'locked');
  assert.match(quiet.quote(s, 'kilimanjaro').reason, /Do 2 more hikes first/);
  assert.throws(() => quiet.go(s, 'kilimanjaro'), GameError);
  assert.equal(quiet.quote({ ...s, ticked: grade(2, 2) }, 'kilimanjaro').status, 'ok');
  assert.equal(quiet.quote({ ...s, ticked: [...grade(2, 1), ...grade(4, 1)] }, 'kilimanjaro').status, 'ok');
});

test('harder grades close with age', () => {
  const s = born({ cash: 90000, ticked: grade(5, 2) });
  const closes = CONFIG.climb.closes[6];
  assert.equal(quiet.quote({ ...s, age: 30 }, 'everest').status, 'ok');
  assert.equal(quiet.quote({ ...s, age: closes }, 'everest').reason, `Too late for this one. It closed at ${closes}.`);
  assert.equal(quiet.quote({ ...s, age: closes - 1 }, 'everest').status, 'too-old');
  assert.equal(quiet.quote({ ...s, age: 80 }, 'ben-nevis').status, 'ok');
  assert.equal(quiet.quote({ ...s, ticked: ['everest'] }, 'everest').status, 'ticked');
  assert.equal(quiet.quote({ ...s, age: 99, cash: 0 }, 'fuji').status, 'never');
});

test('a barrier costs money or a year, and both reach the top', () => {
  const at = quiet.go(born({ ticked: grade(2, 2) }), 'kilimanjaro');
  assert.equal(at.phase, 'barrier');
  assert.deepEqual([at.barrier.pay.cash, at.barrier.pay.affordable, at.barrier.wait.years], [450, true, 1]);
  const paid = quiet.answerBarrier(at, 'pay');
  assert.deepEqual([paid.phase, paid.cash, paid.age, paid.summit.cost], ['summit', at.cash - 450, at.age, 2900 + 450]);
  assert.equal(paid.summit.firstInArea, !data.mountains.some((m) => m.area === 'africa' && at.ticked.includes(m.id)));
  const waited = quiet.answerBarrier(at, 'wait');
  assert.deepEqual([waited.phase, waited.age, waited.summit.result], ['summit', at.age + 1, 'Waited.']);
  assert.equal(quiet.answerBarrier({ ...at, deathAge: at.age + 1 }, 'wait').phase, 'dead');
  const skint = { ...at, barrier: { ...at.barrier, pay: { ...at.barrier.pay, affordable: false } } };
  assert.throws(() => quiet.answerBarrier(skint, 'pay'), GameError);
});

test('grades 1 and 2 have no barrier', () => {
  assert.equal(quiet.go(born(), 'ben-nevis').phase, 'summit');
});

test('life events pause the years, change the money, then carry on', () => {
  let s = engine.go(born({ cash: 0, ticked: grade(5, 2) }), 'everest');
  let events = 0;
  let last = 0;
  while (s.phase === 'event') {
    events++;
    assert.ok(s.age - last >= CONFIG.events.gap);
    last = s.age;
    assert.throws(() => engine.go(s, 'fuji'), GameError);
    const cash = s.cash;
    const next = engine.answerEvent(s, 0);
    assert.ok(next.passed.from === s.age && next.cash <= cash + (next.age - s.age) * saving(data, s));
    s = next;
  }
  assert.ok(events > 0);
  assert.equal(s.phase, 'barrier');
});

test('jobs: take one now, or train for it first', () => {
  const s = born();
  const list = quiet.jobs(s);
  assert.deepEqual(list.map((j) => j.saves), list.map((j) => j.saves).sort((a, b) => b - a));
  assert.equal(list.filter((j) => j.current).length, 1);
  assert.equal(quiet.takeJob(s, 'bus-driver').career, 'bus-driver');
  const trained = quiet.takeJob(s, 'nurse');
  assert.deepEqual([trained.phase, trained.career, trained.age, trained.cash], ['hub', 'nurse', 21, 7000]);
  assert.equal(quiet.jobs(quiet.takeJob(trained, 'warehouse')).find((j) => j.id === 'nurse').status, 'now');
  assert.throws(() => quiet.takeJob(born({ cash: 0 }), 'doctor'), GameError);
  assert.throws(() => quiet.takeJob(born({ age: 70 }), 'bus-driver'), /retired/);
});

test('death is old age, then an heir', () => {
  const dead = quiet.restYear(born({ age: 79, deathAge: 80, cash: 10000, gear: true, ticked: ['snowdon'] }));
  assert.equal(dead.phase, 'dead');
  assert.match(quiet.obituary(dead).text, /aged 80/);
  const heir = quiet.newHeir(dead, { seed: 9 });
  assert.equal(heir.cash, heir.birth.cash + Math.floor(dead.cash * CONFIG.heir.cashShare));
  assert.deepEqual([heir.phase, heir.gear, heir.generation, heir.ancestors.length], ['hub', true, 2, 1]);
  assert.deepEqual(heir.ticked, ['snowdon']);
});

test('a save round-trips mid-trip', () => {
  const s = quiet.go(born({ ticked: grade(2, 2) }), 'kilimanjaro');
  const loaded = JSON.parse(JSON.stringify(s));
  assert.deepEqual(loaded, s);
  assert.deepEqual(quiet.answerBarrier(loaded, 'wait'), quiet.answerBarrier(s, 'wait'));
});

test('data references are all valid', () => {
  const ids = (list) => new Set(list.map((x) => x.id));
  for (const list of [data.mountains, data.locations, data.births, data.careers.careers]) assert.equal(ids(list).size, list.length);
  const places = ids(data.locations);
  for (const b of data.births) if (b.places !== 'any') b.places.forEach((p) => assert.ok(places.has(p), `${b.id} ${p}`));
  for (const m of data.mountains) assert.ok(CONFIG.climb.years[m.grade], m.id);
  for (const id of Object.keys(CONFIG.dreams)) assert.ok(peak(id).grade >= 5, id);
});
