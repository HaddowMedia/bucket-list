// Choosing event cards and applying what their choices do.
import { CONFIG } from './config.js';
import { addExperience, addFitness } from './body.js';
import { clamp } from './util.js';
import { weighted } from './rng.js';

export function matches(card, s, context = {}) {
  const w = card.when ?? {};
  const { grade, season, setting, area, peakId, homeRegion } = context;
  if (card.once && s.seen.includes(card.id)) return false;
  if (w.minAge != null && s.age < w.minAge) return false;
  if (w.maxAge != null && s.age > w.maxAge) return false;
  if (w.minGrade != null && !(grade >= w.minGrade)) return false;
  if (w.maxGrade != null && !(grade <= w.maxGrade)) return false;
  if (w.season && !w.season.includes(season)) return false;
  if (w.setting && !w.setting.includes(setting)) return false;
  if (w.area && !w.area.includes(area)) return false;
  if (w.peak && !w.peak.includes(peakId)) return false;
  if (w.region && !w.region.includes(homeRegion)) return false;
  if (w.career && !(!s.study && s.age < CONFIG.life.retireAge && w.career.includes(s.career))) return false;
  if (w.minCash != null && s.cash < w.minCash) return false;
  return true;
}

// Picks one eligible card, or null. The result is a copy, safe to keep in state.
export function drawCard(s, events, kind, context, exclude = []) {
  const pool = events.filter((e) => e.kind === kind && !exclude.includes(e.id) && matches(e, s, context));
  if (!pool.length) return null;
  // Cards written for this mountain or this sort of ground come up more often than general ones.
  const specific = (e) => (e.when?.peak ? 8 : e.when?.setting || e.when?.area ? 3 : 1);
  const card = weighted(s, pool.map((e) => ({ e, weight: (e.weight ?? 1) * specific(e) }))).e;
  if (card.once) s.seen.push(card.id);
  return structuredClone({ id: card.id, text: card.text, choices: card.choices });
}

// Everything but `odds`, which only means something during a climb.
export function applyEffects(s, effects = {}) {
  if (effects.cash) s.cash += effects.cash;
  if (effects.fitness) addFitness(s, effects.fitness);
  if (effects.experience) addExperience(s, effects.experience);
  if (effects.weeks) s.weeks = Math.max(0, s.weeks + effects.weeks);
  if (effects.kit) s.kit = clamp(s.kit + effects.kit, 0, CONFIG.kit.prices.length - 1);
}
