// Quotes, odds and climb resolution.
import { CONFIG } from './config.js';
import { addExperience, addFitness } from './body.js';
import { applyEffects, drawCard } from './cards.js';
import { forecast, yearsUntil } from './forecast.js';
import { isRetired, weeklyTakeHome } from './money.js';
import { GameError, assertHub, clamp, clone, find, hubBlocker, pounds } from './util.js';
import { randInt, random } from './rng.js';

export function suggestedKit(grade, season) {
  const extra = season === 'winter' ? CONFIG.kit.winterExtra : 0;
  return clamp(grade - 1 + extra, 0, CONFIG.kit.prices.length - 1);
}

export function computeOdds(s, grade, { season = 'summer', guide = false, seasonal = true } = {}, cardBonus = 0) {
  const o = CONFIG.odds;
  const gap = s.kit - suggestedKit(grade, seasonal ? season : 'summer');
  let score = o.base + o.fitnessWeight * (s.fitness - o.fitnessMid) + o.experienceWeight * s.experience - o.need[grade] + cardBonus;
  score += gap < 0 ? -gap * o.kitShort : gap > 0 ? o.kitExtra : 0;
  if (seasonal) {
    score += o.season[season];
    if (season === 'winter') score -= o.winterBase + o.winterPerGrade * grade;
  }
  if (guide || grade >= CONFIG.climb.guideIncludedFrom) score += o.guide;
  score -= Math.max(0, (s.age ?? 0) - o.kneesFrom) * o.kneesPerYear;
  return Math.round(clamp(score, o.min, o.max));
}

export const oddsWord = (odds) => CONFIG.odds.words.find(([min]) => odds >= min)[1];

function normalise(peak, { season = 'summer', guide = false } = {}) {
  if (!CONFIG.seasons.includes(season)) throw new GameError('That is not a season.');
  return {
    season,
    guide: peak.grade >= CONFIG.climb.guideIncludedFrom || Boolean(guide),
    seasonal: CONFIG.climb.seasonalAreas.includes(peak.area),
  };
}

export function quote(data, s, peakId, options, years) {
  const c = CONFIG.climb;
  const peak = find(data.mountains, peakId, 'mountain');
  const opts = normalise(peak, options);
  const guideFee = opts.guide ? c.guideFee[peak.grade] : 0;
  const unpaidWeeks = Math.max(0, peak.weeks - s.weeks);
  const unpaid = unpaidWeeks * weeklyTakeHome(s.lastYear);
  const cost = peak.price + unpaid + guideFee;
  const odds = computeOdds(s, peak.grade, opts);
  const kit = suggestedKit(peak.grade, opts.seasonal ? opts.season : 'summer');

  const blockers = [];
  const notNow = hubBlocker(s);
  if (notNow) blockers.push(notNow);
  if (s.ticked.includes(peakId)) blockers.push('Already ticked. The list does not take seconds.');

  const timeNow = s.trips === 0 && unpaidWeeks <= c.maxUnpaidWeeks - s.unpaidUsed;
  const affordable = timeNow && s.cash >= cost;
  return {
    cost, price: peak.price, unpaid, guideFee, weeks: peak.weeks, odds, word: oddsWord(odds), blockers, affordable,
    yearsToAfford: affordable ? 0 : yearsUntil(years ?? forecast(data, s), peak, guideFee, s.trips),
    restYears: s.trips,
    suggestedKit: kit,
    kitCost: s.kit < kit ? CONFIG.kit.prices[kit] : 0,
    guideIncluded: peak.grade >= c.guideIncludedFrom,
    seasonMatters: opts.seasonal,
  };
}

export function start(data, state, peakId, options) {
  assertHub(state);
  const s = clone(state);
  const q = quote(data, s, peakId, options);
  if (q.blockers.length) throw new GameError(q.blockers[0]);
  if (!q.affordable) {
    if (s.trips > 0) throw new GameError(`Nobody will give you more leave for ${s.trips === 1 ? 'a year' : `${s.trips} years`}.`);
    throw new GameError(s.cash < q.cost ? `It costs ${pounds(q.cost)}. You do not have it.` : 'No more time off this year.');
  }
  const peak = find(data.mountains, peakId, 'mountain');
  s.cash -= q.cost;
  s.unpaidUsed += Math.max(0, peak.weeks - s.weeks);
  s.weeks = Math.max(0, s.weeks - peak.weeks);
  s.phase = 'climb';
  s.lastClimb = null;
  s.lastResult = null;
  s.passed = null;
  s.climb = {
    peakId, options: normalise(peak, options), cost: q.cost,
    stage: 0, stages: CONFIG.climb.stages[peak.grade], used: [], bonus: 0, pressedOn: false,
    card: null, odds: q.odds, word: q.word, lastChange: 0,
  };
  advance(data, s, peak);
  return s;
}

