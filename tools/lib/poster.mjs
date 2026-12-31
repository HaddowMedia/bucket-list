// Terrain -> poster. Everything here is deterministic: variety comes from a hash of the peak id.

const W = 400, H = 300;
const SUMMIT_Y = 68, BASE_Y = 236, EXAGGERATION = 1.18;
const CREAM = '#f3ead7';

const PALETTES = {
  'skye-islands': { rock: '#56637a', turf: '#3f7270' },
  'northwest-highlands': { rock: '#a9593f', turf: '#8a7a4c' },
  'central-highlands': { rock: '#7b6488', turf: '#66704f' },
  cairngorms: { rock: '#b98b86', turf: '#8b8d80' },
  'southern-scotland': { rock: '#a89a6a', turf: '#8c9a5e' },
  'lake-district': { rock: '#7e6f73', turf: '#bd7436' },
  pennines: { rock: '#77594a', turf: '#a98a3f' },
  snowdonia: { rock: '#6f6587', turf: '#6f7f4a' },
  'south-wales': { rock: '#a95a48', turf: '#749246' },
  'northern-ireland': { rock: '#7f7f86', turf: '#45734e' },
};
const DEFAULT_PALETTE = { rock: '#77706c', turf: '#6f7f50' };

const TIMES = {
  dawn: { sky: ['#8d9bb8', '#c3adb6', '#e9bfa9', '#f6d9ae'], haze: '#e0c4bd', light: '#ffcf8c', shadow: '#232a55', disc: '#fbe8c4', cloud: '#f2d3c0', sunUp: 16, tint: ['#d99a8a', 0.08] },
  noon: { sky: ['#5f93ab', '#86b0bc', '#b4cdc6', '#e3e2c9'], haze: '#c3d3cc', light: '#fff0c8', shadow: '#243552', disc: null, cloud: '#f4efdc', sunUp: 38, tint: ['#ffffff', 0] },
  dusk: { sky: ['#574a6e', '#9a5f72', '#d67c5c', '#efb466'], haze: '#c98a78', light: '#ffb566', shadow: '#2a2148', disc: '#ffd98a', cloud: '#7d5070', sunUp: 15, tint: ['#c96b4a', 0.14] },
  overcast: { sky: ['#8c989c', '#a5afaf', '#c0c5bd', '#d9d8c8'], haze: '#bdc3bd', light: '#e9e6d2', shadow: '#2e3b47', disc: null, cloud: '#e4e3d6', sunUp: 32, tint: ['#8c989c', 0.12] },
  moonlit: { sky: ['#17233f', '#22345a', '#33496d', '#4d647f'], haze: '#56708a', light: '#c9dbe6', shadow: '#0c1129', disc: '#eee9d0', cloud: '#3d5579', sunUp: 26, tint: ['#1d2f55', 0.42] },
};
const TIME_NAMES = ['dawn', 'noon', 'dusk', 'noon', 'overcast', 'dawn', 'dusk', 'moonlit'];
const FOREGROUNDS = ['loch', 'moor', 'pines', 'wall'];

