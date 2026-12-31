// Plays many lives with a few simple strategies. Usage: node tools/simulate.mjs [lives] [seed]
import { readFileSync } from 'node:fs';
import { createEngine, CONFIG } from '../src/engine/index.js';

const load = (n) => JSON.parse(readFileSync(new URL(`../data/${n}.json`, import.meta.url)));
const data = Object.fromEntries(['regions', 'mountains', 'locations', 'births', 'careers', 'events'].map((n) => [n, load(n)]));
const engine = createEngine(data);

const STRATEGIES = {
  cautious: { minOdds: 60, seasons: ['summer'], route: 'safe', guide: true, study: false, press: false, turnBackBelow: 40 },
  studious: { minOdds: 50, seasons: ['summer', 'spring'], route: 'standard', guide: false, study: true, press: false, turnBackBelow: 30 },
  reckless: { minOdds: 0, seasons: ['winter', 'summer'], route: 'standard', guide: false, study: false, press: true, turnBackBelow: 0 },
};

const LIMIT = 500; // actions per year or climb before we call it stuck

function answerCard(s, plan) {
  const { choices } = s.climb.card;
  const back = choices.findIndex((c) => c.turnBack);
  if (back >= 0 && s.climb.odds < plan.turnBackBelow) return back;
  const press = choices.findIndex((c) => c.pressOn);
  if (plan.press && press >= 0) return press;
  let best = 0;
  choices.forEach((c, i) => {
    const value = (x) => (x.turnBack || x.pressOn ? -999 : (x.effects?.odds ?? 0));
    if (value(c) > value(choices[best])) best = i;
  });
  return best;
}

function manage(s, plan) {
  if (plan.study && s.age < 30 && !s.study && !s.qualifications.length) {
    const courses = engine.availableCourses(s);
    const course = ['degree', 'nursing-degree', 'apprenticeship'].map((id) => courses.find((c) => c.id === id)).find(Boolean);
    if (course) s = engine.startCourse(s, course.id);
  }
  if (!s.study) {
    const current = data.careers.careers.find((c) => c.id === s.career);
    const best = engine.availableCareers(s).sort((a, b) => b.pay[0] - a.pay[0])[0];
    if (best && best.pay[0] > current.pay[0]) s = engine.changeCareer(s, best.id);
  }
  // Cannot make ends meet: move somewhere cheaper.
  if (s.cash < 0 && s.location !== 'wick' && s.cash - CONFIG.money.moveCost >= -CONFIG.money.climbDebtLimit) {
    s = engine.move(s, 'wick');
  }
  for (let level = CONFIG.kit.prices.length - 1; level > s.kit; level--) {
    if (s.cash >= CONFIG.kit.prices[level] + 1000) {
      s = engine.buyKit(s, level);
      break;
    }
  }
  return s;
}

function bestClimb(s, plan) {
  const options = [];
  for (const peak of data.mountains) {
    for (const season of plan.seasons) {
      const guide = plan.guide ? peak.grade >= 3 : peak.grade === 5;
      const o = { season, route: plan.route, guide };
      const q = engine.peakQuote(s, peak.id, o);
      // Money is only spent if it is there.
      if (!q.blockers.length && q.odds >= plan.minOdds && q.cost <= s.cash) options.push({ id: peak.id, o, q });
    }
  }
  if (plan.press) return options.sort((a, b) => a.q.odds - b.q.odds)[0];
  return options.sort((a, b) => b.q.odds - a.q.odds)[0];
}

function playYear(s, plan) {
  s = engine.beginYear(s);
  if (s.phase === 'event') s = engine.chooseEvent(s, 0);
  s = manage(s, plan);
  for (let n = 0; s.phase === 'year' && s.weeks > 0; n++) {
    if (n > LIMIT) throw new Error('stuck in a year');
    const target = bestClimb(s, plan);
    if (s.fitness < 60 && !s.trained) s = engine.train(s);
    else if (target) {
      s = engine.startClimb(s, target.id, target.o);
      for (let k = 0; s.phase === 'climb'; k++) {
        if (k > LIMIT) throw new Error('stuck on a mountain');
        s = engine.chooseClimbCard(s, answerCard(s, plan));
      }
    } else if (s.cash < 3000) s = engine.overtime(s);
    else s = engine.train(s);
  }
  return s.phase === 'dead' ? s : engine.endYear(s);
}

export function playLife(seed, plan) {
  let s = engine.newLife({ seed });
  for (let year = 0; s.phase !== 'dead'; year++) {
    if (year > CONFIG.life.certainDeathAge) throw new Error(`seed ${seed}: life did not finish`);
    s = playYear(s, plan);
  }
  return s;
}

const median = (xs) => {
  const a = [...xs].sort((x, y) => x - y);
  return a.length ? (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2 : 0;
};

const lives = Number(process.argv[2] ?? 1000);
const firstSeed = Number(process.argv[3] ?? 1);
console.log(`${lives} lives per strategy, ${data.mountains.length} peaks (balance targets not applicable yet)`);
for (const [name, plan] of Object.entries(STRATEGIES)) {
  const results = [];
  for (let i = 0; i < lives; i++) results.push(playLife(firstSeed + i, plan));
  const row = (label, set) => ({
    'birth tier': label,
    lives: set.length,
    ticks: median(set.map((s) => s.ticked.length)),
    'age at death': median(set.map((s) => s.death.age)),
    'mountain deaths': set.filter((s) => s.death.cause === 'mountain').length,
    'cash at death': Math.round(median(set.map((s) => s.cash))),
  });
  console.log(`\n${name}`);
  console.table([1, 2, 3, 4, 5].map((t) => row(t, results.filter((s) => s.birth.tier === t))).concat(row('all', results)));
}
