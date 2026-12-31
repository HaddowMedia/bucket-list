// How many years of the current job and lifestyle a trip needs. No events, no luck.
import { CONFIG } from './config.js';
import { leaveWeeks, payYear, turnYear, weeklyTakeHome } from './money.js';

export function forecast(data, s) {
  const f = {
    age: s.age, cash: s.cash, location: s.location, career: s.career, careerYears: s.careerYears,
    study: s.study && { ...s.study }, qualifications: [...s.qualifications], lifestyle: s.lifestyle,
    earmarkAll: true, // saving for a mountain: see keepFrom in money.js
  };
  const years = [];
  for (let n = 1; n <= CONFIG.goals.horizon && f.age < CONFIG.life.certainDeathAge; n++) {
    turnYear(data, f);
    payYear(data, f);
    years.push({ n, cash: f.cash, leave: leaveWeeks(data, f), weekly: weeklyTakeHome(f.lastYear) });
  }
  return years;
}

// Years until the trip (plus `extra` pounds) is covered, or null if it never is.
// `rest` years must pass first, whatever the money says.
export function yearsUntil(years, peak, extra = 0, rest = 0) {
  const hit = years.find((y) => {
    const unpaidWeeks = Math.max(0, peak.weeks - y.leave);
    return y.n >= rest && unpaidWeeks <= CONFIG.climb.maxUnpaidWeeks && y.cash >= peak.price + extra + unpaidWeeks * y.weekly;
  });
  return hit ? hit.n : null;
}
