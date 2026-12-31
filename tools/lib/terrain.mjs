// Terrarium elevation tiles: fetch with curl (honours HTTPS_PROXY), cache in .cache/, decode PNG with node:zlib.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import { promisify } from 'node:util';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CACHE = join(ROOT, '.cache', 'terrarium');
const BASE = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium';
const run = promisify(execFile);

// Needles and pits wider than this many metres above (below) their neighbours are data faults.
const SPIKE = { 9: 90, 10: 60, 11: 50, 12: 40, 13: 30 };
export const level = (z, radius) => ({ z, radius, spike: SPIKE[z] });
/** The tiles the validator compares each summit with. */
export const CHECK = level(12, 3500);
/** Tiles needed to draw a view from `distance` metres: fine around the mountain, coarse out to the horizon. */
export function levelsFor(distance) {
  const z = distance < 9000 ? 12 : distance < 22000 ? 11 : 10;
  return { near: level(z, Math.max(3500, distance + 2500)), far: level(z - 3, Math.max(30000, distance * 2.2)) };
}

const M_PER_DEG = 111320;
const worldX = (lon, z) => (lon + 180) / 360 * 256 * 2 ** z;
const worldY = (lat, z) => {
  const s = Math.sin(lat * Math.PI / 180);
  return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256 * 2 ** z;
};

function tileRange(peak, { z, radius }) {
  const dLat = radius / M_PER_DEG, dLon = dLat / Math.cos(peak.lat * Math.PI / 180);
  return {
    x0: Math.floor(worldX(peak.lon - dLon, z) / 256), x1: Math.floor(worldX(peak.lon + dLon, z) / 256),
    y0: Math.floor(worldY(peak.lat + dLat, z) / 256), y1: Math.floor(worldY(peak.lat - dLat, z) / 256),
  };
}

export function tilesFor(peak, level) {
  const r = tileRange(peak, level), out = [];
  for (let x = r.x0; x <= r.x1; x++) for (let y = r.y0; y <= r.y1; y++) out.push({ z: level.z, x, y });
  return out;
}

const tilePath = t => join(CACHE, String(t.z), String(t.x), `${t.y}.png`);
export const hasTiles = (peak, level) => tilesFor(peak, level).every(t => existsSync(tilePath(t)));

export async function fetchTiles(peak, levels) {
  const missing = levels.flatMap(l => tilesFor(peak, l)).filter(t => !existsSync(tilePath(t)));
  let next = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (next < missing.length) {
      const t = missing[next++], file = tilePath(t);
      mkdirSync(dirname(file), { recursive: true });
      await run('curl', ['-sS', '--fail', '--retry', '3', '--max-time', '60', '-o', `${file}.part`, `${BASE}/${t.z}/${t.x}/${t.y}.png`]);
      renameSync(`${file}.part`, file);
    }
  }));
}

function decodePng(buf) {
  let pos = 8, width = 0, height = 0, channels = 3;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos), type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      if (data[8] !== 8 || (data[9] !== 2 && data[9] !== 6) || data[12]) throw new Error('unsupported PNG');
      channels = data[9] === 6 ? 4 : 3;
    } else if (type === 'IDAT') idat.push(data);
    pos += len + 12;
  }
  const raw = inflateSync(Buffer.concat(idat)), stride = width * channels;
  const px = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const i = y * stride + x;
      const a = x >= channels ? px[i - channels] : 0;
      const b = y ? px[i - stride] : 0;
      const c = y && x >= channels ? px[i - stride - channels] : 0;
      let v = raw[y * (stride + 1) + 1 + x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      px[i] = v;
    }
  }
  return { width, height, channels, px };
}

/** The source data has a few needles and pits a cell or two wide; pull them back to their surroundings. */
function despike(h, W, H, limit) {
  const around = [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, v = h[i];
    let high = -Infinity, next = -Infinity, low = Infinity, nextLow = Infinity;
    for (const o of around) {
      const n = h[i + o];
      if (n > high) { next = high; high = n; } else if (n > next) next = n;
      if (n < low) { nextLow = low; low = n; } else if (n < nextLow) nextLow = n;
    }
    if (v > next + limit) h[i] = next;
    else if (v < nextLow - limit) h[i] = nextLow;
  }
}

/** Height grid around a peak, addressed in metres east/north of the peak's coordinates. */
export function loadGrid(peak, level) {
  const r = tileRange(peak, level), W = (r.x1 - r.x0 + 1) * 256, H = (r.y1 - r.y0 + 1) * 256;
  const h = new Float32Array(W * H);
  for (const t of tilesFor(peak, level)) {
    const { px, channels } = decodePng(readFileSync(tilePath(t)));
    const ox = (t.x - r.x0) * 256, oy = (t.y - r.y0) * 256;
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      const i = (y * 256 + x) * channels;
      h[(oy + y) * W + ox + x] = Math.max(0, px[i] * 256 + px[i + 1] + px[i + 2] / 256 - 32768);
    }
  }
  despike(h, W, H, level.spike);
  const cos = Math.cos(peak.lat * Math.PI / 180);
  const pxPerM = 256 * 2 ** level.z / (360 * M_PER_DEG * cos);
  // pixel centres sit at +0.5
  const cx = worldX(peak.lon, level.z) - r.x0 * 256 - 0.5, cy = worldY(peak.lat, level.z) - r.y0 * 256 - 0.5;
  const cell = (east, north) => ({
    x: Math.min(W - 1.001, Math.max(0, cx + east * pxPerM)),
    y: Math.min(H - 1.001, Math.max(0, cy - north * pxPerM)),
  });
  const at = (east, north) => {
    const { x, y } = cell(east, north);
    const xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, i = yi * W + xi;
    return (h[i] * (1 - fx) + h[i + 1] * fx) * (1 - fy) + (h[i + W] * (1 - fx) + h[i + W + 1] * fx) * fy;
  };
  return { at, cell, pixel: 1 / pxPerM, W, H, h };
}

export const toLatLon = (peak, east, north) => ({
  lat: peak.lat + north / M_PER_DEG,
  lon: peak.lon + east / (M_PER_DEG * Math.cos(peak.lat * Math.PI / 180)),
});

/** Highest terrain within `radius` metres of the peak's coordinates. */
export function highestWithin(grid, radius) {
  let best = { h: -Infinity, east: 0, north: 0, dist: 0 };
  for (let n = -radius; n <= radius; n += 10) for (let e = -radius; e <= radius; e += 10) {
    const dist = Math.hypot(e, n);
    if (dist > radius) continue;
    const h = grid.at(e, n);
    if (h > best.h) best = { h, east: e, north: n, dist };
  }
  return best;
}
