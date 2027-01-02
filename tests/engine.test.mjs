import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEngine, CONFIG, GameError } from '../src/engine/index.js';
import { saving } from '../src/engine/rules.js';
import { pounds } from '../src/engine/util.js';

const load = (n) => JSON.parse(readFileSync(new URL(`../data/${n}.json`, import.meta.url)));
const data = Object.fromEntries(['areas', 'mountains', 'locations', 'professions', 'parents', 'events', 'promises'].map((n) => [n, load(n)]));

// Fixed stories, so the rules are tested rather than whatever the content says today.
const challenge = { id: 'c', when: {}, kind: 'timing', text: 'A ridge.', result: 'Along the ridge to the top.' };
const life = [1, 2, 3].map((n) => ({ id: `l${n}`, when: {}, text: `Event ${n}.`, cash: n === 1 ? -500 : 0 }));
const work = Object.fromEntries(data.professions.map((c) => [c.id, [`${c.id} A, {years} years.`, `${c.id} B.`]]));
const events = { challenges: [challenge], work, retired: ['Retired A.', 'Retired B.'], life };
const parents = Object.fromEntries(data.professions.map((p) => [p.id, { lines: [`did ${p.id}.`], items: [`a ${p.id} badge`] }]));
const promises = Object.fromEntries(data.mountains.filter((m) => m.grade >= 5).map((m) => [m.id, { parents: [`They missed ${m.id}.`], child: [`Missed ${m.id}.`] }]));
const fixed = { ...data, parents, promises };
const engine = createEngine({ ...fixed, events });
const quiet = createEngine({ ...fixed, events: { ...events, life: [] } });

const freeze = (o) => {
  if (o && typeof o === 'object') {
    Object.values(o).forEach(freeze);
    Object.freeze(o);
  }
  return o;
};
freeze(data);

const born = (over = {}, seed = 1) => {
  const s = quiet.newLife({ seed });
  return { ...s, phase: 'hub', choices: null, location: 'sheffield', profession: 'driving', rung: 0, cash: 10000, deathAge: 90, ...over };
};
const trade = (id) => data.professions.find((p) => p.id === id);
const peak = (id) => data.mountains.find((m) => m.id === id);
const grade = (g, n) => data.mountains.filter((m) => m.grade === g).slice(0, n).map((m) => m.id);

function script(seed) {
  let s = engine.newLife({ seed });
  for (let i = 0; i < 300 && s.phase !== 'dead'; i++) {
    if (s.phase === 'choose') s = engine.chooseProfession(s, s.choices[seed % 2].professionId);
    else if (s.phase === 'challenge') s = engine.finishChallenge(s, 1);
    else if (s.phase === 'summit' || s.phase === 'cutaway') s = engine.continue(s);
    else if (engine.promotion(s)?.affordable) s = engine.promote(s);
    else {
      const id = engine.suggestGoals(s)[0]?.peakId;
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
  engine.path(s);
  engine.job(s);
  engine.promotion(s);
  engine.go(s, 'ben-nevis');
  engine.promote(s);
  engine.restYear(s);
});

test('every life starts at two graves with a promise and a mountain to climb', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const born = engine.newLife({ seed });
    assert.equal(born.phase, 'choose');
    assert.equal(born.cash, born.birth.cash);
    assert.deepEqual(born.choices.map((c) => c.shape).sort(), ['slow', 'steady']);
    assert.deepEqual(born.choices.map((c) => c.parent), born.origin.stones.map((x) => x.name.split(' ')[0]));
    const left = (i) => born.choices.reduce((n, c) => n + trade(c.professionId).left[i], 0);
    assert.ok(born.cash >= left(0) && born.cash <= left(1));
    const s = engine.chooseProfession(born, born.choices[seed % 2].professionId);
    assert.deepEqual([s.phase, s.rung, s.choices, s.profession], ['hub', 0, null, born.choices[seed % 2].professionId]);
    assert.ok(s.deathAge >= CONFIG.death.from && s.deathAge <= CONFIG.death.certain);
    assert.equal(s.origin.kind, 'parents');
    assert.equal(s.origin.stones.length, 2);
    const surname = s.name.split(' ').slice(1).join(' ');
    const [a, b] = s.origin.stones.map((x) => x.name.split(' '));
    assert.deepEqual([a.slice(1).join(' '), b.slice(1).join(' ')], [surname, surname]);
    assert.ok(a[0] !== b[0] && s.origin.stones.every((x) => x.line && !/\d/.test(x.line)));
    const [one, two] = born.choices.map((c) => c.professionId);
    assert.ok(s.origin.text.startsWith(`${a[0]} did ${one}. ${b[0]} did ${two}. They left you a `) && s.origin.text.endsWith(' badge.'));
    assert.ok(CONFIG.dreams[s.promise]);
    assert.deepEqual(s.goal, { peakId: s.promise, from: 'parents' });
    assert.equal(s.origin.promiseText, `They missed ${s.promise}.`);
    const cards = engine.suggestGoals(s);
    assert.equal(new Set(cards.map((c) => c.peakId)).size, 3);
    assert.ok(cards.every((c) => c.quote.status === 'ok'));
    assert.ok(cards.some((c) => c.step && c.peakId !== s.promise));
    assert.ok(cards.some((c) => c.quote.years === 0), `seed ${seed}`);
    assert.ok(engine.promotion(s));
  }
});

