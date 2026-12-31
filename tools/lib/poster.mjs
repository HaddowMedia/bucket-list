// Terrain -> poster. Everything here is deterministic: variety comes from a hash of the peak id.
import { W, H, BASE_Y, NEARBY, BEHIND, camera, march } from './view.mjs';
import { blur, despeckle, simplify, outlines, num, pathData } from './raster.mjs';
import { PALETTES, DEFAULT_PALETTE, TIMES, mix, seeded, pick, sky, mistBands, groundChoices, foreground } from './scenery.mjs';

const CREAM = '#f3ead7';
const TIME_NAMES = ['dawn', 'sunrise', 'sunrise', 'morning', 'morning', 'morning', 'noon', 'noon', 'noon', 'golden', 'golden', 'dusk', 'dusk', 'evening', 'overcast', 'overcast', 'winter', 'winter', 'moonlit'];

export function paint(peak, terrain, view, pinned) {
  // `variant` in peak-views.json deals a new sky and foreground if two posters come out too alike
  const key = pinned.variant ? `${peak.id}:${pinned.variant}` : peak.id;
  const rand = seeded(key);
  const winterOk = peak.height > 700;
  let time = pinned.time ?? pick(TIME_NAMES, rand);
  if (time === 'winter' && !winterOk) time = 'morning';
  const t = TIMES[time], pal = PALETTES[peak.region] ?? DEFAULT_PALETTE;
  const skyKind = pinned.sky ?? pick(t.skies, rand);
  const cam = camera(terrain, view);
  const { summit } = terrain;

  const S = 2, w = W * S, h = H * S, N = w * h;
  const layer = new Uint8Array(N); // 0 sky, 1 near, 2 main, 3.. farther
  const depth = new Float32Array(N), east = new Float32Array(N), north = new Float32Array(N), alt = new Float32Array(N);
  const wet = new Uint8Array(N);
  const bands = [cam.distance + BEHIND, cam.distance + 4200, cam.distance + 10000];
  march(cam, w, S, (u, from, to, z, e, n, height) => {
    const kind = z < cam.distance * NEARBY ? 1 : z < bands[0] ? 2 : z < bands[1] ? 3 : z < bands[2] ? 4 : 5;
    const water = cam.water(e, n) ? (z < cam.distance ? 1 : 2) : 0;
    for (let y = from; y < to; y++) {
      const i = y * w + u;
      layer[i] = kind; depth[i] = z; east[i] = e; north[i] = n; alt[i] = height; wet[i] = water;
    }
  });

  // Surface normals at a coarse scale (planes, not noise).
  const main = layer.map(k => (k === 2 ? 1 : 0));
  const nx = new Float32Array(N), ny = new Float32Array(N), nz = new Float32Array(N);
  const span = 40;
  for (let i = 0; i < N; i++) {
    if (!main[i]) continue;
    const gx = (cam.height(east[i] + span, north[i]) - cam.height(east[i] - span, north[i])) / (2 * span) * 1.25;
    const gy = (cam.height(east[i], north[i] + span) - cam.height(east[i], north[i] - span)) / (2 * span) * 1.25;
    const len = Math.hypot(gx, gy, 1);
    nx[i] = -gx / len; ny[i] = -gy / len; nz[i] = 1 / len;
  }
  const up = blur(nz, main, w, h, 4);

  // Sun from one side of the camera; pick the side that splits the mountain best.
  let lit = new Float32Array(N), best = Infinity;
  for (const side of [-1, 1]) {
    const az = (cam.bearing + side * 72) * Math.PI / 180, el = t.sunUp * Math.PI / 180;
    const sun = [Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el)];
    const raw = new Float32Array(N);
    let count = 0, bright = 0;
    for (let i = 0; i < N; i++) {
      if (!main[i]) continue;
      raw[i] = nx[i] * sun[0] + ny[i] * sun[1] + nz[i] * sun[2];
      count++; if (raw[i] > 0.4) bright++;
    }
    const miss = Math.abs(bright / count - 0.45);
    if (miss < best) { best = miss; lit = raw; }
  }
  // smoothed more down the slope than across it, so planes run like buttresses and not like blobs
  const light = blur(lit, main, w, h, 2, 9);
  const middle = [];
  for (let i = 0; i < N; i += 37) if (main[i]) middle.push(light[i]);
  middle.sort((a, b) => a - b);
  const half = middle[middle.length >> 1] ?? 0.4; // gentle hills still get a lit and a shaded side

  // Classes: rock deep/shade/lit = 1,2,3; turf shade/lit = 4,5; snow shade/lit = 6,7.
  const snowy = peak.nation === 'Scotland' && peak.height > 900 && !pinned.noSnow;
  const snowLine = Math.max(880, summit.h - 150) - (time === 'winter' ? 60 : 0);
  const crag = summit.h - cam.relief * 0.5;
  const cls = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (!main[i] || wet[i]) continue;
    const slope = Math.acos(Math.min(1, up[i])) * 180 / Math.PI;
    const l = light[i];
    let hollow = 0;
    if (snowy && alt[i] > snowLine - 120) {
      const e = east[i], n = north[i];
      const around = (cam.height(e + 70, n) + cam.height(e - 70, n) + cam.height(e, n + 70) + cam.height(e, n - 70)) / 4;
      hollow = Math.max(-60, Math.min(90, (around - alt[i]) * 9));
    }
    if (snowy && alt[i] + hollow > snowLine && slope < 48) cls[i] = l > 0.36 ? 7 : 6;
    else if (slope > 37 || (alt[i] > crag && slope > 29)) cls[i] = l > half + 0.08 ? 3 : l > half - 0.24 ? 2 : 1;
    else cls[i] = l > half ? 5 : 4;
  }
  despeckle(cls, w, h, 420);
  for (let i = 0; i < N; i++) if (cls[i] && depth[i] > cam.distance + 550) cls[i] += 7;

  const tint = c => mix(c, ...t.tint);
  const colours = [
    null,
    tint(mix(pal.rock, t.shadow, 0.66)),
    tint(mix(pal.rock, t.shadow, 0.36)),
    tint(mix(pal.rock, t.light, 0.4)),
    tint(mix(pal.turf, t.shadow, 0.34)),
    tint(mix(pal.turf, t.light, 0.24)),
    tint(mix('#c3cfdc', t.shadow, 0.18)),
    tint(mix('#fbf7ea', t.light, 0.2)),
  ];
  for (let c = 1; c <= 7; c++) colours.push(mix(colours[c], tint(t.haze), 0.38));

  const profile = test => {
    const pts = [];
    for (let u = 0; u < w; u++) {
      let y = 0;
      while (y < h && !test(layer[y * w + u])) y++;
      pts.push([u, y]);
    }
    return [[0, pts[0][1]], ...pts, [w, pts[w - 1][1]]];
  };
  const silhouette = (kind, fill, tol) => {
    if (!layer.includes(kind)) return '';
    // a layer also fills behind everything nearer than itself
    const pts = simplify(profile(k => k >= 1 && k <= kind), tol * S);
    return `<path fill="${fill}" d="${pathData([...pts, [w, h], [0, h]], S)}"/>`;
  };
  const patches = (inside, fill, tol, extra = '') => {
    let d = '';
    for (const loop of outlines(inside, w, h)) {
      if (loop.length < 40) continue;
      const mid = loop.length >> 1;
      const pts = [...simplify(loop.slice(0, mid + 1), tol), ...simplify(loop.slice(mid), tol).slice(1)];
      if (pts.length > 3) d += pathData(pts, S);
    }
    return d ? `<path fill="${fill}"${extra} d="${d}"/>` : '';
  };

  // Real water, exactly where the elevation data holds it.
  let wetLow = 0;
  for (let i = 250 * S * w; i < N; i++) if (wet[i]) wetLow++;
  const water = tol => {
    let svg = '';
    for (const [kind, haze] of [[2, 0.45], [1, 0]]) {
      const base = mix(mix(t.sky[1], t.sky[0], 0.6), t.shadow, 0.12);
      svg += patches((x, y) => wet[y * w + x] === kind, tint(mix(base, t.haze, haze)), tol * 1.4);
    }
    if (!svg) return '';
    const glints = seeded(`${key}:glint`);
    let d = '', count = 0;
    for (let tries = 0; tries < 1500 && count < 26; tries++) {
      const x = Math.floor(glints() * w), y = Math.floor(glints() * h), len = Math.round(8 + glints() * 30);
      if (x + len >= w || !wet[y * w + x] || !wet[y * w + x + len] || !wet[Math.min(N - 1, (y + 2) * w + x)]) continue;
      d += `M${num(x / S)} ${num(y / S + 1)}h${num(len / S)}`; count++;
    }
    return svg + (d ? `<path stroke="${t.sky[3]}" opacity=".75" d="${d}"/>` : '');
  };

  // Where the viewer stands decides what can believably grow at their feet.
  const [pe, pn] = cam.pos;
  const ground = {
    elevation: cam.height(pe, pn), region: peak.region,
    slope: Math.atan(Math.hypot(cam.height(pe + 150, pn) - cam.height(pe - 150, pn), cam.height(pe, pn + 150) - cam.height(pe, pn - 150)) / 300) * 180 / Math.PI,
  };
  const fore = pinned.foreground ?? pick(groundChoices(ground), seeded(`${key}:ground`));
  const mist = skyKind === 'mist';
  const veil = seeded(`${key}:veil`);

  const draw = tol => {
    let svg = sky(time, skyKind, seeded(`${key}:sky`), cam);
    const distant = mix(pal.rock, t.shadow, 0.3);
    svg += silhouette(5, tint(mix(t.haze, distant, 0.14)), tol);
    svg += silhouette(4, tint(mix(t.haze, distant, 0.34)), tol);
    svg += silhouette(3, tint(mix(t.haze, distant, 0.58)), tol);
    if (mist) svg += mistBands(time, seeded(`${key}:mist`), cam.summitY, BASE_Y);

    svg += silhouette(2, colours[4], tol * 0.7);
    for (const c of [12, 9, 10, 8, 13, 14, 11, 5, 2, 3, 1, 6, 7]) {
      svg += patches((x, y) => cls[y * w + x] === c, colours[c], tol * S * 3, ` stroke="${colours[c]}" stroke-width=".7" stroke-linejoin="round"`);
    }
    svg += gullyPaths(cam, cls, layer, depth, east, north, w, h, mix(colours[1], t.shadow, 0.3), seeded(`${key}:gully`));
    if (pinned.strata ?? peak.region === 'northwest-highlands') svg += strataPaths(summit, cls, alt, w, h, mix(colours[1], t.shadow, 0.2), colours[3], tol);
    svg += ridgeInk(layer, depth, w, h, mix(colours[1], t.shadow, 0.4), tol);
    if (pinned.blade) svg += blade(cam, pinned.blade, colours[1], colours[3]);

    if (layer.includes(1)) {
      const pts = simplify(profile(k => k === 1), tol * S);
      svg += `<path fill="${tint(mix(pal.turf, t.shadow, 0.48))}" d="${pathData([...pts, [w, h], [0, h]], S)}"/>`;
    }
    svg += water(tol);
    // A veil of valley air over the foot of the view.
    const vy = Math.round(214 + veil() * 22);
    svg += `<path fill="${t.haze}" opacity=".13" d="M0 ${vy}Q100 ${vy - 12} 210 ${vy + 2}T400 ${vy - 5}V300H0z"/>`;
    svg += foreground(fore, pal, time, seeded(`${key}:fore`), wetLow > 500);
    svg += `<path fill="none" stroke="${CREAM}" stroke-width="14" d="M0 0H400V300H0z"/><path fill="none" stroke="#22303a" stroke-width=".8" d="M7 7H393V293H7z"/>`;
    return svg;
  };

  let tol = 0.9, svg = draw(tol);
  while (svg.length > 23500 && tol < 7) svg = draw(tol *= 1.25);

  // Which parts of the frame are sky, far hill, water, or a lit or shaded face: a 16x10 picture of the composition.
  const TONE = [0, 3, 5, 8, 5, 8, 7, 9, 3, 5, 8, 5, 8, 7, 9];
  let form = '';
  for (let gy = 0; gy < 10; gy++) for (let gx = 0; gx < 16; gx++) {
    const i = Math.round((70 + gy * 18) * S) * w + Math.round((12 + gx * 25) * S);
    form += wet[i] ? 'w' : layer[i] === 0 ? '0' : layer[i] === 2 ? TONE[cls[i]] : layer[i] === 1 ? '1' : '2';
  }

  // The outlines travel with the picture so that tools/check-unique.mjs can compare them.
  const sample = test => {
    const pts = profile(test);
    return Array.from({ length: 48 }, (_, i) => Math.round(pts[1 + Math.floor((i + 0.5) * w / 48)][1] / S)).join(' ');
  };
  const data = `data-peak="${sample(k => k === 1 || k === 2)}" data-land="${sample(k => k > 0)}" data-form="${form}" data-look="${time} ${skyKind} ${fore}" data-view="${view.bearing} ${view.distance}"`;
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" ${data}>${svg}</svg>\n`,
    info: { time, sky: skyKind, foreground: fore, water: wet.includes(1) || wet.includes(2) },
  };
}

