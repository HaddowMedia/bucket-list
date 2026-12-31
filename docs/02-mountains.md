# Mountains
Data: `data/mountains.json`. Target 200. Game grades only: **not real climbing advice** (stated in-game).

| Grade | Meaning | Test | Target count |
|---|---|---|---|
| 1 Stroll | Clear path, short day | No navigation needed in summer | 40 |
| 2 Hill day | Longer or steeper | Ordinary fit walker | 60 |
| 3 Big day | Long, remote or needs navigation | 8+ hours, or pathless/remote | 50 |
| 4 Scramble | Hands-on and exposed | Normal route needs or usually takes scrambling | 35 |
| 5 Climb | Rope or guide for most people | Moderate rock climb or serious ridge | 15 |

Grade by the easiest route normally used, except where the peak is famous for its harder line (note that in the blurb).

**Selection:** genuine UK peaks, normally 600m+ (lower only if locally iconic). Approx: Scotland 110, England 40, Wales 35, Northern Ireland 15. Include the national highest points and the famous names. No Republic of Ireland peaks. No duplicate tops of one hill unless separately famous.

**Accuracy:** `npm run validate` compares each summit with terrain data. Flagged peaks are checked by hand, never bulk-adjusted to pass.
