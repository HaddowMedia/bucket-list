// Checks data/mountains.json, the peak images, and (offline, from .cache/) each summit against real terrain.
// Exit 1 on hard errors. Terrain mismatches are listed for a person to look at and do not fail the run.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { CONFIG } from '../src/engine/config.js';
import { ROOT, CHECK, hasTiles, loadGrid, highestWithin, toLatLon } from './lib/terrain.mjs';

// The elevation cells are about 30 m across (far coarser in Antarctica), so sharp tops read low, and
// ellipsoid offsets in some places (Iceland) read a little high. A peak may read low by 150 m or 8% of
// its height, and high by 80 m. Needles and walls whose summit is drawn by hand (a "hand" entry in
// tools/peak-views.json) may read low by 25%. Vinson's data is a blur of about 1 km, so 45%.
const LOW_BY = height => Math.max(150, height * 0.08), HAND_LOW = 0.25, HIGH_BY = 80;
const COARSE = { vinson: 0.45 };
// Off-summit: clearly higher ground (over 60 m) more than 100 m away and none of it closer.
const SEARCH = 300, CLOSE = 100, RISE = 60;
const MAX_SVG = 30 * 1024;
const COUNT = 60;

const SETTINGS = ['temperate', 'rock', 'alpine', 'volcano', 'desert', 'jungle', 'ice', 'himalaya'];
const read = (...path) => JSON.parse(readFileSync(join(ROOT, ...path), 'utf8'));
const AREAS = read('data', 'areas.json').map(a => a.id);
const VIEWS = read('tools', 'peak-views.json');
const int = (lo, hi) => v => Number.isInteger(v) && v >= lo && v <= hi;
const real = (lo, hi) => v => Number.isFinite(v) && v >= lo && v <= hi;
const text = v => typeof v === 'string' && v.trim() !== '';
const FIELDS = {
  id: v => text(v) && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v),
  chapter: v => v === 'world-mountains',
  name: text,
  country: text,
  area: v => AREAS.includes(v),
  height: int(100, 8849),
  lat: real(-90, 90),
  lon: real(-180, 180),
  grade: int(1, 6),
  price: int(1, 1e7),
  weeks: int(1, 52),
  setting: v => SETTINGS.includes(v),
  blurb: text,
  where: text,
  why: text,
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
if (peaks.length !== COUNT) errors.push(`data/mountains.json: ${peaks.length} peaks, expected ${COUNT}`);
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
  if (bad.includes('id')) continue;
  if (!VIEWS[peak.id]) errors.push(`${label}: no view in tools/peak-views.json`);

  const image = join(ROOT, 'assets', 'peaks', `${peak.id}.svg`);
  if (!existsSync(image)) errors.push(`${label}: no image at assets/peaks/${peak.id}.svg`);
  else {
    const size = statSync(image).size, svg = readFileSync(image, 'utf8');
    if (size >= MAX_SVG) errors.push(`${label}: image is ${(size / 1024).toFixed(1)} KB (limit 30)`);
    if (!svg.startsWith('<svg') || !svg.includes('viewBox="0 0 400 300"')) errors.push(`${label}: image is not a 400x300 SVG`);
    const rest = svg.replace('xmlns="http://www.w3.org/2000/svg"', '');
    if (/https?:|\/\/|href|url\(|@import|<image|<script|<foreignObject|<text/i.test(rest)) errors.push(`${label}: image has text, script or an external reference`);
  }

  if (bad.includes('lat') || bad.includes('lon') || bad.includes('height')) continue;
  if (!hasTiles(peak, CHECK)) { skipped.push(peak.id); continue; }
  const grid = loadGrid(peak, CHECK);
  const top = highestWithin(grid, SEARCH), close = highestWithin(grid, CLOSE);
  const diff = Math.round(top.h - peak.height);
  checked++;
  const low = COARSE[peak.id] ? peak.height * COARSE[peak.id] : VIEWS[peak.id]?.hand ? Math.max(LOW_BY(peak.height), peak.height * HAND_LOW) : LOW_BY(peak.height);
  if (diff < -low || diff > HIGH_BY) flags.push(`${label}: listed ${peak.height} m, highest terrain within ${SEARCH} m is ${Math.round(top.h)} m (${diff > 0 ? '+' : ''}${diff})`);
  if (top.dist > CLOSE && top.h - close.h > RISE) {
    const at = toLatLon(peak, top.east, top.north);
    flags.push(`${label}: not on a high point; ground is ${Math.round(top.h - close.h)} m higher ${Math.round(top.dist)} m away at ${at.lat.toFixed(4)}, ${at.lon.toFixed(4)}`);
  }
}