export function choose(data, state, i) {
  if (state.phase !== 'climb') throw new GameError('You are not on a mountain.');
  const s = clone(state);
  const choice = s.climb.card.choices[i];
  if (!choice) throw new GameError('That is not one of the choices.');
  const peak = find(data.mountains, s.climb.peakId, 'mountain');
  const effects = choice.effects ?? {};
  const before = s.climb.odds;
  applyEffects(s, effects);
  s.climb.bonus += effects.odds ?? 0;
  s.lastResult = choice.result;
  s.climb.card = null;
  updateOdds(s, peak);
  s.climb.lastChange = s.climb.odds - before;
  if (choice.turnBack) {
    finish(s, peak, 'turned-back', `You turned back on ${peak.name}. It was sensible. People will ask anyway.`);
  } else {
    if (choice.pressOn) s.climb.pressedOn = true;
    advance(data, s, peak);
  }
  return s;
}

function updateOdds(s, peak) {
  s.climb.odds = computeOdds(s, peak.grade, s.climb.options, s.climb.bonus);
  s.climb.word = oddsWord(s.climb.odds);
}

// Deals the next stage's card, or rolls the dice when there are none left.
function advance(data, s, peak) {
  const c = s.climb;
  if (c.stage < c.stages) {
    const context = { grade: peak.grade, season: c.options.season, setting: peak.setting, area: peak.area, peakId: peak.id };
    const card = drawCard(s, data.events, 'climb', context, c.used);
    if (card) {
      c.stage += 1;
      c.used.push(card.id);
      c.card = card;
      return;
    }
  }
  resolve(s, peak);
}

export function canDie(grade, odds, pressedOn) {
  const o = CONFIG.outcome;
  return grade >= o.deathMinGrade && odds < o.deathOddsBelow && pressedOn;
}

function resolve(s, peak) {
  const o = CONFIG.outcome;
  updateOdds(s, peak);
  const roll = random(s) * 100;
  if (roll < s.climb.odds) {
    finish(s, peak, 'summit', `You reached the top of ${peak.name}. It has been noted, mainly by you.`);
  } else if (canDie(peak.grade, s.climb.odds, s.climb.pressedOn) && random(s) < o.deathChance) {
    finish(s, peak, 'dead', `You did not come down from ${peak.name}. The rescue team did everything that could be done.`);
  } else if (roll - s.climb.odds > o.injuryMargin) {
    finish(s, peak, 'injured', `You were hurt on ${peak.name}. The next few months belong to a physiotherapist.`);
  } else {
    finish(s, peak, 'turned-back', `${peak.name} got the better of you. You walked down, which was the right direction.`);
  }
}

function finish(s, peak, outcome, text) {
  const b = CONFIG.body;
  const summit = outcome === 'summit';
  s.lastClimb = { peakId: peak.id, outcome, text, odds: s.climb.odds, cost: s.climb.cost };
  if (summit) {
    s.ticked.push(peak.id);
    if (s.goal === peak.id) s.goal = null;
  } else s.failures[peak.id] = (s.failures[peak.id] ?? 0) + 1;
  addExperience(s, peak.grade * (summit ? b.summitExperiencePerGrade : b.failExperiencePerGrade));
  addFitness(s, peak.grade * b.climbFitnessPerGrade);
  if (outcome === 'injured') addFitness(s, -randInt(s, ...CONFIG.outcome.injuryFitnessLoss));
  const c = CONFIG.climb;
  s.trips = isRetired(s.age) ? c.restRetired : summit ? c.restYears[peak.grade] : c.restAfterFailure;
  s.climb = null;
  if (outcome === 'dead') {
    s.phase = 'dead';
    s.death = { cause: 'mountain', peakId: peak.id, age: s.age };
  } else {
    s.phase = 'hub';
  }
}
