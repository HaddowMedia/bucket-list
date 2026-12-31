// Quotes, odds and climb resolution.
import { CONFIG } from './config.js';
import { addExperience, addFitness } from './body.js';
import { applyEffects, drawCard } from './cards.js';
import { GameError, assertYear, clamp, clone, find, yearBlocker } from './util.js';
import { randInt, random } from './rng.js';

export function regionDistance(regions, from, to) {
  const max = CONFIG.climb.travel.length - 1;
  let frontier = [from];
  const seen = new Set(frontier);
  for (let d = 0; d < max; d++) {
    if (frontier.includes(to)) return d;
    frontier = frontier
      .flatMap((id) => regions.find((r) => r.id === id)?.neighbours ?? [])
      .filter((id) => !seen.has(id) && seen.add(id));
  }
  return max;
}

export function suggestedKit(grade, season) {
  const extra = season === 'winter' ? CONFIG.kit.winterExtra : 0;
  return clamp(grade - 1 + extra, 0, CONFIG.kit.prices.length - 1);
}

export function computeOdds(s, grade, { season, route, guide }, cardBonus = 0) {
  const o = CONFIG.odds;
  const gap = s.kit - suggestedKit(grade, season);
  let score = o.base + o.fitnessWeight * (s.fitness - o.fitnessMid) + o.experienceWeight * s.experience - o.need[grade] + cardBonus;
  score += gap < 0 ? -gap * o.kitShort : gap > 0 ? o.kitExtra : 0;
  score += o.season[season];
  if (season === 'winter') score -= o.winterBase + o.winterPerGrade * grade;
  if (route === 'safe') score += o.safeRoute;
  if (guide) score += o.guide;
  return Math.round(clamp(score, o.min, o.max));
}

export const oddsWord = (odds) => CONFIG.odds.words.find(([min]) => odds >= min)[1];

function normalise({ season = 'summer', route = 'standard', guide = false } = {}) {
  if (!CONFIG.seasons.includes(season)) throw new GameError('That is not a season.');
  if (!CONFIG.routes.includes(route)) throw new GameError('That is not a route.');
  return { season, route, guide: Boolean(guide) };
}

export function quote(data, s, peakId, options) {
  const c = CONFIG.climb;
  const peak = find(data.mountains, peakId, 'mountain');
  const opts = normalise(options);
  const home = find(data.locations, s.location, 'place');
  const distance = regionDistance(data.regions, home.region, peak.region);
  const travel = c.travel[distance];
  const daily = c.dailyCost[peak.grade];
  const guideFee = opts.guide ? c.guideFee[peak.grade] : 0;
  const weeks = c.weeks[peak.grade] + (opts.route === 'safe' ? c.safeExtraWeeks : 0);
  const odds = computeOdds(s, peak.grade, opts);

  const blockers = [];
  const notNow = yearBlocker(s);
  if (notNow) blockers.push(notNow);
  if (s.ticked.includes(peakId)) blockers.push('Already ticked. The list does not take seconds.');
  if (!notNow && s.weeks < weeks) blockers.push(`Needs ${weeks} free weeks. You have ${s.weeks}.`);
  if (-s.cash > CONFIG.money.climbDebtLimit) blockers.push('You are too far in debt to go anywhere.');
  if (peak.grade >= c.guideRequiredGrade && !opts.guide && s.experience < c.guideWaivedExperience) {
    blockers.push('You need a guide for this. Experience would also do, and you lack it.');
  }

  return {
    cost: travel + daily + guideFee,
    weeks, odds, word: oddsWord(odds), blockers,
    travel, daily, guideFee, distance, suggestedKit: suggestedKit(peak.grade, opts.season),
  };
}

export function start(data, state, peakId, options) {
  assertYear(state);
  const s = clone(state);
  const q = quote(data, s, peakId, options);
  if (q.blockers.length) throw new GameError(q.blockers[0]);
  const peak = find(data.mountains, peakId, 'mountain');
  s.cash -= q.cost;
  s.weeks -= q.weeks;
  s.phase = 'climb';
  s.lastClimb = null;
  s.lastResult = null;
  const [min, max] = CONFIG.climb.cards[peak.grade];
  s.climb = {
    peakId, options: normalise(options), cost: q.cost,
    cardsLeft: randInt(s, min, max), used: [], bonus: 0, pressedOn: false,
    card: null, odds: q.odds, word: q.word,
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
  applyEffects(s, effects);
  s.climb.bonus += effects.odds ?? 0;
  s.lastResult = choice.result;
  s.climb.card = null;
  updateOdds(s, peak);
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

// Deals the next card, or rolls the dice when there are none left.
function advance(data, s, peak) {
  if (s.climb.cardsLeft > 0) {
    const context = { grade: peak.grade, season: s.climb.options.season, region: peak.region };
    const card = drawCard(s, data.events, 'climb', context, s.climb.used);
    if (card) {
      s.climb.cardsLeft -= 1;
      s.climb.used.push(card.id);
      s.climb.card = card;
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
    finish(s, peak, 'injured', `You were hurt on ${peak.name}. The rest of the year belongs to a physiotherapist.`);
  } else {
    finish(s, peak, 'turned-back', `${peak.name} got the better of you. You walked down, which was the right direction.`);
  }
}

function finish(s, peak, outcome, text) {
  const b = CONFIG.body;
  const summit = outcome === 'summit';
  s.lastClimb = { peakId: peak.id, outcome, text, odds: s.climb.odds, cost: s.climb.cost };
  if (summit) s.ticked.push(peak.id);
  else s.failures[peak.id] = (s.failures[peak.id] ?? 0) + 1;
  addExperience(s, peak.grade * (summit ? b.summitExperiencePerGrade : b.failExperiencePerGrade));
  addFitness(s, peak.grade * b.climbFitnessPerGrade);
  if (outcome === 'injured') {
    addFitness(s, -randInt(s, ...CONFIG.outcome.injuryFitnessLoss));
    s.weeks = 0;
  }
  s.climb = null;
  if (outcome === 'dead') {
    s.phase = 'dead';
    s.yearOpen = false;
    s.death = { cause: 'mountain', peakId: peak.id, age: s.age };
  } else {
    s.phase = 'year';
  }
}
