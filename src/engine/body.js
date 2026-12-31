import { CONFIG } from './config.js';
import { clamp, find } from './util.js';

export function fitnessCeiling(age) {
  const b = CONFIG.body;
  if (age <= b.ceilingFullUntil) return b.fitnessMax;
  const slow = Math.min(age, b.fastDeclineFrom) - b.ceilingFullUntil;
  const fast = Math.max(0, age - b.fastDeclineFrom);
  return Math.max(0, b.fitnessMax - slow * b.declinePerYear - fast * b.fastDeclinePerYear);
}

export function addFitness(s, n) {
  s.fitness = Math.round(clamp(s.fitness + n, 0, fitnessCeiling(s.age)) * 10) / 10;
}

// A year of living: fitness drifts towards what job, home and lifestyle support.
export function ageBody(data, s) {
  const b = CONFIG.body;
  const home = find(data.locations, s.location, 'place');
  const resting = s.study || s.age >= CONFIG.life.retireAge;
  const job = resting ? 0 : find(data.careers.careers, s.career, 'job').fitnessPerYear;
  const level = b.baseLevel + job * b.perJobPoint + (home.hills ?? 0) * b.perHill + CONFIG.lifestyle[s.lifestyle].fitness;
  addFitness(s, (Math.min(level, fitnessCeiling(s.age)) - s.fitness) * b.drift);
}

export function addExperience(s, n) {
  s.experience = clamp(s.experience + n, 0, CONFIG.body.experienceMax);
}

export function deathChance(age) {
  const l = CONFIG.life;
  if (age >= l.certainDeathAge) return 1;
  if (age < l.deathFromAge) return 0;
  return l.deathBase * l.deathGrowth ** (age - l.deathFromAge);
}
