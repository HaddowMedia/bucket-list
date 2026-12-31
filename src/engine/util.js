export class GameError extends Error {
  constructor(message) {
    super(message);
    this.name = 'GameError';
  }
}

export const clone = (x) => structuredClone(x);

export const pounds = (n) => `£${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;

export function find(list, id, what) {
  const x = list.find((i) => i.id === id);
  if (!x) throw new GameError(`There is no such ${what}.`);
  return x;
}

export function assertPhase(s, phase) {
  if (s.phase === phase) return;
  throw new GameError(s.phase === 'dead' ? 'You are dead. This limits your options.' : 'Not just now.');
}
