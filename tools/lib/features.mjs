// Things the elevation data cannot give: needle summits and walls drawn by hand, what grows or is built on
// the ground, and a few real landmarks. All sizes of summit forms are in metres on the mountain itself.
import { num } from './raster.mjs';
import { mix } from './scenery.mjs';

const int = v => Math.round(v);

/**
 * Faceted summit drawn over the terrain. `faces` are [tone, [[across, below], ...]]: metres right of the
 * summit and metres below the listed height, scaled exactly like the terrain around it.
 */
// Break a straight edge into a jagged one. The jitter depends only on the two end points, so faces that
// share an edge still meet.
function crumble(a, b, amp) {
  if (a[0] > b[0] || (a[0] === b[0] && a[1] > b[1])) return crumble(b, a, amp).reverse();
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < amp * 3) return [a, b];
  const noise = Math.sin(a[0] * 12.9898 + a[1] * 78.233 + b[0] * 37.719 + b[1] * 4.581) * 43758.5453;
  const k = (noise - Math.floor(noise) - 0.5) * Math.min(amp * 2, len * 0.22);
  const mid = [(a[0] + b[0]) / 2 - (b[1] - a[1]) / len * k, (a[1] + b[1]) / 2 + (b[0] - a[0]) / len * k];
  return [...crumble(a, mid, amp).slice(0, -1), ...crumble(mid, b, amp)];
}

export function handForm({ cam, t, tint, palette, view }, faces, outlineOnly = false) {
  const jag = pts => (view.rough ? pts.flatMap((a, i) => {
    const b = pts[(i + 1) % pts.length], line = crumble(a, b, view.rough);
    return (line[0] === a ? line : [...line].reverse()).slice(0, -1);
  }) : pts);
  const points = pts => jag(pts).map(([dx, dh]) => [cam.cx + dx * cam.fx / cam.distance, cam.summitY + dh * cam.fy / cam.distance]);
  if (outlineOnly) return faces.map(([, pts]) => points(pts));
  const tones = {
    lit: palette[0][2], shade: palette[0][1], deep: palette[0][0], mid: mix(palette[0][1], palette[0][2], 0.5),
    snow: palette[1][2], snowshade: palette[1][1], snowdeep: palette[1][0],
  };
  return faces.map(([tone, pts]) => {
    const fill = tones[tone] ?? tint(tone);
    const d = points(pts).map(([x, y], i) => `${i ? 'L' : 'M'}${num(x)} ${num(y)}`).join('');
    return `<path fill="${fill}" stroke="${fill}" stroke-width=".5" stroke-linejoin="round" d="${d}z"/>`;
  }).join('');
}

/**
 * Scatters trees, buildings or boulders over the real ground: only where the terrain is land of the right
 * altitude, sized by distance. cover: [{ kind, from, to, count, size, colour }]
 */