// ---------- texture ----------

/** The fine dark lines where one part of the mountain stands in front of another. */
function ridgeInk(layer, depth, w, h, colour, tol) {
  const chains = [];
  let open = [];
  for (let u = 0; u < w; u += 3) {
    const found = [];
    for (let y = 1; y < h; y++) {
      const i = y * w + u;
      if (layer[i] === 2 && layer[i - w] === 2 && depth[i - w] - depth[i] > 110) found.push(y);
    }
    const nextOpen = [];
    for (const y of found) {
      const k = open.findIndex(c => Math.abs(c[c.length - 1][1] - y) < 9);
      const chain = k >= 0 ? open.splice(k, 1)[0] : [];
      if (k < 0) chains.push(chain);
      chain.push([u, y]);
      nextOpen.push(chain);
    }
    open = nextOpen;
  }
  const ink = chains.filter(c => c.length > 6).map(c => pathData(simplify(c, tol * 2.6), 2, false)).join('');
  return ink ? `<path fill="none" stroke="${colour}" stroke-width="1.1" opacity=".6" stroke-linejoin="round" stroke-linecap="round" d="${ink}"/>` : '';
}

const isRock = c => c >= 1 && c <= 3;

/**
 * Water runs where the hill is cut: trace downhill from the deepest hollows and draw each as a tapering
 * sliver. On gentle hills, where there are no crags, this picks out the real cloughs and stream heads.
 */
