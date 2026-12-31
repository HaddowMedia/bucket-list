// Plays many lives with human-like strategies and checks docs/03 targets.
// Usage: node tools/simulate.mjs [lives] [seed]
import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { createEngine, CONFIG } from '../src/engine/index.js';
import { computeOdds } from '../src/engine/climb.js';
import { fitnessCeiling } from '../src/engine/body.js';

const load = (n) => JSON.parse(readFileSync(new URL(`../data/${n}.json`, import.meta.url)));
const data = Object.fromEntries(['areas', 'mountains', 'locations', 'births', 'careers', 'events'].map((n) => [n, load(n)]));
const engine = createEngine(data);
const peakOf = new Map(data.mountains.map((m) => [m.id, m]));

// minOdds: won't set off below this (judged with the suggested kit and a guide if they would hire one).
// patience: most years they will save for one mountain. like: how they rank the three suggestions.
const STRATEGIES = {
  sensible: { minOdds: 60, patience: 9, like: 'mix', guide: true, study: true, job: 'pay', live: ['steady', 'train'] },
  careerist: { minOdds: 60, patience: 9, like: 'mix', guide: true, study: true, job: 'pay', live: ['graft', 'steady'] },
  freeSpirit: { minOdds: 50, patience: 7, like: ['stretch', 'dream', 'reach'], guide: false, study: false, job: 'leave', live: ['train', 'train'] },
  dreamer: { minOdds: 45, patience: 30, like: ['dream', 'stretch', 'reach'], guide: true, study: true, job: 'pay', live: ['steady', 'train'], everest: true },
  novice: { minOdds: 30, patience: 8, like: 'random', guide: false, study: false, job: 'sometimes', live: ['steady', 'steady'], sloppy: true },
  reckless: { minOdds: 0, patience: 9, like: ['dream', 'stretch', 'reach'], guide: false, study: false, job: 'pay', live: ['steady', 'steady'], press: true },
};

// People accept worse odds on the giants.
const bar = (peak, plan) => plan.minOdds - (peak.grade === 6 ? 8 : 0);

// A deterministic coin for the player, separate from the game's own dice.
const coin = (s, salt) => {
  const x = Math.sin((s.seed + 1) * 12.9898 + (s.age + salt) * 78.233 + s.ticked.length * 3.7) * 43758.5453;
  return x - Math.floor(x);
};

function seasonFor(s, plan) {
  if (plan.press) return 'winter';
  if (plan.sloppy) return CONFIG.seasons[Math.floor(coin(s, 3) * 4)];
  return 'summer';
}

// What they reckon their chances are once properly equipped.
function hopedOdds(s, peak, plan) {
  const kit = plan.sloppy || plan.press ? s.kit : Math.max(s.kit, Math.min(4, peak.grade - 1));
  // A careful player knows a few years of training would raise their fitness.
  const fitness = plan.sloppy || plan.press ? s.fitness : Math.max(s.fitness, Math.min(fitnessCeiling(s.age), 78));
  return computeOdds({ ...s, kit, fitness }, peak.grade, { guide: plan.guide && peak.grade >= 2, seasonal: true });
}

function options(s, peak, plan) {
  return { season: seasonFor(s, plan), guide: plan.guide && peak.grade >= 2 };
}

function admin(s, plan, tally) {
  const act = (next) => { tally.admin += 1; return next; };
  const [young, later] = plan.live;
  const goal = s.goal && peakOf.get(s.goal);
  let style = s.age < 40 ? young : later;
  // Get fit for the big ones.
  if ((goal?.grade >= 5 || s.experience >= 80) && !plan.sloppy && !plan.press) style = 'train';
  if (s.age >= CONFIG.life.retireAge) style = 'train';
  if (s.cash < 0) style = 'graft';
  if (style !== s.lifestyle && (s.age - 18) % 3 === 0) s = act(engine.setLifestyle(s, style));

  if (plan.study && s.age < 28 && !s.study && !s.qualifications.length) {
    const courses = engine.availableCourses(s);
    const course = ['degree', 'nursing-degree', 'apprenticeship'].map((id) => courses.find((c) => c.id === id)).find(Boolean);
    if (course) s = act(engine.startCourse(s, course.id));
  } else if (plan.job === 'leave' && s.age < 28 && !s.study && !s.qualifications.length && s.cash > 2500) {
    const course = engine.availableCourses(s).find((c) => c.id === 'rope-course');
    if (course) s = act(engine.startCourse(s, course.id));
  }
  if (!s.study && (s.age - 18) % 3 === 0) {
    const current = data.careers.careers.find((c) => c.id === s.career);
    const open = engine.availableCareers(s);
    let best;
    if (plan.job === 'pay') best = open.filter((c) => c.pay.at(-1) > current.pay.at(-1) * 1.1).sort((a, b) => b.pay.at(-1) - a.pay.at(-1))[0];
    else if (plan.job === 'leave') {
      const worth = (c) => c.pay[1] / 1000 + c.freeWeeks * 2 + c.fitnessPerYear * 2;
      best = open.sort((a, b) => worth(b) - worth(a))[0];
      if (best && worth(best) <= worth(current) + 4) best = null;
    } else if (coin(s, 1) < 0.25) best = open.sort((a, b) => b.pay[0] - a.pay[0])[Math.floor(coin(s, 2) * 3)];
    if (best) s = act(engine.changeCareer(s, best.id));
  }
  // Cannot make ends meet: move somewhere cheaper and hillier.
  if (s.lastYear.net < 1500 && s.age < 67 && !['wick', 'merthyr-tydfil'].includes(s.location) && s.moves === 0 && s.cash >= CONFIG.money.moveCost && (s.age - 18) % 4 === 2) {
    s = act(engine.move(s, 'merthyr-tydfil'));
  }
  return s;
}