export function scatter(scene, cover = []) {
  const { cam, t, tint, w, h, S, layer, wet, alt, depth, haze } = scene;
  let svg = '';
  cover.forEach((spec, index) => {
    const rand = scene.seeded(`cover${index}`);
    const found = [];
    const wanted = spec.count ?? 200;
    for (let tries = 0; tries < wanted * 60 && found.length < wanted; tries++) {
      const x = int(rand() * (w - 1)), y = int(h * 0.3 + rand() * h * 0.68);
      const i = y * w + x;
      if (y / S < (spec.minY ?? 0) || !layer[i] || layer[i] > 3 || wet[i] || alt[i] > (spec.to ?? 1e5) || alt[i] < (spec.from ?? -1e5)) continue;
      found.push([x / S, y / S, depth[i]]);
    }
    found.sort((a, b) => b[2] - a[2]);
    const paths = new Map();
    for (const [x, y, z] of found) {
      const near = Math.max(0.35, Math.min(2.2, (cam.distance / z) ** 0.6));
      const size = (spec.size ?? 5) * near * (0.7 + rand() * 0.6);
      const far = z > cam.distance * 0.8 ? 0.4 : z > cam.distance * 0.45 ? 0.2 : 0;
      const colours = spec.colours ?? [spec.colour];
      const fill = mix(tint(mix(colours[int(rand() * (colours.length - 1))], t.shadow, 0.18)), haze, far);
      const s = v => num(v * size);
      let d;
      if (spec.kind === 'pine') d = `M${num(x)} ${num(y - size)}l${s(0.3)} ${s(1)}h-${s(0.6)}z`;
      else if (spec.kind === 'tree') d = `M${num(x - size * 0.5)} ${num(y)}q0-${s(0.9)} ${s(0.5)}-${s(0.85)}q${s(0.5)} 0 ${s(0.5)} ${s(0.85)}z`;
      else if (spec.kind === 'acacia') d = `M${num(x - 0.3)} ${num(y)}l.2-${s(0.7)}h-${s(0.8)}q${s(0.8)}-${s(0.55)} ${s(1.8)} 0h-${s(0.75)}l.2 ${s(0.7)}z`;
      else if (spec.kind === 'palm') d = `M${num(x)} ${num(y)}v-${s(1)}q-${s(0.5)}-${s(0.2)}-${s(0.6)} ${s(0.2)}q${s(0.3)}-${s(0.5)} ${s(0.6)}-${s(0.3)}q${s(0.3)}-${s(0.3)} ${s(0.6)} ${s(0.2)}q-${s(0.3)}-${s(0.2)}-${s(0.5)} 0l.6 ${s(0.9)}z`;
      else if (spec.kind === 'house') {
        d = `M${num(x)} ${num(y)}v-${s(0.6)}l${s(0.35)}-${s(0.25)} ${s(0.35)} ${s(0.25)}v${s(0.6)}z`;
        if (size > 3 && rand() < 0.3) d += `M${num(x + size)} ${num(y)}v-${s(1)}h${s(0.4)}v${s(1)}z`;
      } else d = `M${num(x)} ${num(y)}l${s(0.3)}-${s(0.6)} ${s(0.6)} ${s(0.1)} ${s(0.3)} ${s(0.5)}z`;
      paths.set(fill, (paths.get(fill) ?? '') + d);
    }
    for (const [fill, d] of paths) svg += `<path fill="${fill}" d="${d.replace(/--/g, '')}"/>`;
  });
  return svg;
}

/**
 * One-off drawings placed in the frame. props: [{ kind, x, y, size, ... }] in picture coordinates, or with
 * dx/dh in metres from the summit.
 */
