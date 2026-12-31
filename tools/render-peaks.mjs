// Draws <out>/<id>.svg: a travel-poster view of each summit from real terrain.
// Usage: node tools/render-peaks.mjs [--data file.json] [--out dir] [id ...]   (no ids = every peak)
// Views are chosen automatically; tools/peak-views.json can pin a well-known one per peak.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ROOT, NEAR, FAR, fetchTiles, loadGrid, highestWithin } from './lib/terrain.mjs';
import { waterMask } from './lib/water.mjs';
import { viewPlanner } from './lib/view.mjs';
import { paint } from './lib/poster.mjs';
import { seeded } from './lib/scenery.mjs';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(name);
  return i < 0 ? fallback : resolve(args.splice(i, 2)[1]);
};
const dataFile = option('--data', join(ROOT, 'data', 'mountains.json'));
const outDir = option('--out', join(ROOT, 'assets', 'peaks'));
const ids = args;

const peaks = JSON.parse(readFileSync(dataFile, 'utf8'));
const viewsFile = join(ROOT, 'tools', 'peak-views.json');
const pinned = existsSync(viewsFile) ? JSON.parse(readFileSync(viewsFile, 'utf8')) : {};
const unknown = ids.filter(id => !peaks.some(p => p.id === id));
if (unknown.length) { console.error(`Unknown peak id: ${unknown.join(', ')}`); process.exit(1); }
mkdirSync(outDir, { recursive: true });

// Decoded terrain is large, so only the few most recent peaks are kept.
const recent = new Map();
async function load(peak) {
  if (recent.has(peak.id)) return recent.get(peak.id);
  await fetchTiles(peak);
  const near = loadGrid(peak, NEAR), far = loadGrid(peak, FAR);
  const summit = highestWithin(near, 200);
  // the valley floor around the mountain sets the foot of the picture
  const ring = [];
  for (let k = 0; k < 24; k++) for (const r of [900, 1500]) {
    ring.push(near.at(summit.east + r * Math.sin(k / 24 * 2 * Math.PI), summit.north + r * Math.cos(k / 24 * 2 * Math.PI)));
  }
  ring.sort((a, b) => a - b);
  const base = ring[Math.floor(ring.length * 0.15)];
  const terrain = { near, far, summit, base, relief: Math.max(120, summit.h - base), waterNear: waterMask(near), waterFar: waterMask(far) };
  recent.set(peak.id, terrain);
  if (recent.size > 6) recent.delete(recent.keys().next().value);
  return terrain;
}

const plan = viewPlanner({ peaks, pinned, load, seeded });
let failed = 0;
for (const peak of peaks.filter(p => !ids.length || ids.includes(p.id))) {
  try {
    const view = await plan(peak);
    const { svg, info } = paint(peak, await load(peak), view, pinned[peak.id] ?? {});
    writeFileSync(join(outDir, `${peak.id}.svg`), svg);
    console.log(`${peak.id}: ${(svg.length / 1024).toFixed(1)} KB, from ${view.bearing}° at ${(view.distance / 1000).toFixed(1)} km, ${info.time}, ${info.sky}, ${info.foreground}${info.water ? ', water' : ''}`);
  } catch (err) {
    failed++;
    console.error(`${peak.id}: ${err.stack}`);
  }
}
process.exit(failed ? 1 : 0);