test('the path is a ladder with one plain next step', () => {
  const s = born({ goal: { peakId: 'everest', from: 'parents' } });
  const start = quiet.path(s);
  assert.deepEqual([start.status, start.next, start.cost, start.closes], ['climbing', 'Climb 2 more hikes', peak('everest').price + CONFIG.climb.gearPrice, CONFIG.climb.closes[6]]);
  assert.deepEqual(start.steps.map((x) => [x.grade, x.need, x.done]), [[2, 2, 0], [3, 2, 0], [4, 2, 0], [5, 2, 0]]);
  assert.equal(quiet.path({ ...s, ticked: [...grade(2, 2), ...grade(3, 1)] }).next, 'Climb 1 more trek');
  const top = { ...s, ticked: grade(5, 2) };
  assert.equal(quiet.path(top).next, `Save ${pounds(peak('everest').price + CONFIG.climb.gearPrice - 10000)} more`);
  assert.equal(quiet.path({ ...top, cash: 90000 }).status, 'ready');
  assert.equal(quiet.path({ ...s, goal: null }).status, 'none');
});

test('a climbed or closed goal gives way to one of your own', () => {
  const s = born({ cash: 90000, gear: true, ticked: grade(5, 2), promise: 'everest', goal: { peakId: 'everest', from: 'parents' } });
  let up = quiet.go(s, 'everest');
  if (up.phase === 'cutaway') up = quiet.continue(up);
  up = quiet.finishChallenge(up, 0);
  assert.equal(up.goal.from, 'own');
  assert.ok(!up.ticked.includes(up.goal.peakId));
  assert.equal(up.promise, 'everest');
  const late = quiet.restYear({ ...s, age: CONFIG.climb.closes[6] - 1 });
  assert.equal(late.goal.from, 'own');
  assert.ok(data.mountains.find((m) => m.id === late.goal.peakId).grade < 6);
});

test('whichever the pair and the place, steady starts well ahead and slow ends well ahead', () => {
  const of = (shape) => data.professions.filter((p) => p.shape === shape);
  assert.deepEqual([of('steady').length, of('slow').length], [7, 7]);
  for (const { id: location } of data.locations) {
    for (const a of of('steady')) {
      for (const b of of('slow')) {
        const at = (p, rung) => saving(data, { location }, rung, CONFIG.startAge, p.id);
        assert.ok(at(a, 0) - at(b, 0) >= 1000, `${location}: ${a.id} ${at(a, 0)} against ${b.id} ${at(b, 0)} at the start`);
        assert.ok(at(b, 2) - at(a, 2) >= 2000, `${location}: ${b.id} ${at(b, 2)} against ${a.id} ${at(a, 2)} at the top`);
      }
    }
    for (const p of data.professions) {
      const [x, y, z] = [0, 1, 2].map((rung) => saving(data, { location }, rung, CONFIG.startAge, p.id));
      assert.ok(x < y && y < z, `${location}: ${p.id} ${x} ${y} ${z}`);
    }
  }
});