export function props(scene, list = []) {
  const { cam, t, tint, haze } = scene;
  return list.map((p, index) => {
    const rand = scene.seeded(`prop${index}:${p.kind}`);
    const x = p.dx != null ? int(cam.cx + p.dx * cam.fx / cam.distance) : p.x ?? 200;
    const y = p.dh != null ? int(cam.summitY + p.dh * cam.fy / cam.distance) : p.y ?? 250;
    const k = p.size ?? 1;
    const s = v => num(v * k);
    const shade = c => tint(mix(c, t.shadow, p.shade ?? 0.2));
    const path = (fill, d, extra = '') => `<path fill="${fill}"${extra} d="${d.replace(/--/g, '')}"/>`;
    const stroke = (colour, width, d, extra = '') => `<path fill="none" stroke="${colour}" stroke-width="${num(width)}"${extra} d="${d.replace(/--/g, '')}"/>`;
    switch (p.kind) {
      case 'steam': { // a leaning column of soft puffs
        let out = '';
        const lean = p.lean ?? 1;
        for (let i = 0; i < (p.puffs ?? 7); i++) {
          const r = k * (5 + i * 2.6);
          out += `<circle cx="${int(x + lean * i * i * k * 1.3 + i * lean * 4 * k)}" cy="${int(y - i * 8 * k + rand() * 4)}" r="${int(r)}" fill="${tint(mix(p.colour ?? '#e8e2da', t.haze, i * 0.08))}" opacity="${num(0.9 - i * 0.07)}"/>`;
        }
        return out;
      }
      case 'plume': // snow or cloud streaming off a summit
        return path(tint('#f2efe8'), `M${x} ${y}q${s(30)}-${s(8)} ${s(62)}-${s(6)}t${s(56)} ${s(4)}q-${s(28)} ${s(2)}-${s(50)} ${s(9)}t-${s(68)}-${s(3)}z`, ' opacity=".75"');
      case 'cloud': // a bank of level cloud, in front of whatever is behind it
        return path(mix(t.haze, '#ffffff', p.white ?? 0.45), `M${x} ${y}q${s(20)}-${s(14)} ${s(48)}-${s(7)}q${s(24)}-${s(16)} ${s(56)}-${s(3)}q${s(30)}-${s(10)} ${s(50)} ${s(5)}q${s(24)}-${s(2)} ${s(34)} ${s(9)}q-${s(50)} ${s(7)}-${s(98)} ${s(3)}t-${s(90)}-${s(1)}z`, ` opacity="${p.opacity ?? 0.92}"`);
      case 'tablecloth': // cloud lying flat on the plateau and pouring over the edge
        return path('#f4efe4', `M${x} ${y}q${s(40)}-${s(16)} ${s(100)}-${s(12)}t${s(100)} ${s(8)}q-${s(8)} ${s(8)}-${s(18)} ${s(6)}q-${s(3)} ${s(16)}-${s(10)} ${s(20)}q-${s(2)}-${s(14)}-${s(14)}-${s(18)}q-${s(20)} ${s(3)}-${s(34)}-${s(1)}q-${s(6)} ${s(22)}-${s(16)} ${s(26)}q${s(2)}-${s(20)}-${s(12)}-${s(27)}q-${s(30)} ${s(6)}-${s(52)} 0q-${s(4)} ${s(13)}-${s(12)} ${s(16)}q0-${s(13)}-${s(14)}-${s(19)}q-${s(10)} 0-${s(18)}-${s(11)}z`, ' opacity=".92"');
      case 'flags': { // prayer flags on a sagging cord
        const [x2, y2] = [p.x2 ?? x + 160, p.y2 ?? y + 30], mid = [(x + x2) / 2, (y + y2) / 2 + 24];
        let out = stroke('#3a3440', 1, `M${x} ${y}Q${int(mid[0])} ${int(mid[1])} ${x2} ${y2}`);
        const colours = ['#3d6ea5', '#f1ead9', '#b5432f', '#4c7f55', '#d9a22b'];
        for (let i = 1; i < 16; i++) {
          const u = i / 16;
          const px = (1 - u) ** 2 * x + 2 * u * (1 - u) * mid[0] + u * u * x2, py = (1 - u) ** 2 * y + 2 * u * (1 - u) * mid[1] + u * u * y2;
          out += path(tint(colours[i % 5]), `M${num(px - 4 * k)} ${num(py)}l${s(8)} ${num((y2 - y) / 24)} -${s(1)} ${s(11)} -${s(8)}-${s(1.5)}z`);
        }
        return out;
      }
      case 'temple': // a small hall with upswept roofs
        return path(shade(p.wall ?? '#b9543c'), `M${x - int(9 * k)} ${y}v-${s(8)}h${s(18)}v${s(8)}z`)
          + path(shade(p.roof ?? '#d0a548'), `M${x - int(14 * k)} ${y - int(7 * k)}q${s(6)}-${s(1)} ${s(8)}-${s(6)}h${s(12)}q${s(2)} ${s(5)} ${s(8)} ${s(6)}zM${x - int(9 * k)} ${y - int(13 * k)}q${s(4)}-${s(1)} ${s(6)}-${s(5)}h${s(6)}q${s(2)} ${s(4)} ${s(6)} ${s(5)}z`);
      case 'building': // a low flat-roofed summit building
        return path(shade('#8d8a84'), `M${x - int(10 * k)} ${y}v-${s(6)}l${s(4)}-${s(3)}h${s(13)}v${s(9)}z`) + path(shade('#e9d9a0'), `M${x - int(6 * k)} ${y - int(5 * k)}h${s(3)}v${s(2)}h-${s(3)}zM${x} ${y - int(5 * k)}h${s(3)}v${s(2)}h-${s(3)}z`);
      case 'cairn':
        return path(shade('#9a958c'), `M${x - int(5 * k)} ${y}l${s(3)}-${s(8)}h${s(4)}l${s(3)} ${s(8)}z`);
      case 'cross':
        return stroke(shade('#3b3336'), 1.6 * k, `M${x} ${y}v-${s(12)}M${x - 4 * k} ${y - 8 * k}h${s(8)}`);
      case 'line': // a wall, path, fixed rope or cable: points in picture coordinates
        return stroke(tint(p.colour ?? '#3a3440'), p.width ?? 1.2, p.points.map(([a, b], i) => `${i ? 'L' : 'M'}${a} ${b}`).join(''), ` stroke-linejoin="round" stroke-linecap="round"${p.dash ? ` stroke-dasharray="${p.dash}"` : ''}`);
      case 'poly':
        return path(p.fixed ? p.colour : shade(p.colour), p.points.map(([a, b], i) => `${i ? 'L' : 'M'}${a} ${b}`).join('') + 'z', p.opacity ? ` opacity="${p.opacity}"` : '');
      case 'cablecar': {
        const [x2, y2] = [p.x2, p.y2], cx = x + (x2 - x) * 0.45, cy = y + (y2 - y) * 0.45 + 6;
        return stroke(shade('#2d2a35'), 0.9, `M${x} ${y}Q${int((x + x2) / 2)} ${int((y + y2) / 2 + 12)} ${x2} ${y2}`)
          + path(shade('#c4452f'), `M${int(cx - 5 * k)} ${int(cy)}h${s(10)}v${s(7)}h-${s(10)}z`) + stroke(shade('#2d2a35'), 1, `M${int(cx)} ${int(cy)}v-4`);
      }
      case 'boats': {
        let out = '';
        for (let i = 0; i < (p.n ?? 5); i++) {
          const bx = int(x + rand() * (p.spread ?? 150)), by = int(y + rand() * (p.drop ?? 24)), b = k * (0.6 + (by - y) / 40);
          out += path(shade('#f1ead9'), `M${bx - int(6 * b)} ${by}h${num(12 * b)}l-${num(3 * b)} ${num(3 * b)}h-${num(6 * b)}zM${bx} ${by - 1}v-${num(11 * b)}l${num(5 * b)} ${num(10 * b)}z`);
        }
        return out;
      }
      case 'falls': { // Kirkjufellsfoss: broad water broken into ribbons over dark stepped ledges
        const white = tint('#dfe9ee'), pale = tint('#a9bfcc'), dark = shade('#2b2c2e');
        let ribbons = '', spray = '';
        for (const [dx, top, len, wd] of [[-34, 0, 34, 9], [-20, 3, 30, 4], [-9, -2, 38, 7], [16, 5, 26, 3], [26, 1, 32, 10], [41, 6, 22, 3]]) {
          ribbons += `M${x + dx} ${y + top}q3 ${int(len / 2)}-3 ${len}l${wd + 7} 2q-6-${int(len / 2)}-4-${len}z`;
          spray += `M${x + dx - 9} ${y + top + len + 3}q${int(wd / 2) + 9}-9 ${wd + 24} 0q-${int(wd / 2) + 9} 6-${wd + 24} 0z`;
        }
        return path(dark, `M${x - 88} ${y + 8}l28-8 20 4 12-6 30 6 22-5 34 8 20 10-6 34-60 8-80-8z`)
          + path(white, ribbons) + path(pale, spray)
          + path(pale, `M${x - 70} ${y + 52}q40-14 78-6t68 10q-30 14-76 10t-70-14z`, ' opacity=".7"')
          + path(shade('#23272a'), `M${x - 125} 300V${y + 50}l30-8 24 12 16 22-10 24zM${x + 70} 300l8-30 24-16 30 4 12 42z`);
      }
      case 'terraces': { // Machu Picchu: curving stone terraces, roofless gabled houses round a long green plaza
        const n = v => num(v);
        let grass = '', stone = '', front = '', side = '', gap = '';
        const band = (ax, ay, bx, by, bow, depth) => {
          const mx = (ax + bx) / 2, my = (ay + by) / 2 + bow;
          grass += `M${n(ax)} ${n(ay)}Q${n(mx)} ${n(my)} ${n(bx)} ${n(by)}l0 ${depth}Q${n(mx)} ${n(my + depth)} ${n(ax)} ${n(ay + depth)}z`;
          stone += `M${n(ax)} ${n(ay + depth)}Q${n(mx)} ${n(my + depth)} ${n(bx)} ${n(by)+depth}l0 2.6Q${n(mx)} ${n(my + depth + 2.6)} ${n(ax)} ${n(ay + depth + 2.6)}z`;
        };
        // farming terraces stepping down the left and right slopes
        for (let i = 0; i < 9; i++) band(-4, y - 6 + i * 11 + i, x - 96 + i * 3, y + 12 + i * 10, -9 + i, 4 + i * 0.3);
        for (let i = 0; i < 7; i++) band(x + 112 - i * 4, y + 8 + i * 12, 404, y - 22 + i * 13, 7, 4 + i * 0.3);
        // houses: a lit front with two gables and no roof, a shaded side wall, doors and windows
        const house = (hx, hy, w, hh, gable) => {
          front += `M${n(hx)} ${n(hy)}v-${n(hh)}l${n(w * 0.16)}-${n(gable)} ${n(w * 0.16)} ${n(gable)}h${n(w * 0.36)}l${n(w * 0.16)}-${n(gable)} ${n(w * 0.16)} ${n(gable)}v${n(hh)}z`;
          side += `M${n(hx + w)} ${n(hy)}v-${n(hh)}l${n(hh * 0.6)}-${n(hh * 0.45)}v${n(hh)}z`;
          gap += `M${n(hx + w * 0.42)} ${n(hy)}l.6-${n(hh * 0.62)}h${n(w * 0.12)}l.6 ${n(hh * 0.62)}zM${n(hx + w * 0.14)} ${n(hy - hh * 0.62)}h2.2v2.4h-2.2zM${n(hx + w * 0.76)} ${n(hy - hh * 0.62)}h2.2v2.4h-2.2z`;
        };
        for (const [dx, dy, count, w, hh, rise] of [[-74, 0, 5, 14, 5, -1], [6, -6, 5, 13, 5, 1.6], [-88, 17, 4, 18, 7, -1.2], [20, 12, 4, 19, 7, 1.8], [-96, 40, 4, 22, 9, -1.5], [34, 36, 3, 25, 10, 2], [-70, 66, 3, 27, 10, -2]]) {
          let hx = x + dx;
          for (let i = 0; i < count; i++) {
            const wide = w * (0.75 + rand() * 0.5);
            house(hx, y + dy + i * rise + rand() * 3, wide, hh * (0.8 + rand() * 0.45), 3 + hh * 0.3);
            hx += wide + 4 + rand() * 4;
          }
          band(x + dx - 6, y + dy + 1, hx + 4, y + dy + 1 + count * rise, 2, 2);
        }
        return path(shade('#7f9a4a'), grass) + path(shade('#8f887a'), stone) + path(shade('#c3b9a3'), front) + path(shade('#8d8575'), side) + path(shade('#3f3a33'), gap)
          + path(shade('#3c5c38'), `M${x - 3} ${y + 30}q-10-2-9-8q1-7 10-6q10 0 9 7q-1 6-8 7l1 9h-3z`);
      }

      case 'moon':
        return `<circle cx="${x}" cy="${y}" r="${int(9 * k)}" fill="#eee9d0"/>`;
      case 'lamps': { // a string of head torches up a night path
        let out = '';
        for (const [a, b] of p.points) out += `<circle cx="${a}" cy="${b}" r="1.4" fill="#ffd27a"/><circle cx="${a}" cy="${b}" r="3.2" fill="#ffd27a" opacity=".25"/>`;
        return out;
      }
      case 'rays':
        return path('#fff0c0', `M${x} ${y}L${x - 140} 0h40zM${x} ${y}L${x - 30} 0h44zM${x} ${y}L${x + 90} 0h40z`, ' opacity=".18"');
      case 'elephants': case 'vicunas': {
        let out = '';
        const herd = p.kind === 'elephants';
        for (let i = 0; i < (p.n ?? 3); i++) {
          const ax = x + i * (herd ? 30 : 19) * k + int(rand() * 8), ay = y + int(rand() * 6), b = k * (i === 2 ? 0.6 : 0.85 + rand() * 0.3), v = q => num(q * b);
          out += path(shade(herd ? '#5d5354' : '#8a5a34'), herd
            ? `M${ax} ${ay}v-${v(8)}q-${v(1)}-${v(9)} ${v(9)}-${v(10)}q${v(8)}-${v(1)} ${v(10)} ${v(3)}q${v(6)}-${v(2)} ${v(7)} ${v(5)}l${v(1)} ${v(8)}q0 ${v(3)} ${v(2)} ${v(2)}l-${v(1)} ${v(2)}q-${v(3)} 0-${v(3)}-${v(3)}l-${v(1)}-${v(5)}l-${v(2)}-${v(1)}v${v(10)}h-${v(3)}v-${v(7)}h-${v(9)}v${v(7)}h-${v(3)}z`
            : `M${ax} ${ay}v-${v(8)}l-${v(1)}-${v(4)}q${v(5)}-${v(3)} ${v(11)} 0l${v(2)}-${v(8)}l-${v(1)}-${v(3)}l${v(2)} ${v(1)}l${v(1)}-${v(1)}l${v(1)} ${v(2)}l${v(3)} ${v(1)}v${v(2)}l-${v(3)} 0l-${v(1)} ${v(8)}l-${v(1)} ${v(3)}v${v(7)}h-${v(1.3)}v-${v(6)}h-${v(9)}v${v(6)}h-${v(1.3)}z`);
        }
        return out;
      }
      case 'groundsel': { // giant groundsels and lobelia spikes of the East African moorland
        let out = '';
        for (let i = 0; i < (p.n ?? 4); i++) {
          const ax = x + i * 34 * k + int(rand() * 16), ay = y + int(rand() * 14), b = k * (0.7 + rand() * 0.6), v = q => num(q * b);
          if (i % 3 === 2) out += path(shade('#9aa76a'), `M${ax - v(4)} ${ay}q-${v(1)}-${v(30)} ${v(4)}-${v(38)}q${v(5)} ${v(8)} ${v(4)} ${v(38)}z`);
          else {
            out += stroke(shade('#5a4a35'), 4 * b, `M${ax} ${ay}v-${v(24)}M${ax} ${ay - 14 * b}q${v(1)}-${v(6)} ${v(9)}-${v(12)}`);
            for (const [hx, hy] of [[0, -28], [9, -30]]) out += path(shade('#7f9455'), `M${ax + v(hx)} ${ay + num(hy * b) * 1}l-${v(10)} ${v(3)}l${v(5)}-${v(7)}l-${v(4)}-${v(6)}l${v(7)} ${v(3)}l${v(2)}-${v(8)}l${v(3)} ${v(8)}l${v(7)}-${v(3)}l-${v(4)} ${v(6)}l${v(5)} ${v(7)}z`);
          }
        }
        return out;
      }
      case 'agave': {
        let d = '';
        for (let i = 0; i < (p.n ?? 4); i++) {
          const ax = x + i * 30 * k + int(rand() * 14), ay = y + int(rand() * 10), b = k * (0.7 + rand() * 0.6), v = q => num(q * b);
          for (const [dx, dy] of [[-16, -10], [-10, -20], [0, -25], [10, -19], [17, -9]]) d += `M${ax - v(3)} ${ay}L${ax + v(dx)} ${ay + num(dy * b) * 1}L${ax + v(3)} ${ay}z`;
        }
        return path(shade('#6f8f7a'), d);
      }
      case 'canopy': { // forest clinging to a hand-drawn slope: tree crowns inside an outline given in metres
        const poly = p.points.map(([dx, dh]) => [cam.cx + dx * cam.fx / cam.distance, cam.summitY + dh * cam.fy / cam.distance]);
        const xs = poly.map(q => q[0]), ys = poly.map(q => q[1]);
        const x0 = Math.min(...xs), y0 = Math.min(...ys), wide = Math.max(...xs) - x0, high = Math.max(...ys) - y0;
        const inside = (px, py) => poly.reduce((odd, [ax, ay], i) => {
          const [bx, by] = poly[(i + 1) % poly.length];
          return (ay > py) !== (by > py) && px < ax + (bx - ax) * (py - ay) / (by - ay) ? !odd : odd;
        }, false);
        const paths = p.colours.map(() => '');
        for (let n = 0, tries = 0; n < (p.count ?? 120) && tries < 5000; tries++) {
          const px = x0 + rand() * wide, py = y0 + rand() * high;
          if (!inside(px, py)) continue;
          const r = (p.size ?? 3) * (0.6 + rand() * 0.8);
          paths[int(rand() * (p.colours.length - 1))] += `M${num(px - r)} ${num(py)}q0-${num(r * 1.5)} ${num(r)}-${num(r * 1.4)}q${num(r)} 0 ${num(r)} ${num(r * 1.4)}z`;
          n++;
        }
        return paths.map((d, i) => path(tint(p.colours[i]), d)).join('');
      }
      case 'chorten':
        return path(shade('#efe8da'), `M${x - int(13 * k)} ${y}v-${s(8)}h${s(4)}v-${s(5)}h${s(4)}q${s(0)}-${s(11)} ${s(5)}-${s(11)}t${s(5)} ${s(11)}h${s(4)}v${s(5)}h${s(4)}v${s(8)}z`)
          + path(shade('#d9a22b'), `M${x - int(3 * k)} ${y - int(24 * k)}l${s(3)}-${s(13)} ${s(3)} ${s(13)}z`);
      case 'tents': {
        let out = '';
        for (let i = 0; i < (p.n ?? 3); i++) {
          const ax = x + i * 26 * k, ay = y + (i % 2) * 5;
          out += path(shade(['#d9a22b', '#c4452f', '#3d6ea5'][i % 3]), `M${ax - 9 * k} ${ay}q${s(9)}-${s(18)} ${s(18)} 0z`);
        }
        return out;
      }
      case 'blossom': { // a cherry branch leaning into the frame
        let d = '';
        for (let i = 0; i < 46; i++) {
          const u = rand(), bx = int(x + u * 120 * k + rand() * 26 - 13), by = int(y - Math.sin(u * 2.6) * 34 * k + u * 22 + rand() * 24 - 12);
          d += `M${bx} ${by}h.1`;
        }
        return stroke(shade('#3d2c30'), 3.5 * k, `M${x - 10} ${y + 16}q${s(40)}-${s(42)} ${s(80)}-${s(36)}t${s(62)}-${s(8)}M${x + 34 * k} ${y - 16 * k}q${s(12)}-${s(20)} ${s(36)}-${s(24)}`)
          + stroke(shade('#f0b9c4'), 7 * k, d, ' stroke-linecap="round"');
      }
      case 'gums': { // twisted snow gums
        let out = '';
        for (let i = 0; i < (p.n ?? 2); i++) {
          const ax = x + i * 44 * k, ay = y + i * 6;
          out += stroke(shade('#c9bfae'), 3.5 * k, `M${ax} ${ay}q-${s(8)}-${s(14)} ${s(2)}-${s(26)}t-${s(4)}-${s(20)}M${ax} ${ay - 24 * k}q${s(12)}-${s(4)} ${s(14)}-${s(22)}`, ' stroke-linecap="round"');
          for (const [dx, dy] of [[-6, -48], [14, -48], [-18, -38], [6, -56]]) out += path(shade('#647a55'), `M${ax + dx * k - 12 * k} ${ay + dy * k}q${s(12)}-${s(13)} ${s(25)} 0q-${s(12)} ${s(6)}-${s(25)} 0z`);
        }
        return out;
      }
      case 'sparks': {
        let d = '';
        for (let i = 0; i < 34; i++) {
          const a = -Math.PI / 2 + (rand() - 0.5) * 1.5, r = 8 + rand() * 34 * k;
          d += `M${int(x + Math.cos(a) * r)} ${int(y + Math.sin(a) * r)}l${num(Math.cos(a) * 4)} ${num(Math.sin(a) * 4)}`;
        }
        return `<circle cx="${x}" cy="${y}" r="${int(15 * k)}" fill="#ff8a3c" opacity=".55"/>` + stroke('#ffc04a', 1.6, d, ' stroke-linecap="round"');
      }
      default:
        throw new Error(`unknown prop ${p.kind}`);
    }
  }).join('');
}
