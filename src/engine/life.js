// Birth, inheritance and the obituary.
import { CONFIG } from './config.js';
import { choosePeak } from './goal.js';
import { GameError, clone, find, pounds } from './util.js';
import { pick, randInt, random, weighted } from './rng.js';

// Fixed at birth and kept quiet.
function lifespan(s) {
  const d = CONFIG.death;
  for (let age = d.from; age < d.certain; age++) {
    if (random(s) < d.base * d.growth ** (age - d.curveFrom)) return age;
  }
  return d.certain;
}

// A new face; an heir keeps about half of the one before.
function face(s, family) {
  return Object.fromEntries(Object.entries(CONFIG.look).map(([part, n]) => {
    let fresh = randInt(s, 0, n - 1);
    const rare = CONFIG.rareHair;
    if (part === 'hair' && fresh === rare.style && random(s) > rare.keep) fresh = randInt(s, 0, rare.style - 1);
    return [part, family && random(s) < 0.5 ? family[part] : fresh];
  }));
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Two parents, both gone: who they were and what they left.
function fromParents(data, s, place) {
  const birth = weighted(s, data.births.filter((b) => b.places === 'any' || b.places.includes(place.id)));
  const cash = randInt(s, ...birth.cash);
  const surname = pick(s, CONFIG.names.last);
  const first = pick(s, CONFIG.names.parents);
  const second = pick(s, CONFIG.names.parents.filter((n) => n !== first));
  const line = pick(s, CONFIG.epitaphs);
  const other = pick(s, CONFIG.epitaphs.filter((l) => l !== line));
  return {
    surname, cash, taken: [first, second],
    birth: { id: birth.id, place: place.id, tier: birth.tier, cash, item: birth.item },
    stones: [{ name: `${first} ${surname}`, line }, { name: `${second} ${surname}`, line: other }],
    text: `${first} and ${second} ${birth.parents.replace('{place}', place.name)} They left you ${birth.item}.`,
  };
}

// One parent: the life just played.
function fromDead(data, dead) {
  const place = find(data.locations, dead.location, 'place');
  const cash = Math.floor(dead.cash * CONFIG.heir.cashShare);
  const climbed = dead.ticked.length - dead.inherited.length;
  return {
    surname: dead.name.split(' ').slice(1).join(' '), cash, taken: [dead.name.split(' ')[0]],
    birth: { ...dead.birth, place: place.id, cash, item: null },
    stones: [{ name: dead.name, line: `Climbed ${plural(climbed, 'mountain')}` }],
    text: `You are the child of ${dead.name}, who brought you up in ${place.name}. `
      + `They left you ${dead.gear ? 'their climbing gear and ' : ''}a list with ${plural(dead.ticked.length, 'mountain')} on it.`,
  };
}

function begin(data, seed, dead) {
  if (!Number.isFinite(seed)) throw new GameError('A new life needs a seed.');
  const s = { version: CONFIG.stateVersion, seed, rng: seed | 0 };
  const from = dead ? fromDead(data, dead) : fromParents(data, s, weighted(s, data.locations));
  const name = `${pick(s, CONFIG.names.first.filter((n) => !from.taken.includes(n)))} ${from.surname}`;

  Object.assign(s, {
    phase: 'hub',
    name,
    age: CONFIG.startAge,
    deathAge: lifespan(s),
    birth: from.birth,
    location: from.birth.place,
    cash: from.cash,
    career: pick(s, data.careers.careers.filter((c) => !c.training)).id,
    trained: [],
    gear: dead?.gear ?? false,
    ticked: [...(dead?.ticked ?? [])],
    inherited: [...(dead?.ticked ?? [])],
    seen: [],
    look: face(s, dead?.look),
    trip: null,
    challenge: null,
    summit: null,
    cutaway: null,
    death: null,
    generation: (dead?.generation ?? 0) + 1,
    ancestors: dead ? [...clone(dead.ancestors), { name: dead.name, age: dead.death.age, ticks: dead.ticked.length - dead.inherited.length }] : [],
    relation: dead ? 'child' : null,
  });

  // An unclimbed promise passes down; otherwise there is a new one.
  const kept = dead?.promise && !s.ticked.includes(dead.promise) ? dead.promise : null;
  s.promise = kept ?? choosePeak(data, s);
  s.goal = s.promise && { peakId: s.promise, from: 'parents' };
  const lines = data.promises?.[s.promise]?.[dead ? 'child' : 'parents'];
  s.origin = {
    kind: dead ? 'heir' : 'parents', stones: from.stones, place: from.birth.place, text: from.text,
    promiseText: lines?.length ? pick(s, lines) : '',
  };
  return s;
}

export const newLife = (data, { seed } = {}) => begin(data, seed);

export function newHeir(data, dead, { seed } = {}) {
  if (dead.phase !== 'dead') throw new GameError('Inheritance usually waits for a death.');
  return begin(data, seed, dead);
}

export function obituary(data, s) {
  if (s.phase !== 'dead') throw new GameError('It is too early for an obituary.');
  const own = s.ticked.filter((id) => !s.inherited.includes(id));
  const peaks = own.map((id) => find(data.mountains, id, 'mountain'));
  const job = find(data.careers.careers, s.career, 'job').name;
  const lines = [
    `${s.name} has died at home, aged ${s.death.age}.`,
    `They climbed ${own.length} ${own.length === 1 ? 'mountain' : 'mountains'}. Their last known position in employment was ${job.toLowerCase()}.`,
  ];
  if (peaks.length) {
    const best = peaks.reduce((a, b) => (b.grade > a.grade || (b.grade === a.grade && b.height > a.height) ? b : a));
    lines.push(`They would want it known that this included ${best.name}.`);
  }
  if (s.inherited.length) lines.push(`The family list stands at ${s.ticked.length}.`);
  lines.push(s.cash > 0 ? `They leave ${pounds(s.cash)}, which someone will want.` : 'They leave no money, which simplifies things.');

  return {
    headline: `${s.name}, ${s.death.age}`,
    name: s.name,
    age: s.death.age,
    ticks: own.length,
    familyTicks: s.ticked.length,
    lastJob: job,
    lines,
    text: lines.join(' '),
  };
}
