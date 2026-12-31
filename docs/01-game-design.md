# Game design (v2: worldwide and faster)
**Pitch:** You are born somewhere in the UK, to someone, with something. You have one life to climb the world's most famous mountains. Every mountain has a price in pounds and a price in years.

**Core tension:** when you have time you have no money; when you have money you have no knees.

**Core loop (about 25 seconds):** pick a goal -> see what it costs in money *and years of your life* -> live those years in one tap -> climb -> tick -> pick the next.

## What changed from v1, and why
Owner's play test: not fun, too slow, UK-only hills too unfamiliar. So: 60 famous peaks instead of 200 obscure ones; prices from £40 to £48,000; no year-by-year admin. **Any screen that makes the player press a button without a real choice is a bug.**

## Flow
Title -> Birth (one screen) -> Hub -> Life passes / Climb -> ... -> Obituary -> Heir or New life. **First summit within 60 seconds of pressing start.**

### Hub
Age, cash, fitness, ticks, and three goals chosen for the player: **Within reach**, **A stretch**, **The dream**, each with picture, price, years needed and odds word. Any peak can be chosen from the list. Secondary: Life (job, study, home, kit), and lifestyle.

### Living the years
Choosing a goal you can't yet afford shows "Save for it: 4 years". One tap and the years run past as a quick counter (age, cash and fitness ticking, about 1.5 seconds), stopping for a life event, a promotion worth knowing about, or arrival. Watching age go up is the point.
**Lifestyle** sets how years are spent and stays until changed: **Graft** (more money, less fitness), **Steady**, **Train** (more fitness, less money).

### Climb
Season (only where it matters), kit advice and optional guide on one screen with defaults already sensible, then go. The climber moves up the mountain picture through 1-4 stages. Each stage is a card with a real decision, and the odds visibly move. Turning back is always possible on grade 3+. Outcome: summit, turned back, injured or, rarely, dead. Death needs grade 3+, poor odds AND pressing on after a warning.

### Time off
Trips take weeks. Beyond your job's leave, weeks are unpaid and added to the price. Everest from an ordinary job costs £48,000 plus the wages you didn't earn.

### Death and after
Old age or the mountain. Newspaper obituary, then **Heir** (60% of money, kit one level lower, family ticks kept) or **New life**.

## Screens (portrait, 360px up)
Title, Birth, Hub, Years passing, Peaks list (by area, grade, affordable), Peak sheet, Climb, Outcome, Life, Obituary, Credits.

## Not now
Relationships, detailed health, accounts, ads, payments, other chapters. A UK-only chapter of 200 checked peaks is stored on git branch `wip-200-peaks`.
