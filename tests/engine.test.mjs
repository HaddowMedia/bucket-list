import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEngine, CONFIG, GameError } from '../src/engine/index.js';
import { canDie, computeOdds, oddsWord } from '../src/engine/climb.js';

const load = (n) => JSON.parse(readFileSync(new URL(`../data/${n}.json`, import.meta.url)));
const data = Object.fromEntries(['regions', 'mountains', 'locations', 'births', 'careers', 'events'].map((n) => [n, load(n)]));
const engine = createEngine(data);
const quiet = createEngine({ ...data, events: data.events.filter((e) => e.kind === 'climb') });

const freeze = (o) => {
  if (o && typeof o === 'object') {
    Object.values(o).forEach(freeze);
    Object.freeze(o);
  }
  return o;
};
freeze(data);

// A healthy adult at the start of an uneventful year, with chosen overrides.
const ready = (over = {}, seed = 1) => ({
  ...quiet.beginYear(quiet.newLife({ seed })),
  location: 'sheffield', cash: 10000, weeks: 10, fitness: 70, experience: 0, kit: 4, ...over,
});

function playOut(s, choose = () => 0) {
  while (s.phase === 'climb') s = engine.chooseClimbCard(s, choose(s.climb.card));
  return s;
}

function script(seed) {
  let s = engine.newLife({ seed });
  for (let i = 0; i < 15 && s.phase !== 'dead'; i++) {
    s = engine.beginYear(s);
    if (s.phase === 'event') s = engine.chooseEvent(s, 0);
    if (s.weeks) s = engine.train(s);
    for (const p of data.mountains) {
      if (!engine.peakQuote(s, p.id, { season: 'summer' }).blockers.length) {
        s = playOut(engine.startClimb(s, p.id, { season: 'summer' }));
        break;
      }
    }
    if (s.phase !== 'dead') s = engine.endYear(s);
  }
  return s;
}

test('same seed and actions give the same life', () => {
  assert.deepEqual(script(42), script(42));
  assert.notDeepEqual(script(42), script(43));
});

test('actions do not mutate their input', () => {
  const born = freeze(engine.newLife({ seed: 3 }));
  freeze(engine.beginYear(born));
  const s = freeze(ready());
  engine.train(s);
  engine.overtime(s);
  engine.move(s, 'keswick');
  engine.endYear(s);
  engine.buyKit(freeze(ready({ kit: 0 })), 1);
  engine.startCourse(s, 'apprenticeship');
  const climbing = freeze(engine.startClimb(s, 'ben-nevis'));
  engine.chooseClimbCard(climbing, 0);
});

test('money: pay, tax, bills, interest and overtime', () => {
  const s = quiet.newLife({ seed: 5 });
  Object.assign(s, { career: 'electrician', location: 'glasgow', cash: -1000 });
  const y = quiet.beginYear(s);
  const pay = Math.round(28000 * 1.02);
  const tax = Math.round((pay - 12000) * 0.25);
  assert.deepEqual(y.lastYear, { pay, tax, rent: 6600, living: 9000, interest: 100, fee: 0, net: pay - tax - 6600 - 9000 - 100 });
  assert.equal(y.cash, -1000 + y.lastYear.net);
  assert.equal(engine.overtime(y).cash - y.cash, Math.round(pay * 0.025));
});

test('odds follow the formula, clamp and are worded', () => {
  const s = { fitness: 50, experience: 0, kit: 0 };
  const opts = { season: 'spring', route: 'standard', guide: false };
  assert.equal(computeOdds(s, 1, opts), 70);
  assert.equal(computeOdds(s, 1, { ...opts, season: 'summer' }), 75);
  assert.equal(computeOdds(s, 1, { ...opts, season: 'winter' }), 70 - 12 - 12);
  assert.equal(computeOdds(s, 3, opts), 70 - 38 - 24);
  assert.equal(computeOdds({ ...s, fitness: 20, kit: 4 }, 1, { ...opts, route: 'safe', guide: true }), 93);
  assert.equal(computeOdds(s, 5, { ...opts, season: 'winter' }), CONFIG.odds.min);
  assert.equal(computeOdds({ fitness: 100, experience: 100, kit: 4 }, 1, opts), CONFIG.odds.max);
  assert.deepEqual([80, 60, 40, 39].map(oddsWord), ['Likely', 'Fair', 'Risky', 'Daft']);
});