function seeded(id) {
  let a = 2166136261;
  for (const ch of id) a = Math.imul(a ^ ch.charCodeAt(0), 16777619);
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => {
  const x = rgb(a), y = rgb(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
};

// ---------- camera and visibility ----------

function camera(near, far, summit, bearing, distance, span, below) {
  const rad = bearing * Math.PI / 180;
  const fwd = [-Math.sin(rad), -Math.cos(rad)], right = [fwd[1], -fwd[0]];
  const pos = [summit.east - fwd[0] * distance, summit.north - fwd[1] * distance];
  const height = (e, n) => (Math.abs(e) < 6000 && Math.abs(n) < 6000 ? near.at(e, n) : far.at(e, n));

  // Valley floor around the mountain sets the foot of the picture.
  const ring = [];
  for (let k = 0; k < 24; k++) for (const r of [900, 1500]) {
    ring.push(near.at(summit.east + r * Math.sin(k / 24 * 2 * Math.PI), summit.north + r * Math.cos(k / 24 * 2 * Math.PI)));
  }
  ring.sort((a, b) => a - b);
  const base = ring[Math.floor(ring.length * 0.15)];
  const relief = Math.max(120, summit.h - base);
  // `below` pins the eye that many metres under the summit, for features only seen from high up
  const eye = below != null ? summit.h - below : Math.max(height(pos[0], pos[1]) + 40, base + relief * 0.12);

  const lift = EXAGGERATION + 0.4 * Math.min(1, Math.max(0, (500 - relief) / 300));
  let fy = (BASE_Y - SUMMIT_Y) * distance / relief;
  const width = span ?? Math.min(4600, Math.max(1900, W * distance * lift / fy));
  const fx = W * distance / width;
  fy = fx * lift;
  const summitY = Math.max(SUMMIT_Y, BASE_Y - fy * relief / distance);
  const summitAngle = (summit.h - eye) / distance;
  return {
    fwd, right, pos, eye, fx, fy, summitY, base, relief, distance, bearing, height,
    y: (h, z) => summitY + fy * (summitAngle - (h - z * z / 14650000 - eye) / z),
  };
}

/** Voxel-space march: calls visit(column, fromY, toY, z, east, north, h) for every visible span. */
function march(cam, columns, scale, visit) {
  for (let u = 0; u < columns; u++) {
    const lateral = ((u + 0.5) / scale - W / 2) / cam.fx;
    let floor = H * scale;
    for (let z = 120; z < 27000 && floor > 0; z += Math.max(9, z * 0.0045)) {
      const e = cam.pos[0] + (cam.fwd[0] + cam.right[0] * lateral) * z;
      const n = cam.pos[1] + (cam.fwd[1] + cam.right[1] * lateral) * z;
      const h = cam.height(e, n);
      const y = Math.max(0, Math.round(cam.y(h, z) * scale));
      if (y < floor) { visit(u, y, floor, z, e, n, h); floor = y; }
    }
  }
}

const NEARBY = 0.62, BEHIND = 1300;

/** Share of the summit's camera-facing flanks that can be seen from the viewpoint. */
function flanksSeen(cam, summit) {
  let seen = 0, total = 0;
  for (const side of [-1, -0.5, 0, 0.5, 1]) for (const out of [80, 220, 380]) {
    const e = summit.east - cam.fwd[0] * out + cam.right[0] * side * out, n = summit.north - cam.fwd[1] * out + cam.right[1] * side * out;
    const dist = Math.hypot(e - cam.pos[0], n - cam.pos[1]);
    const angle = (cam.height(e, n) + 15 - cam.eye) / dist;
    total++;
    let clear = true;
    for (let t = 0.05; t < 0.93 && clear; t += 0.025) {
      clear = (cam.height(cam.pos[0] + (e - cam.pos[0]) * t, cam.pos[1] + (n - cam.pos[1]) * t) - cam.eye) / (dist * t) <= angle;
    }
    if (clear) seen++;
  }
  return seen / total;
}

function score(cam, summit) {
  const cols = 80, step = W / cols;
  const main = new Float32Array(cols).fill(H), front = new Float32Array(cols).fill(H), back = new Float32Array(cols).fill(H);
  march(cam, cols, cols / W, (u, y, _, z) => {
    const set = z < cam.distance * NEARBY ? front : z < cam.distance + BEHIND ? main : back;
    set[u] = Math.min(set[u], y * step);
  });
  const drop = BASE_Y - cam.summitY;
  let hidden = 0, area = 0, rivals = 0, clutter = 0, blocked = 0, edges = 0, edgeCount = 0, flank = 0;
  for (let u = 0; u < cols; u++) {
    const x = (u + 0.5) * step, dx = Math.abs(x - W / 2);
    const top = Math.min(main[u], BASE_Y);
    area += BASE_Y - top;
    hidden += Math.max(0, BASE_Y - Math.max(top, front[u]));
    rivals += Math.max(0, cam.summitY - 4 - Math.min(main[u], front[u], back[u]));
    clutter += Math.max(0, top - back[u]) * (dx < 130 ? 1 : 0.3);
    if (dx < 40) blocked = Math.max(blocked, cam.summitY + drop * 0.55 - front[u]);
    if (dx > 110) { edges += Math.min(front[u], top); edgeCount++; }
    if (u && dx < 130) flank += Math.min(9, Math.abs(Math.min(main[u], BASE_Y) - Math.min(main[u - 1], BASE_Y)));
  }
  const prominence = (edges / edgeCount - cam.summitY) / drop;
  return 2.4 * Math.min(1, prominence) + 2 * flanksSeen(cam, summit) + flank / (drop * 3) + (cam.summitY < 100 ? 0.2 : 0)
    - 2.5 * hidden / (area + 1) - rivals / (cols * 8) - clutter / (cols * 30) - (blocked > 0 ? 3 + blocked / 40 : 0);
}

function chooseView(near, far, summit, pinned, rand) {
  if (pinned.bearing != null && pinned.distance) return camera(near, far, summit, pinned.bearing, pinned.distance, pinned.span, pinned.below);
  let best = null;
  const bearings = pinned.bearing != null ? [pinned.bearing] : Array.from({ length: 36 }, (_, i) => i * 10);
  for (const bearing of bearings) for (const distance of pinned.distance ? [pinned.distance] : [2000, 3000, 4500]) {
    const cam = camera(near, far, summit, bearing, distance, pinned.span);
    const s = score(cam, summit) + rand() * 0.05;
    if (!best || s > best.s) best = { s, cam };
  }
  return best.cam;
}

// ---------- raster helpers ----------

function blur(src, mask, w, h, r) {
  const pass = (input, dx, dy) => {
    const out = new Float32Array(input.length);
    const lines = dx ? h : w, len = dx ? w : h, stride = dx ? 1 : w;
    for (let l = 0; l < lines; l++) {
      const start = dx ? l * w : l;
      let sum = 0, n = 0;
      for (let i = -r; i < len; i++) {
        const add = i + r, sub = i - r - 1;
        if (add < len && mask[start + add * stride]) { sum += input[start + add * stride]; n++; }
        if (sub >= 0 && mask[start + sub * stride]) { sum -= input[start + sub * stride]; n--; }
        if (i >= 0 && mask[start + i * stride]) out[start + i * stride] = sum / n;
      }
    }
    return out;
  };
  return pass(pass(src, 1, 0), 0, 1);
}

/** Merge specks into whatever surrounds them, so facets stay as clean planes. */
function despeckle(cls, w, h, minSize) {
  for (let round = 0; round < 2; round++) {
    const seen = new Uint8Array(cls.length);
    for (let start = 0; start < cls.length; start++) {
      if (!cls[start] || seen[start]) continue;
      const kind = cls[start], region = [start], around = new Map();
      seen[start] = 1;
      for (let k = 0; k < region.length; k++) {
        const i = region[k], x = i % w;
        for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
          if (j < 0 || j >= cls.length || !cls[j]) continue;
          if (cls[j] !== kind) around.set(cls[j], (around.get(cls[j]) ?? 0) + 1);
          else if (!seen[j]) { seen[j] = 1; region.push(j); }
        }
      }
      if (region.length >= minSize || !around.size) continue;
      const to = [...around].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
      for (const i of region) cls[i] = to;
    }
  }
}

function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], dx = pts[b][0] - ax, dy = pts[b][1] - ay, len = Math.hypot(dx, dy);
    let far = 0, at = 0;
    for (let i = a + 1; i < b; i++) {
      const d = len ? Math.abs(dx * (pts[i][1] - ay) - dy * (pts[i][0] - ax)) / len : Math.hypot(pts[i][0] - ax, pts[i][1] - ay);
      if (d > far) { far = d; at = i; }
    }
    if (far > tol) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

