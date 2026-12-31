# Technical reference
No dependencies at runtime or build time. Node 22 for tools and tests. PNG decoding in tools uses node:zlib.

## Data formats
**areas.json**: `{id, name}` for `uk, europe, africa, asia, himalaya, north-america, south-america, oceania, antarctica`.

**mountains.json** array: `{id, chapter:"world-mountains", name, country, area, height, lat, lon, grade:1-6, price, weeks, setting:"temperate|rock|alpine|volcano|desert|jungle|ice|himalaya", blurb}`. Image is always `assets/peaks/<id>.svg`.

**locations.json** array: `{id, name, region, rent, payFactor, weight, blurb}`; `weight` = birth likelihood; `region` is a UK label used only by life events.

**births.json** parent backgrounds: `{id, parents, tier:1-5, cash:[min,max], places:[locationId]|"any", weight, item}`. Text: "You were born in {place}. Your parents {parents}. They have left you {cash} and {item}."

**careers.json**: `{careers:[{id, name, pay, training:null|{years, cost, note}, blurb}]}`. One pay figure per job. No fitness, leave or course fields.

**events.json**: `{barriers:[...], life:[...]}`
- barrier: `{id, when:{setting?:[..], area?:[..], peak?:[ids], minGrade?, maxGrade?}, text, pay:{label, result}, wait:{label, result}}`. The engine works out the amount; **text never states amounts, odds or chance.**
- life: `{id, when:{minAge?, maxAge?, career?:[..], minCash?}, text, choices:[{label, result, cash}, {label, result, cash}]}`; `cash` may be 0, positive or negative.

## Engine API (`src/engine/index.js`)
Pure: `(state, ...) -> new state`. Plain JSON state. `createEngine(data)`, `data = {areas,mountains,locations,births,careers,events}`.
- `newLife({seed, family?})`, `newHeir(dead, {seed})` -> `phase:'hub'`
- `suggestGoals(s)` -> `{reach, stretch, dream}` ids or null; prefers startable, varied by area
- `quote(s, peakId)` -> `{status:'ok'|'locked'|'too-old'|'ticked'|'never', reason, price, gear, cost, years}` (`cost` = price + gear; `reason` = one plain sentence when not ok; `years` accounts for savings now and the age limit on arrival)
- `go(s, peakId)` -> runs the years; stops at `phase:'event'`, `'barrier'`, `'summit'` or `'dead'`; sets `s.passed = {from, to, saved, years:[{age,cash}]}` for the stretch just lived
- `answerEvent(s, i)` -> applies cash and carries straight on (same stop rules, new `passed`)
- `answerBarrier(s, 'pay'|'wait')` -> `phase:'summit'` (or `'dead'` if the extra year is the last). `s.barrier = {text, pay:{label, cash, affordable}, wait:{label, years:1}}`
- `s.summit = {peakId, age, cost, years, result, firstInArea}`; `continue(s)` -> `phase:'hub'`
- `jobs(s)` -> `[{id, name, saves, current, status:'now'|'train', years, cost, affordable, blurb}]` sorted by `saves`; `takeJob(s, id)` (training runs its years at once, like `go`)
- `restYear(s)` lives one year (only offered when nothing can be started); `obituary(s)`
- Illegal actions throw `GameError` with a player-readable message. RNG: mulberry32 in `s.rng`, used for birth, which event appears, and age at death only.

## Saves
localStorage key `bucketlist.save.v3` (current life) and `bucketlist.best.v3`. Save after every action. A corrupt or old save must never stop the game loading.
