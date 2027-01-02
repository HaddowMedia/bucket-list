// The lines shown in a cutaway: work, what life did, and birthdays that matter.
import { CONFIG } from './config.js';
import { random, weighted } from './rng.js';

// Picks from `items` (each with a key) without repeating until all of them have been used.
function fresh(s, items) {
  if (!items.length) return null;
  let pool = items.filter((i) => !s.seen.includes(i.key));
  if (!pool.length) {
    const keys = new Set(items.map((i) => i.key));
    s.seen = s.seen.filter((k) => !keys.has(k));
    pool = items;
  }
  const picked = weighted(s, pool.map(({ key, value }) => ({ key, value })));
  s.seen.push(picked.key);
  return picked.value;
}

// Maybe something happens this year. Changes `s.cash` and returns the line, or null.
export function lifeLine(data, s, used, limit) {
  if (used.length >= limit || random(s) >= CONFIG.story.lifeChance) return null;
  const pool = (data.events.life ?? [])
    .filter((e) => {
      const w = e.when ?? {};
      return !(w.minAge > s.age) && !(w.maxAge < s.age) && !(w.minCash > s.cash)
        && (!w.profession || (s.age < CONFIG.money.retireAge && w.profession.includes(s.profession)))
        && s.cash + (e.cash ?? 0) >= 0 && !used.some((l) => l.text === e.text);
    })
    .map((e) => ({ key: `life:${e.id}`, value: e }));
  const event = fresh(s, pool);
  if (!event) return null;
  s.cash += event.cash ?? 0;
  return event.cash ? { text: event.text, cash: event.cash } : { text: event.text };
}

export function workLine(data, s, from) {
  const retired = s.age > CONFIG.money.retireAge;
  const keyed = (group, lines = []) => lines.map((value, i) => ({ key: `${group}:${i}`, value }));
  const own = retired ? keyed('retired', data.events.retired) : keyed(s.profession, data.events.work?.[s.profession]);
  const any = retired ? [] : keyed('any', data.events.work?.any);
  // Half about this job, half true of any job, until one runs dry.
  const unseen = (lines) => lines.some((l) => !s.seen.includes(l.key));
  const mine = !any.length || (random(s) < 0.5 ? unseen(own) || !unseen(any) : !unseen(any) && unseen(own));
  const line = fresh(s, mine ? own : any);
  if (!line) return null;
  const years = s.age - from;
  return { text: (years === 1 ? line.replaceAll('{years} years', 'one year') : line).replaceAll('{years}', String(years)) };
}

export function birthdayLines(from, to) {
  return CONFIG.story.birthdays
    .filter((age) => age > from && age <= to)
    .map((age) => ({ text: age === CONFIG.money.retireAge ? `You turned ${age} and retired.` : `You turned ${age}.` }));
}
