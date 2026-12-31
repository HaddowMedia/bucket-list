// Where to stand. Builds perspective cameras on the real terrain and picks, for each peak, the view in
// which it dominates, has an uneven (recognisable) outline and is not hidden.

export const W = 400, H = 300, BASE_Y = 236;
// One vertical scale for every mountain: shapes are never stretched to flatter a small hill.
export const EXAGGERATION = 1.25;
export const NEARBY = 0.62, BEHIND = 1300;

const BEARINGS = Array.from({ length: 36 }, (_, i) => i * 10);
const DISTANCES = [2200, 3200, 4500, 6000];
const NEIGHBOUR_M = 3000, APART_DEG = 60;

export function camera(terrain, { bearing, distance, span, below, topY = 68, zoom = 1, cx = W / 2 }) {
  const { near, far, summit } = terrain;
  const rad = bearing * Math.PI / 180;
  const fwd = [-Math.sin(rad), -Math.cos(rad)], right = [fwd[1], -fwd[0]];
  const pos = [summit.east - fwd[0] * distance, summit.north - fwd[1] * distance];
  const inNear = (e, n) => Math.abs(e) < 6000 && Math.abs(n) < 6000;
  const height = (e, n) => (inNear(e, n) ? near.at(e, n) : far.at(e, n));
  const water = (e, n) => (inNear(e, n) ? terrain.waterNear(e, n) : terrain.waterFar(e, n));
  const { base, relief } = terrain;
  // `below` pins the eye that many metres under the summit, for features only seen from high up
  const eye = below != null ? summit.h - below : Math.max(height(pos[0], pos[1]) + 40, base + relief * 0.12);

  const wanted = W * distance * EXAGGERATION / ((BASE_Y - topY) * distance / relief);
  const width = span ?? Math.min(4600, Math.max(1600, wanted)) * zoom;
  const fx = W * distance / width, fy = fx * EXAGGERATION;
  const summitY = Math.max(topY, BASE_Y - fy * relief / distance);
  const summitAngle = (summit.h - eye) / distance;
  return {
    fwd, right, pos, eye, fx, fy, cx, summitY, base, relief, distance, bearing, height, water,
    y: (h, z) => summitY + fy * (summitAngle - (h - z * z / 14650000 - eye) / z),
  };
}

/** Voxel-space march: calls visit(column, fromY, toY, z, east, north, h) for every visible span. */
export function march(cam, columns, scale, visit, coarse = 1) {
  for (let u = 0; u < columns; u++) {
    const lateral = ((u + 0.5) / scale - cam.cx) / cam.fx;
    let floor = H * scale;
    for (let z = 120; z < 27000 && floor > 0; z += Math.max(9, z * 0.0045) * coarse) {
      const e = cam.pos[0] + (cam.fwd[0] + cam.right[0] * lateral) * z;
      const n = cam.pos[1] + (cam.fwd[1] + cam.right[1] * lateral) * z;
      const h = cam.height(e, n);
      const y = Math.max(0, Math.round(cam.y(h, z) * scale));
      if (y < floor) { visit(u, y, floor, z, e, n, h); floor = y; }
    }
  }
}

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

const COLS = 80, STEP = W / COLS;

function outline(cam) {
  const main = new Float32Array(COLS).fill(H), front = new Float32Array(COLS).fill(H), back = new Float32Array(COLS).fill(H);
  let water = 0;
  march(cam, COLS, COLS / W, (u, y, to, z, e, n) => {
    const set = z < cam.distance * NEARBY ? front : z < cam.distance + BEHIND ? main : back;
    set[u] = Math.min(set[u], y * STEP);
    if (z < cam.distance && cam.water(e, n)) water += to - y;
  }, 1.6);
  return { main, front, back, water };
}

