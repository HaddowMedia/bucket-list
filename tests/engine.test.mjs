import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEngine, CONFIG, GameError } from '../src/engine/index.js';
import { canDie, computeOdds, oddsWord } from '../src/engine/climb.js';
import { matches } from '../src/engine/cards.js';

const load = (n) => JSON.parse(readFileSync(new URL(`../data/${n}.json`, import.meta.url)));
const data = Object.fromEntries(['areas', 'mountains', 'locations', 'births', 'careers', 'events'].map((n) => [n, load(n)]));

// Fixed cards, so the rules are tested rather than whatever the content says today.
const climbCards = [1, 2, 3, 4].map((n) => ({
  id: `test-${n}`, kind: 'climb', text: 'A test.', when: {},
  choices: [
    { label: 'Carry on', result: 'On.', effects: { odds: 2 } },
    { label: 'Ignore it', result: 'On.', effects: { odds: -5 }, pressOn: true },
    { label: 'Turn back', result: 'Down.', turnBack: true },
  ],
}));
const lifeCard = { id: 'test-life', kind: 'life', text: 'Boiler.', when: {}, choices: [{ label: 'Pay', result: 'Paid.', effects: { cash: -100 } }] };
const engine = createEngine({ ...data, events: [...climbCards, lifeCard] });
const quiet = createEngine({ ...data, events: climbCards });

const freeze = (o) => {
  if (o && typeof o === 'object') {
    Object.values(o).forEach(freeze);
    Object.freeze(o);
  }
  return o;
};
freeze(data);

const ready = (over = {}, seed = 1) => ({
  ...quiet.newLife({ seed }),
  location: 'sheffield', career: 'warehouse', cash: 10000, weeks: 4, fitness: 70, experience: 0, kit: 4, ...over,
});

const pick = (flag) => (card) => Math.max(0, card.choices.findIndex((c) => c[flag]));
function playOut(s, choose = () => 0) {
  while (s.phase === 'climb') s = quiet.chooseClimbCard(s, choose(s.climb.card));
  return s;
}

function script(seed) {
  let s = engine.newLife({ seed });
  for (let i = 0; i < 40 && s.phase !== 'dead'; i++) {
    if (s.phase === 'event') s = engine.chooseEvent(s, 0);
    const goal = engine.suggestGoals(s).reach;
    if (goal && engine.peakQuote(s, goal).affordable) s = playOut(engine.startClimb(s, goal));
    else s = engine.liveYears(engine.setGoal(s, goal));
  }
  return s;
}

test('same seed and actions give the same life', () => {
  assert.deepEqual(script(42), script(42));
  assert.notDeepEqual(script(42), script(43));
});

test('actions do not mutate their input', () => {
  const s = freeze(ready({ kit: 0 }));
  engine.suggestGoals(s);
  engine.peakQuote(s, 'everest');
  engine.liveYears(engine.setGoal(s, 'fuji'));
  engine.setLifestyle(s, 'graft');
  engine.buyKit(s, 1);
  engine.move(s, 'keswick');
  engine.startCourse(s, 'apprenticeship');
  engine.changeCareer(s, 'care-assistant');
  engine.chooseClimbCard(freeze(engine.startClimb(s, 'ben-nevis')), 0);
});

test('a new life starts in the hub, paid, with a first mountain ready', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const s = engine.newLife({ seed });
    assert.equal(s.phase, 'hub');
    assert.equal(s.age, 18);
    assert.equal(s.cash, s.birth.cash + s.lastYear.net);
    const { reach, stretch, dream } = engine.suggestGoals(s);
    const q = engine.peakQuote(s, reach);
    assert.ok(q.affordable && q.odds >= 55, `seed ${seed}: ${reach} ${q.odds}`);
    assert.equal(new Set([reach, stretch, dream]).size, 3);
    assert.ok(data.mountains.find((m) => m.id === dream).grade >= 5);
  }
});

test('suggestions skip ticked peaks and run out', () => {
  const all = data.mountains.map((m) => m.id);
  const nearly = ready({ ticked: all.filter((id) => id !== 'everest') });
  assert.deepEqual(Object.values(engine.suggestGoals(nearly)).filter(Boolean), ['everest']);
  assert.deepEqual(engine.suggestGoals(ready({ ticked: all })), { reach: null, stretch: null, dream: null });
});

