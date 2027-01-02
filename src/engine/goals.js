// What to do next: three mountains.
import { CONFIG } from './config.js';
import { path } from './goal.js';
import { quote } from './rules.js';

// A stable number in [0, 1) per life and mountain, so suggestions vary between lives but do not flicker.
function flavour(seed, id) {
  let h = seed | 0;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 15), 0x27d4eb2d);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

export function suggestGoals(data, s) {
  const way = path(data, s);
  const todo = way.steps.find((step) => step.done < step.need);
  const goalGrade = data.mountains.find((m) => m.id === way.peakId)?.grade;
  const isStep = (m) => m.id === way.peakId || Boolean(todo && m.grade >= todo.grade && m.grade < goalGrade);

  const done = data.mountains.filter((m) => s.ticked.includes(m.id));
  const share = (key, value) => done.filter((m) => m[key] === value).length / Math.max(1, done.length);
  const all = data.mountains
    .filter((m) => !s.ticked.includes(m.id))
    .map((peak) => ({
      peak,
      q: quote(data, s, peak.id),
      luck: flavour(s.seed + done.length, peak.id),
      variety: 4 * share('area', peak.area) + 3 * share('setting', peak.setting),
    }));

  const used = [];
  const take = (filters, score) => {
    for (const filter of filters) {
      const pool = all.filter((c) => c.q.status === 'ok' && !used.includes(c) && filter(c));
      if (!pool.length) continue;
      used.push(pool.reduce((a, b) => (score(b) > score(a) ? b : a)));
      return;
    }
  };
  const apart = (c) => (used.some((u) => u.peak.area === c.peak.area) ? 3 : 0);
  const saving = (c) => Math.log(c.q.cost);

  // First, the way forward: the promise itself once it is open, or else the quickest rung.
  take(
    [(c) => c.peak.id === way.peakId, (c) => isStep(c.peak)],
    (c) => -3 * c.q.years - saving(c) - c.variety + 3 * c.luck,
  );
  // Then something close at hand, the first time one everybody has heard of.
  take(
    [
      ...(done.length ? [] : [(c) => c.peak.area === 'uk' && c.q.years === 0]),
      (c) => c.q.years <= 2,
      () => true,
    ],
    (c) => c.peak.grade - 2 * c.q.years - c.variety - apart(c) + 5 * c.luck,
  );
  // And something to look at twice.
  take(
    [(c) => c.q.years >= 1 && c.q.years <= 8, () => true],
    (c) => c.peak.grade + saving(c) - 0.7 * c.q.years - c.variety - apart(c) + 5 * c.luck,
  );
  while (used.length < 3) {
    const before = used.length;
    take([() => true], (c) => -c.q.years + c.luck);
    if (used.length === before) break;
  }

  return used.map((c) => ({ peakId: c.peak.id, quote: c.q, step: isStep(c.peak) }));
}