// Trades, parents and promises: what the graveside is made from.
try {
  const trades = read('data', 'professions.json');
  const parents = read('data', 'parents.json');
  const ids = new Set();
  for (const p of trades) {
    const bad = [];
    if (!text(p.id) || ids.has(p.id)) bad.push('id');
    ids.add(p.id);
    if (!text(p.name)) bad.push('name');
    if (p.shape !== 'steady' && p.shape !== 'slow') bad.push('shape');
    if (!(Array.isArray(p.left) && p.left.length === 2 && int(0, 1e7)(p.left[0]) && int(p.left[0], 1e7)(p.left[1]))) bad.push('left');
    const rung = (r, i) => text(r.name) && int(1, 1e7)(r.pay) && int(i ? 1 : 0, i ? 10 : 0)(r.years) && int(0, i ? 1e6 : 0)(r.cost);
    if (!(p.rungs?.length === 3 && p.rungs.every(rung))) bad.push('rungs');
    else if (!(p.rungs[0].pay < p.rungs[1].pay && p.rungs[1].pay < p.rungs[2].pay)) bad.push('pay order');
    if (bad.length) errors.push(`professions.json ${p.id}: invalid ${bad.join(', ')}`);
    const who = parents[p.id];
    if (!(who?.lines?.length && who.lines.every(l => text(l) && l.endsWith('.')))) errors.push(`parents.json ${p.id}: lines must be sentences ending in a full stop`);
    if (!(who?.items?.length && who.items.every(i => text(i) && !i.endsWith('.')))) errors.push(`parents.json ${p.id}: items must complete "They left you ..."`);
  }
  for (const id of Object.keys(parents)) if (!ids.has(id)) errors.push(`parents.json: unknown trade ${id}`);
  for (const shape of ['steady', 'slow']) {
    const n = trades.filter(p => p.shape === shape).length;
    if (n !== 7) errors.push(`professions.json: ${n} ${shape} trades, expected 7`);
  }

  const promises = read('data', 'promises.json');
  const grades = new Map(peaks.map(p => [p.id, p.grade]));
  for (const id of Object.keys(CONFIG.dreams)) {
    if (!(grades.get(id) >= 5)) errors.push(`config dreams: ${id} is not a grade 5-6 mountain`);
    if (!promises[id]) errors.push(`promises.json: nothing for ${id}`);
  }
  for (const [id, entry] of Object.entries(promises)) {
    if (!grades.has(id)) errors.push(`promises.json: unknown mountain ${id}`);
    for (const who of ['parents', 'child']) {
      if (!(Array.isArray(entry?.[who]) && entry[who].length && entry[who].every(text))) errors.push(`promises.json ${id}: no ${who} lines`);
    }
  }
} catch (err) {
  errors.push(`professions/parents/promises: ${err.message}`);
}

console.log(`${peaks.length} peaks, ${checked} checked against terrain.`);
if (skipped.length) console.log(`Terrain check skipped for ${skipped.length} peak(s) with no cached elevation tiles (run "npm run peaks" once online): ${skipped.slice(0, 10).join(', ')}${skipped.length > 10 ? ', ...' : ''}`);
if (flags.length) console.log(`\nTerrain mismatches to check by hand (${flags.length}):\n  ${flags.join('\n  ')}`);
if (errors.length) { console.error(`\nErrors (${errors.length}):\n  ${errors.join('\n  ')}`); process.exit(1); }
console.log(flags.length ? '\nNo hard errors.' : 'No errors, no terrain mismatches.');
