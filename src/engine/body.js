import { CONFIG } from './config.js';
import { clamp } from './util.js';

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

export function addExperience(s, n) {
  s.experience = clamp(s.experience + n, 0, CONFIG.body.experienceMax);
}

export function deathChance(age) {
  const l = CONFIG.life;
  if (age >= l.certainDeathAge) return 1;
  if (age < l.deathFromAge) return 0;
  return l.deathBase * l.deathGrowth ** (age - l.deathFromAge);
}
