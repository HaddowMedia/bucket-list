// The promise: the one mountain at the top of the screen, and the ladder up to it.
import { CONFIG } from './config.js';
import { KINDS, climbsNeeded, price, quote } from './rules.js';
import { find, pounds } from './util.js';
import { weighted } from './rng.js';

// The grades to be worked through before a mountain of `grade`, and how far along each is.
export function steps(data, s, grade) {
  const out = [];
  for (let g = CONFIG.climb.unlockFrom - 1; g < grade; g++) {
    const need = CONFIG.climb.unlockNeeds;
    out.push({ grade: g, kind: KINDS[g], need, done: need - climbsNeeded(data, s, g + 1) });
  }
  return out;
}

// Whether there are still years enough to climb the ladder, prepare and set off.
export function stillTime(data, s, peak) {
  const closes = CONFIG.climb.closes[peak.grade] ?? CONFIG.death.certain;
  const climbs = steps(data, s, peak.grade).reduce((n, step) => n + step.need - step.done, 0);
  return s.age + climbs * CONFIG.climb.restYears + CONFIG.climb.years[peak.grade] < closes;
}

// A famous giant not yet climbed, or failing that the hardest thing there is still time for.
export function choosePeak(data, s) {
  const open = data.mountains.filter((m) => !s.ticked.includes(m.id) && stillTime(data, s, m));
  const famous = open.filter((m) => CONFIG.dreams[m.id]);
  if (famous.length) return weighted(s, famous.map((m) => ({ id: m.id, weight: CONFIG.dreams[m.id] }))).id;
  for (let grade = 6; grade >= CONFIG.climb.unlockFrom; grade--) {
    const pool = open.filter((m) => m.grade === grade);
    if (pool.length) return weighted(s, pool.map((m) => ({ id: m.id }))).id;
  }
  return null;
}

// Once climbed or closed, a goal of the player's own takes its place.
export function refreshGoal(data, s) {
  if (!s.goal) return;
  const peak = find(data.mountains, s.goal.peakId, 'mountain');
  if (!s.ticked.includes(peak.id) && stillTime(data, s, peak)) return;
  const peakId = choosePeak(data, s);
  s.goal = peakId && { peakId, from: 'own' };
}

const plural = (n, word) => `${n} more ${word}${n === 1 ? '' : 's'}`;

export function path(data, s) {
  if (!s.goal) return { peakId: null, from: null, status: 'none', steps: [], next: 'No mountain left to aim for. Climb what you fancy.', cost: 0, closes: null };
  const { peakId, from } = s.goal;
  const peak = find(data.mountains, peakId, 'mountain');
  const ladder = steps(data, s, peak.grade);
  const { cost } = price(s, peak);
  const todo = ladder.find((step) => step.done < step.need);
  let next = 'Ready. Go when you like';
  if (todo) next = `Climb ${plural(todo.need - todo.done, todo.kind)}`;
  else if (quote(data, s, peakId).status !== 'ok') next = 'Earn more, or it closes before you get there';
  else if (cost > s.cash) next = `Save ${pounds(cost - s.cash)} more`;
  return {
    peakId, from, status: next.startsWith('Ready') ? 'ready' : 'climbing', steps: ladder, next,
    cost, closes: CONFIG.climb.closes[peak.grade] ?? null,
  };
}