/** Outlines of a pixel mask as closed loops of corner points. */
function outlines(inside, w, h) {
  const next = new Map();
  const edge = (x0, y0, x1, y1) => {
    const a = y0 * (w + 1) + x0;
    if (!next.has(a)) next.set(a, []);
    next.get(a).push(y1 * (w + 1) + x1);
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!inside(x, y)) continue;
    if (y === 0 || !inside(x, y - 1)) edge(x, y, x + 1, y);
    if (x === w - 1 || !inside(x + 1, y)) edge(x + 1, y, x + 1, y + 1);
    if (y === h - 1 || !inside(x, y + 1)) edge(x + 1, y + 1, x, y + 1);
    if (x === 0 || !inside(x - 1, y)) edge(x, y + 1, x, y);
  }
  const loops = [];
  for (const [start, outs] of next) {
    while (outs.length) {
      const loop = [];
      let at = start;
      do {
        loop.push([at % (w + 1), Math.floor(at / (w + 1))]);
        at = next.get(at).pop();
      } while (at !== start && at !== undefined);
      loops.push(loop);
    }
  }
  return loops;
}

const num = v => String(Math.round(v * 2) / 2);
function pathData(pts, scale, close = true) {
  let d = '', px = 0, py = 0;
  pts.forEach(([x, y], i) => {
    const nx = Math.round(x / scale * 2) / 2, ny = Math.round(y / scale * 2) / 2;
    if (!i) d += `M${num(nx)} ${num(ny)}l`;
    else d += `${num(nx - px)} ${num(ny - py)} `.replace(' -', '-');
    px = nx; py = ny;
  });
  return d.trimEnd() + (close ? 'z' : '');
}

