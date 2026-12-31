# Art style
**Vintage British travel poster, flat colour, layered ridges.** Quiet and slightly melancholy, so the jokes land against it.

## Peak images (generated, `tools/render-peaks.mjs`)
- Source: free Terrarium elevation tiles, `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png` (metres = R*256 + G + B/256 - 32768). Cache in `.cache/`.
- A true perspective view of the real terrain: try several bearings and distances, pick the most distinctive silhouette with the target summit unmistakably the subject and not hidden.
- Output `assets/peaks/<id>.svg`, viewBox 0 0 400 300, under 25 KB, no text, no external references.
- 5-8 depth layers, distant ones paler (haze). Real facets lit from one side: light and shadow planes on the main peak, so it reads as a mountain and not a wiggly line.
- Snow cap as an accent above about 900m in Scotland, not everywhere.
- Variety by peak, seeded from id: time of day (dawn, noon, dusk, overcast, moonlit), sky, foreground ground cover (grass, heather, bracken, boulders, scree, wall), sun position. Water only where the terrain has it.

## Palette by region
| Region | Leaning |
|---|---|
| Skye & Islands | blue-black gabbro, sea teal |
| Northwest Highlands | rust sandstone, cold blue |
| Central & West Highlands | heather purple, slate |
| Cairngorms | pink granite, pale grey |
| Southern Scotland | straw, soft green |
| Lake District | bracken orange, lake blue |
| Pennines, Peaks & Moors | peat brown, dull gold |
| Snowdonia | slate violet, moss |
| Mid & South Wales | sandstone red, bright green |
| Northern Ireland | granite, deep green, sea grey |

## UI
Paper background #f3ead7, ink #22303a, accent rust #b5482a, moss #56704a. Railway-poster headings (system condensed/slab stack, no web font downloads). Buttons at least 48px tall. A tick is a hand-drawn stamp. Text contrast 4.5:1 or better. Respect reduced motion.

## Generator notes
- Views are automatic; `tools/peak-views.json` pins a hand-picked viewpoint where the automatic one is weak. Check every unpinned peak on a contact sheet.
- Terrain data smooths sharp summits by up to 60 m. Small rock features missing from it (the Inaccessible Pinnacle's blade) are drawn by hand. Foreground must not mislead: see the owner rule below.
- Workflow: `node tools/render-peaks.mjs [ids]`, `node tools/check-unique.mjs`, `node tools/contact-sheet.cjs <outDir>`. Fix a clash with `variant` or `bearing` in `peak-views.json`.
- One vertical scale (1.25) for all peaks. Known limits: tarns under 1.5 ha are omitted; flat moors look plain, as they do in life.
- Credits screen must attribute the elevation data (Terrain Tiles on AWS and its source providers).

## Owner rule (2026-12-31): every image unique and accurate
- **Accurate:** the mountain's shape comes from its own terrain and is never swapped, stretched beyond the shared vertical scale, or borrowed. Show a loch, lake or sea only where the terrain has water there. Hand-drawn additions only for real, documented features, listed in `peak-views.json`.
- **Unique:** no two peaks share a silhouette and composition. Checked by script and by eye.
