// The rules as pure sums: savings, price, years and what is open.
import { CONFIG } from './config.js';
import { find, pounds } from './util.js';

// What each grade is called on screen.
export const KINDS = ['', 'walk', 'hike', 'trek', 'alpine climb', 'serious climb', 'expedition'];

// What a year in this job, in this place, at this age puts by.
export function saving(data, s, careerId = s.career, age = s.age) {
  const m = CONFIG.money;
  if (age >= m.retireAge) return m.pensionSaving;
  const home = find(data.locations, s.location, 'place');
  const pay = find(data.careers.careers, careerId, 'job').pay * home.payFactor;
  const takeHome = pay - Math.max(0, pay - m.taxFreeUpTo) * m.taxRate;
  const living = m.living + Math.max(0, takeHome - m.creepFrom) * m.creepShare;
  return Math.max(m.minSaving, Math.round((takeHome - home.rent - living) / 50) * 50);
}

// Savings after one more year, at `age`. In retirement part of the pot goes on living.
export function afterYear(data, s, cash, age) {
  const m = CONFIG.money;
  const kept = age >= m.retireAge ? Math.round(cash * (1 - m.retiredDrawdown)) : cash;
  return kept + saving(data, s, s.career, age);
}

export function price(s, peak) {
  const gear = peak.grade >= CONFIG.climb.gearFrom && !s.gear ? CONFIG.climb.gearPrice : 0;
  return { price: peak.price, gear, cost: peak.price + gear };
}

// Whole years until a trip can leave: preparation, or saving up, whichever is longer.
export function yearsFor(data, s, peak) {
  const { cost } = price(s, peak);
  let cash = s.cash;
  let years = 0;
  while (years < CONFIG.climb.years[peak.grade] || cash < cost) {
    years += 1;
    cash = afterYear(data, s, cash, s.age + years);
    if (s.age + years >= CONFIG.death.certain) break;
  }
  return years;
}

// How many more climbs of the grade below (or harder) are needed.
export function climbsNeeded(data, s, grade) {
  if (grade < CONFIG.climb.unlockFrom) return 0;
  const done = data.mountains.filter((m) => m.grade >= grade - 1 && s.ticked.includes(m.id)).length;
  return Math.max(0, CONFIG.climb.unlockNeeds - done);
}

export function quote(data, s, peakId) {
  const peak = find(data.mountains, peakId, 'mountain');
  const years = yearsFor(data, s, peak);
  const need = climbsNeeded(data, s, peak.grade);
  const closes = CONFIG.climb.closes[peak.grade];
  const q = (status, reason = null) => ({ status, reason, ...price(s, peak), years });

  if (s.ticked.includes(peakId)) return q('ticked', 'Already ticked. The list does not take seconds.');
  if (closes && s.age >= closes) return q('too-old', `Too late for this one. It closed at ${closes}.`);
  if (need) {
    return q('locked', `Do ${need} more ${KINDS[peak.grade - 1]}${need === 1 ? '' : 's'} first.`);
  }
  if (closes && s.age + years >= closes) return q('too-old', `You would be ${s.age + years} by then. It closes at ${closes}.`);
  if (s.age + years >= CONFIG.death.certain) return q('never', `There are not enough years left to save ${pounds(price(s, peak).cost)}.`);
  return q('ok');
}