test('the price is list price, plus unpaid weeks, plus a guide', () => {
  const s = ready();
  const weekly = Math.round((s.lastYear.pay - s.lastYear.tax) / 52);
  const q = engine.peakQuote(s, 'everest');
  assert.equal(q.unpaid, (9 - 4) * weekly);
  assert.equal(q.cost, 48000 + q.unpaid);
  assert.equal(q.guideFee, 0);
  assert.equal(q.guideIncluded, true);
  assert.equal(engine.peakQuote(s, 'ben-nevis', { guide: true }).cost, 130 + CONFIG.climb.guideFee[2]);
  assert.equal(q.affordable, false);
  assert.ok(q.yearsToAfford > 1);
  assert.equal(engine.peakQuote(ready({ career: 'kitchen-porter', location: 'kensington', cash: -25000 }), 'everest').yearsToAfford, null);
});

test('a trip uses up leave: bigger summits cost more years before the next', () => {
  const big = playOut(quiet.startClimb(ready({ cash: 90000, fitness: 100, experience: 100, seed: 1 }), 'kilimanjaro', { guide: true }));
  assert.equal(quiet.peakQuote(big, 'arthurs-seat').restYears, big.lastClimb.outcome === 'summit' ? CONFIG.climb.restYears[3] : CONFIG.climb.restAfterFailure);
  const s = playOut(engine.startClimb(ready(), 'pen-y-fan'));
  const q = engine.peakQuote(s, 'arthurs-seat');
  assert.equal(q.affordable, false);
  assert.equal(q.yearsToAfford, 1);
  assert.throws(() => engine.startClimb(s, 'arthurs-seat'), /more leave/);
  const next = quiet.liveYears(quiet.setGoal(s, 'arthurs-seat'));
  assert.equal(next.passed.reason, 'ready');
  assert.equal(next.age, 19);
});

test('living the years stops when the goal is affordable, and reports what passed', () => {
  const s = ready({ cash: 0 });
  const q = quiet.peakQuote(s, 'kilimanjaro');
  const after = quiet.liveYears(quiet.setGoal(s, 'kilimanjaro'));
  assert.equal(after.passed.reason, 'ready');
  assert.equal(after.passed.from, 18);
  assert.equal(after.passed.to - 18, q.yearsToAfford);
  assert.equal(after.passed.years.length, q.yearsToAfford);
  assert.equal(after.passed.saved, after.cash);
  assert.ok(quiet.peakQuote(after, 'kilimanjaro').affordable);
  assert.equal(quiet.liveYears(s).passed.reason, 'limit');
  assert.equal(quiet.liveYears(s, { years: 3 }).age, 21);
});

test('events interrupt, never two years running', () => {
  let s = ready();
  let last = -9;
  let events = 0;
  while (s.phase !== 'dead') {
    s = engine.liveYears(s);
    if (s.phase === 'event') {
      assert.equal(s.passed.reason, 'event');
      assert.ok(s.age - last >= 2);
      last = s.age;
      events++;
      assert.throws(() => engine.liveYears(s), GameError);
      s = engine.chooseEvent(s, 0);
    }
  }
  assert.ok(events > 5);
  assert.equal(s.passed.reason, 'dead');
  assert.equal(engine.obituary(s).cause, 'old-age');
});

test('lifestyle trades money for fitness', () => {
  const run = (style) => quiet.liveYears(quiet.setLifestyle(ready(), style), { years: 8 });
  const [graft, steady, train] = ['graft', 'steady', 'train'].map(run);
  assert.ok(graft.cash > steady.cash && steady.cash > train.cash);
  assert.ok(graft.fitness < steady.fitness && steady.fitness < train.fitness);
});

