// The game rules. Pure functions over plain JSON state: no DOM, no clock, no Math.random.
import * as climb from './climb.js';
import * as life from './life.js';
import * as year from './year.js';

export { CONFIG } from './config.js';
export { GameError } from './util.js';

export function createEngine(data) {
  return {
    newLife: (options) => life.newLife(data, options),
    newHeir: (deadState, options) => life.newHeir(data, deadState, options),
    beginYear: (s) => year.begin(data, s),
    chooseEvent: (s, i) => year.chooseEvent(s, i),
    peakQuote: (s, peakId, options) => climb.quote(data, s, peakId, options),
    startClimb: (s, peakId, options) => climb.start(data, s, peakId, options),
    chooseClimbCard: (s, i) => climb.choose(data, s, i),
    train: (s) => year.train(s),
    overtime: (s) => year.overtime(data, s),
    buyKit: (s, level) => year.buyKit(s, level),
    changeCareer: (s, id) => year.changeCareer(data, s, id),
    startCourse: (s, id) => year.startCourse(data, s, id),
    move: (s, id) => year.move(data, s, id),
    availableCareers: (s) => year.availableCareers(data, s),
    availableCourses: (s) => year.availableCourses(data, s),
    obituary: (s) => life.obituary(data, s),
    endYear: (s) => year.end(data, s),
  };
}