// ---------- texture ----------

const isRock = c => c >= 1 && c <= 3;

/** Water runs where the crags are cut: trace downhill from steep hollows and draw each as a tapering sliver. */
function gullyPaths(cam, cls, layer, depth, east, north, w, h, colour, rand) {
  const seeds = [];
  for (let y = 6; y < h; y += 7) for (let x = 6 + (y % 14); x < w; x += 9) {
    const i = y * w + x;
    if (!isRock(cls[i])) continue;
    const e = east[i], n = north[i], r = 45;
    const bend = (cam.height(e + r, n) + cam.height(e - r, n) + cam.height(e, n + r) + cam.height(e, n - r)) / 4 - cam.height(e, n);
    if (bend > 1.5) seeds.push({ e, n, score: bend + rand() * 3 });
  }
  seeds.sort((a, b) => b.score - a.score);
  const used = [];
  let d = '';
  for (const seed of seeds) {
    if (used.length >= 24) break;
    let { e, n } = seed;
    const line = [];
    for (let step = 0; step < 16; step++) {
      const gx = cam.height(e + 20, n) - cam.height(e - 20, n), gy = cam.height(e, n + 20) - cam.height(e, n - 20);
      const g = Math.hypot(gx, gy);
      if (g < 16) break; // gentle ground: the gully has run out
      const de = e - cam.pos[0], dn = n - cam.pos[1];
      const z = de * cam.fwd[0] + dn * cam.fwd[1];
      const sx = (W / 2 + cam.fx * (de * cam.right[0] + dn * cam.right[1]) / z) * 2, sy = cam.y(cam.height(e, n), z) * 2;
      const px = Math.round(sx), py = Math.round(sy) + 1;
      if (px < 0 || px >= w || py < 0 || py >= h || layer[py * w + px] !== 2 || Math.abs(depth[py * w + px] - z) > 90) break;
      line.push([sx, sy]);
      e -= gx / g * 22; n -= gy / g * 22;
    }
    if (line.length < 4) continue;
    const [x0, y0] = line[0];
    if (used.some(([x, y]) => Math.hypot(x - x0, (y - y0) * 0.6) < 26)) continue;
    used.push(line[0]);
    const pts = simplify(line, 2.5);
    const thick = 4 + rand() * 5;
    const back = pts.slice(1, -1).reverse().map(([x, y], k, all) => [x + thick * Math.sin((k + 1) / (all.length + 1) * Math.PI), y]);
    d += pathData([...pts, ...back], 2);
  }
  return d ? `<path fill="${colour}" opacity=".45" d="${d}"/>` : '';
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
 * from approximate real dimensions: steep short end on the left, long sharp crest falling to the right.
 */
function blade(cam, { length, height }, dark, pale) {
  const e = -cam.pos[0], n = -cam.pos[1];
  const z = e * cam.fwd[0] + n * cam.fwd[1];
  const x = W / 2 + cam.fx * (e * cam.right[0] + n * cam.right[1]) / z;
  const foot = cam.y(cam.height(0, 0), z) + 3;
  const l = length * cam.fx / z, t = height * cam.fy / z;
  const face = cam.right[0] >= 0 ? 1 : -1; // the short steep end is the west one
  const at = pts => pts.map(([px, py]) => `${num(x + face * px * l)} ${num(foot - py * t)}`).join(' ');
  return `<path fill="${dark}" d="M${at([[-0.42, -0.1], [-0.3, 0.55], [-0.27, 0.92], [-0.16, 1], [0.02, 0.84], [0.12, 0.8], [0.62, -0.15]])}z"/>`
    + `<path fill="${pale}" d="M${at([[-0.16, 1], [0.02, 0.84], [0.12, 0.8], [0.62, -0.15], [0.25, -0.1], [0.02, 0.6]])}z"/>`;
}

// ---------- scenery ----------

function sky(time, rand, summitY) {
  const t = TIMES[time];
  const stops = [0, 62, 108, 150];
  let s = stops.map((y, i) => `<path fill="${t.sky[i]}" d="M0 ${y}H400V300H0z"/>`).join('');
  const side = rand() < 0.5 ? -1 : 1;
  const sx = Math.round(200 + side * (95 + rand() * 55));
  if (time === 'moonlit') {
    for (let i = 0; i < 40; i++) s += `<circle cx="${Math.round(rand() * 400)}" cy="${Math.round(rand() * 120)}" r="${rand() < 0.15 ? 1.3 : 0.7}" fill="#e8e6d4"/>`;
  }
  if (t.disc) {
    const r = time === 'moonlit' ? 14 : 24, sy = time === 'moonlit' ? 46 : Math.round(Math.max(52, summitY + 4 + rand() * 30));
    s += `<circle cx="${sx}" cy="${sy}" r="${r + 9}" fill="${t.disc}" opacity=".22"/><circle cx="${sx}" cy="${sy}" r="${r}" fill="${t.disc}"/>`;
  }
  const clouds = time === 'overcast' ? 6 : time === 'moonlit' ? 2 : Math.floor(rand() * 4);
  for (let i = 0; i < clouds; i++) {
    const x = Math.round(rand() * 380 - 40), y = Math.round(20 + i * (time === 'overcast' ? 17 : 24) + rand() * 14);
    const len = Math.round(70 + rand() * 130), thick = Math.round(4 + rand() * 5);
    s += `<path fill="${t.cloud}" opacity=".7" d="M${x} ${y}q${len * 0.3 | 0}-${thick * 2} ${len * 0.62 | 0}-${thick / 2 | 0}q${len * 0.2 | 0}-3 ${len * 0.38 | 0} ${thick / 2 | 0}q-${len * 0.2 | 0} 3-${len * 0.45 | 0} 2t-${len * 0.55 | 0}-2z"/>`;
  }
  return s;
}

function foreground(kind, pal, time, rand, hazeAmount) {
  const t = TIMES[time];
  const dark = mix(mix(pal.turf, t.shadow, 0.62), ...t.tint);
  const darker = mix(dark, t.shadow, 0.45);
  const hill = (y, amp, fill) => {
    const a = Math.round(y - rand() * amp), b = Math.round(y + rand() * amp * 0.6), c = Math.round(y - rand() * amp);
    return `<path fill="${fill}" d="M0 ${a}C70 ${a - 4} 110 ${b + 6} 200 ${b}S330 ${c - 8} 400 ${c}V300H0z"/>`;
  };
  let s = '';
  if (kind === 'loch') {
    const water = mix(mix(t.sky[1], t.sky[0], 0.5), t.shadow, 0.15);
    s += `<path fill="${darker}" d="M0 242L90 239 170 243 260 240 400 244V300H0z"/><path fill="${water}" d="M0 247L400 248V300H0z"/>`;
    for (let i = 0; i < 16; i++) {
      const y = Math.round(252 + rand() * 30), len = Math.round(10 + rand() * 50), x = Math.round(110 + rand() * 180 - len / 2);
      s += `<path stroke="${t.sky[3]}" stroke-width="1.6" opacity=".7" d="M${x} ${y}h${len}"/>`;
    }
    s += `<path fill="${darker}" d="M0 270C40 268 80 284 130 300H0zM400 262C360 266 322 280 290 300H400z"/>`;
  } else if (kind === 'moor') {
    s += hill(250, 12, dark) + hill(274, 12, darker);
    for (let i = 0; i < 34; i++) {
      const x = Math.round(rand() * 400), y = Math.round(262 + rand() * 30);
      s += `<path stroke="${mix(pal.turf, t.light, hazeAmount)}" stroke-width="1.3" fill="none" d="M${x} ${y}l-3-7M${x} ${y}v-9M${x} ${y}l4-6"/>`;
    }
  } else if (kind === 'pines') {
    s += hill(256, 10, dark);
    const groups = [[0, 95], [318, 400]];
    for (const [from, to] of groups) for (let x = from + 4; x < to; x += Math.round(9 + rand() * 9)) {
      const edge = from === 0 ? 1 - x / 110 : (x - 310) / 90;
      const h = Math.round(16 + rand() * 18 + edge * 24), y = Math.round(268 + rand() * 12), w = Math.round(h * 0.24);
      s += `<path fill="${darker}" d="M${x} ${y - h}l${w} ${Math.round(h * .45)}h-${Math.round(w * .5)}l${w} ${Math.round(h * .5)}h-${w * 3}l${w}-${Math.round(h * .5)}h-${Math.round(w * .5)}z"/>`;
    }
    s += hill(282, 6, darker);
  } else {
    s += hill(254, 10, dark);
    const stone = mix(mix('#8a867c', t.shadow, 0.35), ...t.tint);
    s += `<path fill="${darker}" d="M0 270L150 263 400 286V300H0z"/>`;
    for (const row of [0, 1]) for (let x = -6 + row * 6; x < 400;) {
      const w = Math.round(9 + rand() * 12), wallY = x < 150 ? 270 - x * 7 / 150 : 263 + (x - 150) * 23 / 250;
      s += `<path fill="${mix(stone, t.shadow, rand() * 0.35)}" d="M${x} ${Math.round(wallY - row * 6)}l2-5h${w - 5}l3 5-2 2h-${w - 4}z"/>`;
      x += w;
    }
  }
  return s;
}

// ---------- painting ----------

export function paint(peak, near, far, summit, pinned) {
  const rand = seeded(peak.id);
  const time = pinned.time ?? TIME_NAMES[Math.floor(rand() * TIME_NAMES.length)];
  const fore = pinned.foreground ?? FOREGROUNDS[Math.floor(rand() * FOREGROUNDS.length)];
  const t = TIMES[time], pal = PALETTES[peak.region] ?? DEFAULT_PALETTE;
  const cam = chooseView(near, far, summit, pinned, seeded(`${peak.id}:view`));

  const S = 2, w = W * S, h = H * S, N = w * h;
  const layer = new Uint8Array(N); // 0 sky, 1 near, 2 main, 3.. farther
  const depth = new Float32Array(N), east = new Float32Array(N), north = new Float32Array(N), alt = new Float32Array(N);
  const bands = [cam.distance + BEHIND, cam.distance + 4200, cam.distance + 10000];
  march(cam, w, S, (u, from, to, z, e, n, height) => {
    const kind = z < cam.distance * NEARBY ? 1 : z < bands[0] ? 2 : z < bands[1] ? 3 : z < bands[2] ? 4 : 5;
    for (let y = from; y < to; y++) {
      const i = y * w + u;
      layer[i] = kind; depth[i] = z; east[i] = e; north[i] = n; alt[i] = height;
    }
  });

  // Surface normals at a coarse scale (planes, not noise).
  const main = layer.map(k => (k === 2 ? 1 : 0));
  const nx = new Float32Array(N), ny = new Float32Array(N), nz = new Float32Array(N);
  const span = 35;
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
      count++; if (raw[i] > 0.45) bright++;
    }
    const miss = Math.abs(bright / count - 0.45);
    if (miss < best) { best = miss; lit = raw; }
  }
  const light = blur(lit, main, w, h, 3);

  // Classes: rock deep/shade/lit = 1,2,3; turf shade/lit = 4,5; snow shade/lit = 6,7.
  const snowy = peak.nation === 'Scotland' && peak.height > 900 && !pinned.noSnow;
  const snowLine = Math.max(880, summit.h - 150);
  const crag = summit.h - cam.relief * 0.5;
  const cls = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (!main[i]) continue;
    const slope = Math.acos(Math.min(1, up[i])) * 180 / Math.PI;
    const l = light[i];
    let hollow = 0;
    if (snowy && alt[i] > snowLine - 120) {
      const e = east[i], n = north[i];
      const around = (cam.height(e + 70, n) + cam.height(e - 70, n) + cam.height(e, n + 70) + cam.height(e, n - 70)) / 4;
      hollow = Math.max(-60, Math.min(90, (around - alt[i]) * 9));
    }
    if (snowy && alt[i] + hollow > snowLine && slope < 48) cls[i] = l > 0.36 ? 7 : 6;
    else if (slope > 37 || (alt[i] > crag && slope > 29)) cls[i] = l > 0.48 ? 3 : l > 0.16 ? 2 : 1;
    else cls[i] = l > 0.42 ? 5 : 4;
  }
  despeckle(cls, w, h, 260);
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

  const draw = tol => {
    let svg = sky(time, seeded(`${peak.id}:sky`), cam.summitY);
    const distant = mix(pal.rock, t.shadow, 0.3);
    svg += silhouette(5, tint(mix(t.haze, distant, 0.14)), tol);
    svg += silhouette(4, tint(mix(t.haze, distant, 0.34)), tol);
    svg += silhouette(3, tint(mix(t.haze, distant, 0.58)), tol);

    svg += silhouette(2, colours[4], tol * 0.7);
    for (const c of [12, 9, 10, 8, 13, 14, 11, 5, 2, 3, 1, 6, 7]) {
      let d = '';
      for (const loop of outlines((x, y) => cls[y * w + x] === c, w, h)) {
        if (loop.length < 40) continue;
        const mid = loop.length >> 1;
        const pts = [...simplify(loop.slice(0, mid + 1), tol * S * 2.4), ...simplify(loop.slice(mid), tol * S * 2.4).slice(1)];
        if (pts.length > 3) d += pathData(pts, S);
      }
      if (d) svg += `<path fill="${colours[c]}" stroke="${colours[c]}" stroke-width=".7" stroke-linejoin="round" d="${d}"/>`;
    }

    svg += gullyPaths(cam, cls, layer, depth, east, north, w, h, mix(colours[1], t.shadow, 0.3), seeded(`${peak.id}:gully`));
    if (pinned.strata ?? peak.region === 'northwest-highlands') svg += strataPaths(summit, cls, alt, w, h, mix(colours[1], t.shadow, 0.2), colours[3], tol);

    // Ink the inner ridges, where one part of the mountain stands in front of another.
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
    const ink = chains.filter(c => c.length > 6).map(c => pathData(simplify(c, tol * S * 1.3), S, false)).join('');
    if (ink) svg += `<path fill="none" stroke="${mix(colours[1], t.shadow, 0.4)}" stroke-width="1.1" opacity=".6" stroke-linejoin="round" stroke-linecap="round" d="${ink}"/>`;

    if (pinned.blade) svg += blade(cam, pinned.blade, colours[1], colours[3]);

    // A band of valley mist separates the mountain from whatever is in front.
    svg += `<path fill="${t.haze}" opacity=".28" d="M0 224L120 220 250 227 400 221V300H0z"/>`;
    // Real ground in front of the mountain, kept low so the foreground never covers it.
    if (layer.includes(1)) {
      const floor = (cam.summitY + (BASE_Y - cam.summitY) * 0.68) * S;
      const pts = simplify(profile(k => k === 1).map(([x, y]) => [x, Math.max(y, floor)]), tol * S);
      svg += `<path fill="${tint(mix(pal.turf, t.shadow, 0.48))}" d="${pathData([...pts, [w, h], [0, h]], S)}"/>`;
    }
    svg += foreground(fore, pal, time, seeded(`${peak.id}:fore`), 0.15);
    svg += `<path fill="none" stroke="${CREAM}" stroke-width="14" d="M0 0H400V300H0z"/><path fill="none" stroke="#22303a" stroke-width=".8" d="M7 7H393V293H7z"/>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">${svg}</svg>\n`;
  };

  let tol = 0.9, svg = draw(tol);
  while (svg.length > 24000 && tol < 6) svg = draw(tol *= 1.25);
  return { svg, view: { bearing: cam.bearing, distance: cam.distance, time, foreground: fore } };
}
