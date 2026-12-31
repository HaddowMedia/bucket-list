// Fails if two peak posters are near-duplicates. Compares the outlines the renderer stores in each SVG.
// Usage: node tools/check-unique.mjs [--data file.json] [--images dir]
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const args = process.argv.slice(2);
const option = (name, fallback) => (args.includes(name) ? resolve(args[args.indexOf(name) + 1]) : fallback);
const dataFile = option('--data', join(ROOT, 'data', 'mountains.json'));
const imageDir = option('--images', join(ROOT, 'assets', 'peaks'));

// Outline and scene differences are root-mean-square pixels on the 400x300 picture; form is the share of
// a 16x10 grid (sky, far hill, lit face, shaded face, water) that differs. To fix a failure, give one of the
// pair a "variant" number or another "bearing" in tools/peak-views.json.
const SAME_SHAPE = 2;    // the mountain's own outline is effectively identical
const LIKE_SHAPE = 7;    // close enough that the rest of the composition must tell them apart
const LIKE_SCENE = 12;
const LIKE_FORM = 0.22;

const peaks = JSON.parse(readFileSync(dataFile, 'utf8'));
const items = [], problems = [];
for (const peak of peaks) {
  const file = join(imageDir, `${peak.id}.svg`);
  if (!existsSync(file)) { problems.push(`${peak.id}: no image`); continue; }
  const svg = readFileSync(file, 'utf8');
  const attr = name => svg.match(new RegExp(`${name}="([^"]*)"`))?.[1];
  const numbers = name => attr(name)?.split(' ').map(Number);
  if (!attr('data-peak')) { problems.push(`${peak.id}: image has no outline data (re-render it)`); continue; }
  items.push({ id: peak.id, peak: numbers('data-peak'), land: numbers('data-land'), look: attr('data-look').split(' '), form: attr('data-form') });
}

/** Difference of two outlines, ignoring height on the page and (if `slide`) small sideways shifts. */
function difference(a, b, slide) {
  let best = Infinity;
  for (let shift = -slide; shift <= slide; shift++) {
    const d = [];
    for (let i = 0; i < a.length; i++) if (i + shift >= 0 && i + shift < b.length) d.push(a[i] - b[i + shift]);
    const mean = d.reduce((s, v) => s + v, 0) / d.length;
    best = Math.min(best, Math.sqrt(d.reduce((s, v) => s + (v - mean) ** 2, 0) / d.length));
  }
  return best;
}

const pairs = [];
for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
  const a = items[i], b = items[j];
  const shape = difference(a.peak, b.peak, 6), scene = difference(a.land, b.land, 0);
  const sameLook = a.look.filter((v, k) => v === b.look[k]).length; // time, sky, foreground
  const form = [...a.form].filter((cell, k) => (cell === 'w') !== (b.form[k] === 'w') || Math.abs(cell - b.form[k]) > 1).length / a.form.length;
  const duplicate = shape < SAME_SHAPE || (shape < LIKE_SHAPE && scene < LIKE_SCENE && (form < LIKE_FORM || sameLook === 3));
  pairs.push({ a: a.id, b: b.id, shape, scene, form, sameLook, duplicate });
}
const distance = p => p.shape + p.scene / 2 + p.form * 30;
pairs.sort((x, y) => distance(x) - distance(y));

console.log(`${items.length} images, ${pairs.length} pairs. Closest:`);
for (const p of pairs.slice(0, 10)) console.log(`  ${p.a} / ${p.b}: outline ${p.shape.toFixed(1)} px, scene ${p.scene.toFixed(1)} px, form ${(p.form * 100).toFixed(0)}%, ${p.sameLook}/3 dressing shared`);
for (const p of pairs.filter(p => p.duplicate)) problems.push(`near-duplicate: ${p.a} and ${p.b} (outline ${p.shape.toFixed(1)} px, scene ${p.scene.toFixed(1)} px)`);
if (problems.length) { console.error(`\nFailures (${problems.length}):\n  ${problems.join('\n  ')}`); process.exit(1); }
console.log('No near-duplicates.');
