# Economy and balance
Today's prices, one modern era, no inflation. Implemented in `src/engine/config.js`; keep the two in step. Starting values, to be tuned by simulation.

## Targets
- One life = 20-40 min, about 60 turns
- Sensible play: median 40-80 ticks. All 200 in one life: under 0.1%. Family line: 3-5 generations
- Poorest-quarter births reach at least 60% of the richest-quarter's median ticks
- No single strategy beats every other by more than 25%

## Money (per year)
`savings change = pay - tax - rent - living costs`. Tax is 25% of pay above 12,000. Living costs 9,000. Overtime: 1 week = 2.5% of annual pay, minimum 300. Cash below zero = debt at 10% a year; no climbs costing money while in debt over 2,000. Moving home costs 500, once a year. Course fees are paid yearly and may cause debt. Life event chance: 60% a year.

## Climb cost
`travel + daily costs + guide`
- Travel by region distance (0-4 steps on the region graph): 20, 80, 160, 260, 380
- Daily costs: grade 1-5 = 30, 60, 150, 220, 400
- Guide: 250 (grade 1-3), 450 (4), 900 (5)
- Weeks: grade 1-5 = 1, 1, 2, 2, 3. Safe route +1

## Kit (one ladder)
0 Trainers (free), 1 Boots 200, 2 Hill kit 700, 3 Winter kit 1,800, 4 Climbing kit 4,000. Suggested kit = grade - 1; winter adds 1 (max 4).

## Body
- Fitness 0-100. Ceiling by age: 100 to 30, then -0.9 a year to 60, then -2 a year. Drifts -3 a year untrained. Train +8. Climb + grade.
- Experience 0-100: summit + 2 x grade, failure + grade.
- Death by age: none under 40; yearly chance `0.001 * 1.105^(age-40)`, certain at 100 (median about 82).
- Injury: lose 15-30 fitness and the rest of the year's weeks.

## Climb odds
`score = 70 + 0.5*(fitness-50) + 0.4*experience - need + kit + season + route + guide + cards`
- need by grade: 0, 15, 38, 62, 83
- kit: -12 per level short, +3 if above
- season: summer +5, spring/autumn 0, winter `-(8 + 4*grade)`
- safe route +10, guide +25, cards usually -10..+10
- clamp to 3-97. Words: 80+ Likely, 60+ Fair, 40+ Risky, below 40 Daft
- On failure: injured if margin > 25, else turned back. Dead only if grade 3+, final odds < 40, player pressed on, then 12% of failures.

## Heir
Random birth of their own (cash included), plus 60% of positive cash, kit level -1 (min 0), starts at 18 with experience 10. Debts die with you.
