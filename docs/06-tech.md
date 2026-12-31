# Technical reference
No dependencies at runtime or build time. Node 22 for tools and tests. PNG decoding in tools uses node:zlib.

## Data formats
**Regions** (ids): `skye-islands, northwest-highlands, central-highlands, cairngorms, southern-scotland, lake-district, pennines, snowdonia, south-wales, northern-ireland, lowlands` (`lowlands` = southern/midland England; no peaks, homes only). `data/regions.json`: `{id, name, neighbours:[ids]}`; distance = graph steps, capped at 4.

**mountains.json** array: `{id, chapter:"uk-mountains", name, region, nation:"Scotland|England|Wales|Northern Ireland", height, lat, lon, grade:1-5, days, remoteness:0-3, exposure:0-3, blurb}`. Image is always `assets/peaks/<id>.svg`. Costs are calculated, never stored.

**locations.json** array: `{id, name, region, rent, payFactor, weight, blurb}`; `weight` = birth likelihood.

**births.json** array of parent backgrounds: `{id, parents, tier:1-5, cash:[min,max], places:[locationId]|"any", weight, item, education:0-2, fitness}`. Text template: "You were born in {place}. Your parents {parents}. They have left you {cash} and {item}."

**careers.json**: `{careers:[{id, name, needs:<qualification id>|null, pay:[start,...,top], freeWeeks, fitnessPerYear, minFitness?, blurb}], courses:[{id, name, years, cost, needsEducation, grants, freeWeeks, income, blurb}]}`. Pay steps up every 4 years.

**events.json** array: `{id, kind:"life"|"climb", text, when:{minAge?,maxAge?,minGrade?,maxGrade?,season?:[..],region?:[..],career?:[..],minCash?}, weight, once?, choices:[{label, result, effects:{cash?,fitness?,experience?,weeks?,odds?,kit?}, turnBack?:true, pressOn?:true}]}`. Every climb card of grade 3+ needs a turnBack choice. `pressOn` marks ignoring a warning.

## Engine API (`src/engine/index.js`)
Pure: `(state, ...) -> new state`; input is never mutated. State is plain JSON.
- `createEngine(data)` returns the functions below; `data` = `{regions,mountains,locations,births,careers,events}`
- `newLife({seed, family?})`, `newHeir(deadState, {seed})`
- `beginYear(s)` pay, bills, maybe `s.pendingEvent`; `chooseEvent(s, i)`
- `peakQuote(s, peakId, {season, route, guide})` -> `{cost, weeks, odds, word, blockers:[text]}`
- `startClimb(s, peakId, options)`; `chooseClimbCard(s, i)`; resolves into `s.lastClimb = {peakId, outcome, text}`
- `train(s)`, `overtime(s)`, `buyKit(s, level)`, `changeCareer(s, id)`, `startCourse(s, id)`, `move(s, id)`
- `availableCareers(s)`, `availableCourses(s)`, `obituary(s)`, `endYear(s)`
- `s.phase`: `birth | year | event | climb | dead`. Illegal actions throw `GameError` with a player-readable message.
- RNG: mulberry32, state in `s.rng`. Same seed + same actions = same life.

## Saves
localStorage key `bucketlist.save.v1` (current life) and `bucketlist.best.v1`. Save after every action. A corrupt or old save must never stop the game loading.
