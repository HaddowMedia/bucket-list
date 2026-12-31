# Economy and balance (v2)
Numbers live in `src/engine/config.js`; keep in step. Today's prices, no inflation.

## Targets
- One life = **10-15 minutes**: at most about 45 player decisions outside climbs, 15-25 climbs
- First summit within 5 taps of birth
- Sensible play: median 15-25 of 60 ticks, including at least one grade 5 in half of lives, and a grade 6 in 10-25%
- All 60 in one life under 0.5%; a family line finishes in 3-5 generations
- Poorest-quarter births reach at least 60% of richest-quarter's median ticks
- No strategy beats all others by over 25%. A novice making plausible mistakes rarely dies before 40
- Typical saving £3,000-£9,000 a year. A sensible player should rarely hold more than £60,000 for long

## Fast-forward
Years run until the goal is affordable, an event needs an answer, death, or 10 years. Event chance 30% a year, never two years running.

## Money (per year)
`saved = pay - tax - rent - living - training - debt interest - course fee - spill`
- Living £9,000, plus £2,500 aged 30-59, plus 70% of take-home above £21,000.
- Spill: 85% of savings above £44,000 goes on roofs, cars and relatives. A chosen mountain's price x 1.15 is safe.
- Retire at 67: pension 45% of pay, at least £14,800.
- First job must leave at least £1,000 a year where any can. Moving £500, once a year.

## Lifestyle
| | Money | Fitness level |
|---|---|---|
| Graft | pay +12% | -14 |
| Steady | - | - |
| Train | -£1,500 | +18 |

Fitness moves 35% of the way each year to `52 + 3 x job fitness + 5 x home hills + lifestyle`, under the age ceiling (100 to 30, -0.9 a year to 55, then -3).

## Climb price and time
`price + unpaid leave + optional guide`. Unpaid = weeks beyond leave x weekly take-home, at most 8 weeks. **One expedition a year.** Guide: £150 / £200 / £350 at grades 1-3; grade 4+ prices include one. Retired: 30 weeks free.

## Odds
`70 + 0.6*(fitness-50) + 0.4*experience - need + kit + season + guide + cards - (age-55)`
- need by grade: 0, 6, 24, 55, 82, 100; guide +20
- kit -12 per level short, +3 above. Season only in UK, Europe, North America: summer +5, winter -(8 + 4*grade)
- clamp 3-97. Stages by grade: 1, 1, 2, 2, 3, 3
- Injury if the roll misses by over 25. Death: grade 3+, odds under 40, pressed on, then 12% of failures.
- Experience: summit +2 x grade, failure +grade.

## Carried over from v1
Tax 25% above 12,000; debt 10% interest; kit ladder 0-4 (£200, £700, £1,800, £4,000).

## Heir
Own random birth, plus 60% of positive cash, kit -1, family ticks, and 60% of the dead's experience (at least 10).

## Simulation (`npm run simulate`, 400 lives per strategy, two seeds)
Sensible: 17 ticks, 24 climbs, grade 5 in 66%, grade 6 in 24%, saves £3,100 a year, over £60,000 in 3% of years, family finishes in 5 generations. All targets pass except length: about 18.5 minutes estimated against 10-15.