function score(cam, summit) {
  const { main, front, back, water } = outline(cam);
  const drop = BASE_Y - cam.summitY;
  const at = x => Math.min(BASE_Y, main[Math.max(0, Math.min(COLS - 1, Math.round(x / STEP)))]);
  let hidden = 0, area = 0, rivals = 0, clutter = 0, blocked = 0, edges = 0, edgeCount = 0, flank = 0, lop = 0, lopCount = 0, turns = 0;
  for (let u = 0; u < COLS; u++) {
    const x = (u + 0.5) * STEP, dx = Math.abs(x - cam.cx);
    const top = Math.min(main[u], BASE_Y);
    area += BASE_Y - top;
    hidden += Math.max(0, BASE_Y - Math.max(top, front[u]));
    rivals += Math.max(0, cam.summitY - 3 - Math.min(main[u], front[u], back[u]));
    clutter += Math.max(0, top - back[u]) * (dx < 130 ? 1 : 0.3);
    if (dx < 40) blocked = Math.max(blocked, cam.summitY + drop * 0.55 - front[u]);
    if (dx > 100) { edges += Math.min(front[u], top); edgeCount++; }
    if (u && dx < 140) flank += Math.min(9, Math.abs(at(x) - at(x - STEP)));
    if (u > 1 && dx < 120) turns += Math.min(8, Math.abs(at(x) - 2 * at(x - STEP) + at(x - 2 * STEP)));
  }
  for (let d = 10; d <= 140; d += 10) { lop += Math.min(drop, Math.abs(at(cam.cx - d) - at(cam.cx + d))); lopCount++; }
  const dominance = edgeCount ? (edges / edgeCount - cam.summitY) / drop : 0;
  return 2.6 * Math.min(1, dominance)          // stands proud of its surroundings
    + 1.2 * Math.min(0.5, lop / lopCount / drop) // lopsided outlines are remembered
    + Math.min(1.2, flank / (drop * 3))          // relief
    + Math.min(0.6, turns / (drop * 2))          // crags, notches, steps
    + 2 * flanksSeen(cam, summit)
    + (water > 25 ? 0.25 : 0)
    - 2.5 * hidden / (area + 1) - rivals / (COLS * 6) - clutter / (COLS * 30)
    - (blocked > 0 ? 3 + blocked / 40 : 0);
}

/** Shift the summit off centre so the bulk of the mountain sits in the middle of the picture. */
function balance(cam, jitter) {
  const { main } = outline(cam);
  let mass = 0, moment = 0;
  for (let u = 0; u < COLS; u++) {
    const m = Math.max(0, BASE_Y - main[u]) ** 2;
    mass += m; moment += m * (u + 0.5) * STEP;
  }
  const shift = mass ? cam.cx - moment / mass : 0;
  return Math.round(Math.max(135, Math.min(265, W / 2 + shift * 0.9 + jitter)));
}

const apart = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);

/**
 * Picks the view. `taken` holds the bearings already used by neighbouring peaks, which are avoided.
 * `pinned` (from peak-views.json) overrides any part of the choice.
 */
export function chooseView(terrain, pinned, rand, taken = []) {
  const topY = 58 + Math.round(rand() * 34), zoom = 0.9 + rand() * 0.3, jitter = (rand() - 0.5) * 50;
  const frame = { topY, zoom, span: pinned.span, below: pinned.below };
  let spec = { bearing: pinned.bearing, distance: pinned.distance };
  if (spec.bearing == null || spec.distance == null) {
    let best = null;
    for (const bearing of pinned.bearing != null ? [pinned.bearing] : BEARINGS) {
      const crowd = taken.reduce((sum, other) => sum + Math.max(0, 1 - apart(bearing, other) / APART_DEG), 0);
      for (const distance of pinned.distance ? [pinned.distance] : DISTANCES) {
        const s = score(camera(terrain, { ...frame, bearing, distance }), terrain.summit) - 2.5 * crowd + rand() * 0.05;
        if (!best || s > best.s) best = { s, bearing, distance };
      }
    }
    spec = best;
  }
  const view = { ...frame, bearing: spec.bearing, distance: spec.distance };
  view.cx = pinned.cx ?? (pinned.span ? W / 2 : balance(camera(terrain, view), jitter));
  return view;
}

/**
 * Views for every peak that shares a ridge with `peak`, worked out in a fixed order so that the answer
 * is the same whether one image is drawn or all of them.
 */
export function viewPlanner({ peaks, pinned, load, seeded }) {
  const done = new Map();
  const metres = (a, b) => Math.hypot((a.lat - b.lat) * 111320, (a.lon - b.lon) * 111320 * Math.cos(a.lat * Math.PI / 180));
  const byId = [...peaks].sort((a, b) => (a.id < b.id ? -1 : 1));
  async function plan(peak) {
    if (done.has(peak.id)) return done.get(peak.id);
    const pin = pinned[peak.id] ?? {};
    const taken = [];
    for (const other of byId) {
      if (other.id === peak.id || metres(peak, other) > NEIGHBOUR_M) continue;
      // hand-picked neighbours claim their direction first; the rest go in id order
      if (pinned[other.id]?.bearing != null) taken.push(pinned[other.id].bearing);
      else if (pin.bearing == null && other.id < peak.id) taken.push((await plan(other)).bearing);
    }
    const view = chooseView(await load(peak), pin, seeded(`${peak.id}:view`), taken);
    done.set(peak.id, view);
    return view;
  }
  return plan;
}
