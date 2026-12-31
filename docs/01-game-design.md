# Game design
**Pitch:** You are born somewhere in the UK, to someone, with something. You have one life to tick the list. Money buys mountains; earning it costs years.

**Core tension:** when you have time you have no money; when you have money you have no knees.

## Flow
Title -> Birth -> Year (repeat 18 to death) -> Obituary -> Heir or New life

### Birth
Random place + parents' occupation, weighted to be plausible for that place. Sets inheritance, starting education, home location. Wealth is an advantage, never a guarantee: poorer births often start nearer mountains and with better fitness.

### Year (about 30 seconds)
1. Year opens: pay received, living costs taken, possibly one life event (a card with 2-3 choices).
2. The player has **free weeks**, set by their job. Spend on:
   - **Climb** a peak (weeks + money)
   - **Train** (1 week, raises fitness)
   - **Overtime** (1 week, extra cash)
3. Any time in the year, free of weeks: change job (if qualified), start study, move home, buy kit.
4. **End year.** Age +1.

Study replaces work for its duration: low income, many free weeks.

### Climb
1. Peak sheet: picture, grade, facts, total cost, honest odds in words ("Likely", "Risky", "Daft").
2. Choose season (spring/summer/autumn/winter), route (**standard** or **safe**: the safe route costs an extra week but improves odds), and guide (yes/no; required on grade 5 unless very experienced).
3. Event cards: 0-1 (grades 1-2), 2 (grade 3), 3 (grade 4), 4 (grade 5). Each choice changes the odds, may cost money, or offers to turn back safely.
4. Outcome: summit, turned back, injured, or dead. Death needs a grade 3+ peak AND poor odds AND pressing on after a warning. Never from a well-prepared climb.
A ticked peak can't be re-ticked. Failed climbs still give some experience.

### Death and after
Old age, or the mountain. Obituary in newspaper style: ticks, last job, notable failures. Then:
- **Heir:** a named child, niece or godchild inherits part of the money (after tax), kit one level lower, and the family log of ticked peaks (these stay ticked).
- **New life:** random birth, empty list. Best scores kept.

## Screens (portrait, thumb-reachable, 360px wide upwards)
Title, Birth, Year (hub), Peaks (list with region/grade/ticked filters), Peak sheet, Climb cards, Life admin (job/study/home/kit), Obituary, Credits.

## Not in v1
Relationships, detailed health, accounts, ads, payments, other chapters. List items are generic (`chapter` field) so chapters can be added.
