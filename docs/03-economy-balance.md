# Economy and balance (v3)
Numbers live in `src/engine/config.js`; keep in step.

## Targets
- A life = 8-13 minutes, under 150 taps (not counting challenge taps); first summit within 4 taps
- 20-28 of 60 ticks in a natural life; a grade 6 in about a third of lives; Everest possible for anyone who aims for it from their twenties in an ordinary job, at the cost of many other mountains
- All 60 in one life: never. A family line finishes in 3-4 generations
- Poorest births reach at least 65% of the richest's ticks
- At least two of the three cards on the hub can always be started, until old age

## Money targets
- Savings a year by rung: steady about 1,900 / 2,500 / 3,200 (1 + 1 years' training, £3,000); slow about 700 / 3,300 / 6,300 (3 + 2 years, £10,000). Each trade leans a little either way.
- Steady starts at least £1,000 ahead and slow tops out at least £2,000 ahead, in every pair and place (tested). Every step up must pay for itself.
- The choice: steady is the surer way to keep the promise (99% against 89% for an advised player); slow is riskier early on and far richer after about 30, for more giants and a bigger inheritance.
- Nobody steps up: 25-40% keep it, Everest almost never.

## Numbers
| Grade | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| Preparation years | 0 | 0 | 0 | 1 | 2 | 5 |
| Closes at age | - | - | 75 | 70 | 65 | 54 |

- Prices are in data/mountains.json (grades 4-6 raised; Everest £60,000).
- Gear £1,500, once, from grade 4.
- From grade 3: 2 climbs of the grade below or harder (family ticks count).
- 2 ordinary years after every summit.
- Challenge from grade 4: 2, 3, 4 moves. A slip costs 1 year.
- Saving = pay - 25% tax above £12,000 - rent - living, at least £500. Home counts a tenth: pay x (1 + 0.1 x (place factor - 1)), rent £6,000 + 0.1 x (local rent - £6,000).
- Living = £13,000, plus 66% of take-home above £22,000.
- Trades (data/professions.json): 7 steady, 7 slow. Savings a year, roughly: steady £1,900 → £2,300 → £2,700; slow £500 → £5,000 → £10,000.
- Steady steps: 1 year then 2, about £3,000 then £5,000. Slow: 3 then 2, about £4,000 then £6,000. No saving while training. A step is offered only while it can pay for itself before 67.
- Each parent leaves £2,500-8,400 according to trade; the two are added.
- In every place, any steady start saves at least £1,000 more than any slow one, and any slow top at least £2,500 more than any steady one (tested).
- Retire at 67: saves £1,000 a year, and 15% of savings goes each year.
- Cutaway life lines: 40% a year, at most 2 (3 before a wait of 5+ years). Birthdays 30, 40, 50, 60, 67.
- Death age set at birth: none under 50, then `0.001 x 1.105^(age-40)` a year, certain at 100.
- Heir: 60% of money, gear, family ticks, and the promise if unclimbed.
- Promise and own goals: weighted famous giants (`dreams` in config). A goal closes when there are no longer years enough for the remaining climbs and preparation.

## Simulation (`node tools/simulate.mjs`, player slips on 20% of moves)
Promise kept: advice and promotions 95% (steady 99%, slow 89%), no promotions 27% (Everest under 2% of lives), random natural play 36%. Everest: steady 99%, slow 84%. Natural play 22 ticks, 12.2 minutes (estimated).

Known misses, left for play tests: an advised player keeps the promise 95% of the time (aim was 75-90%); a player who picks at random 36%; a family takes about 6 generations to finish all 60; slow lives can hold £100,000 late on.
