// What to do next: three mountains and up to two better jobs.
import { CONFIG } from './config.js';
import { path } from './goal.js';
import { quote } from './rules.js';
import { jobs } from './trip.js';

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

// What the promise still costs: the cheapest way up the ladder, then the mountain.
function stillToPay(data, s) {
  const way = path(data, s);
  if (!way.peakId) return 0;
  const ladder = way.steps.reduce((sum, step) => sum + data.mountains
    .filter((m) => m.grade === step.grade && !s.ticked.includes(m.id))
    .map((m) => m.price).sort((a, b) => a - b).slice(0, step.need - step.done)
    .reduce((n, price) => n + price, 0), 0);
  return ladder + way.cost;
}

// Better jobs whose training pays for itself before retirement, the one that gets to the promise soonest first.
export function suggestJobs(data, s) {
  const { retireAge } = CONFIG.money;
  if (s.age >= retireAge) return [];
  const all = jobs(data, s);
  const now = all.find((j) => j.current).saves;
  const due = stillToPay(data, s);
  const worth = all
    .map((j) => {
      const gain = j.saves - now;
      const earning = retireAge - s.age - j.years;
      // Years until the money for the promise is there: saving for the course, training, then saving on.
      const wait = Math.max(0, j.cost - s.cash) / now;
      const ready = wait + j.years + Math.max(0, due - (s.cash + wait * now - j.cost)) / j.saves;
      return { ...j, gain, ready, net: gain * Math.min(earning, 20) - j.cost - j.years * now };
    })
    .filter((j) => !j.current && j.gain > 0 && j.net > 0);
  const soonest = (a, b) => a.ready - b.ready || b.gain - a.gain;
  const first = worth.sort(soonest)[0];
  // The second is a different bargain: less training if the first is long, more money if it is short.
  const other = worth.filter((j) => j !== first);
  const quicker = other.filter((j) => j.years < first?.years).sort(soonest)[0];
  const richer = other.filter((j) => j.gain > first?.gain).sort(soonest)[0];
  return [first, quicker ?? richer ?? other[0]].filter(Boolean).map(({ net, ready, ...job }) => job);
}
