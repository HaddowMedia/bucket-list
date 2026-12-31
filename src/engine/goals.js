// The three mountains put in front of the player.
import { CONFIG } from './config.js';
import { computeOdds, quote } from './climb.js';
import { forecast, yearsUntil } from './forecast.js';

// A stable number in [0, 1) per life and peak, so suggestions vary between lives but do not flicker.
function flavour(seed, id) {
  let h = seed | 0;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x5bd1e995);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

export function suggest(data, s) {
  const g = CONFIG.goals;
  const years = forecast(data, s);
  const done = data.mountains.filter((m) => s.ticked.includes(m.id));
  const seen = (key, value) => done.filter((m) => m[key] === value).length / Math.max(1, done.length);

  const all = data.mountains.filter((m) => !s.ticked.includes(m.id)).map((peak) => {
    const q = quote(data, s, peak.id, {}, years);
    const kitted = { ...s, kit: Math.max(s.kit, q.suggestedKit) };
    let wait = q.yearsToAfford;
    if (q.kitCost) wait = q.affordable && s.cash >= q.cost + q.kitCost ? 0 : yearsUntil(years, peak, q.kitCost + q.guideFee, s.trips);
    return {
      peak,
      wait: wait ?? Infinity,
      odds: computeOdds(kitted, peak.grade, { seasonal: q.seasonMatters }),
      now: q.affordable,
      oddsNow: q.odds,
      variety: 5 * seen('area', peak.area) + 4 * seen('setting', peak.setting),
      luck: flavour(s.seed, peak.id),
    };
  });

  const used = [];
  const usedAreas = () => used.map((c) => c.peak.area);
  const choose = (filters, score) => {
    for (const filter of filters) {
      const pool = all.filter((c) => !used.includes(c) && filter(c));
      if (!pool.length) continue;
      const best = pool.reduce((a, b) => (score(b) > score(a) ? b : a));
      used.push(best);
      return best.peak.id;
    }
    return null;
  };

  // The dream is a famous giant, and stays the same until it is climbed.
  const dream = choose(
    [
      // Older players get a dream they could still live to see.
      ...(s.age >= g.realisticFrom ? [5, 4, 3].map((min) => (c) => c.peak.grade >= min && c.wait <= g.dreamYears && c.odds >= g.dreamOdds) : []),
      (c) => c.peak.grade >= 5,
      () => true,
    ],
    (c) => (c.peak.grade >= 5 ? c.luck + (['everest', 'matterhorn', 'k2', 'eiger'].includes(c.peak.id) ? 0.6 : 0) : c.peak.grade),
  );

  const first = !done.length && !Object.keys(s.failures).length;
  const appeal = (c) => 3 * c.peak.grade + Math.log(c.peak.price) - c.variety + 3 * c.luck - (usedAreas().includes(c.peak.area) ? 2 : 0);
  const reach = choose(
    [
      // A first mountain that can be climbed today, preferably one everybody has heard of.
      ...(first ? [(c) => c.now && c.peak.area === 'uk' && c.oddsNow >= g.reachOdds] : []),
      (c) => c.wait <= g.reachYears && c.odds >= g.reachOdds,
      (c) => c.wait <= g.reachYears && c.odds >= g.stretchOdds,
      (c) => c.now,
      () => true,
    ],
    first ? (c) => c.peak.grade + 3 * c.luck : (c) => (c.odds >= g.reachOdds ? appeal(c) - 2 * c.wait + c.odds / 20 : c.odds - 100 - 2 * Math.min(c.wait, 40)),
  );
  const stretch = choose(
    [
      (c) => c.wait >= 2 && c.wait <= g.stretchYears && c.odds >= g.stretchOdds,
      (c) => c.wait >= 1 && c.wait <= g.stretchYears * 2 && c.odds >= g.stretchOdds,
      (c) => c.wait <= g.stretchYears * 2 && c.odds >= g.stretchOdds,
      () => true,
    ],
    // With nothing sensible left, offer the least hopeless.
    (c) => (c.odds >= g.stretchOdds ? appeal(c) + c.odds / 30 : c.odds),
  );

  return { reach, stretch, dream };
}
