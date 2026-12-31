export class GameError extends Error {
  constructor(message) {
    super(message);
    this.name = 'GameError';
  }
}

export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

export const clone = (x) => structuredClone(x);

export const pounds = (n) => `${n < 0 ? '-' : ''}£${String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;

export function find(list, id, what) {
  const x = list.find((i) => i.id === id);
  if (!x) throw new GameError(`There is no such ${what}.`);
  return x;
}

// The year's actions are only open between beginYear and endYear, with no card waiting.
export function assertYear(s) {
  const why = yearBlocker(s);
  if (why) throw new GameError(why);
}

export function yearBlocker(s) {
  if (s.phase === 'dead') return 'You are dead. This limits your options.';
  if (s.phase === 'event') return 'Deal with what has happened first.';
  if (s.phase === 'climb') return 'You are currently on a mountain.';
  if (s.phase !== 'year' || !s.yearOpen) return 'The year has not started.';
  return null;
}