function chooseGoal(s, plan) {
  const suggestions = engine.suggestGoals(s);
  const skill = (id) => id && !s.ticked.includes(id) && hopedOdds(s, peakOf.get(id), plan) >= bar(peakOf.get(id), plan);
  const patient = (id) => {
    const q = engine.peakQuote(s, id, { guide: plan.guide });
    return q.affordable || (q.yearsToAfford !== null && q.yearsToAfford <= plan.patience);
  };
  if (plan.everest && !s.ticked.includes('everest') && s.age >= 22 && s.age < 60 && s.ticked.length >= 4 && patient('everest')) return 'everest';
  const ids = plan.like === 'random'
    ? Object.values(suggestions).filter(Boolean).sort((a, b) => coin(s, a.length) - coin(s, b.length))
    // Most people rotate: something near, something further, now and then the big one.
    : (plan.like === 'mix' ? [['reach', 'stretch', 'dream'], ['stretch', 'reach', 'dream'], ['dream', 'stretch', 'reach']][Math.floor(coin(s, 4) * 3)] : plan.like)
      .map((k) => suggestions[k]).filter(Boolean);
  // The dream is only chased once they have some miles in their legs.
  const pick = ids.find((id) => skill(id) && patient(id) && (plan.sloppy || plan.press || id !== suggestions.dream || s.ticked.length >= 6));
  if (pick) return pick;
  // Nothing suggested appeals: browse the list for the most interesting one within reach.
  return data.mountains
    .filter((m) => skill(m.id) && patient(m.id))
    .sort((a, b) => b.grade - a.grade || a.price - b.price)[0]?.id ?? null;
}

function climbIt(s, peak, plan, tally) {
  const kit = Math.min(4, peak.grade - 1);
  if (s.kit < kit && !(plan.press || (plan.sloppy && coin(s, 5) < 0.5)) && s.cash >= CONFIG.kit.prices[kit]) {
    s = engine.buyKit(s, kit);
    tally.admin += 1;
  }
  const o = options(s, peak, plan);
  if (!engine.peakQuote(s, peak.id, o).affordable) return s;
  tally.climbs += 1;
  const age = s.age;
  s = engine.startClimb(s, peak.id, o);
  while (s.phase === 'climb') {
    tally.stages += 1;
    const { choices } = s.climb.card;
    const back = choices.findIndex((c) => c.turnBack);
    const press = choices.findIndex((c) => c.pressOn);
    let i = 0;
    if (plan.press && press >= 0) i = press;
    else if (plan.sloppy && coin(s, tally.stages) < 0.4) i = Math.floor(coin(s, tally.stages + 9) * choices.length);
    else if (back >= 0 && s.climb.odds < (plan.press ? 0 : 35)) i = back;
    else {
      const value = (c) => (c.turnBack || c.pressOn ? -999 : c.effects?.odds ?? 0);
      choices.forEach((c, k) => { if (value(c) > value(choices[i])) i = k; });
      if (value(choices[i]) === -999) i = Math.max(0, back);
    }
    s = engine.chooseClimbCard(s, i);
  }
  if (s.lastClimb.outcome === 'summit') tally.log.push([age, peak.grade]);
  return s;
}

