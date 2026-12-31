// The yearly turn: money, weeks, work, study, kit and home.
import { CONFIG } from './config.js';
import { addFitness, deathChance } from './body.js';
import { applyEffects, drawCard } from './cards.js';
import { GameError, assertYear, clone, find, pounds } from './util.js';
import { random } from './rng.js';

export function tax(pay) {
  const m = CONFIG.money;
  return Math.round(Math.max(0, pay - m.taxFreeUpTo) * m.taxRate);
}

// Gross annual pay for a career after `years` in it, in a given place.
export function salary(career, years, location) {
  const step = Math.min(Math.floor(years / CONFIG.money.payStepYears), career.pay.length - 1);
  return Math.round(career.pay[step] * location.payFactor);
}

const course = (data, id) => find(data.careers.courses, id, 'course');
const career = (data, id) => find(data.careers.careers, id, 'job');

// A course chosen this year does not replace work until the next one.
const isStudying = (s) => Boolean(s.study && s.study.yearsDone > 0);

function grossPay(data, s) {
  return isStudying(s)
    ? course(data, s.study.courseId).income
    : salary(career(data, s.career), s.careerYears, find(data.locations, s.location, 'place'));
}

export function begin(data, state) {
  const newYear = state.phase === 'birth' || (state.phase === 'year' && !state.yearOpen);
  if (!newYear) throw new GameError(state.phase === 'dead' ? 'There are no more years.' : 'This year is already under way.');
  const s = clone(state);
  const m = CONFIG.money;
  const home = find(data.locations, s.location, 'place');
  const studying = s.study ? course(data, s.study.courseId) : null;
  const interest = s.cash < 0 ? Math.round(-s.cash * m.debtInterest) : 0;
  const pay = studying ? studying.income : grossPay(data, s);
  const fee = studying ? Math.round(studying.cost / studying.years) : 0;
  const year = { pay, tax: tax(pay), rent: home.rent, living: m.livingCosts, interest, fee };
  year.net = year.pay - year.tax - year.rent - year.living - year.interest - year.fee;
  s.cash += year.net;
  s.lastYear = year;
  s.weeks = studying ? studying.freeWeeks : career(data, s.career).freeWeeks;
  if (s.study) s.study.yearsDone += 1;
  s.yearOpen = true;
  s.trained = false;
  s.moves = 0;
  s.lastClimb = null;
  s.lastResult = null;
  s.phase = 'year';
  if (random(s) < CONFIG.life.eventChance) {
    const card = drawCard(s, data.events, 'life', { homeRegion: home.region });
    if (card) {
      s.pendingEvent = card;
      s.phase = 'event';
    }
  }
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
  s.phase = 'year';
  return s;
}

function spendWeek(state) {
  assertYear(state);
  if (state.weeks < 1) throw new GameError('You have no free weeks left this year.');
  const s = clone(state);
  s.weeks -= 1;
  return s;
}

export function train(state) {
  const s = spendWeek(state);
  s.trained = true;
  addFitness(s, CONFIG.body.trainGain);
  s.lastResult = 'You trained. Stairs are now slightly less of an event.';
  return s;
}

export function overtime(data, state) {
  const s = spendWeek(state);
  const extra = Math.max(CONFIG.money.overtimeMin, Math.round(grossPay(data, s) * CONFIG.money.overtimeShare));
  s.cash += extra;
  s.lastResult = `Overtime: ${pounds(extra)}. The week is not coming back.`;
  return s;
}

export function buyKit(state, level) {
  assertYear(state);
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
  if (s.study) return [];
  const home = find(data.locations, s.location, 'place');
  return data.careers.careers
    .filter((c) => c.id !== s.career && !careerBlocker(s, c))
    .map((c) => ({ ...clone(c), salary: salary(c, 0, home) }));
}

export function availableCourses(data, s) {
  if (s.study) return [];
  return clone(data.careers.courses.filter((c) => s.education >= c.needsEducation && !s.qualifications.includes(c.grants)));
}

export function changeCareer(data, state, id) {
  assertYear(state);
  const c = career(data, id);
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
  assertYear(state);
  const c = course(data, id);
  if (state.study) throw new GameError('You are already studying something.');
  if (state.qualifications.includes(c.grants)) throw new GameError('You already have this qualification.');
  if (state.education < c.needsEducation) throw new GameError('Your school results will not get you in.');
  const s = clone(state);
  s.study = { courseId: id, yearsDone: 0 };
  s.lastResult = `Enrolled: ${c.name}. It starts next year.`;
  return s;
}

export function move(data, state, id) {
  assertYear(state);
  const m = CONFIG.money;
  const place = find(data.locations, id, 'place');
  if (state.location === id) throw new GameError('You already live there.');
  if (state.moves >= m.movesPerYear) throw new GameError('You have moved enough for one year.');
  if (state.cash - m.moveCost < -m.climbDebtLimit) throw new GameError('You cannot afford the van.');
  const s = clone(state);
  s.cash -= m.moveCost;
  s.location = id;
  s.moves += 1;
  s.lastResult = `You now live in ${place.name}. The new rent applies from next year.`;
  return s;
}

export function end(data, state) {
  assertYear(state);
  const s = clone(state);
  const b = CONFIG.body;
  const studied = isStudying(s);
  if (!studied) s.careerYears += 1;
  else {
    const c = course(data, s.study.courseId);
    if (s.study.yearsDone >= c.years) {
      s.qualifications.push(c.grants);
      s.study = null;
    }
  }
  s.age += 1;
  const jobFitness = studied ? 0 : career(data, s.career).fitnessPerYear;
  addFitness(s, (s.trained ? 0 : b.untrainedDrift) + jobFitness);
  s.yearOpen = false;
  s.lastClimb = null;
  s.lastResult = null;
  s.weeks = 0;
  if (random(s) < deathChance(s.age)) {
    s.phase = 'dead';
    s.death = { cause: 'old-age', age: s.age };
  }
  return s;
}
