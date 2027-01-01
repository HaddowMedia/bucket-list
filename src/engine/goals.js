// The three mountains put in front of the player.
import { CONFIG } from './config.js';
import { climbsNeeded, quote } from './rules.js';

// A stable number in [0, 1) per life and mountain, so suggestions vary between lives but do not flicker.
function flavour(seed, id) {
  let h = seed | 0;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 15), 0x27d4eb2d);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

export function suggest(data, s) {
  const done = data.mountains.filter((m) => s.ticked.includes(m.id));
  const share = (key, value) => done.filter((m) => m[key] === value).length / Math.max(1, done.length);
  // The hardest grade already open: climbing there is what opens the next one.
  const top = [6, 5, 4, 3, 2].find((g) => !climbsNeeded(data, s, g));
  const stepping = (m) => (m.grade === top && top < 6 && climbsNeeded(data, s, top + 1) ? 1 : 0);

  const all = data.mountains
    .filter((m) => !s.ticked.includes(m.id))
    .map((peak) => ({
      peak,
      q: quote(data, s, peak.id),
      luck: flavour(s.seed, peak.id),
      variety: 4 * share('area', peak.area) + 3 * share('setting', peak.setting),
    }));

  const used = [];
  const pick = (filters, score) => {
    for (const filter of filters) {
      const pool = all.filter((c) => !used.includes(c) && filter(c));
      if (!pool.length) continue;
      const best = pool.reduce((a, b) => (score(b) > score(a) ? b : a));
      used.push(best);
      return best.peak.id;
    }
    return null;
  };

  // The dream: a famous giant there is still time for. It stays put until climbed or out of reach.
  const stillTime = (c) => c.q.status === 'ok' || (c.q.status === 'locked' && s.age + Math.max(7 * (c.peak.grade - top), c.q.years) < CONFIG.climb.closes[c.peak.grade]);
  const famous = (c) => CONFIG.dreams[c.peak.id];
  const dream = pick(
    [(c) => famous(c) && stillTime(c), (c) => c.peak.grade >= 5 && stillTime(c), (c) => stillTime(c) && c.q.status === 'locked', stillTime],
    (c) => (famous(c) ? c.luck ** (1 / famous(c)) : c.peak.grade + c.luck),
  );

  const startable = (c) => c.q.status === 'ok';
  const near = (c) => used.some((u) => u.peak.area === c.peak.area);
  const first = !done.length;
  const reach = pick(
    [
      // The first mountain is one everybody has heard of, and close.
      ...(first ? [(c) => startable(c) && c.peak.area === 'uk' && c.q.years === 0] : []),
      (c) => startable(c) && c.q.years <= 2,
      startable,
    ],
    (c) => 1.5 * c.peak.grade + 3 * stepping(c) - 2 * c.q.years - c.variety - (near(c) ? 2 : 0) + 5 * c.luck,
  );
  const stretch = pick(
    [(c) => startable(c) && c.q.years >= 1 && c.q.years <= 8, startable],
    (c) => 2 * c.peak.grade + Math.log(c.peak.price) + 2 * stepping(c) - 0.7 * c.q.years - c.variety - (near(c) ? 2 : 0) + 4 * c.luck,
  );

  // Late in life there may be only one left. It is not a dream any more, just next.
  return reach ? { reach, stretch, dream } : { reach: dream, stretch: null, dream: null };
}
