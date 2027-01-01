// Plays many lives with a few strategies and reports against docs/03 targets.
// Usage: node tools/simulate.mjs [lives] [seed]
import { readFileSync } from 'node:fs';
import { createEngine } from '../src/engine/index.js';
import { climbsNeeded } from '../src/engine/rules.js';

const load = (n) => JSON.parse(readFileSync(new URL(`../data/${n}.json`, import.meta.url)));
const data = Object.fromEntries(['areas', 'mountains', 'locations', 'births', 'careers', 'events'].map((n) => [n, load(n)]));
const engine = createEngine(data);
const peak = new Map(data.mountains.map((m) => [m.id, m]));

// A deterministic coin for the player, separate from the game's own dice.
const coin = (s, salt) => {
  const x = Math.sin((s.seed % 100000 + 1) * 12.9898 + (s.age + salt) * 78.233 + s.ticked.length * 3.7) * 43758.5453;
  return x - Math.floor(x);
};

const quoteOk = (s, id) => id && engine.quote(s, id).status === 'ok';

// Takes `id` as soon as it can be trained for.
const aimFor = (id) => (s) => {
  if (s.career === id || s.age > 35) return null;
  const job = engine.jobs(s).find((j) => j.id === id);
  return job?.affordable ? id : null;
};

const natural = (s, cards) => {
  const order = [['reach', 'stretch', 'dream'], ['stretch', 'reach', 'dream'], ['dream', 'stretch', 'reach']][Math.floor(coin(s, 4) * 3)];
  // Nobody signs up for fifteen years of saving on a whim.
  return order.map((k) => cards[k]).find((id) => quoteOk(s, id) && engine.quote(s, id).years <= 9) ?? cards.reach;
};

const cheapest = (s, filter = () => true) => data.mountains
  .filter((m) => filter(m) && quoteOk(s, m.id))
  .sort((a, b) => engine.quote(s, a.id).cost - engine.quote(s, b.id).cost)[0]?.id;

const STRATEGIES = {
  natural: {
    job: (s) => (s.age < 24 && s.career !== 'nurse' && s.career !== 'electrician' && coin({ ...s, age: 0, ticked: [] }, 9) < 0.5 ? aimFor('electrician')(s) : null),
    pick: natural,
  },
  // Keeps an ordinary job, climbs only what opens the way, then saves for the top.
  everest: {
    job: (s) => (['nurse', 'electrician', 'turbine-tech', 'train-driver', 'doctor', 'software'].includes(s.career) ? null : aimFor('electrician')(s)),
    pick: (s, cards) => {
      if (s.ticked.includes('everest')) return natural(s, cards);
      const grade = [3, 4, 5, 6].find((g) => climbsNeeded(data, s, g));
      if (grade) return cheapest(s, (m) => m.grade === grade - 1) ?? cheapest(s, (m) => m.grade < grade) ?? natural(s, cards);
      return quoteOk(s, 'everest') ? 'everest' : natural(s, cards);
    },
  },
  cheap: { job: () => null, pick: (s) => cheapest(s) },
  jobFirst: { job: (s) => aimFor('train-driver')(s), pick: natural },
};

function playLife(start, plan) {
  let s = start;
  const t = { taps: 1, seconds: 15, climbs: 0, jobs: 0, slips: 0, thin: 0, hubs: 0 };
  const tap = (seconds, n = 1) => { t.taps += n; t.seconds += seconds; };
  for (let n = 0; s.phase !== 'dead'; n++) {
    if (n > 2000) throw new Error(`seed ${s.seed}: stuck at ${s.age}`);
    if (s.phase === 'cutaway') { tap(7); s = engine.continue(s); continue; }
    if (s.phase === 'challenge') {
      // A player misses about one move in five. Challenge taps are not counted.
      const slips = Array.from({ length: s.challenge.moves }, (_, k) => coin(s, 20 + k) < 0.2).filter(Boolean).length;
      t.seconds += 9;
      t.slips += slips;
      s = engine.finishChallenge(s, slips);
      continue;
    }
    if (s.phase === 'summit') { tap(6); s = engine.continue(s); continue; }
    const job = plan.job(s);
    if (job && job !== s.career) { tap(8, 2); t.jobs += 1; s = engine.takeJob(s, job); continue; }
    const cards = engine.suggestGoals(s);
    if (s.age < 70 && s.ticked.length < data.mountains.length - 3) {
      t.hubs += 1;
      if (Object.values(cards).filter((id) => quoteOk(s, id)).length < 2) t.thin += 1;
    }
    const id = plan.pick(s, cards);
    if (!quoteOk(s, id)) { tap(3); s = engine.restYear(s); continue; }
    tap(10, 2);
    t.climbs += 1;
    s = engine.go(s, id);
    t.seconds += 3; // setting off
  }
  return { s, t };
}

