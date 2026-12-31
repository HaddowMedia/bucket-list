// Terrain -> poster. Deterministic: the only chance is a hash of the peak id.
import { W, H, BASE_Y, camera, march } from './view.mjs';
import { blur, despeckle, simplify, outlines, num, pathData } from './raster.mjs';
import { TIMES, mix, seeded, sky, mistBands, foreground } from './scenery.mjs';
import { scatter, props, handForm } from './features.mjs';

const CREAM = '#f3ead7';
const HAZED = 64;

// Colours by setting. `ground` is a list of [up to this altitude, colour]; the last one has no limit.
export const SETTINGS = {
  temperate: { rock: '#77706c', ground: [[1e5, '#7d7a48']] },
  rock: { rock: '#a8978a', ground: [[1e5, '#66704f']] },
  alpine: { rock: '#62708a', ground: [[1e5, '#6d7a58']] },
  volcano: { rock: '#6d5560', ground: [[1e5, '#8a6a58']] },
  desert: { rock: '#b4714c', ground: [[1e5, '#c99a5c']] },
  jungle: { rock: '#7b7570', ground: [[1e5, '#2f6247']] },
  ice: { rock: '#4f5d77', ground: [[1e5, '#8c9aa8']] },
  himalaya: { rock: '#5b6079', ground: [[1e5, '#8b7d72']] },
};

