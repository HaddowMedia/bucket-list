// Birth, inheritance and the obituary.
import { CONFIG } from './config.js';
import { ledger, payYear } from './money.js';
import { GameError, clone, find, pounds } from './util.js';
import { pick, randInt, weighted } from './rng.js';

export function newLife(data, { seed, family } = {}) {
  if (!Number.isFinite(seed)) throw new GameError('A new life needs a seed.');
  const s = { version: CONFIG.stateVersion, seed, rng: seed | 0 };
  const place = weighted(s, data.locations);
  const birth = weighted(s, data.births.filter((b) => b.places === 'any' || b.places.includes(place.id)));
  const cash = randInt(s, ...birth.cash);
  // Nobody leaves home for a job that cannot pay for leaving home.
  const openJobs = data.careers.careers.filter((c) => !c.needs && !c.minFitness);
  const left = (c) => ledger(data, { age: CONFIG.life.startAge, cash: 0, location: place.id, career: c.id, careerYears: 0, study: null, lifestyle: 'steady', goal: null }).net;
  const viable = openJobs.filter((c) => left(c) >= CONFIG.money.firstJobMargin);
  const firstJobs = viable.length ? viable : [openJobs.reduce((a, b) => (left(b) > left(a) ? b : a))];
  const name = `${pick(s, CONFIG.names.first)} ${family?.surname ?? pick(s, CONFIG.names.last)}`;
  const inherited = family?.cash ?? 0;
  const own = `${pounds(cash)} and ${birth.item}`;
  const list = inherited > 0 ? `${pounds(inherited)} after tax, and a list` : 'no money, and a list';
  let text = `You were born in ${place.name}. Your parents ${birth.parents}. They have left you ${own}.`;
  if (family?.relation === 'child') {
    text = `You were born in ${place.name}. Your parent was ${family.from}, who has left you ${list}. The other side of the family has contributed ${own}.`;
  } else if (family) {
    text += ` ${family.from}, your ${family.relation === 'godchild' ? 'godparent' : "parent's sibling"}, has left you ${list}.`;
  }

  Object.assign(s, {
    phase: 'hub',
    name,
    age: CONFIG.life.startAge,
    birth: { id: birth.id, place: place.id, tier: birth.tier, cash, item: birth.item, text },
    location: place.id,
    cash: cash + inherited,
    fitness: birth.fitness,
    experience: family?.experience ?? 0,
    education: birth.education,
    qualifications: [],
    kit: family?.kit ?? 0,
    career: pick(s, firstJobs).id,
    careerYears: 0,
    study: null,
    lifestyle: 'steady',
    goal: null,
    weeks: 0,
    unpaidUsed: 0,
    trips: 0,
    moves: 0,
    ticked: [...(family?.ticked ?? [])],
    inherited: [...(family?.ticked ?? [])],
    failures: {},
    seen: [],
    generation: family?.generation ?? 1,
    ancestors: clone(family?.ancestors ?? []),
    relation: family?.relation ?? null,
    pendingEvent: null,
    climb: null,
    lastClimb: null,
    lastResult: null,
    lastYear: null,
    death: null,
    passed: null,
    lastEventAge: 0,
  });
  payYear(data, s);
  return s;
}

export function newHeir(data, dead, { seed } = {}) {
  if (dead.phase !== 'dead') throw new GameError('Inheritance usually waits for a death.');
  const h = CONFIG.heir;
  const relation = h.relations[Math.abs(seed | 0) % h.relations.length];
  return newLife(data, {
    seed,
    family: {
      from: dead.name,
      relation,
      surname: dead.name.split(' ').slice(1).join(' '),
      cash: Math.floor(Math.max(0, dead.cash) * h.cashShare),
      kit: Math.max(0, dead.kit - h.kitDrop),
      ticked: dead.ticked,
      experience: Math.max(h.experience, Math.round(dead.experience * h.experienceShare)),
      generation: dead.generation + 1,
      ancestors: [...dead.ancestors, {
        name: dead.name, age: dead.death.age, ticks: dead.ticked.length - dead.inherited.length, cause: dead.death.cause,
      }],
    },
  });
}

export function obituary(data, s) {
  if (s.phase !== 'dead') throw new GameError('It is too early for an obituary.');
  const peakName = (id) => find(data.mountains, id, 'mountain').name;
  const ownTicks = s.ticked.filter((id) => !s.inherited.includes(id));
  const job = s.study
    ? find(data.careers.courses, s.study.courseId, 'course').name
    : find(data.careers.careers, s.career, 'job').name;
  const failures = Object.entries(s.failures)
    .filter(([peakId]) => !s.ticked.includes(peakId))
    .map(([peakId, times]) => ({ peakId, name: peakName(peakId), times }))
    .sort((a, b) => b.times - a.times);
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  const lines = [
    s.death.cause === 'mountain'
      ? `${s.name} died on ${peakName(s.death.peakId)}, aged ${s.death.age}.`
      : `${s.name} has died at home, aged ${s.death.age}.`,
    `They climbed ${plural(ownTicks.length, 'mountain')}. Their last known position in employment was ${job.toLowerCase()}.`,
  ];
  if (failures.length) lines.push(`${failures[0].name} defeated them ${failures[0].times === 1 ? 'once' : plural(failures[0].times, 'time')}. They blamed the weather.`);
  if (s.inherited.length) lines.push(`The family list stands at ${s.ticked.length}.`);
  lines.push(s.cash > 0 ? `They leave ${pounds(s.cash)}, which someone will want.` : 'They leave no money, and the debts go with them.');

  return {
    headline: `${s.name}, ${s.death.age}`,
    name: s.name,
    age: s.death.age,
    cause: s.death.cause,
    peakId: s.death.peakId ?? null,
    ticks: ownTicks.length,
    familyTicks: s.ticked.length,
    lastJob: job,
    failures,
    lines,
    text: lines.join(' '),
  };
}
