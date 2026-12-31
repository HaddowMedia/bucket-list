// Saving and loading. Nothing here may stop the game loading. Older saves are left alone.
import { CONFIG } from '../engine/index.js';

const SAVE = 'bucketlist.save.v3';
const BEST = 'bucketlist.best.v3';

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
  const button = (c) => typeof c?.label === 'string';
  const trip = (t) => (t?.kind === 'train' ? has(data.careers.careers, t.jobId) : peak(t?.peakId));
  return s && s.version === CONFIG.stateVersion
    && ['hub', 'event', 'barrier', 'summit', 'dead'].includes(s.phase)
    && ['rng', 'age', 'cash', 'deathAge'].every((k) => num(s[k]))
    && typeof s.name === 'string' && typeof s.birth?.text === 'string'
    && has(data.locations, s.location) && has(data.careers.careers, s.career)
    && ['ticked', 'inherited'].every((k) => Array.isArray(s[k]) && s[k].every(peak))
    && Array.isArray(s.trained) && Array.isArray(s.seen) && Array.isArray(s.ancestors)
    && (s.phase !== 'event' || (typeof s.pendingEvent?.text === 'string' && s.pendingEvent.choices?.every(button)))
    && (s.phase !== 'barrier' || (typeof s.barrier?.text === 'string' && button(s.barrier.pay) && button(s.barrier.wait) && trip(s.trip)))
    && (s.phase !== 'summit' || peak(s.summit?.peakId))
    && (s.phase !== 'dead' || num(s.death?.age));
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
  const empty = { lives: 0, ticks: 0, name: '', familyTicks: 0 };
  try {
    const b = JSON.parse(read(BEST)) ?? {};
    for (const k of ['lives', 'ticks', 'familyTicks']) if (num(b[k])) empty[k] = b[k];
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
  write(BEST, best);
}
