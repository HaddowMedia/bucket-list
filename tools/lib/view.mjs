// The camera. Every view is chosen by hand in tools/peak-views.json: where to stand (bearing from the summit
// and distance), how high the eye is, and which altitude sits at the foot of the frame.
export const W = 400, H = 300, BASE_Y = 236;
// One vertical scale for every mountain: shapes are never stretched to flatter a small hill.
export const EXAGGERATION = 1.25;

/**
 * terrain: { near, far, waterNear, waterFar, summit, nearRadius }
 * view: { bearing, km, foot, top, cx, eye, height, shave }
 */
export function camera(terrain, view) {
  const { near, far, summit } = terrain;
  const distance = view.km * 1000, cx = view.cx ?? W / 2, topY = view.top ?? 68;
  const rad = view.bearing * Math.PI / 180;
  const fwd = [-Math.sin(rad), -Math.cos(rad)], right = [fwd[1], -fwd[0]];
  const pos = [summit.east - fwd[0] * distance, summit.north - fwd[1] * distance];
  const edge = terrain.nearRadius * 0.96;
  const inNear = (e, n) => Math.abs(e) < edge && Math.abs(n) < edge;
  const raw = (e, n) => (inNear(e, n) ? near.at(e, n) : far.at(e, n));
  const top = view.height;
  // `shave` trims the rounded terrain summit away where a hand-drawn form stands in for it
  const shave = view.shave;
  const height = shave ? (e, n) => {
    const h = raw(e, n), d = Math.hypot(e - summit.east, n - summit.north);
    const lid = top - shave.drop + Math.max(0, d - shave.radius) * 1.5;
    return Math.min(h, lid);
  } : raw;
  const water = (e, n) => (inNear(e, n) ? terrain.waterNear(e, n) : terrain.waterFar(e, n));
  const foot = view.foot;
  const relief = top - foot;
  let eye = view.eye ?? Math.max(raw(pos[0], pos[1]) + 30 + distance * 0.004, foot);
  // lift the eye, if need be, until the mountain's flanks clear whatever stands in front of them
  const need = clearance({ height, pos, fwd, right, distance }, foot + relief * (view.clear ?? 0.45), relief);
  if (view.eye === undefined) eye = Math.max(eye, Math.min(need, top - relief * 0.1));
  const fy = (BASE_Y - topY) * distance / relief, fx = fy / EXAGGERATION;
  const drop = z => z * z / 14650000; // earth curvature with refraction
  const summitAngle = (top - drop(distance) - eye) / distance;
  return {
    fwd, right, pos, eye, fx, fy, cx, summitY: topY, foot, relief, distance, bearing: view.bearing, height, water, top,
    y: (h, z) => topY + fy * (summitAngle - (h - drop(z) - eye) / z),
    /** Screen position of a point on the ground. */
    project(e, n, h = height(e, n)) {
      const de = e - pos[0], dn = n - pos[1];
      const z = de * fwd[0] + dn * fwd[1];
      return { x: cx + fx * (de * right[0] + dn * right[1]) / z, y: this.y(h, z), z };
    },
  };
}

/** Lowest eye altitude from which the ground above `level` in front of the summit can be seen. */
function clearance({ height, pos, fwd, right, distance }, level, relief) {
  let need = -Infinity;
  for (const side of [-0.3, -0.15, 0, 0.15, 0.3]) {
    // walk this sight line until it meets the mountain at the wanted altitude
    const lateral = side * relief * 2 / distance;
    const at = z => height(pos[0] + (fwd[0] + right[0] * lateral) * z, pos[1] + (fwd[1] + right[1] * lateral) * z);
    let target = null;
    for (let z = distance * 0.35; z <= distance * 1.05; z += distance / 250) {
      if (at(z) >= level) { target = z; break; }
    }
    if (target === null) continue;
    const h = at(target);
    for (let z = distance * 0.03; z < target * 0.95; z += distance / 250) {
      need = Math.max(need, (at(z) * target - h * z) / (target - z) + relief * 0.02);
    }
  }
  return need;
}

/** Voxel-space march: calls visit(column, fromY, toY, z, east, north, h) for every visible span. */
export function march(cam, columns, scale, visit) {
  const start = Math.max(60, cam.distance * 0.04), end = Math.max(30000, cam.distance * 2.5);
  const finest = Math.max(6, cam.distance / 700);
  for (let u = 0; u < columns; u++) {
    const lateral = ((u + 0.5) / scale - cam.cx) / cam.fx;
    let floor = H * scale;
    for (let z = start; z < end && floor > 0; z += Math.max(finest, z * 0.0045)) {
      const e = cam.pos[0] + (cam.fwd[0] + cam.right[0] * lateral) * z;
      const n = cam.pos[1] + (cam.fwd[1] + cam.right[1] * lateral) * z;
      const h = cam.height(e, n);
      const y = Math.max(0, Math.round(cam.y(h, z) * scale));
      if (y < floor) { visit(u, y, floor, z, e, n, h); floor = y; }
    }
  }
}
