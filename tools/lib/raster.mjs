// Small image-processing helpers: smoothing, facet clean-up and turning pixel masks into short SVG paths.

export function blur(src, mask, w, h, rx, ry = rx) {
  const pass = (input, dx, r) => {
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
  return pass(pass(src, true, rx), false, ry);
}

/** Merge specks into whatever surrounds them, so facets stay as clean planes. */
export function despeckle(cls, w, h, minSize) {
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

export function simplify(pts, tol) {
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
export function outlines(inside, w, h) {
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

export const num = v => String(Math.round(v * 2) / 2);
export function pathData(pts, scale, close = true) {
  let d = '', px = 0, py = 0;
  pts.forEach(([x, y], i) => {
    const nx = Math.round(x / scale * 2) / 2, ny = Math.round(y / scale * 2) / 2;
    if (!i) d += `M${num(nx)} ${num(ny)}l`;
    else d += `${num(nx - px)} ${num(ny - py)} `.replace(' -', '-');
    px = nx; py = ny;
  });
  return d.trimEnd() + (close ? 'z' : '');
}

