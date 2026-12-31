// Draws <out>/<id>.svg: a travel-poster view of each summit from real terrain.
// Usage: node tools/render-peaks.mjs [--data file.json] [--out dir] [id ...]   (no ids = every peak)
// Each view is directed by hand in tools/peak-views.json.
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, CHECK, levelsFor, fetchTiles, loadGrid, highestWithin } from './lib/terrain.mjs';
import { waterMask } from './lib/water.mjs';
import { paint } from './lib/poster.mjs';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(name);
  return i < 0 ? fallback : resolve(args.splice(i, 2)[1]);
};
const dataFile = option('--data', join(ROOT, 'data', 'mountains.json'));
const outDir = option('--out', join(ROOT, 'assets', 'peaks'));

const peaks = JSON.parse(readFileSync(dataFile, 'utf8'));
const views = JSON.parse(readFileSync(join(ROOT, 'tools', 'peak-views.json'), 'utf8'));
const unknown = args.filter(id => !peaks.some(p => p.id === id));
if (unknown.length) { console.error(`Unknown peak id: ${unknown.join(', ')}`); process.exit(1); }
const todo = peaks.filter(p => !args.length || args.includes(p.id));
mkdirSync(outDir, { recursive: true });

async function draw(peak) {
  const view = views[peak.id];
  if (!view) throw new Error('no view in tools/peak-views.json');
  const levels = levelsFor(view.km * 1000);
  await fetchTiles(peak, [levels.near, levels.far, CHECK]);
  const near = loadGrid(peak, levels.near), far = loadGrid(peak, levels.far);
  const summit = highestWithin(near, view.seek ?? 200);
  const dry = () => false;
  const terrain = { near, far, summit, nearRadius: levels.near.radius, waterNear: view.water ? waterMask(near) : dry, waterFar: view.water ? waterMask(far) : dry };
  const { svg, info } = paint(peak, terrain, view);
  writeFileSync(join(outDir, `${peak.id}.svg`), svg);
  console.log(`${peak.id}: ${(svg.length / 1024).toFixed(1)} KB, from ${view.bearing}° at ${view.km} km, eye ${Math.round(info.eye)} m, ${info.time} ${info.sky}${info.water ? ', water' : ''}${view.hand ? ', hand-drawn summit' : ''}`);
}

const workers = Math.min(availableParallelism(), 4, todo.length);
if (workers > 1 && !process.env.PEAK_WORKER) {
  // share the list between worker processes
  const codes = await Promise.all(Array.from({ length: workers }, (_, k) => new Promise(done => {
    const share = todo.filter((_, i) => i % workers === k).map(p => p.id);
    fork(fileURLToPath(import.meta.url), ['--data', dataFile, '--out', outDir, ...share], { env: { ...process.env, PEAK_WORKER: '1' } }).on('exit', done);
  })));
  process.exit(codes.some(Boolean) ? 1 : 0);
}
let failed = 0;
for (const peak of todo) {
  try {
    await draw(peak);
  } catch (err) {
    failed++;
    console.error(`${peak.id}: ${err.stack}`);
  }
}
process.exit(failed ? 1 : 0);