function gullyPaths(cam, cls, layer, depth, east, north, w, h, colour, rand) {
  const gentle = cam.relief < 450;
  const seeds = [];
  for (let y = 6; y < h; y += 7) for (let x = 6 + (y % 14); x < w; x += 9) {
    const i = y * w + x;
    if (!(isRock(cls[i]) || (gentle && (cls[i] === 4 || cls[i] === 5)))) continue;
    const e = east[i], n = north[i], r = 60;
    const bend = (cam.height(e + r, n) + cam.height(e - r, n) + cam.height(e, n + r) + cam.height(e, n - r)) / 4 - cam.height(e, n);
    if (bend > (gentle ? 1.2 : 3)) seeds.push({ e, n, score: bend + rand() * 2 });
  }
  seeds.sort((a, b) => b.score - a.score);
  const used = [];
  let d = '';
  for (const seed of seeds) {
    if (used.length >= 13) break;
    let { e, n } = seed;
    const line = [];
    for (let step = 0; step < 18; step++) {
      const gx = cam.height(e + 30, n) - cam.height(e - 30, n), gy = cam.height(e, n + 30) - cam.height(e, n - 30);
      const g = Math.hypot(gx, gy);
      if (g < (gentle ? 6 : 24)) break; // the ground eases: the gully has run out
      const de = e - cam.pos[0], dn = n - cam.pos[1];
      const z = de * cam.fwd[0] + dn * cam.fwd[1];
      const sx = (cam.cx + cam.fx * (de * cam.right[0] + dn * cam.right[1]) / z) * 2, sy = cam.y(cam.height(e, n), z) * 2;
      const px = Math.round(sx), py = Math.round(sy) + 1;
      if (px < 0 || px >= w || py < 0 || py >= h || layer[py * w + px] !== 2 || Math.abs(depth[py * w + px] - z) > 100) break;
      line.push([sx, sy]);
      e -= gx / g * 24; n -= gy / g * 24;
    }
    if (line.length < 5) continue;
    const [x0, y0] = line[0];
    if (used.some(([x, y]) => Math.hypot(x - x0, (y - y0) * 0.6) < 55)) continue;
    used.push(line[0]);
    const pts = simplify(line, 3.5);
    const thick = 6 + rand() * 6;
    const back = pts.slice(1, -1).reverse().map(([x, y], k, all) => [x + thick * Math.sin((k + 1) / (all.length + 1) * Math.PI), y]);
    if (back.length) d += pathData([...pts, ...back], 2);
  }
  return d ? `<path fill="${colour}" opacity=".4" d="${d}"/>` : '';
}