test('quote gives cost and weeks', () => {
  const q = engine.peakQuote(ready(), 'ben-nevis', { route: 'safe', guide: true });
  assert.equal(q.cost, CONFIG.climb.travel[q.distance] + 150 + 250);
  assert.equal(q.weeks, 3);
  assert.equal(engine.peakQuote(ready(), 'kinder-scout').distance, 0);
});

test('blockers stop the climb', () => {
  const has = (s, peak, re, opts) => {
    assert.ok(engine.peakQuote(s, peak, opts).blockers.some((b) => re.test(b)), String(re));
    assert.throws(() => engine.startClimb(s, peak, opts), GameError);
  };
  has(ready({ ticked: ['pen-y-fan'] }), 'pen-y-fan', /Already ticked/);
  has(ready({ weeks: 0 }), 'pen-y-fan', /free weeks/);
  has(ready({ cash: -2001 }), 'pen-y-fan', /debt/);
  has(ready(), 'inaccessible-pinnacle', /guide/);
  assert.deepEqual(engine.peakQuote(ready({ experience: 60 }), 'inaccessible-pinnacle').blockers, []);
  assert.throws(() => engine.train(engine.newLife({ seed: 1 })), /not started/);
});

test('a climb resolves to a recorded outcome, with the right number of cards', () => {
  for (let seed = 1; seed <= 60; seed++) {
    let s = engine.startClimb(ready({ experience: 70 }, seed), 'inaccessible-pinnacle', { guide: true });
    let cards = 0;
    const ids = [];
    while (s.phase === 'climb' && !s.climb.card.choices.every((c) => c.turnBack)) {
      ids.push(s.climb.card.id);
      cards++;
      s = engine.chooseClimbCard(s, 0);
    }
    assert.equal(cards, 4);
    assert.equal(new Set(ids).size, 4);
    assert.ok(['summit', 'turned-back', 'injured', 'dead'].includes(s.lastClimb.outcome));
    assert.equal(s.ticked.includes('inaccessible-pinnacle'), s.lastClimb.outcome === 'summit');
    assert.equal(s.climb, null);
  }
});

test('turning back is safe, costs the trip and teaches something', () => {
  const before = ready();
  let s = engine.startClimb(before, 'ben-nevis');
  s = engine.chooseClimbCard(s, s.climb.card.choices.findIndex((c) => c.turnBack));
  assert.equal(s.lastClimb.outcome, 'turned-back');
  assert.equal(s.phase, 'year');
  assert.ok(s.cash < before.cash);
  assert.equal(s.experience, 3);
  assert.equal(s.failures['ben-nevis'], 1);
});

test('death needs grade 3+, odds under 40 and pressing on', () => {
  assert.equal(canDie(2, 3, true), false);
  assert.equal(canDie(5, 40, true), false);
  assert.equal(canDie(5, 39, false), false);
  assert.equal(canDie(3, 39, true), true);
  const press = (card) => {
    const i = card.choices.findIndex((c) => c.pressOn);
    return i < 0 ? 0 : i;
  };
  let deaths = 0;
  for (let seed = 1; seed <= 600; seed++) {
    const low = playOut(engine.startClimb(ready({ fitness: 10, kit: 0 }, seed), 'liathach', { season: 'winter' }), press);
    if (low.phase === 'dead') {
      deaths++;
      assert.ok(low.lastClimb.odds < 40);
      assert.equal(engine.obituary(low).cause, 'mountain');
    }
    const easy = playOut(engine.startClimb(ready({ fitness: 0, kit: 0 }, seed), 'snowdon', { season: 'winter' }), press);
    assert.notEqual(easy.phase, 'dead');
    const prepared = playOut(engine.startClimb(ready({ fitness: 100, experience: 100 }, seed), 'ben-nevis', { guide: true }), press);
    assert.notEqual(prepared.phase, 'dead');
  }
  assert.ok(deaths > 0);
});

