// Saving and loading. Nothing here may stop the game loading.
import { CONFIG } from '../engine/index.js';

const SAVE = 'bucketlist.save.v1';
const BEST = 'bucketlist.best.v1';

function read(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

const num = Number.isFinite;

function validState(s, data) {
  const has = (list, id) => list.some((x) => x.id === id);
  const peak = (id) => has(data.mountains, id);
  const card = (c) => c && typeof c.text === 'string' && Array.isArray(c.choices) && c.choices.every((x) => typeof x?.label === 'string');
  return s && s.version === CONFIG.stateVersion
    && ['birth', 'year', 'event', 'climb', 'dead'].includes(s.phase)
    && ['rng', 'age', 'cash', 'fitness', 'experience', 'education', 'kit', 'weeks', 'careerYears', 'moves', 'generation'].every((k) => num(s[k]))
    && typeof s.name === 'string' && typeof s.birth?.text === 'string' && has(data.locations, s.birth.place)
    && has(data.locations, s.location) && has(data.careers.careers, s.career)
    && (s.study === null || (has(data.careers.courses, s.study?.courseId) && num(s.study.yearsDone)))
    && CONFIG.kit.names[s.kit] !== undefined
    && ['ticked', 'inherited'].every((k) => Array.isArray(s[k]) && s[k].every(peak))
    && ['qualifications', 'seen', 'ancestors'].every((k) => Array.isArray(s[k]))
    && s.failures && typeof s.failures === 'object' && Object.keys(s.failures).every(peak)
    && (s.phase !== 'event' || card(s.pendingEvent))
    && (s.phase !== 'climb' || (card(s.climb?.card) && peak(s.climb.peakId) && num(s.climb.odds) && s.climb.options && Array.isArray(s.climb.used)))
    && (!s.lastClimb || (peak(s.lastClimb.peakId) && typeof s.lastClimb.text === 'string'))
    && (s.phase !== 'dead' || (num(s.death?.age) && (s.death.cause !== 'mountain' || peak(s.death.peakId))));
}

// Returns { game: {state, ui} | null, corrupt: boolean }.
export function loadGame(data) {
  const raw = read(SAVE);
  if (raw === null) return { game: null, corrupt: false };
  try {
    const game = JSON.parse(raw);
    if (validState(game.state, data)) return { game: { state: game.state, ui: { ...game.ui } }, corrupt: false };
  } catch { /* handled below */ }
  return { game: null, corrupt: true };
}

export const saveGame = (state, ui) => write(SAVE, { state, ui });

export function clearGame() {
  try { localStorage.removeItem(SAVE); } catch { /* storage is unavailable */ }
}

export function loadBest() {
  const empty = { lives: 0, ticks: 0, name: '', familyTicks: 0, age: 0 };
  try {
    const b = JSON.parse(read(BEST)) ?? {};
    for (const k of ['lives', 'ticks', 'familyTicks', 'age']) if (num(b[k])) empty[k] = b[k];
    if (typeof b.name === 'string') empty.name = b.name;
  } catch { /* start the records again */ }
  return empty;
}

export function recordLife(obituary) {
  const best = loadBest();
  best.lives += 1;
  if (obituary.ticks > best.ticks || !best.name) {
    best.ticks = obituary.ticks;
    best.name = obituary.name;
  }
  best.familyTicks = Math.max(best.familyTicks, obituary.familyTicks);
  best.age = Math.max(best.age, obituary.age);
  write(BEST, best);
}