test('pay, tax, bills, and retirement on a modest pension', () => {
  const s = quiet.liveYears(ready({ career: 'electrician', location: 'glasgow', cash: 0 }), { years: 1 });
  const pay = Math.round(28000 * 1.02);
  assert.equal(s.lastYear.pay, pay);
  assert.equal(s.lastYear.tax, Math.round((pay - 12000) * 0.25));
  assert.equal(s.lastYear.rent, 6600);
  assert.equal(s.cash, s.lastYear.net);
  const old = quiet.liveYears(ready({ age: 66, career: 'doctor' }), { years: 1 });
  assert.equal(old.lastYear.retired, true);
  assert.ok(old.lastYear.pay < 60000);
  assert.equal(old.weeks, CONFIG.climb.retiredWeeks);
  assert.deepEqual(quiet.availableCareers(old), []);
});

test('money set aside for a mountain is not spilled', () => {
  const s = ready({ cash: 55000 });
  assert.ok(quiet.liveYears(s, { years: 1 }).lastYear.spill > 0);
  assert.equal(quiet.liveYears(quiet.setGoal(s, 'everest'), { years: 1 }).lastYear.spill, 0);
});

test('odds follow grade, kit, season, guide and knees', () => {
  const s = { fitness: 50, experience: 0, kit: 0, age: 18 };
  assert.equal(computeOdds(s, 1), 75);
  assert.equal(computeOdds(s, 1, { season: 'spring' }), 70);
  assert.equal(computeOdds(s, 1, { season: 'winter' }), 70 - 12 - 12);
  assert.equal(computeOdds(s, 1, { season: 'winter', seasonal: false }), 70);
  assert.equal(computeOdds({ ...s, age: 65 }, 1), 65);
  assert.equal(computeOdds(s, 6), CONFIG.odds.min);
  assert.equal(computeOdds({ fitness: 100, experience: 100, kit: 4, age: 18 }, 1), CONFIG.odds.max);
  assert.deepEqual([80, 60, 40, 39].map(oddsWord), ['Likely', 'Fair', 'Risky', 'Daft']);
});

test('a climb goes by stages and records an outcome', () => {
  for (let seed = 1; seed <= 40; seed++) {
    let s = engine.startClimb(ready({ experience: 70, cash: 90000 }, seed), 'everest');
    assert.equal(s.climb.stages, CONFIG.climb.stages[6]);
    let stage = 0;
    while (s.phase === 'climb') {
      assert.equal(s.climb.stage, ++stage);
      const before = s.climb.odds;
      const next = engine.chooseClimbCard(s, 0);
      if (next.phase === 'climb') assert.equal(next.climb.lastChange, next.climb.odds - before);
      s = next;
    }
    assert.equal(stage, CONFIG.climb.stages[6]);
    assert.equal(s.phase === 'dead' ? 'dead' : 'hub', s.phase);
    assert.equal(s.ticked.includes('everest'), s.lastClimb.outcome === 'summit');
    assert.ok(s.lastClimb.cost >= 48000);
  }
});

test('climbs work when no card fits', () => {
  const bare = createEngine({ ...data, events: [] });
  const s = bare.startClimb(ready(), 'ben-nevis');
  assert.equal(s.phase, 'hub');
  assert.ok(s.lastClimb.outcome);
});

test('cards match setting, area and mountain', () => {
  const s = ready();
  const context = { setting: 'ice', area: 'europe', peakId: 'eiger', grade: 5, season: 'summer' };
  const card = (when) => ({ when });
  assert.ok(matches(card({ setting: ['ice'], area: ['europe'], peak: ['eiger'] }), s, context));
  assert.ok(!matches(card({ setting: ['jungle'] }), s, context));
  assert.ok(!matches(card({ area: ['uk'] }), s, context));
  assert.ok(!matches(card({ peak: ['k2'] }), s, context));
});

test('turning back is safe, costs the trip and teaches something', () => {
  const s = playOut(engine.startClimb(ready(), 'ben-nevis'), pick('turnBack'));
  assert.equal(s.lastClimb.outcome, 'turned-back');
  assert.equal(s.cash, 10000 - 130);
  assert.equal(s.experience, 2);
  assert.equal(s.failures['ben-nevis'], 1);
});

