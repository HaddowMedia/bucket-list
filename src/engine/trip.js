// Everything that makes years pass: going for a mountain, training, resting.
import { CONFIG } from './config.js';
import { refreshGoal } from './goal.js';
import { afterYear, price, quote, saving } from './rules.js';
import { birthdayLines, lifeLine, workLine } from './story.js';
import { GameError, assertPhase, clone, find } from './util.js';
import { weighted } from './rng.js';

function die(s) {
  s.phase = 'dead';
  s.death = { age: s.age };
  s.trip = null;
  s.challenge = null;
  s.summit = null;
  s.cutaway = null;
}

// Moves on one year. False if it was the last.
function liveYear(data, s, earning = true) {
  s.age += 1;
  if (s.age >= s.deathAge) {
    die(s);
    return false;
  }
  if (earning) s.cash = afterYear(data, s, s.cash, s.age);
  return true;
}

// Lives years until `done`, then sets the cutaway that tells them. False if they did not survive.
function stretch(data, s, { kind, subject, done, lifeLimit, earning, note }) {
  const from = s.age;
  const cashFrom = s.cash;
  const life = [];
  while (!done()) {
    if (!liveYear(data, s, earning)) return false;
    const line = lifeLine(data, s, life, lifeLimit(s.age - from));
    if (line) life.push(line);
  }
  const first = note ? { text: note } : workLine(data, s, from);
  refreshGoal(data, s);
  s.cutaway = {
    kind, ...subject, from, to: s.age, cashFrom, cashTo: s.cash,
    lines: [...(first ? [first] : []), ...life, ...birthdayLines(from, s.age)],
  };
  s.phase = 'cutaway';
  return true;
}

function firstInArea(data, s, peak) {
  return !data.mountains.some((m) => m.id !== peak.id && m.area === peak.area && s.ticked.includes(m.id));
}

function summit(data, s, slips, result) {
  const peak = find(data.mountains, s.trip.peakId, 'mountain');
  const first = firstInArea(data, s, peak);
  s.ticked.push(peak.id);
  s.summit = {
    peakId: peak.id, age: s.age, cost: s.trip.paid, years: s.age - s.trip.from, slips, firstInArea: first,
    result: result ?? data.events.summits?.[peak.id] ?? `You reached the top of ${peak.name}. It has been noted, mainly by you.`,
  };
  s.trip = null;
  s.challenge = null;
  refreshGoal(data, s);
  s.phase = 'summit';
}

function challengeFor(data, s, peak) {
  const pool = (data.events.challenges ?? []).filter((c) => {
    const w = c.when ?? {};
    return !(w.minGrade > peak.grade) && !(w.maxGrade < peak.grade)
      && (!w.setting || w.setting.includes(peak.setting))
      && (!w.area || w.area.includes(peak.area))
      && (!w.peak || w.peak.includes(peak.id));
  });
  if (!pool.length) return null;
  // A difficulty written for this mountain or this sort of ground beats a general one.
  const weight = (c) => (c.when?.peak ? 1000 : c.when?.setting || c.when?.area ? 3 : 1);
  return weighted(s, pool.map((c) => ({ c, weight: weight(c) }))).c;
}

// The money is ready: pay it and set off.
function depart(data, s) {
  const peak = find(data.mountains, s.trip.peakId, 'mountain');
  const { cost, gear } = price(s, peak);
  s.cash -= cost;
  s.trip.paid = cost;
  if (gear) s.gear = true;
  s.cutaway = null;
  const moves = CONFIG.climb.challengeMoves[peak.grade];
  const card = moves ? challengeFor(data, s, peak) : null;
  if (!card) return summit(data, s, 0);
  s.challenge = { peakId: peak.id, text: card.text, kind: card.kind, moves, result: card.result };
  s.phase = 'challenge';
}

export function go(data, state, peakId) {
  assertPhase(state, 'hub');
  const q = quote(data, state, peakId);
  if (q.status !== 'ok') throw new GameError(q.reason);
  const s = clone(state);
  const peak = find(data.mountains, peakId, 'mountain');
  s.summit = null;
  s.trip = { kind: 'climb', peakId, from: s.age };
  const ready = () => s.age - s.trip.from >= CONFIG.climb.years[peak.grade] && s.cash >= price(s, peak).cost;
  if (ready()) depart(data, s);
  else {
    const c = CONFIG.story;
    stretch(data, s, {
      kind: 'before', subject: { peakId }, done: ready, earning: true,
      lifeLimit: (years) => (years >= c.longYears ? c.longLifeLines : c.lifeLines),
    });
  }
  return s;
}

export function finishChallenge(data, state, slips) {
  assertPhase(state, 'challenge');
  if (!Number.isInteger(slips) || slips < 0 || slips > state.challenge.moves) throw new GameError('That is not how many times you slipped.');
  const s = clone(state);
  for (let i = 0; i < slips; i++) if (!liveYear(data, s)) return s;
  summit(data, s, slips, s.challenge.result);
  return s;
}

export function cont(data, state) {
  if (state.phase !== 'summit') assertPhase(state, 'cutaway');
  const s = clone(state);
  if (s.phase === 'summit') {
    const { peakId } = s.summit;
    const until = s.age + CONFIG.climb.restYears;
    s.summit = null;
    stretch(data, s, { kind: 'after', subject: { peakId }, done: () => s.age >= until, earning: true, lifeLimit: () => CONFIG.story.lifeLines });
  } else if (s.trip) depart(data, s);
  else {
    s.cutaway = null;
    s.phase = 'hub';
  }
  return s;
}

export function restYear(data, state) {
  assertPhase(state, 'hub');
  const s = clone(state);
  if (liveYear(data, s)) refreshGoal(data, s);
  return s;
}

export function jobs(data, s) {
  const retired = s.age >= CONFIG.money.retireAge;
  return data.careers.careers
    .filter((c) => !retired || c.id === s.career)
    .map((c) => {
      const train = c.training && !s.trained.includes(c.id) && c.id !== s.career ? c.training : null;
      const cost = train?.cost ?? 0;
      return {
        id: c.id, name: c.name, saves: saving(data, s, c.id), current: c.id === s.career,
        status: train ? 'train' : 'now', years: train?.years ?? 0, cost, affordable: s.cash >= cost, blurb: c.blurb,
      };
    })
    .sort((a, b) => b.saves - a.saves);
}

export function takeJob(data, state, id) {
  assertPhase(state, 'hub');
  const job = jobs(data, state).find((j) => j.id === id);
  if (!job) throw new GameError(state.age >= CONFIG.money.retireAge ? 'You have retired. They gave you a clock.' : 'There is no such job.');
  if (job.current) throw new GameError('That is already your job.');
  if (!job.affordable) throw new GameError('You cannot afford the training yet.');
  const s = clone(state);
  if (job.status === 'now') {
    s.career = id;
    return s;
  }
  s.cash -= job.cost;
  const until = s.age + job.years;
  const alive = stretch(data, s, {
    kind: 'training', subject: { jobId: id }, done: () => s.age >= until, earning: false,
    lifeLimit: () => CONFIG.story.lifeLines,
    note: find(data.careers.careers, id, 'job').training.note,
  });
  if (alive) {
    s.career = id;
    s.trained.push(id);
  }
  return s;
}