function playLife(start, plan) {
  let s = start;
  const tally = { climbs: 0, stages: 0, events: 0, goals: 0, admin: 0, taps: 0, years: 0, rich: 0, saved: [], log: [] };
  for (let n = 0; s.phase !== 'dead'; n++) {
    if (n > 2000) throw new Error(`seed ${s.seed}: stuck at ${s.age}`);
    if (s.phase === 'event') {
      tally.events += 1;
      const good = s.pendingEvent.choices.length > 1 && plan.sloppy && coin(s, 7) < 0.5 ? 1 : 0;
      s = engine.chooseEvent(s, good);
      continue;
    }
    s = admin(s, plan, tally);
    let peak = s.goal && peakOf.get(s.goal);
    if (peak && (s.ticked.includes(s.goal) || hopedOdds(s, peak, plan) < bar(peak, plan) - 10)) peak = null;
    if (!peak && s.trips === 0) {
      const id = chooseGoal(s, plan);
      if (id !== s.goal) {
        s = engine.setGoal(s, id);
        if (id) tally.goals += 1;
      }
      peak = id && peakOf.get(id);
    }
    const now = peak && engine.peakQuote(s, peak.id, options(s, peak, plan));
    // Careful people wait until the odds on the day are close to what they hoped for.
    if (now?.affordable && (plan.sloppy || plan.press || now.odds + (s.kit < now.suggestedKit ? 12 : 0) >= bar(peak, plan) - 10)) {
      const before = tally.climbs;
      s = climbIt(s, peak, plan, tally);
      if (tally.climbs > before) continue;
    }
    const age = s.age;
    s = engine.liveYears(s, { years: peak ? undefined : 3 });
    tally.taps += 1;
    for (const y of s.passed.years) {
      tally.years += 1;
      if (y.cash > 60000) tally.rich += 1;
    }
    if (s.age < 60 && s.passed.to > age) tally.saved.push(s.passed.saved / (s.passed.to - age));
  }
  return { s, t: tally };
}

// Seconds a person spends on each thing; an estimate, not a measurement.
const minutes = (t) => (30 + t.events * 8 + t.goals * 10 + t.admin * 6 + t.taps * 3 + t.climbs * 14 + t.stages * 7) / 60;

function summarise({ s, t }) {
  return {
    ticks: s.ticked.length - s.inherited.length, age: s.death.age, cause: s.death.cause, tier: s.birth.tier, birthCash: s.birth.cash,
    g5: t.log.some(([, g]) => g === 5), g6: t.log.some(([, g]) => g === 6), climbs: t.climbs, events: t.events,
    decisions: t.events + t.goals + t.admin, resumes: Math.max(0, t.taps - t.goals), minutes: minutes(t),
    cash: s.cash, rich: t.rich, years: t.years, saved: t.saved, log: t.log,
  };
}

function lives(name, count, seed) {
  return Array.from({ length: count }, (_, i) => summarise(playLife(engine.newLife({ seed: seed + i }), STRATEGIES[name])));
}

function families(name, count, seed) {
  return Array.from({ length: count }, (_, i) => {
    let { s } = playLife(engine.newLife({ seed: seed + i }), STRATEGIES[name]);
    while (s.ticked.length < data.mountains.length && s.generation < 12) {
      ({ s } = playLife(engine.newHeir(s, { seed: seed + i + s.generation * 7919 }), STRATEGIES[name]));
    }
    return { generations: s.ticked.length === data.mountains.length ? s.generation : Infinity, ticks: s.ticked.length };
  });
}

function starts(count) {
  let bad = 0;
  for (let seed = 1; seed <= count; seed++) {
    const s = engine.newLife({ seed });
    const { reach } = engine.suggestGoals(s);
    const q = engine.peakQuote(s, reach, {});
    if (!q.affordable || q.odds < 55) bad++;
  }
  return bad;
}

const jobs = { lives, families, starts };