export function paint(peak, terrain, view) {
  const key = view.variant ? `${peak.id}:${view.variant}` : peak.id;
  const setting = SETTINGS[peak.setting];
  const rock = view.rock ?? setting.rock, grounds = view.ground ?? setting.ground;
  const time = view.time, t = TIMES[time];
  const skyKind = view.sky ?? 'clear';
  const hand = view.hand;
  const { summit } = terrain;
  // the picture is framed on the true height when the summit is drawn by hand, else on the terrain's
  const cam = camera(terrain, { ...view, height: hand ? peak.height : summit.h, foot: view.foot });

  const S = 2, w = W * S, h = H * S, N = w * h;
  const layer = new Uint8Array(N); // 0 sky, 1 near, 2 main, 3.. farther
  const depth = new Float32Array(N), east = new Float32Array(N), north = new Float32Array(N), alt = new Float32Array(N);
  const wet = new Uint8Array(N);
  const nearby = cam.distance * (view.near ?? 0.6);
  const back = cam.distance + Math.max(1300, cam.distance * (view.back ?? 0.18));
  const bands = [back, back + Math.max(3000, cam.distance * 0.45), back + Math.max(9000, cam.distance * 1.1)];
  march(cam, w, S, (u, from, to, z, e, n, height) => {
    const kind = z < nearby ? 1 : z < bands[0] ? 2 : z < bands[1] ? 3 : z < bands[2] ? 4 : 5;
    const water = cam.water(e, n) ? (z < cam.distance ? 1 : 2) : 0;
    for (let y = from; y < to; y++) {
      const i = y * w + u;
      layer[i] = kind; depth[i] = z; east[i] = e; north[i] = n; alt[i] = height;
      wet[i] = water;
    }
  });

  // Surface normals at a coarse scale (planes, not noise).
  const main = layer.map(k => (k === 2 ? 1 : 0));
  const nx = new Float32Array(N), ny = new Float32Array(N), nz = new Float32Array(N);
  const span = Math.max(40, cam.distance * 0.006);
  for (let i = 0; i < N; i++) {
    if (!main[i]) continue;
    const gx = (cam.height(east[i] + span, north[i]) - cam.height(east[i] - span, north[i])) / (2 * span) * 1.25;
    const gy = (cam.height(east[i], north[i] + span) - cam.height(east[i], north[i] - span)) / (2 * span) * 1.25;
    const len = Math.hypot(gx, gy, 1);
    nx[i] = -gx / len; ny[i] = -gy / len; nz[i] = 1 / len;
  }
  const up = blur(nz, main, w, h, 4);

  // Sun from one side of the camera: the side asked for, else the one that splits the mountain best.
  let lit = new Float32Array(N), best = Infinity;
  for (const side of view.sun ? [view.sun] : [-1, 1]) {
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

  // Materials: 0 rock, 1 snow, 2+ ground bands. Class = 1 + material*3 + tone (deep, shade, lit).
  const snowLine = view.snow ?? Infinity;
  const steep = view.steep ?? 37;
  const rockAbove = view.rockAbove ?? Infinity;
  const cls = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (!main[i] || wet[i]) continue;
    const slope = Math.acos(Math.min(1, up[i])) * 180 / Math.PI;
    const l = light[i];
    const e = east[i], n = north[i];
    // long, soft wander so that the snow edge and vegetation bands are not ruled lines
    const wander = cam.relief * 0.035 * (Math.sin(e / 310 + 2 * Math.sin(n / 470)) + Math.sin((e - n) / 190) * 0.5);
    let hollow = 0;
    if (alt[i] > snowLine - cam.relief * 0.15) {
      const r = span * 2;
      const around = (cam.height(e + r, n) + cam.height(e - r, n) + cam.height(e, n + r) + cam.height(e, n - r)) / 4;
      hollow = Math.max(-0.06, Math.min(0.1, (around - alt[i]) / r)) * cam.relief * 0.9;
    }
    let material;
    if (alt[i] + wander + hollow > snowLine && slope < (view.snowSlope ?? 48)) material = 1;
    else if (slope > steep || alt[i] + wander > rockAbove) material = 0;
    else material = 2 + grounds.findIndex(([limit]) => alt[i] + wander * 1.6 <= limit);
    const tone = l > half + 0.04 ? 2 : l > half - 0.24 || material > 1 ? 1 : 0;
    cls[i] = 1 + material * 3 + tone;
  }
  despeckle(cls, w, h, view.speck ?? 380);
  for (let i = 0; i < N; i++) if (cls[i] && depth[i] > cam.distance + Math.max(550, cam.distance * 0.08)) cls[i] += HAZED;

  const tint = c => mix(c, ...t.tint);
  const haze = tint(t.haze);
  const tones = base => [tint(mix(base, t.shadow, 0.64)), tint(mix(base, t.shadow, 0.36)), tint(mix(base, t.light, 0.34))];
  const snow = view.snowColour ?? '#f4f3ee';
  const palette = [
    tones(rock),
    [tint(mix('#8fa3c0', t.shadow, 0.28)), tint(mix('#c3cfdc', t.shadow, 0.12)), tint(mix(snow, t.light, 0.3))],
    ...grounds.map(([, c]) => [tint(mix(c, t.shadow, 0.5)), tint(mix(c, t.shadow, 0.3)), tint(mix(c, t.light, 0.22))]),
  ];
  const colourOf = c => {
    const i = (c - 1) % HAZED;
    const base = palette[Math.floor(i / 3)][i % 3];
    return c > HAZED ? mix(base, haze, view.haze ?? 0.34) : base;
  };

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
    const base = view.waterColour ?? mix(mix(t.sky[1], t.sky[0], 0.6), t.shadow, 0.12);
    for (const [kind, far] of [[2, 0.45], [1, 0]]) {
      svg += patches((x, y) => wet[y * w + x] === kind, mix(tint(base), haze, far), tol * 1.4);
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

  const nearGround = tint(mix(view.nearColour ?? grounds[0][1], t.shadow, 0.46));
  const scene = { cam, t, tint, mix, w, h, S, layer, wet, alt, east, north, depth, haze, palette, nearGround, seeded: name => seeded(`${key}:${name}`), peak, view };

  const draw = tol => {
    let svg = sky(time, skyKind, seeded(`${key}:sky`), cam, view);
    svg += props(scene, view.behind);
    const distant = mix(rock, t.shadow, 0.3);
    const farSnow = view.farSnow ? 0.55 : 0;
    const far = (amount) => tint(mix(mix(t.haze, distant, amount), '#eef2f6', farSnow * amount));
    svg += silhouette(5, far(0.14), tol);
    svg += silhouette(4, far(0.34), tol);
    svg += silhouette(3, far(0.58), tol);
    if (skyKind === 'mist') svg += mistBands(time, seeded(`${key}:mist`), cam.summitY, BASE_Y);

    svg += silhouette(2, palette[2][1], tol * 0.7);
    const present = [...new Set(cls)].filter(Boolean);
    // hazed planes first, then ground under rock under snow
    const rank = c => (c > HAZED ? 0 : 1000) + [2, 3, 1][Math.min(2, Math.floor(((c - 1) % HAZED) / 3))] * 100 + (c - 1) % 3;
    for (const c of present.sort((a, b) => rank(a) - rank(b))) {
      svg += patches((x, y) => cls[y * w + x] === c, colourOf(c), tol * S * (view.facet ?? 3), ` stroke="${colourOf(c)}" stroke-width=".7" stroke-linejoin="round"`);
    }
    svg += gullyPaths(cam, cls, layer, depth, east, north, w, h, mix(palette[0][0], t.shadow, 0.3), seeded(`${key}:gully`), view.gullies ?? 10);
    if (view.strata) svg += strataPaths(cam, cls, alt, w, h, mix(palette[0][0], t.shadow, 0.2), palette[0][2], tol, view.strata);
    svg += ridgeInk(cam, layer, depth, w, h, mix(palette[0][0], t.shadow, 0.4), tol);
    if (hand) svg += handForm(scene, hand);

    if (layer.includes(1)) {
      const pts = simplify(profile(k => k === 1), tol * S);
      svg += `<path fill="${nearGround}" d="${pathData([...pts, [w, h], [0, h]], S)}"/>`;
    }
    svg += water(tol);
    svg += scatter(scene, view.cover);
    svg += props(scene, view.props);
    if (view.veil !== 0) {
      const vy = 226;
      svg += `<path fill="${haze}" opacity="${view.veil ?? 0.12}" d="M0 ${vy}Q100 ${vy - 12} 210 ${vy + 2}T400 ${vy - 5}V300H0z"/>`;
    }
    svg += foreground(view.fore, { rock, turf: view.nearColour ?? grounds[0][1] }, time, seeded(`${key}:fore`), wetLow > 500 || view.low);
    svg += props(scene, view.front);
    svg += `<path fill="none" stroke="${CREAM}" stroke-width="14" d="M0 0H400V300H0z"/><path fill="none" stroke="#22303a" stroke-width=".8" d="M7 7H393V293H7z"/>`;
    return svg;
  };

  let tol = 0.9, svg = draw(tol);
  while (svg.length > 29000 && tol < 8) svg = draw(tol *= 1.25);

  // The outlines travel with the picture so that tools/check-unique.mjs can compare them.
  // Rows are read off the finished drawing, so hand-drawn summits count too.
  const faces = hand ? handForm(scene, hand, true) : [];
  const handTop = x => faces.reduce((top, pts) => {
    for (let k = 0; k < pts.length; k++) {
      const [x0, y0] = pts[k], [x1, y1] = pts[(k + 1) % pts.length];
      if (x0 !== x1 && (x - x0) * (x - x1) <= 0) top = Math.min(top, y0 + (y1 - y0) * (x - x0) / (x1 - x0));
    }
    return top;
  }, H);
  const sample = test => {
    const pts = profile(test);
    return Array.from({ length: 48 }, (_, i) => {
      const u = Math.floor((i + 0.5) * w / 48);
      return Math.round(Math.min(pts[1 + u][1] / S, handTop(u / S)));
    }).join(' ');
  };
  const inside = (pts, x, y) => {
    let odd = false;
    for (let k = 0, j = pts.length - 1; k < pts.length; j = k++) {
      const [xi, yi] = pts[k], [xj, yj] = pts[j];
      if (yi > y !== yj > y && x < xi + (xj - xi) * (y - yi) / (yj - yi)) odd = !odd;
    }
    return odd;
  };
  // Which parts of the frame are sky, far hill, water, or a lit or shaded face: a 16x10 picture of the composition.
  let form = '';
  for (let gy = 0; gy < 10; gy++) for (let gx = 0; gx < 16; gx++) {
    const x = 12 + gx * 25, y = 70 + gy * 18;
    const i = y * S * w + x * S;
    const tone = cls[i] ? [3, 5, 8][((cls[i] - 1) % HAZED) % 3] + (Math.floor(((cls[i] - 1) % HAZED) / 3) === 1 ? 1 : 0) : 5;
    form += faces.some(f => inside(f, x, y)) ? '6' : wet[i] ? 'w' : layer[i] === 0 ? '0' : layer[i] === 2 ? tone : layer[i] === 1 ? '1' : '2';
  }
  const data = `data-peak="${sample(k => k === 1 || k === 2)}" data-land="${sample(k => k > 0)}" data-form="${form}" data-look="${time} ${skyKind} ${view.fore}" data-view="${view.bearing} ${view.km}"`;
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" ${data}>${svg}</svg>\n`,
    info: { time, sky: skyKind, eye: cam.eye, water: wet.includes(1) || wet.includes(2) },
  };
}

