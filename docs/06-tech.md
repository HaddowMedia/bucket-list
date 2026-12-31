# Technical reference
No dependencies at runtime or build time. Node 22 for tools and tests. PNG decoding in tools uses node:zlib.

## Data formats
**areas.json**: `{id, name}` for `uk, europe, africa, asia, himalaya, north-america, south-america, oceania, antarctica`.

**mountains.json** array: `{id, chapter:"world-mountains", name, country, area, height, lat, lon, grade:1-6, price, weeks, setting:"temperate|rock|alpine|volcano|desert|jungle|ice|himalaya", blurb}`. Image is always `assets/peaks/<id>.svg`.

**locations.json** array: `{id, name, region, rent, payFactor, hills:0-3, weight, blurb}`; `weight` = birth likelihood; `hills` = free fitness from living near hills; `region` is a UK label used only by life events.

**births.json** array of parent backgrounds: `{id, parents, tier:1-5, cash:[min,max], places:[locationId]|"any", weight, item, education:0-2, fitness}`. Text template: "You were born in {place}. Your parents {parents}. They have left you {cash} and {item}."

**careers.json**: `{careers:[{id, name, needs:<qualification id>|null, pay:[start,...,top], freeWeeks, fitnessPerYear, minFitness?, blurb}], courses:[{id, name, years, cost, needsEducation, grants, freeWeeks, income, blurb}]}`. Pay steps up every 4 years.

**events.json** array: `{id, kind:"life"|"climb", text, when:{minAge?,maxAge?,minGrade?,maxGrade?,season?:[..],setting?:[..],area?:[..],region?:[..] (home, life cards),career?:[..],minCash?}, weight, once?, choices:[{label, result, effects:{cash?,fitness?,experience?,weeks?,odds?,kit?}, turnBack?:true, pressOn?:true}]}`. Every climb card of grade 3+ needs a turnBack choice. `pressOn` marks ignoring a warning.

## Engine API (`src/engine/index.js`)
Pure: `(state, ...) -> new state`; input never mutated. State is plain JSON. `createEngine(data)`, `data = {areas,mountains,locations,births,careers,events}`.
- `newLife({seed, family?})`, `newHeir(dead, {seed})`; both return a state ready to play (`phase:'hub'`, first year already paid)
- `suggestGoals(s)` -> `{reach, stretch, dream}` peak ids (null when none left)
- `peakQuote(s, peakId, {season, guide})` -> `{cost, price, unpaid, guideFee, weeks, odds, word, blockers, affordable, yearsToAfford, suggestedKit, kitCost}`; `yearsToAfford` assumes the current job and lifestyle, null if never
- `setGoal(s, peakId)`; `liveYears(s, {years?})` runs until goal affordable / event / death / limit, and sets `s.passed = {from, to, saved, fitnessChange, reason:'ready'|'event'|'dead'|'limit', years:[{age,cash,fitness}], notes:[text]}`
- `chooseEvent(s, i)`; `setLifestyle(s, 'graft'|'steady'|'train')`
- `startClimb(s, peakId, options)`, `chooseClimbCard(s, i)`. `s.climb = {peakId, stage, stages, odds, word, lastChange, card}`; ends in `s.lastClimb = {peakId, outcome, text, cost}`
- `buyKit`, `changeCareer`, `startCourse`, `move`, `availableCareers`, `availableCourses`, `obituary`
- `s.phase`: `hub | event | climb | dead`. Illegal actions throw `GameError` with a player-readable message.
- RNG: mulberry32 in `s.rng`. Same seed + same actions = same life.

## Saves
localStorage key `bucketlist.save.v2` (current life) and `bucketlist.best.v2`. Save after every action. A corrupt or old save must never stop the game loading.
