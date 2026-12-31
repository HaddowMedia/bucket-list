// The game rules. Pure functions over plain JSON state: no DOM, no clock, no Math.random.
import { suggest } from './goals.js';
import * as life from './life.js';
import { quote } from './rules.js';
import * as trip from './trip.js';

export { CONFIG } from './config.js';
export { GameError } from './util.js';

export function createEngine(data) {
  return {
    newLife: (options) => life.newLife(data, options),
    newHeir: (deadState, options) => life.newHeir(data, deadState, options),
    suggestGoals: (s) => suggest(data, s),
    quote: (s, peakId) => quote(data, s, peakId),
    go: (s, peakId) => trip.go(data, s, peakId),
    answerEvent: (s, i) => trip.answerEvent(data, s, i),
    answerBarrier: (s, answer) => trip.answerBarrier(data, s, answer),
    continue: (s) => trip.cont(s),
    jobs: (s) => trip.jobs(data, s),
    takeJob: (s, id) => trip.takeJob(data, s, id),
    restYear: (s) => trip.restYear(data, s),
    obituary: (s) => life.obituary(data, s),
  };
}
