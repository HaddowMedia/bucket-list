// Draws assets/peaks/<id>.svg: a travel-poster view of each summit from real terrain.
// Usage: node tools/render-peaks.mjs [id ...]   (no ids = every peak in data/mountains.json)
// Views are chosen automatically; tools/peak-views.json can pin a well-known one per peak.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, NEAR, FAR, fetchTiles, loadGrid, highestWithin } from './lib/terrain.mjs';
import { paint } from './lib/poster.mjs';

const peaks = JSON.parse(readFileSync(join(ROOT, 'data', 'mountains.json'), 'utf8'));
const viewsFile = join(ROOT, 'tools', 'peak-views.json');
const views = existsSync(viewsFile) ? JSON.parse(readFileSync(viewsFile, 'utf8')) : {};
const ids = process.argv.slice(2);
const unknown = ids.filter(id => !peaks.some(p => p.id === id));
if (unknown.length) { console.error(`Unknown peak id: ${unknown.join(', ')}`); process.exit(1); }

const outDir = join(ROOT, 'assets', 'peaks');
mkdirSync(outDir, { recursive: true });

let failed = 0;
for (const peak of peaks.filter(p => !ids.length || ids.includes(p.id))) {
  try {
    await fetchTiles(peak);
    const near = loadGrid(peak, NEAR), far = loadGrid(peak, FAR);
    const summit = highestWithin(near, 200);
    const { svg, view } = paint(peak, near, far, summit, views[peak.id] ?? {});
    writeFileSync(join(outDir, `${peak.id}.svg`), svg);
    console.log(`${peak.id}: ${(svg.length / 1024).toFixed(1)} KB, from ${view.bearing}° at ${(view.distance / 1000).toFixed(1)} km, ${view.time}, ${view.foreground}`);
  } catch (err) {
    failed++;
    console.error(`${peak.id}: ${err.message}`);
  }
}
process.exit(failed ? 1 : 0);