/** Torridonian sandstone lies in level beds; draw them as broken terraces across the crags. */
function strataPaths(summit, cls, alt, w, h, dark, pale, tol) {
  let shade = '', edge = '';
  for (let level = summit.h - 45; level > summit.h - 420; level -= 64) {
    const chains = [];
    let chain = null;
    for (let x = 0; x < w; x += 4) {
      let found = -1;
      for (let y = 1; y < h; y++) {
        const i = y * w + x;
        if (isRock(cls[i]) && isRock(cls[i - w]) && alt[i - w] >= level && alt[i] < level) { found = y; break; }
      }
      const broken = found < 0 || (chain && Math.abs(found - chain[chain.length - 1][1]) > 9);
      if (broken) { chain = null; if (found < 0) continue; }
      if (!chain) chains.push(chain = []);
      chain.push([x, found]);
    }
    for (const c of chains.filter(c => c.length > 8)) {
      const smooth = c.map(([x], k) => {
        const around = c.slice(Math.max(0, k - 3), k + 4);
        return [x, around.reduce((sum, q) => sum + q[1], 0) / around.length];
      });
      const pts = simplify(smooth, tol * 3);
      shade += pathData(pts, 2, false);
      edge += pathData(pts.map(([x, y]) => [x, y - 3]), 2, false);
    }
  }
  return shade ? `<path fill="none" stroke="${dark}" stroke-width="1.5" opacity=".6" d="${shade}"/><path fill="none" stroke="${pale}" stroke-width=".8" opacity=".55" d="${edge}"/>` : '';
}

