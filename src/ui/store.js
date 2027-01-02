// Saving and loading. Nothing here may stop the game loading. Older saves are left alone.
import { CONFIG } from '../engine/index.js';

const SAVE = 'bucketlist.save.v6';
const BEST = 'bucketlist.best.v6';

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
  const trade = (id) => has(data.professions, id);
  const cutaway = (c) => c && ['after', 'before', 'training'].includes(c.kind) && (c.kind === 'training' ? typeof c.job === 'string' : peak(c.peakId))
    && ['from', 'to', 'cashFrom', 'cashTo'].every((k) => num(c[k])) && Array.isArray(c.lines) && c.lines.every((l) => typeof l?.text === 'string');
  return s && s.version === CONFIG.stateVersion
    && ['choose', 'hub', 'cutaway', 'challenge', 'summit', 'dead'].includes(s.phase)
    && ['rng', 'age', 'cash', 'deathAge'].every((k) => num(s[k]))
    && typeof s.name === 'string'
    && s.look && ['face', 'eyes', 'nose', 'mouth', 'hair', 'skin', 'hairColour'].every((k) => num(s.look[k]))
    && has(data.locations, s.location)
    && (s.phase === 'choose' ? s.choices?.length > 0 && s.choices.every((c) => trade(c.professionId)) : trade(s.profession) && num(s.rung))
    && Array.isArray(s.origin?.stones) && typeof s.origin.text === 'string'
    && (s.promise == null || peak(s.promise)) && (s.goal == null || peak(s.goal.peakId))
    && ['ticked', 'inherited'].every((k) => Array.isArray(s[k]) && s[k].every(peak))
    && (s.phase !== 'cutaway' || cutaway(s.cutaway))
    && (s.phase !== 'challenge' || (peak(s.challenge?.peakId) && ['timing', 'breath'].includes(s.challenge.kind) && num(s.challenge.moves) && typeof s.challenge.text === 'string'))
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
