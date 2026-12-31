# Bucket List
Mobile web game: one lifetime to tick off a bucket list. Chapter 1 = 60 of the world's most famous mountains.
Plain JS modules, **no dependencies, no build step**. Free to host (GitHub Pages).

## Read only what the task needs
| Task | Read |
|---|---|
| What's done / next | docs/progress.md |
| Why something is the way it is | docs/decisions.md |
| Game rules, screens | docs/01-game-design.md |
| Peaks, grades | docs/02-mountains.md (rules; full list is data/mountains.json) |
| Numbers, targets | docs/03-economy-balance.md |
| Peak images, UI look | docs/04-art-style.md |
| Any player-facing text | docs/05-writing-tone.md |
| Data formats, engine API, file layout | docs/06-tech.md |

## Rules
- `src/engine/` never touches the DOM, clock or Math.random. All randomness comes from the seeded RNG in state.
- Tunable numbers live in `src/engine/config.js` only. If one changes, update docs/03.
- Content lives in `data/*.json`, not in code.
- Use relative URLs everywhere (Pages serves from a subfolder).
- Before finishing: `npm test && npm run validate`. Update docs/progress.md; log design changes in docs/decisions.md.
- Delegate self-contained build tasks to Sonnet subagents with a short brief naming the docs above.
