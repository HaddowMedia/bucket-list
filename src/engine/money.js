// What a year pays and costs. Used both to live years and to forecast them.
import { CONFIG } from './config.js';
import { find } from './util.js';

export function tax(pay) {
  const m = CONFIG.money;
  return Math.round(Math.max(0, pay - m.taxFreeUpTo) * m.taxRate);
}

// Gross annual pay for a career after `years` in it, in a given place.
export function salary(career, years, location) {
  const step = Math.min(Math.floor(years / CONFIG.money.payStepYears), career.pay.length - 1);
  return Math.round(career.pay[step] * location.payFactor);
}

export const isRetired = (age) => age >= CONFIG.life.retireAge;

// A course chosen this year does not replace work until the next one.
export const isStudying = (s) => Boolean(s.study && s.study.yearsDone > 0);

export function leaveWeeks(data, s) {
  if (isRetired(s.age)) return CONFIG.climb.retiredWeeks;
  return isStudying(s)
    ? find(data.careers.courses, s.study.courseId, 'course').freeWeeks
    : find(data.careers.careers, s.career, 'job').freeWeeks;
}

// Money set aside for a chosen mountain is left alone; the rest above the line attracts claims.
function keepFrom(data, s) {
  const m = CONFIG.money;
  if (s.earmarkAll) return Infinity;
  if (!s.goal) return m.spillFrom;
  return Math.max(m.spillFrom, find(data.mountains, s.goal, 'mountain').price * m.earmarkMargin);
}

// The ledger for the year `s` is in, given `s.cash` brought forward.
export function ledger(data, s) {
  const m = CONFIG.money;
  const home = find(data.locations, s.location, 'place');
  const retired = isRetired(s.age);
  const course = isStudying(s) ? find(data.careers.courses, s.study.courseId, 'course') : null;
  const style = CONFIG.lifestyle[s.lifestyle];
  let pay;
  if (course) pay = course.income;
  else {
    const gross = salary(find(data.careers.careers, s.career, 'job'), s.careerYears, home);
    pay = retired
      ? Math.max(m.pensionMin, Math.round(gross * m.pensionShare))
      : Math.round(gross * (1 + style.payBonus));
  }
  const takeHome = pay - tax(pay);
  const midlife = s.age >= m.midlife.from && s.age < m.midlife.to ? m.midlife.extra : 0;
  const year = {
    pay,
    tax: tax(pay),
    rent: home.rent,
    living: m.livingCosts + midlife + Math.round(Math.max(0, takeHome - m.creepFrom) * m.creepShare),
    training: style.cost,
    interest: s.cash < 0 ? Math.round(-s.cash * m.debtInterest) : 0,
    fee: course ? Math.round(course.cost / course.years) : 0,
    spill: Math.round(Math.max(0, s.cash - keepFrom(data, s)) * m.spillShare),
    retired,
  };
  year.net = year.pay - year.tax - year.rent - year.living - year.training - year.interest - year.fee - year.spill;
  return year;
}

// Turns the calendar over: closes the old year's work and study, then moves `s` on one year.
// Returns notes worth telling the player. Mutates `s` (callers pass a copy).
export function turnYear(data, s) {
  const notes = [];
  if (isStudying(s)) {
    const course = find(data.careers.courses, s.study.courseId, 'course');
    if (s.study.yearsDone >= course.years) {
      s.qualifications.push(course.grants);
      s.study = null;
      notes.push(`${course.name}: passed. Better jobs will now read your letters.`);
    }
  } else if (!isRetired(s.age)) {
    const job = find(data.careers.careers, s.career, 'job');
    const step = (years) => Math.min(Math.floor(years / CONFIG.money.payStepYears), job.pay.length - 1);
    if (job.pay[step(s.careerYears + 1)] > job.pay[step(s.careerYears)]) notes.push('A pay rise. Small, but they made a speech.');
    s.careerYears += 1;
  }
  s.age += 1;
  if (s.age === CONFIG.life.retireAge) {
    s.study = null;
    notes.push('You retire. The pension is modest and the diary is empty.');
  }
  if (s.study) s.study.yearsDone += 1;
  return notes;
}

// Pays the year's ledger into `s`.
export function payYear(data, s) {
  const year = ledger(data, s);
  s.cash += year.net;
  s.lastYear = year;
  s.weeks = leaveWeeks(data, s);
  s.unpaidUsed = 0;
  s.trips = Math.max(0, s.trips - 1);
  s.moves = 0;
}

export const weeklyTakeHome = (year) => Math.round((year.pay - year.tax) / 52);
