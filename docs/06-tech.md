# Technical reference
No dependencies at runtime or build time. Node 22 for tools and tests. PNG decoding in tools uses node:zlib.

## Data formats
**areas.json**: `{id, name}` for `uk, europe, africa, asia, himalaya, north-america, south-america, oceania, antarctica`.

**mountains.json** array: `{id, chapter:"world-mountains", name, country, area, height, lat, lon, grade:1-6, price, weeks, setting:"temperate|rock|alpine|volcano|desert|jungle|ice|himalaya", blurb, where, why}`. `where` = place within the country (max 7 words), `why` = why it is famous or hard, for someone who has never heard of it (max 28 words). `src/ui/map.js` draws the locator map from `lat`/`lon`. Image is always `assets/peaks/<id>.svg`.

**locations.json** array: `{id, name, region, rent, payFactor, weight, blurb}`; `weight` = birth likelihood; `region` is a UK label used only by life events.

**professions.json** (replaces careers.json and births.json): `[{id, name, shape:"steady"|"slow", left:[min,max], rungs:[{name, pay, years, cost} x3]}]`. `left` is what a parent in this trade leaves; the inheritance is both parents' added up. The first rung needs no training.

**parents.json**: `{professionId: {lines:[3], items:[3]}}`. A line is past tense and follows a first name: "drove the 49 for thirty years and never once waved back." Items complete "They left you ".

**promises.json**: `{peakId: {parents:[lines], child:[lines]}}` for every possible promise: why they never climbed it. `parents` about two people ("they"); `child` about one parent, who is the last player ("they").

**events.json**: `{challenges:[...], work:{...}, retired:[...], life:[...]}`
- challenge (grade 4+): `{id, when:{setting?, area?, peak?, minGrade?, maxGrade?}, kind:"timing"|"breath", text, result}`; result is the summit line
- summits: `{peakId: line}` for grades 1-3
- work: `{professionId: [lines], any: [lines]}`, what those years at work were like; `{years}` may be used ("{years} years")
- retired: `[lines]`
- life: `{id, when:{minAge?, maxAge?, profession?:[..], minCash?}, text, cash}`; cash may be 0. Text says what happened, complete in itself.

## Engine API (`src/engine/index.js`)
Pure: `(state, ...) -> new state`. Plain JSON state. `createEngine(data)`, `data = {areas,mountains,locations,professions,parents,promises,events}`.
- `newLife({seed, family?})`, `newHeir(dead, {seed})` -> `phase:'hub'`
- `suggestGoals(s)` -> `{reach, stretch, dream}` ids or null; prefers startable, varied by area
- `quote(s, peakId)` -> `{status:'ok'|'locked'|'too-old'|'ticked'|'never', reason, price, gear, cost, years}` (`cost` = price + gear; `reason` = one plain sentence when not ok; `years` accounts for savings now and the age limit on arrival)
- `quote.years` = preparation or saving years from now; 0 means "Now"
- `go(s, peakId)` -> if years are needed, lives them -> `phase:'cutaway'` (kind `before`); otherwise sets off at once -> `'challenge'` or `'summit'`
- `continue(s)`: from `'summit'` lives the 2 ordinary years -> `'cutaway'` (kind `after`); from `'cutaway'` -> sets off if a trip is waiting, else `'hub'`
- `s.cutaway = {kind:'after'|'before'|'training', peakId|jobId, from, to, cashFrom, cashTo, lines:[{text, cash?}]}`
- `s.challenge = {peakId, text, kind, moves}`; `finishChallenge(s, slips)` (0..moves) lives one year a slip -> `'summit'` (or `'dead'`)
- `s.summit = {peakId, age, cost, years, slips, result, firstInArea}`
- `s.look = {face, eyes, nose, mouth, hair (0-9 each), skin (0-7), hairColour (0-5)}`, set at birth; heirs keep about half of it
- Any stretch of years can end in `'dead'`
- `s.origin = {kind:'parents'|'heir', stones:[{name, line}], place, text, promiseText}`; stones: two, or one for an heir
- `s.goal = {peakId, from:'parents'|'own'}` or null; `s.promise` = the inherited peakId
- `path(s)` -> `{peakId, from, status:'climbing'|'ready'|'none', steps:[{grade, kind, need, done}], next:'plain sentence', cost, closes}`
- `suggestGoals(s)` -> `[{peakId, quote, step:boolean}]`, up to 3, all startable while any are, at least one a step on the path when one is possible
- `newLife` / `newHeir` -> `phase:'choose'`, `s.choices = [{professionId, name, parent:first name|null, shape, first, top, savesNow, savesTop, years, cost}]` (always 2)
- `chooseProfession(s, id)` -> `phase:'hub'`; sets `s.profession`, `s.rung = 0`
- `job(s)` -> `{name, saves}`; `promotion(s)` -> `{name, years, cost, saves, gain, affordable}` or null at the top or when it cannot finish before retirement
- `promote(s)` -> training years -> `'cutaway'` (kind `training`, with `job` = the new rung's name)
- `restYear(s)` lives one year (only offered when nothing can be started); `obituary(s)`
- Illegal actions throw `GameError` with a player-readable message. RNG: mulberry32 in `s.rng`, used for birth, which event appears, and age at death only.

## Portraits
`src/ui/portrait.js`: `portrait(look, age) -> SVG string`, pure, no dependencies, under 40 KB. 200x240 viewBox.

## Graveside
`src/ui/graves.js`: `graves({look, stones, seed}) -> SVG string`, pure, under 25 KB, viewBox 0 0 400 320.

## Saves
localStorage key `bucketlist.save.v6` (current life) and `bucketlist.best.v6`. Save after every action. A corrupt or old save must never stop the game loading.