/**
 * A rock fin too thin for 20 m elevation cells (the Inaccessible Pinnacle). Drawn at the peak's coordinates
 * from approximate real dimensions: steep short end to the west, long sharp crest falling to the east.
 */
function blade(cam, { length, height }, dark, pale) {
  const e = -cam.pos[0], n = -cam.pos[1];
  const z = e * cam.fwd[0] + n * cam.fwd[1];
  const x = cam.cx + cam.fx * (e * cam.right[0] + n * cam.right[1]) / z;
  const foot = cam.y(cam.height(0, 0), z) + 3;
  const l = length * cam.fx / z, t = height * cam.fy / z;
  const face = cam.right[0] >= 0 ? 1 : -1;
  const at = pts => pts.map(([px, py]) => `${num(x + face * px * l)} ${num(foot - py * t)}`).join(' ');
  return `<path fill="${dark}" d="M${at([[-0.42, -0.1], [-0.3, 0.55], [-0.27, 0.92], [-0.16, 1], [0.02, 0.84], [0.12, 0.8], [0.62, -0.15]])}z"/>`
    + `<path fill="${pale}" d="M${at([[-0.16, 1], [0.02, 0.84], [0.12, 0.8], [0.62, -0.15], [0.25, -0.1], [0.02, 0.6]])}z"/>`;
}
