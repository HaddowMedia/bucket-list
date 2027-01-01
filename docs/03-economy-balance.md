# Economy and balance (v3)
Numbers live in `src/engine/config.js`; keep in step.

## Targets
- A life = 8-13 minutes, under 150 taps (not counting challenge taps); first summit within 4 taps
- 20-28 of 60 ticks in a natural life; a grade 6 in about a third of lives; Everest possible for anyone who aims for it from their twenties in an ordinary job, at the cost of many other mountains
- All 60 in one life: never. A family line finishes in 3-4 generations
- Poorest births reach at least 65% of the richest's ticks
- At least two of the three cards on the hub can always be started, until old age

## Money targets
- Careers are how mountains get paid for. Starter jobs save about £1,500-3,000 a year, 1-3 years' training £5,000-8,000, top jobs £10,000-14,000.
- Promise kept: follower who takes better jobs 75-85%; never changes job 25-40% (Everest almost never); natural play 50-65%.
- Training early beats training late; the longest training is not always best.
- Money left at death: median under £25,000. 20+ ticks; a mountain within a year at nearly every hub visit.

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
- Saving = pay x place factor - 25% tax above £12,000 - rent - living, at least £1,000.
- Living = £13,000, plus 66% of take-home above £22,000.
- Retire at 67: saves £1,000 a year, and 15% of savings goes each year.
- Cutaway life lines: 40% a year, at most 2 (3 before a wait of 5+ years). Birthdays 30, 40, 50, 60, 67.
- Death age set at birth: none under 50, then `0.001 x 1.105^(age-40)` a year, certain at 100.
- Heir: 60% of money, gear, family ticks, and the promise if unclimbed.
- Promise and own goals: weighted famous giants (`dreams` in config). A goal closes when there are no longer years enough for the remaining climbs and preparation.
- Suggested jobs: better paid and worth the training; first is the one that pays for the promise soonest.

## Simulation (`node tools/simulate.mjs`, player slips on 20% of moves)
Promise kept: better job 95%, never changing 35% (Everest 6% of lives), natural 37%. Money left at death £4,000-20,000. Natural play 22 ticks, 12.3 minutes (estimated). Misses: follower 95% (a £5,000-14,000 saver can always afford £60,000 by 54), natural 37%, training late keeps it in 90% (little worse than early), family takes 5 generations.
