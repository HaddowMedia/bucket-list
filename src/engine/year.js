// Living the years, and the decisions between mountains.
import { CONFIG } from './config.js';
import { ageBody, deathChance } from './body.js';
import { applyEffects, drawCard } from './cards.js';
import { quote } from './climb.js';
import { isRetired, payYear, salary, turnYear } from './money.js';
import { GameError, assertHub, clone, find, pounds } from './util.js';
import { random } from './rng.js';

const course = (data, id) => find(data.careers.courses, id, 'course');
const career = (data, id) => find(data.careers.careers, id, 'job');

export function setGoal(data, state, peakId) {
  assertHub(state);
  if (peakId !== null) {
    find(data.mountains, peakId, 'mountain');
    if (state.ticked.includes(peakId)) throw new GameError('Already ticked. The list does not take seconds.');
  }
  const s = clone(state);
  s.goal = peakId;
  return s;
}

export function setLifestyle(state, lifestyle) {
  assertHub(state);
  if (!CONFIG.lifestyles.includes(lifestyle)) throw new GameError('That is not a way to live.');
  const s = clone(state);
  s.lifestyle = lifestyle;
  return s;
}

// Lives whole years until the goal is affordable, something happens, or `years` have gone.
export function liveYears(data, state, { years = CONFIG.life.maxYearsPerPass } = {}) {
  assertHub(state);
  const limit = Math.min(Math.max(1, Math.floor(years) || 1), CONFIG.life.maxYearsPerPass);
  const s = clone(state);
  const passed = { from: s.age, to: s.age, saved: 0, fitnessChange: 0, reason: 'limit', years: [], notes: [] };
  s.lastClimb = null;
  s.lastResult = null;

  for (let n = 0; n < limit; n++) {
    passed.notes.push(...turnYear(data, s));
    ageBody(data, s);
    const dead = random(s) < deathChance(s.age);
    if (!dead) payYear(data, s);
    passed.years.push({ age: s.age, cash: s.cash, fitness: s.fitness });
    if (dead) {
      s.phase = 'dead';
      s.death = { cause: 'old-age', age: s.age };
      passed.reason = 'dead';
      break;
    }
    if (s.age - s.lastEventAge >= CONFIG.life.eventGap && random(s) < CONFIG.life.eventChance) {
      const home = find(data.locations, s.location, 'place');
      const card = drawCard(s, data.events, 'life', { homeRegion: home.region });
      if (card) {
        s.pendingEvent = card;
        s.lastEventAge = s.age;
        s.phase = 'event';
        passed.reason = 'event';
        break;
      }
    }
    if (s.goal && quote(data, s, s.goal, {}, []).affordable) {
      passed.reason = 'ready';
      break;
    }
  }

  passed.to = s.age;
  passed.saved = s.cash - state.cash;
  passed.fitnessChange = Math.round((s.fitness - state.fitness) * 10) / 10;
  s.passed = passed;
  return s;
}

export function chooseEvent(state, i) {
  if (state.phase !== 'event') throw new GameError('Nothing is waiting for an answer.');
  const s = clone(state);
  const choice = s.pendingEvent.choices[i];
  if (!choice) throw new GameError('That is not one of the choices.');
  applyEffects(s, choice.effects);
  s.lastResult = choice.result;
  s.pendingEvent = null;
  s.phase = 'hub';
  return s;
}

export function buyKit(state, level) {
  assertHub(state);
  const price = CONFIG.kit.prices[level];
  if (price === undefined) throw new GameError('The shop does not sell that.');
  if (level <= state.kit) throw new GameError('You already have that, or better.');
  if (state.cash < price) throw new GameError(`${CONFIG.kit.names[level]} costs ${pounds(price)}. You do not have it.`);
  const s = clone(state);
  s.cash -= price;
  s.kit = level;
  s.lastResult = `Bought: ${CONFIG.kit.names[level]}.`;
  return s;
}

function careerBlocker(s, c) {
  if (c.needs && !s.qualifications.includes(c.needs)) return 'You are not qualified. They will check.';
  if (c.minFitness && s.fitness < c.minFitness) return 'You are not fit enough for this job.';
  return null;
}

export function availableCareers(data, s) {
  if (s.study || isRetired(s.age)) return [];
  const home = find(data.locations, s.location, 'place');
  return data.careers.careers
    .filter((c) => c.id !== s.career && !careerBlocker(s, c))
    .map((c) => ({ ...clone(c), salary: salary(c, 0, home) }));
}

export function availableCourses(data, s) {
  if (s.study || isRetired(s.age)) return [];
  return clone(data.careers.courses.filter((c) => s.education >= c.needsEducation && !s.qualifications.includes(c.grants)));
}

export function changeCareer(data, state, id) {
  assertHub(state);
  const c = career(data, id);
  if (isRetired(state.age)) throw new GameError('You have retired. They gave you a clock.');
  if (state.study) throw new GameError('You are studying. Finish that first.');
  if (state.career === id) throw new GameError('That is already your job.');
  const why = careerBlocker(state, c);
  if (why) throw new GameError(why);
  const s = clone(state);
  s.career = id;
  s.careerYears = 0;
  s.lastResult = `New job: ${c.name}. Pay and holidays change next year.`;
  return s;
}

export function startCourse(data, state, id) {
  assertHub(state);
  const c = course(data, id);
  if (isRetired(state.age)) throw new GameError('You have retired. Exams can wait.');
  if (state.study) throw new GameError('You are already studying something.');
  if (state.qualifications.includes(c.grants)) throw new GameError('You already have this qualification.');
  if (state.education < c.needsEducation) throw new GameError('Your school results will not get you in.');
  const s = clone(state);
  s.study = { courseId: id, yearsDone: 0 };
  s.lastResult = `Enrolled: ${c.name}. It starts next year.`;
  return s;
}

export function move(data, state, id) {
  assertHub(state);
  const m = CONFIG.money;
  const place = find(data.locations, id, 'place');
  if (state.location === id) throw new GameError('You already live there.');
  if (state.moves >= m.movesPerYear) throw new GameError('You have moved enough for one year.');
  if (state.cash < m.moveCost && state.cash > 0) throw new GameError('You cannot afford the van.');
  const s = clone(state);
  s.cash -= m.moveCost;
  s.location = id;
  s.moves += 1;
  s.lastResult = `You now live in ${place.name}. The new rent applies from next year.`;
  return s;
}
