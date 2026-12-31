// Lakes and sea appear in the elevation data as large flat patches. Find them, so that water is only
// ever drawn where the ground really holds it.

const STEP = 0.35;       // metres between neighbouring cells on open water (the data is slightly noisy)
const DRIFT = 1.5;       // a whole body of water stays this close to its own level
const MIN_AREA = 15000;  // square metres; smaller flats are tarns too small to show, or just level ground

/** Returns isWater(east, north) for a grid from loadGrid. */
export function waterMask({ h, W, H, pixel, cell }) {
  const flat = new Uint8Array(W * H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, v = h[i];
    if (Math.abs(h[i - 1] - v) <= STEP && Math.abs(h[i + 1] - v) <= STEP && Math.abs(h[i - W] - v) <= STEP
      && Math.abs(h[i + W] - v) <= STEP && Math.abs(h[i - W - 1] - v) <= STEP && Math.abs(h[i + W + 1] - v) <= STEP) flat[i] = 1;
  }
  const water = new Uint8Array(W * H), seen = new Uint8Array(W * H);
  const minCells = Math.max(12, MIN_AREA / (pixel * pixel));
  for (let start = 0; start < W * H; start++) {
    if (!flat[start] || seen[start]) continue;
    const level = h[start], body = [start];
    seen[start] = 1;
    for (let k = 0; k < body.length; k++) {
      const i = body[k];
      for (const j of [i - 1, i + 1, i - W, i + W]) {
        if (flat[j] && !seen[j] && Math.abs(h[j] - level) <= DRIFT) { seen[j] = 1; body.push(j); }
      }
    }
    if (body.length < minCells) continue;
    // the flat test erodes the shoreline by a cell; grow it back where the ground is at water level
    for (const i of body) for (const j of [i, i - 1, i + 1, i - W, i + W]) if (Math.abs(h[j] - level) <= DRIFT) water[j] = 1;
  }
  return (east, north) => {
    const { x, y } = cell(east, north);
    return water[Math.round(y) * W + Math.round(x)] === 1;
  };
}
