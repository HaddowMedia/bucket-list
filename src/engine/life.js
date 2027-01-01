// Birth, inheritance and the obituary.
import { CONFIG } from './config.js';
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

export function newLife(data, { seed, family } = {}) {
  if (!Number.isFinite(seed)) throw new GameError('A new life needs a seed.');
  const s = { version: CONFIG.stateVersion, seed, rng: seed | 0 };
  const place = weighted(s, data.locations);
  const birth = weighted(s, data.births.filter((b) => b.places === 'any' || b.places.includes(place.id)));
  const cash = randInt(s, ...birth.cash);
  const name = `${pick(s, CONFIG.names.first)} ${family?.surname ?? pick(s, CONFIG.names.last)}`;
  const own = `${pounds(cash)} and ${birth.item}`;
  const inherited = family?.cash ?? 0;
  const list = inherited > 0 ? `${pounds(inherited)} after tax, and a list` : 'no money, and a list';
  let text = `You were born in ${place.name}. Your parents ${birth.parents}. They have left you ${own}.`;
  if (family?.relation === 'child') {
    text = `You were born in ${place.name}. Your parent was ${family.from}, who has left you ${list}. The other side of the family has contributed ${own}.`;
  } else if (family) {
    text += ` ${family.from}, your ${family.relation === 'godchild' ? 'godparent' : "parent's sibling"}, has left you ${list}.`;
  }

  return Object.assign(s, {
    phase: 'hub',
    name,
    age: CONFIG.startAge,
    deathAge: lifespan(s),
    birth: { id: birth.id, place: place.id, tier: birth.tier, cash, item: birth.item, text },
    location: place.id,
    cash: cash + inherited,
    career: pick(s, data.careers.careers.filter((c) => !c.training)).id,
    trained: [],
    gear: family?.gear ?? false,
    ticked: [...(family?.ticked ?? [])],
    inherited: [...(family?.ticked ?? [])],
    seen: [],
    look: face(s, family?.look),
    trip: null,
    challenge: null,
    summit: null,
    cutaway: null,
    death: null,
    generation: family?.generation ?? 1,
    ancestors: clone(family?.ancestors ?? []),
    relation: family?.relation ?? null,
  });
}

export function newHeir(data, dead, { seed } = {}) {
  if (dead.phase !== 'dead') throw new GameError('Inheritance usually waits for a death.');
  const h = CONFIG.heir;
  return newLife(data, {
    seed,
    family: {
      from: dead.name,
      relation: h.relations[Math.abs(seed | 0) % h.relations.length],
      surname: dead.name.split(' ').slice(1).join(' '),
      cash: Math.floor(dead.cash * h.cashShare),
      gear: dead.gear,
      look: dead.look,
      ticked: dead.ticked,
      generation: dead.generation + 1,
      ancestors: [...dead.ancestors, { name: dead.name, age: dead.death.age, ticks: dead.ticked.length - dead.inherited.length }],
    },
  });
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