test('the choice says what each trade saves and what the training takes', () => {
  const s = quiet.newLife({ seed: 5 });
  for (const c of s.choices) {
    const { rungs } = trade(c.professionId);
    assert.deepEqual([c.name, c.first, c.top], [trade(c.professionId).name, rungs[0].name, rungs[2].name]);
    assert.deepEqual([c.years, c.cost], [rungs[1].years + rungs[2].years, rungs[1].cost + rungs[2].cost]);
    assert.equal(c.savesNow, saving(data, quiet.chooseProfession(s, c.professionId)));
    assert.equal(c.savesTop, saving(data, s, 2, CONFIG.startAge, c.professionId));
  }
  assert.throws(() => quiet.chooseProfession(s, 'piracy'), GameError);
  assert.throws(() => quiet.chooseProfession(born(), 'driving'), GameError);
});

test('a step up costs money and years without saving, and then saves more', () => {
  const s = born();
  const [, next] = trade('driving').rungs;
  const offer = quiet.promotion(s);
  assert.deepEqual([offer.name, offer.years, offer.cost, offer.affordable], [next.name, next.years, next.cost, true]);
  assert.equal(offer.gain, offer.saves - quiet.job(s).saves);
  const up = quiet.promote(s);
  assert.deepEqual([up.phase, up.rung, up.age, up.cash], ['cutaway', 1, 18 + next.years, 10000 - next.cost]);
  assert.deepEqual([up.cutaway.kind, up.cutaway.job], ['training', next.name]);
  assert.deepEqual(quiet.job(up), { name: next.name, saves: offer.saves });
  assert.throws(() => quiet.promote(born({ cash: 0 })), GameError);
  assert.equal(quiet.promotion(born({ rung: 2 })), null);
  assert.equal(quiet.promotion(born({ age: 66 })), null);
  assert.equal(quiet.promotion(born({ age: 62 })), null, 'too late to pay for itself');
  assert.throws(() => quiet.promote(born({ rung: 2 })), GameError);
});

test('an affordable easy mountain is climbed at once', () => {
  const s = born();
  assert.equal(quiet.quote(s, 'ben-nevis').years, 0);
  const up = quiet.go(s, 'ben-nevis');
  assert.deepEqual([up.phase, up.age, up.cash, up.summit.years, up.summit.slips], ['summit', 18, 10000 - 130, 0, 0]);
});

test('years are the longer of preparation and saving up, and are told in a cutaway', () => {
  const poor = born({ cash: 0 });
  const q = quiet.quote(poor, 'kosciuszko');
  assert.equal(q.years, Math.ceil(peak('kosciuszko').price / saving(data, poor)));
  const wait = quiet.go(poor, 'kosciuszko');
  const c = wait.cutaway;
  assert.deepEqual([wait.phase, c.kind, c.peakId, c.from, c.to, c.cashFrom], ['cutaway', 'before', 'kosciuszko', 18, 18 + q.years, 0]);
  assert.equal(c.cashTo, q.years * saving(data, poor));
  assert.equal(c.lines.length, 1);
  const up = quiet.continue(wait);
  assert.deepEqual([up.phase, up.cash, up.summit.years], ['summit', c.cashTo - peak('kosciuszko').price, q.years]);
});

