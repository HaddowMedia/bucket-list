// Checks data/mountains.json, the peak images, and (offline, from .cache/) each summit against real terrain.
// Exit 1 on hard errors. Terrain mismatches are listed for a person to look at and do not fail the run.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, NEAR, hasTiles, loadGrid, highestWithin, toLatLon } from './lib/terrain.mjs';

// Elevation cells are about 20 m across and average away sharp summits: true crests such as Tryfan,
// Liathach and the Cuillin read up to 60 m low. They rarely read much high.
const LOW_BY = 70, HIGH_BY = 25;
// Off-summit: clearly higher ground (over 10 m) more than 100 m away and none of it closer.
const SEARCH = 300, CLOSE = 100, RISE = 10;
const MAX_SVG = 25 * 1024;

const REGIONS = {
  'skye-islands': ['Scotland'], 'northwest-highlands': ['Scotland'], 'central-highlands': ['Scotland'], cairngorms: ['Scotland'],
  'southern-scotland': ['Scotland'], 'lake-district': ['England'], pennines: ['England'], snowdonia: ['Wales'],
  'south-wales': ['Wales'], 'northern-ireland': ['Northern Ireland'], lowlands: ['England'],
};
const NATIONS = ['Scotland', 'England', 'Wales', 'Northern Ireland'];
const int = (lo, hi) => v => Number.isInteger(v) && v >= lo && v <= hi;
const real = (lo, hi) => v => Number.isFinite(v) && v >= lo && v <= hi;
const text = v => typeof v === 'string' && v.trim() !== '';
const FIELDS = {
  id: v => text(v) && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v),
  chapter: v => v === 'uk-mountains',
  name: text,
  region: v => Object.hasOwn(REGIONS, v),
  nation: v => NATIONS.includes(v),
  height: int(100, 1345),
  lat: real(49.8, 60.9),
  lon: real(-8.7, 1.8),
  grade: int(1, 5),
  days: int(1, 14),
  remoteness: int(0, 3),
  exposure: int(0, 3),
  blurb: text,
};

const errors = [], flags = [], skipped = [];
let peaks = [];
try {
  peaks = JSON.parse(readFileSync(join(ROOT, 'data', 'mountains.json'), 'utf8'));
  if (!Array.isArray(peaks)) throw new Error('not an array');
} catch (err) {
  errors.push(`data/mountains.json: ${err.message}`);
  peaks = [];
}

const seen = { id: new Set(), name: new Set() };
let checked = 0;
for (const [index, peak] of peaks.entries()) {
  const label = peak?.id ?? `entry ${index}`;
  const bad = Object.entries(FIELDS).filter(([key, ok]) => !ok(peak?.[key])).map(([key]) => key);
  for (const key of bad) errors.push(`${label}: ${peak?.[key] === undefined ? 'missing' : 'invalid'} ${key}${peak?.[key] === undefined ? '' : ` (${JSON.stringify(peak[key])})`}`);
  for (const key of ['id', 'name']) {
    const value = String(peak?.[key]).toLowerCase();
    if (seen[key].has(value)) errors.push(`${label}: duplicate ${key}`);
    seen[key].add(value);
  }
  if (!bad.includes('region') && !bad.includes('nation') && !REGIONS[peak.region].includes(peak.nation)) {
    errors.push(`${label}: region ${peak.region} is not in ${peak.nation}`);
  }
  if (bad.includes('id')) continue;

  const image = join(ROOT, 'assets', 'peaks', `${peak.id}.svg`);
  if (!existsSync(image)) errors.push(`${label}: no image at assets/peaks/${peak.id}.svg`);
  else {
    const size = statSync(image).size, svg = readFileSync(image, 'utf8');
    if (size >= MAX_SVG) errors.push(`${label}: image is ${(size / 1024).toFixed(1)} KB (limit 25)`);
    if (!svg.startsWith('<svg') || !svg.includes('viewBox="0 0 400 300"')) errors.push(`${label}: image is not a 400x300 SVG`);
    const rest = svg.replace('xmlns="http://www.w3.org/2000/svg"', '');
    if (/https?:|\/\/|href|url\(|@import|<image|<script|<foreignObject|<text/i.test(rest)) errors.push(`${label}: image has text, script or an external reference`);
  }

  if (bad.includes('lat') || bad.includes('lon') || bad.includes('height')) continue;
  if (!hasTiles(peak, NEAR)) { skipped.push(peak.id); continue; }
  const grid = loadGrid(peak, NEAR);
  const top = highestWithin(grid, SEARCH), close = highestWithin(grid, CLOSE);
  const diff = Math.round(top.h - peak.height);
  checked++;
  if (diff < -LOW_BY || diff > HIGH_BY) flags.push(`${label}: listed ${peak.height} m, highest terrain within ${SEARCH} m is ${Math.round(top.h)} m (${diff > 0 ? '+' : ''}${diff})`);
  if (top.dist > CLOSE && top.h - close.h > RISE) {
    const at = toLatLon(peak, top.east, top.north);
    flags.push(`${label}: not on a high point; ground is ${Math.round(top.h - close.h)} m higher ${Math.round(top.dist)} m away at ${at.lat.toFixed(4)}, ${at.lon.toFixed(4)}`);
  }
}

console.log(`${peaks.length} peaks, ${checked} checked against terrain.`);
if (skipped.length) console.log(`Terrain check skipped for ${skipped.length} peak(s) with no cached elevation tiles (run "npm run peaks" once online): ${skipped.slice(0, 10).join(', ')}${skipped.length > 10 ? ', ...' : ''}`);
if (flags.length) console.log(`\nTerrain mismatches to check by hand (${flags.length}):\n  ${flags.join('\n  ')}`);
if (errors.length) { console.error(`\nErrors (${errors.length}):\n  ${errors.join('\n  ')}`); process.exit(1); }
console.log(flags.length ? '\nNo hard errors.' : 'No errors, no terrain mismatches.');
