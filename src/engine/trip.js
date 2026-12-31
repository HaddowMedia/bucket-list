// Everything that makes years pass: going for a mountain, training, resting.
import { CONFIG } from './config.js';
import { price, quote, saving } from './rules.js';
import { GameError, assertPhase, clone, find } from './util.js';
import { random, weighted } from './rng.js';

function lifeEvent(data, s) {
  if (s.age - s.lastEventAge < CONFIG.events.gap || random(s) >= CONFIG.events.chance) return null;
  const pool = (data.events.life ?? []).filter((e) => {
    const w = e.when ?? {};
    return !(w.minAge > s.age) && !(w.maxAge < s.age) && !(w.minCash > s.cash)
      && (!w.career || w.career.includes(s.career)) && !s.seen.includes(e.id);
  });
  if (!pool.length) return null;
  const { id, text, choices } = weighted(s, pool);
  s.seen = [...s.seen, id].slice(-12);
  s.lastEventAge = s.age;
  return clone({ id, text, choices });
}

function die(s) {
  s.phase = 'dead';
  s.death = { age: s.age };
  s.trip = null;
  s.barrier = null;
  s.pendingEvent = null;
}

// Moves on one year. False if it was the last.
function liveYear(data, s) {
  s.age += 1;
  if (s.age >= s.deathAge) {
    die(s);
    return false;
  }
  if (s.trip?.kind !== 'train') s.cash += saving(data, s);
  return true;
}

function firstInArea(data, s, peak) {
  return !data.mountains.some((m) => m.id !== peak.id && m.area === peak.area && s.ticked.includes(m.id));
}

function summit(data, s, result) {
  const peak = find(data.mountains, s.trip.peakId, 'mountain');
  const first = firstInArea(data, s, peak);
  s.ticked.push(peak.id);
  s.summit = {
    peakId: peak.id, age: s.age, cost: s.trip.paid, years: s.age - s.trip.from, firstInArea: first,
    result: result ?? `You reached the top of ${peak.name}. It has been noted, mainly by you.`,
  };
  s.trip = null;
  s.barrier = null;
  s.phase = 'summit';
}

function barrierFor(data, s, peak) {
  const pool = (data.events.barriers ?? []).filter((b) => {
    const w = b.when ?? {};
    return !(w.minGrade > peak.grade) && !(w.maxGrade < peak.grade)
      && (!w.setting || w.setting.includes(peak.setting))
      && (!w.area || w.area.includes(peak.area))
      && (!w.peak || w.peak.includes(peak.id));
  });
  if (!pool.length) return null;
  // A story written for this mountain or this sort of ground beats a general one.
  const weight = (b) => (b.when?.peak ? 8 : b.when?.setting || b.when?.area ? 3 : 1);
  return weighted(s, pool.map((b) => ({ b, weight: weight(b) }))).b;
}

// The money is ready: pay it and set off.
function depart(data, s) {
  const peak = find(data.mountains, s.trip.peakId, 'mountain');
  const { cost, gear } = price(s, peak);
  s.cash -= cost;
  s.trip.paid = cost;
  if (gear) s.gear = true;
  const card = peak.grade >= CONFIG.climb.barrierFrom ? barrierFor(data, s, peak) : null;
  if (!card) return summit(data, s);
  const step = CONFIG.climb.barrierMin;
  const cash = Math.max(step, Math.round((peak.price * CONFIG.climb.barrierShare) / step) * step);
  s.barrier = {
    text: card.text,
    pay: { label: card.pay.label, result: card.pay.result, cash, affordable: s.cash >= cash },
    wait: { label: card.wait.label, result: card.wait.result, years: 1 },
  };
  s.phase = 'barrier';
}

function ready(data, s) {
  const { trip } = s;
  if (trip.kind === 'train') return s.age - trip.from >= find(data.careers.careers, trip.jobId, 'job').training.years;
  const peak = find(data.mountains, trip.peakId, 'mountain');
  return s.age - trip.from >= CONFIG.climb.years[peak.grade] && s.cash >= price(s, peak).cost;
}

// Runs years until something needs the player: an event, a barrier, a summit, a new job, or the end.
function run(data, s) {
  const start = s.cash;
  const passed = { from: s.age, to: s.age, saved: 0, years: [] };
  s.passed = passed;
  s.phase = 'hub';
  while (s.trip && !ready(data, s)) {
    const alive = liveYear(data, s);
    passed.to = s.age;
    passed.years.push({ age: s.age, cash: s.cash });
    passed.saved = s.cash - start;
    if (!alive) return s;
    s.pendingEvent = lifeEvent(data, s);
    if (s.pendingEvent) {
      s.phase = 'event';
      return s;
    }
  }
  if (s.trip?.kind === 'climb') depart(data, s);
  else if (s.trip) {
    s.career = s.trip.jobId;
    s.trained.push(s.career);
    s.trip = null;
  }
  return s;
}

export function go(data, state, peakId) {
  assertPhase(state, 'hub');
  const q = quote(data, state, peakId);
  if (q.status !== 'ok') throw new GameError(q.reason);
  const s = clone(state);
  s.summit = null;
  s.trip = { kind: 'climb', peakId, from: s.age };
  return run(data, s);
}

export function answerEvent(data, state, i) {
  assertPhase(state, 'event');
  const s = clone(state);
  const choice = s.pendingEvent.choices[i];
  if (!choice) throw new GameError('That is not one of the choices.');
  s.cash = Math.max(0, s.cash + (choice.cash ?? 0));
  s.pendingEvent = null;
  return run(data, s);
}

export function answerBarrier(data, state, answer) {
  assertPhase(state, 'barrier');
  if (answer !== 'pay' && answer !== 'wait') throw new GameError('That is not one of the choices.');
  const s = clone(state);
  const { pay, wait } = s.barrier;
  if (answer === 'pay') {
    if (!pay.affordable) throw new GameError('You do not have it. There is always next year.');
    s.cash -= pay.cash;
    s.trip.paid += pay.cash;
    summit(data, s, pay.result);
  } else if (liveYear(data, s)) summit(data, s, wait.result);
  return s;
}

export function cont(state) {
  assertPhase(state, 'summit');
  const s = clone(state);
  s.summit = null;
  s.passed = null;
  s.phase = 'hub';
  return s;
}

export function restYear(data, state) {
  assertPhase(state, 'hub');
  const s = clone(state);
  const start = s.cash;
  const alive = liveYear(data, s);
  s.passed = { from: state.age, to: s.age, saved: s.cash - start, years: [{ age: s.age, cash: s.cash }] };
  if (alive) {
    s.pendingEvent = lifeEvent(data, s);
    if (s.pendingEvent) s.phase = 'event';
  }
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
  s.passed = null;
  if (job.status === 'now') {
    s.career = id;
    return s;
  }
  s.cash -= job.cost;
  s.trip = { kind: 'train', jobId: id, from: s.age };
  return run(data, s);
}