test('two ordinary years follow every summit', () => {
  const after = quiet.continue(quiet.go(born(), 'ben-nevis'));
  const c = after.cutaway;
  assert.deepEqual([c.kind, c.peakId, c.from, c.to], ['after', 'ben-nevis', 18, 18 + CONFIG.climb.restYears]);
  assert.equal(c.cashTo, c.cashFrom + 2 * saving(data, born()));
  assert.match(c.lines[0].text, /^driving/);
  const hub = quiet.continue(after);
  assert.deepEqual([hub.phase, hub.cutaway], ['hub', null]);
});

test('life lines move money, birthdays are marked, and nothing repeats early', () => {
  let s = born();
  const seen = [];
  const work = [];
  const ages = [];
  for (const m of data.mountains.filter((x) => x.grade <= 2)) {
    if (s.phase === 'dead' || engine.quote(s, m.id).status !== 'ok') break;
    s = engine.go(s, m.id);
    if (s.phase === 'cutaway') s = engine.continue(s);
    s = engine.continue(s);
    if (s.phase === 'dead') break;
    const c = s.cutaway;
    const lines = c.lines.filter((l) => l.text.startsWith('Event'));
    assert.ok(lines.length <= CONFIG.story.lifeLines);
    assert.equal(c.cashTo - c.cashFrom, (c.to - c.from) * saving(data, s) + lines.reduce((n, l) => n + (l.cash ?? 0), 0));
    seen.push(...lines.map((l) => l.text));
    work.push(c.lines[0].text.slice(0, 11));
    ages.push(...c.lines.filter((l) => /You turned/.test(l.text)).map((l) => l.text));
    s = engine.continue(s);
  }
  assert.equal(new Set(seen.slice(0, 3)).size, 3);
  assert.equal(new Set(work.slice(0, 2)).size, 2);
  assert.ok(ages.includes('You turned 30.'));
});

test('retired, part of the savings goes each year', () => {
  const s = born({ age: 70, cash: 20000 });
  const old = quiet.restYear(s);
  assert.equal(old.cash, Math.round(20000 * (1 - CONFIG.money.retiredDrawdown)) + CONFIG.money.pensionSaving);
});