const median = (xs) => {
  const a = [...xs].sort((x, y) => x - y);
  return a.length ? (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2 : 0;
};
const share = (xs, f) => (xs.length ? xs.filter(f).length / xs.length : 0);
const pc = (x) => `${(100 * x).toFixed(1)}%`;

const count = Number(process.argv[2] ?? 400);
const seed = Number(process.argv[3] ?? 1);
const results = {};
for (const [name, plan] of Object.entries(STRATEGIES)) {
  results[name] = Array.from({ length: count }, (_, i) => {
    const { s, t } = playLife(engine.newLife({ seed: seed + i }), plan);
    const own = s.ticked;
    return {
      ticks: own.length, age: s.death.age, birthCash: s.birth.cash, tier: s.birth.tier,
      g6: own.some((id) => peak.get(id).grade === 6), everest: own.includes('everest'),
      taps: t.taps, minutes: t.seconds / 60, jobs: t.jobs, slips: t.slips, thin: t.thin, hubs: t.hubs,
    };
  });
}

const families = Array.from({ length: Math.ceil(count / 4) }, (_, i) => {
  let { s } = playLife(engine.newLife({ seed: seed + i }), STRATEGIES.natural);
  while (s.ticked.length < data.mountains.length && s.generation < 10) {
    ({ s } = playLife(engine.newHeir(s, { seed: seed + i + s.generation * 7919 }), STRATEGIES.natural));
  }
  return { generations: s.ticked.length === data.mountains.length ? s.generation : Infinity, ticks: s.ticked.length };
});

console.log(`${count} lives per strategy, ${data.mountains.length} peaks. Medians.\n`);
console.table(Object.fromEntries(Object.entries(results).map(([name, r]) => [name, {
  ticks: median(r.map((x) => x.ticks)), 'grade 6': pc(share(r, (x) => x.g6)), everest: pc(share(r, (x) => x.everest)),
  taps: median(r.map((x) => x.taps)), minutes: +median(r.map((x) => x.minutes)).toFixed(1), 'age at death': median(r.map((x) => x.age)),
}])));

const main = results.natural;
const byCash = [...main].sort((a, b) => a.birthCash - b.birthCash);
const quarter = Math.floor(byCash.length / 4);
const poor = median(byCash.slice(0, quarter).map((x) => x.ticks));
const rich = median(byCash.slice(-quarter).map((x) => x.ticks));
const all = Object.values(results).flat();
const gens = median(families.map((f) => f.generations));
const ticks = median(main.map((x) => x.ticks));
const minutes = median(main.map((x) => x.minutes));
const taps = median(main.map((x) => x.taps));
const thin = main.reduce((a, x) => a + x.thin, 0) / main.reduce((a, x) => a + x.hubs, 0);
const g6 = share(main, (x) => x.g6);
const everest = results.everest;
const cost = median(everest.filter((x) => x.everest).map((x) => x.ticks));

// Every birth must be able to summit straight from the first hub.
let slowStarts = 0;
for (let i = 1; i <= 1000; i++) {
  const s = engine.newLife({ seed: i });
  const q = engine.quote(s, engine.suggestGoals(s).reach);
  if (q.status !== 'ok' || q.years > 0) slowStarts++;
}
const checks = [
  ['A life is 8-13 minutes', minutes >= 8 && minutes <= 13, `${minutes.toFixed(1)} (estimate)`],
  ['Under 150 taps', taps < 150, `${taps}`],
  ['First summit within 4 taps (start, card, go)', slowStarts === 0, `${slowStarts}/1000 births have no mountain to climb now`],
  ['20-28 ticks in a natural life', ticks >= 20 && ticks <= 28, `${ticks}`],
  ['A grade 6 in about a third', g6 >= 0.25 && g6 <= 0.42, pc(g6)],
  ['Everest reachable for those who aim', share(everest, (x) => x.everest) >= 0.85 && cost < ticks, `${pc(share(everest, (x) => x.everest))}, with ${cost} ticks against ${ticks}`],
  ['All 60 in one life: never', share(all, (x) => x.ticks === data.mountains.length) === 0, pc(share(all, (x) => x.ticks === data.mountains.length))],
  ['Family finishes in 3-4 generations', gens >= 3 && gens <= 4, `median ${gens}, median list ${median(families.map((f) => f.ticks))}`],
  ['Poorest births >= 65% of richest', poor >= 0.65 * rich, `${poor} vs ${rich}`],
  ['Two of three cards startable until old age', thin < 0.02, `fails in ${pc(thin)} of hub visits under ${70}`],
];
console.log('');
for (const [name, ok, detail] of checks) console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`);