test('death needs grade 3+, odds under 40 and pressing on', () => {
  assert.equal(canDie(2, 3, true), false);
  assert.equal(canDie(5, 40, true), false);
  assert.equal(canDie(5, 39, false), false);
  assert.equal(canDie(3, 39, true), true);
  let deaths = 0;
  for (let seed = 1; seed <= 500; seed++) {
    const low = playOut(engine.startClimb(ready({ fitness: 10, kit: 0 }, seed), 'eiger', { season: 'winter' }), pick('pressOn'));
    if (low.phase === 'dead') {
      deaths++;
      assert.equal(engine.obituary(low).cause, 'mountain');
    }
    const easy = playOut(engine.startClimb(ready({ fitness: 0, kit: 0 }, seed), 'snowdon', { season: 'winter' }), pick('pressOn'));
    assert.notEqual(easy.phase, 'dead');
  }
  assert.ok(deaths > 0);
});

test('blockers and illegal actions', () => {
  const s = ready({ ticked: ['pen-y-fan'] });
  assert.match(engine.peakQuote(s, 'pen-y-fan').blockers[0], /Already ticked/);
  assert.throws(() => engine.startClimb(s, 'pen-y-fan'), GameError);
  assert.throws(() => engine.setGoal(s, 'pen-y-fan'), GameError);
  assert.throws(() => engine.startClimb(ready({ cash: 0 }), 'ben-nevis'), /do not have it/);
  assert.throws(() => engine.setLifestyle(s, 'nap'), GameError);
});

test('course leads to qualification and career', () => {
  let s = ready({ education: 0 });
  assert.throws(() => quiet.changeCareer(s, 'electrician'), GameError);
  assert.throws(() => quiet.startCourse(s, 'degree'), GameError);
  s = quiet.startCourse(s, 'apprenticeship');
  for (let i = 0; i < 3; i++) {
    s = quiet.liveYears(s, { years: 1 });
    assert.equal(s.lastYear.pay, 15000);
  }
  s = quiet.liveYears(s, { years: 1 });
  assert.equal(s.study, null);
  assert.ok(s.passed.notes.some((n) => /passed/.test(n)));
  assert.equal(quiet.changeCareer(s, 'electrician').career, 'electrician');
});

test('an heir inherits money, kit, experience and the family list', () => {
  const dead = { ...ready({ cash: 10000, kit: 3, experience: 90, ticked: ['snowdon'] }), phase: 'dead', death: { cause: 'old-age', age: 80 } };
  const heir = engine.newHeir(dead, { seed: 9 });
  assert.equal(heir.phase, 'hub');
  assert.equal(heir.cash, heir.birth.cash + 6000 + heir.lastYear.net);
  assert.equal(heir.kit, 2);
  assert.equal(heir.experience, Math.round(90 * CONFIG.heir.experienceShare));
  assert.deepEqual(heir.ticked, ['snowdon']);
  assert.equal(heir.generation, 2);
  assert.equal(heir.ancestors.length, 1);
});

test('a save round-trips mid-climb', () => {
  const s = engine.startClimb(ready(), 'matterhorn', {});
  const loaded = JSON.parse(JSON.stringify(s));
  assert.deepEqual(loaded, s);
  assert.deepEqual(playOut(loaded), playOut(s));
});

test('data references are all valid', () => {
  const ids = (list) => new Set(list.map((x) => x.id));
  for (const list of [data.areas, data.mountains, data.locations, data.births, data.events, data.careers.careers, data.careers.courses]) {
    assert.equal(ids(list).size, list.length);
  }
  const areas = ids(data.areas);
  const places = ids(data.locations);
  const peaks = ids(data.mountains);
  for (const m of data.mountains) assert.ok(areas.has(m.area) && CONFIG.odds.need[m.grade] !== undefined, m.id);
  for (const l of data.locations) assert.ok(l.hills >= 0 && l.hills <= 3, l.id);
  for (const b of data.births) if (b.places !== 'any') b.places.forEach((p) => assert.ok(places.has(p), `${b.id} ${p}`));
  const grants = new Set(data.careers.courses.map((c) => c.grants));
  for (const c of data.careers.careers) assert.ok(c.needs === null || grants.has(c.needs), c.id);
  for (const e of data.events) {
    e.when?.area?.forEach((a) => assert.ok(areas.has(a), e.id));
    e.when?.peak?.forEach((p) => assert.ok(peaks.has(p), `${e.id} ${p}`));
  }
});