test('gear is bought once, only from grade 4', () => {
  const s = born({ cash: 90000, ticked: grade(3, 2) });
  assert.equal(quiet.quote(s, 'ben-nevis').gear, 0);
  const q = quiet.quote(s, 'mont-blanc');
  assert.deepEqual([q.price, q.gear, q.cost], [peak('mont-blanc').price, CONFIG.climb.gearPrice, peak('mont-blanc').price + CONFIG.climb.gearPrice]);
  const wait = quiet.go(s, 'mont-blanc');
  const up = quiet.continue(wait);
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

test('only grade 4 and up have a challenge, and a slip costs a year', () => {
  assert.equal(quiet.go(born({ ticked: grade(2, 2) }), 'kilimanjaro').phase, 'summit');
  const s = born({ cash: 90000, ticked: grade(3, 2), gear: true });
  const wait = quiet.go(s, 'mont-blanc');
  assert.equal(wait.cutaway.to, 18 + CONFIG.climb.years[4]);
  const at = quiet.continue(wait);
  assert.equal(at.phase, 'challenge');
  assert.deepEqual([at.challenge.peakId, at.challenge.kind, at.challenge.moves], ['mont-blanc', 'timing', 2]);
  const clean = quiet.finishChallenge(at, 0);
  const slipped = quiet.finishChallenge(at, 2);
  assert.deepEqual([clean.phase, clean.age, slipped.age], ['summit', at.age, at.age + 2]);
  assert.deepEqual([slipped.summit.slips, slipped.summit.result], [2, challenge.result]);
  assert.equal(slipped.summit.firstInArea, !data.mountains.some((m) => m.area === 'europe' && at.ticked.includes(m.id)));
  assert.equal(quiet.finishChallenge({ ...at, deathAge: at.age + 1 }, 1).phase, 'dead');
  assert.throws(() => quiet.finishChallenge(at, 3), GameError);
  assert.equal(CONFIG.climb.challengeMoves[6], 4);
});

test('any stretch of years can be the last', () => {
  assert.equal(quiet.continue(quiet.go(born({ deathAge: 19 }), 'ben-nevis')).phase, 'dead');
  assert.equal(quiet.go(born({ deathAge: 19, cash: 0 }), 'fuji').phase, 'dead');
  assert.equal(quiet.promote(born({ deathAge: 19 })).phase, 'dead');
});

test('a face is set at birth and heirs keep some of it', () => {
  const s = born();
  for (const [part, n] of Object.entries(CONFIG.look)) assert.ok(s.look[part] >= 0 && s.look[part] < n, part);
  const dead = { ...s, phase: 'dead', death: { age: 80 } };
  let same = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const heir = quiet.newHeir(dead, { seed });
    same += Object.keys(CONFIG.look).filter((k) => heir.look[k] === s.look[k]).length;
  }
  const share = same / (200 * Object.keys(CONFIG.look).length);
  assert.ok(share > 0.45 && share < 0.65, String(share));
});

test('death is old age, then the child at one grave', () => {
  const dead = quiet.restYear(born({ age: 79, deathAge: 80, cash: 10000, gear: true, ticked: ['snowdon'], promise: 'k2' }));
  assert.equal(dead.phase, 'dead');
  assert.match(quiet.obituary(dead).text, /aged 80/);
  const heir = quiet.newHeir(dead, { seed: 9 });
  assert.equal(heir.cash, Math.floor(dead.cash * CONFIG.heir.cashShare));
  assert.deepEqual(heir.choices.map((c) => [c.professionId === 'driving', c.parent, c.shape]), [[true, dead.name.split(' ')[0], 'steady'], [false, null, 'slow']]);
  assert.equal(quiet.chooseProfession(heir, heir.choices[0].professionId).rung, 0);
  assert.deepEqual([heir.phase, heir.gear, heir.generation, heir.ancestors.length, heir.relation], ['choose', true, 2, 1, 'child']);
  assert.deepEqual(heir.ticked, ['snowdon']);
  assert.deepEqual([heir.origin.kind, heir.origin.stones], ['heir', [{ name: dead.name, line: 'Climbed 1 mountain' }]]);
  assert.match(heir.origin.text, /^You are the child of /);
  assert.deepEqual([heir.promise, heir.origin.promiseText], ['k2', 'Missed k2.']);
  const next = quiet.newHeir({ ...dead, ticked: ['snowdon', 'k2'] }, { seed: 9 });
  assert.notEqual(next.promise, 'k2');
  assert.ok(!next.ticked.includes(next.promise));
});

test('a save round-trips mid-trip', () => {
  const s = quiet.go(born({ cash: 0 }), 'fuji');
  const loaded = JSON.parse(JSON.stringify(s));
  assert.deepEqual(loaded, s);
  assert.deepEqual(quiet.continue(loaded), quiet.continue(s));
});

test('data references are all valid', () => {
  const ids = (list) => new Set(list.map((x) => x.id));
  for (const list of [data.mountains, data.locations, data.professions]) assert.equal(ids(list).size, list.length);
  for (const p of data.professions) assert.ok(data.parents[p.id]?.lines.length && data.parents[p.id].items.length, p.id);
  for (const m of data.mountains) assert.ok(CONFIG.climb.years[m.grade] >= 0, m.id);
  // The real cards: every serious mountain has a challenge, every trade has work lines.
  const real = createEngine(data);
  for (const m of data.mountains.filter((x) => x.grade >= 4)) {
    const s = born({ cash: 200000, ticked: [...grade(3, 2), ...grade(4, 2), ...grade(5, 2)].filter((id) => id !== m.id) });
    let up = real.go(s, m.id);
    if (up.phase === 'cutaway') up = real.continue(up);
    assert.equal(up.phase, 'challenge', m.id);
  }
  for (const c of data.professions) assert.ok(data.events.work[c.id]?.length, c.id);
  for (const id of Object.keys(CONFIG.dreams)) assert.ok(peak(id).grade >= 5, id);
});