test('course leads to qualification and career', () => {
  let s = ready({ education: 0, career: 'warehouse' });
  assert.throws(() => engine.changeCareer(s, 'electrician'), GameError);
  assert.throws(() => engine.startCourse(s, 'degree'), GameError);
  s = quiet.startCourse(s, 'apprenticeship');
  for (let i = 0; i < 3; i++) {
    s = quiet.beginYear(quiet.endYear(s));
    assert.equal(s.lastYear.pay, 15000);
    assert.equal(s.weeks, 5);
  }
  s = quiet.beginYear(quiet.endYear(s));
  assert.equal(s.study, null);
  assert.ok(s.qualifications.includes('electrical'));
  assert.ok(quiet.availableCareers(s).some((c) => c.id === 'electrician'));
  assert.equal(quiet.changeCareer(s, 'electrician').career, 'electrician');
});

test('an heir inherits money, kit and the family list', () => {
  const dead = { ...ready({ cash: 10000, kit: 3, ticked: ['snowdon'] }), phase: 'dead', death: { cause: 'old-age', age: 80 } };
  const heir = engine.newHeir(dead, { seed: 9 });
  assert.equal(heir.cash, heir.birth.cash + 6000);
  assert.equal(heir.kit, 2);
  assert.equal(heir.experience, 10);
  assert.equal(heir.age, 18);
  assert.deepEqual(heir.ticked, ['snowdon']);
  assert.equal(heir.generation, 2);
  assert.equal(heir.ancestors.length, 1);
  assert.ok(engine.peakQuote(heir, 'snowdon').blockers.some((b) => /ticked/.test(b)));
  assert.equal(engine.newHeir({ ...dead, cash: -5000 }, { seed: 9 }).cash, heir.birth.cash);
});

test('a save round-trips mid-climb', () => {
  const s = engine.startClimb(ready(), 'liathach');
  const loaded = JSON.parse(JSON.stringify(s));
  assert.deepEqual(loaded, s);
  assert.deepEqual(playOut(loaded), playOut(s));
});

test('data references are all valid', () => {
  const ids = (list) => new Set(list.map((x) => x.id));
  for (const list of [data.mountains, data.locations, data.births, data.events, data.careers.careers, data.careers.courses]) {
    assert.equal(ids(list).size, list.length);
  }
  const regions = ids(data.regions);
  const places = ids(data.locations);
  const careers = ids(data.careers.careers);
  for (const r of data.regions) r.neighbours.forEach((n) => assert.ok(regions.has(n)));
  for (const x of [...data.mountains, ...data.locations]) assert.ok(regions.has(x.region), x.id);
  assert.equal(new Set(data.locations.map((l) => l.region)).size, regions.size);
  for (const b of data.births) if (b.places !== 'any') b.places.forEach((p) => assert.ok(places.has(p), `${b.id} ${p}`));
  const grants = new Set(data.careers.courses.map((c) => c.grants));
  for (const c of data.careers.careers) assert.ok(c.needs === null || grants.has(c.needs), c.id);
  for (const e of data.events) {
    e.when?.region?.forEach((r) => assert.ok(regions.has(r), e.id));
    e.when?.career?.forEach((c) => assert.ok(careers.has(c), e.id));
    e.when?.season?.forEach((x) => assert.ok(CONFIG.seasons.includes(x), e.id));
    if (e.kind === 'climb' && (e.when?.maxGrade ?? 5) >= 3) assert.ok(e.choices.some((c) => c.turnBack), e.id);
  }
});

test('heir text matches the relationship, and obituaries omit beaten failures', () => {
  const dead = { ...ready(), phase: 'dead', death: { age: 80, cause: 'old-age' }, ticked: ['pen-y-fan'], failures: { 'pen-y-fan': 3, tryfan: 1 } };
  for (const seed of [0, 1, 2, 3]) {
    const { relation, birth } = engine.newHeir(dead, { seed });
    assert.equal(birth.text.includes(`Your parent was ${dead.name}`), relation === 'child');
    assert.equal(birth.text.includes('Your parents'), relation !== 'child');
  }
  const { text } = engine.obituary(dead);
  assert.ok(!text.includes('Pen y Fan defeated'));
  assert.ok(text.includes('Tryfan defeated them once.'));
});

test('an ordinary 18-year-old has reasonable odds on a grade 1 walk', () => {
  const s = ready({ fitness: 46, kit: 0 });
  assert.ok(engine.peakQuote(s, 'pen-y-fan', { season: 'summer', route: 'standard', guide: false }).odds >= 60);
});
