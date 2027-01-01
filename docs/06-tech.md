# Technical reference
No dependencies at runtime or build time. Node 22 for tools and tests. PNG decoding in tools uses node:zlib.

## Data formats
**areas.json**: `{id, name}` for `uk, europe, africa, asia, himalaya, north-america, south-america, oceania, antarctica`.

**mountains.json** array: `{id, chapter:"world-mountains", name, country, area, height, lat, lon, grade:1-6, price, weeks, setting:"temperate|rock|alpine|volcano|desert|jungle|ice|himalaya", blurb}`. Image is always `assets/peaks/<id>.svg`.

**locations.json** array: `{id, name, region, rent, payFactor, weight, blurb}`; `weight` = birth likelihood; `region` is a UK label used only by life events.

**births.json** parent backgrounds: `{id, parents, tier:1-5, cash:[min,max], places:[locationId]|"any", weight, item}`. Text: "You were born in {place}. Your parents {parents}. They have left you {cash} and {item}."

**careers.json**: `{careers:[{id, name, pay, training:null|{years, cost, note}, blurb}]}`. One pay figure per job. No fitness, leave or course fields.

**events.json**: `{challenges:[...], work:{...}, retired:[...], life:[...]}`
- challenge (grade 4+): `{id, when:{setting?, area?, peak?, minGrade?, maxGrade?}, kind:"timing"|"breath", text, result}`; result is the summit line
- summits: `{peakId: line}` for grades 1-3
- work: `{careerId: [lines], any: [lines]}`, what those years at work were like; `{years}` may be used ("{years} years")
- retired: `[lines]`
- life: `{id, when:{minAge?, maxAge?, career?:[..], minCash?}, text, cash}`; cash may be 0. Text says what happened, complete in itself.

## Engine API (`src/engine/index.js`)
Pure: `(state, ...) -> new state`. Plain JSON state. `createEngine(data)`, `data = {areas,mountains,locations,births,careers,events}`.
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
- `jobs(s)` -> `[{id, name, saves, current, status:'now'|'train', years, cost, affordable, blurb}]` sorted by `saves`; `takeJob(s, id)` (training runs its years at once, like `go`)
- `restYear(s)` lives one year (only offered when nothing can be started); `obituary(s)`
- Illegal actions throw `GameError` with a player-readable message. RNG: mulberry32 in `s.rng`, used for birth, which event appears, and age at death only.

## Portraits
`src/ui/portrait.js`: `portrait(look, age) -> SVG string`, pure, no dependencies, under 40 KB. 200x240 viewBox.

## Saves
localStorage key `bucketlist.save.v4` (current life) and `bucketlist.best.v4`. Save after every action. A corrupt or old save must never stop the game loading.
