# Economy and balance (v3)
Numbers live in `src/engine/config.js`; keep in step.

## Targets
- A life = 8-13 minutes, under 150 taps (not counting challenge taps); first summit within 4 taps
- 20-28 of 60 ticks in a natural life; a grade 6 in about a third of lives; Everest possible for anyone who aims for it from their twenties in an ordinary job, at the cost of many other mountains
- All 60 in one life: never. A family line finishes in 3-4 generations
- Poorest births reach at least 65% of the richest's ticks
- At least two of the three cards on the hub can always be started, until old age

## Numbers
| Grade | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| Preparation years | 0 | 0 | 0 | 1 | 2 | 5 |
| Closes at age | - | - | 75 | 70 | 65 | 54 |

- Gear £1,500, once, from grade 4.
- From grade 3: 2 climbs of the grade below or harder (family ticks count).
- 2 ordinary years after every summit.
- Challenge from grade 4: 2, 3, 4 moves. A slip costs 1 year.
- Saving = pay x place factor - 25% tax above £12,000 - rent - living, at least £1,500.
- Living = £10,000, plus 60% of take-home above £22,000.
- Retire at 67: saves £1,000 a year.
- Cutaway life lines: 40% a year, at most 2 (3 before a wait of 5+ years). Birthdays 30, 40, 50, 60, 67.
- Death age set at birth: none under 50, then `0.001 x 1.105^(age-40)` a year, certain at 100.
- Heir: 60% of money, gear, family ticks.

## Simulation (`node tools/simulate.mjs`, player slips on 20% of moves)
Natural play: 23 ticks, grade 6 in 37% of lives, about 101 taps and 12.3 minutes (estimated), family finishes in 4 generations. Everest aimers: 99% reach it, with 21 ticks. All targets pass.