const median = (xs) => {
  const a = [...xs].sort((x, y) => x - y);
  return a.length ? (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2 : 0;
};
const share = (xs, f) => (xs.length ? xs.filter(f).length / xs.length : 0);
const pc = (x) => `${(100 * x).toFixed(1)}%`;

async function main() {
  const count = Number(process.argv[2] ?? 300);
  const seed = Number(process.argv[3] ?? 1);
  const names = Object.keys(STRATEGIES);
  const queue = [
    ...names.map((n) => ['lives', n, count, seed]),
    ['families', 'sensible', Math.ceil(count / 6), seed],
    ['starts', 1000],
  ];
  const out = [];
  let next = 0;
  const run = () => new Promise((resolve, reject) => {
    const i = next++;
    if (i >= queue.length) return resolve();
    const w = new Worker(new URL(import.meta.url), { workerData: queue[i] });
    w.on('message', (m) => { out[i] = m; });
    w.on('error', reject);
    w.on('exit', () => run().then(resolve, reject));
  });
  await Promise.all(Array.from({ length: Math.min(availableParallelism(), queue.length) }, run));
  report(Object.fromEntries(names.map((n, i) => [n, out[i]])), out[names.length], out[names.length + 1], count);
}

function report(results, family, badStarts, count) {
  console.log(`${count} lives per strategy, ${data.mountains.length} peaks. Medians.\n`);
  const table = {};
  for (const [name, r] of Object.entries(results)) {
    table[name] = {
      ticks: median(r.map((x) => x.ticks)), climbs: median(r.map((x) => x.climbs)), 'age at death': median(r.map((x) => x.age)),
      'grade 5': pc(share(r, (x) => x.g5)), 'grade 6': pc(share(r, (x) => x.g6)),
      decisions: median(r.map((x) => x.decisions)), minutes: +median(r.map((x) => x.minutes)).toFixed(1),
      'saved/yr': Math.round(median(r.flatMap((x) => x.saved))), 'cash at death': Math.round(median(r.map((x) => x.cash))),
      'mountain deaths': pc(share(r, (x) => x.cause === 'mountain')), 'dead <40': pc(share(r, (x) => x.age < 40)),
    };
  }
  console.table(table);

  const sensible = results.sensible;
  console.log('Sensible: summits by grade per life, and by age');
  console.log(Object.fromEntries([1, 2, 3, 4, 5, 6].map((g) => [`grade ${g}`, +(sensible.reduce((n, x) => n + x.log.filter((l) => l[1] === g).length, 0) / sensible.length).toFixed(1)])));
  console.log(Object.fromEntries([[18, 30], [30, 45], [45, 60], [60, 67], [67, 101]].map(([a, b]) => [`${a}-${b - 1}`, +(sensible.reduce((n, x) => n + x.log.filter((l) => l[0] >= a && l[0] < b).length, 0) / sensible.length).toFixed(1)])));

  const byCash = [...sensible].sort((a, b) => a.birthCash - b.birthCash);
  const quarter = Math.floor(byCash.length / 4);
  const poor = median(byCash.slice(0, quarter).map((x) => x.ticks));
  const rich = median(byCash.slice(-quarter).map((x) => x.ticks));
  console.log('Sensible median ticks by birth tier:', [1, 2, 3, 4, 5].map((t) => median(sensible.filter((x) => x.tier === t).map((x) => x.ticks))).join(' / '));

  const ticks = Object.entries(results).map(([n, r]) => [n, r.reduce((a, x) => a + x.ticks, 0) / r.length]).sort((a, b) => b[1] - a[1]);
  const all = Object.values(results).flat();
  const richYears = sensible.reduce((a, x) => a + x.rich, 0) / sensible.reduce((a, x) => a + x.years, 0);
  const gens = median(family.map((f) => f.generations));
  const saved = median(sensible.flatMap((x) => x.saved));
  const s = table.sensible;

  const checks = [
    ['Life is 10-15 minutes (sensible)', s.minutes >= 10 && s.minutes <= 15, `${s.minutes} min (estimate)`],
    ['At most ~45 decisions outside climbs', s.decisions <= 45, `${s.decisions}, plus ${median(sensible.map((x) => x.resumes))} "carry on" taps`],
    ['15-25 climbs', s.climbs >= 15 && s.climbs <= 25, `${s.climbs}`],
    ['First summit within 5 taps: reach doable at birth', badStarts === 0, `${badStarts}/1000 births fail`],
    ['Sensible median 15-25 ticks', s.ticks >= 15 && s.ticks <= 25, `${s.ticks}`],
    ['A grade 5 in half of lives', share(sensible, (x) => x.g5) >= 0.45, s['grade 5']],
    ['A grade 6 in 10-25%', share(sensible, (x) => x.g6) >= 0.1 && share(sensible, (x) => x.g6) <= 0.25, s['grade 6']],
    ['All 60 in one life under 0.5%', share(all, (x) => x.ticks === 60) < 0.005, pc(share(all, (x) => x.ticks === 60))],
    ['Family finishes in 3-5 generations', gens >= 3 && gens <= 5, `median ${gens}; ${pc(share(family, (f) => f.generations <= 12))} finish within 12; median list ${median(family.map((f) => f.ticks))}`],
    ['Poorest quarter >= 60% of richest', poor >= 0.6 * rich, `${poor} vs ${rich}`],
    ['No strategy beats all others by >25%', ticks[0][1] <= ticks[1][1] * 1.25, ticks.map(([n, t]) => `${n} ${t.toFixed(1)}`).join(', ')],
    ['Novice rarely dies before 40', share(results.novice, (x) => x.age < 40) < 0.05, table.novice['dead <40']],
    ['Typical saving £3,000-£9,000', saved >= 3000 && saved <= 9000, `£${Math.round(saved)}`],
    ['Sensible rarely holds over £60,000', richYears < 0.05, `${pc(richYears)} of years`],
  ];
  console.log('');
  for (const [name, ok, detail] of checks) console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`);
}

if (isMainThread) await main();
else {
  const [job, ...args] = workerData;
  parentPort.postMessage(jobs[job](...args));
}