// ---------- texture ----------

/** The fine dark lines where one part of the mountain stands in front of another. */
function ridgeInk(cam, layer, depth, w, h, colour, tol) {
  const chains = [];
  let open = [];
  const jump = Math.max(110, cam.distance * 0.035);
  for (let u = 0; u < w; u += 3) {
    const found = [];
    for (let y = 1; y < h; y++) {
      const i = y * w + u;
      if (layer[i] === 2 && layer[i - w] === 2 && depth[i - w] - depth[i] > jump) found.push(y);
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
  return ink ? `<path fill="none" stroke="${colour}" stroke-width="1.1" opacity=".55" stroke-linejoin="round" stroke-linecap="round" d="${ink}"/>` : '';
}

const isRock = c => c % HAZED >= 1 && c % HAZED <= 3;

/** Gullies: trace downhill from the deepest hollows on the crags and draw each as a tapering sliver. */
function gullyPaths(cam, cls, layer, depth, east, north, w, h, colour, rand, most) {
  if (!most) return '';
  const unit = Math.max(1, cam.distance / 3000);
  const seeds = [];
  for (let y = 6; y < h; y += 7) for (let x = 6 + (y % 14); x < w; x += 9) {
    const i = y * w + x;
    if (!isRock(cls[i])) continue;
    const e = east[i], n = north[i], r = 60 * unit;
    const bend = (cam.height(e + r, n) + cam.height(e - r, n) + cam.height(e, n + r) + cam.height(e, n - r)) / 4 - cam.height(e, n);
    if (bend > 3 * unit) seeds.push({ e, n, score: bend + rand() * 2 });
  }
  seeds.sort((a, b) => b.score - a.score);
  const used = [];
  let d = '';
  for (const seed of seeds) {
    if (used.length >= most) break;
    let { e, n } = seed;
    const line = [];
    for (let step = 0; step < 18; step++) {
      const r = 30 * unit;
      const gx = cam.height(e + r, n) - cam.height(e - r, n), gy = cam.height(e, n + r) - cam.height(e, n - r);
      const g = Math.hypot(gx, gy);
      if (g < 24 * unit) break; // the ground eases: the gully has run out
      const p = cam.project(e, n);
      const px = Math.round(p.x * 2), py = Math.round(p.y * 2) + 1;
      if (px < 0 || px >= w || py < 0 || py >= h || layer[py * w + px] !== 2 || Math.abs(depth[py * w + px] - p.z) > 100 * unit) break;
      line.push([p.x * 2, p.y * 2]);
      e -= gx / g * 24 * unit; n -= gy / g * 24 * unit;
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
  return d ? `<path fill="${colour}" opacity=".38" d="${d}"/>` : '';
}

/** Level rock beds drawn as broken terraces across the crags, only for peaks that really have them. */
function strataPaths(cam, cls, alt, w, h, dark, pale, tol, { step = 64, depth = 420 }) {
  let shade = '', edge = '';
  for (let lvl = cam.top - step * 0.7; lvl > cam.top - depth; lvl -= step) {
    const chains = [];
    let chain = null;
    for (let x = 0; x < w; x += 4) {
      let found = -1;
      for (let y = 1; y < h; y++) {
        const i = y * w + x;
        if (isRock(cls[i]) && isRock(cls[i - w]) && alt[i - w] >= lvl && alt[i] < lvl) { found = y; break; }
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
