// The game rules. Pure functions over plain JSON state: no DOM, no clock, no Math.random.
import { path } from './goal.js';
import { suggestGoals, suggestJobs } from './goals.js';
import * as life from './life.js';
import { quote } from './rules.js';
import * as trip from './trip.js';

export { CONFIG } from './config.js';
export { GameError } from './util.js';

export function createEngine(data) {
  return {
    newLife: (options) => life.newLife(data, options),
    newHeir: (deadState, options) => life.newHeir(data, deadState, options),
    suggestGoals: (s) => suggestGoals(data, s),
    suggestJobs: (s) => suggestJobs(data, s),
    path: (s) => path(data, s),
    quote: (s, peakId) => quote(data, s, peakId),
    go: (s, peakId) => trip.go(data, s, peakId),
    finishChallenge: (s, slips) => trip.finishChallenge(data, s, slips),
    continue: (s) => trip.cont(data, s),
    jobs: (s) => trip.jobs(data, s),
    takeJob: (s, id) => trip.takeJob(data, s, id),
    restYear: (s) => trip.restYear(data, s),
    obituary: (s) => life.obituary(data, s),
  };
}
