// The first picture of a life: the player, seen from behind, at their parents' graves,
// and one pale mountain a long way off. Same flat planes and same light (upper left)
// as the portraits. graves({ look, stones, seed }) -> SVG string, 400 x 320. Pure; no ids.
import { SKINS, hairTones, clothOf } from './portrait.js';

const LIGHT = [
  { // dawn
    sky: ['#8d9bb8', '#c3adb6', '#e9bfa9', '#f6d9ae'], sun: '#fbe8c4', peak: ['#d9c3c6', '#a39bb4', '#f8ead9'],
    far: '#93899f', mid: '#6d6c80', wall: ['#77727a', '#a29795'], grass: ['#58604f', '#6d7257', '#454e46'],
    tree: ['#2f3a40', '#3d4a4c'], stone: ['#cbc6bd', '#e4ddcf', '#8f8b8c'], rim: '#f6d9ae',
  },
  { // overcast
    sky: ['#9aa7ad', '#b2bcbd', '#c8cdc8', '#d9dbd2'], sun: '', peak: ['#b3bec4', '#8d9ca8', '#e4e8e4'],
    far: '#82928f', mid: '#65766d', wall: ['#6f746f', '#959a91'], grass: ['#55654b', '#697857', '#434f40'],
    tree: ['#2c3a35', '#3a4a41'], stone: ['#c3c4bc', '#dcdcd1', '#868a85'], rim: '#e4e8e4',
  },
  { // frost
    sky: ['#86a4bd', '#a9c1cf', '#cfdbdd', '#eee6d8'], sun: '#fdf6e0', peak: ['#dfe6ee', '#9eafc6', '#fbfaf4'],
    far: '#9fb0bd', mid: '#7f929b', wall: ['#7b868c', '#c4ced0'], grass: ['#98a59f', '#b6bfb6', '#7c8c89'],
    tree: ['#46525a', '#5d6a70'], stone: ['#bfc1bd', '#d9d9d2', '#80868a'], rim: '#fbf3df',
  },
  { // autumn evening
    sky: ['#545672', '#8d6a78', '#c98468', '#e9b477'], sun: '#f7d99a', peak: ['#d79c86', '#82677f', '#f4cfa4'],
    far: '#7a5a67', mid: '#5f4650', wall: ['#5c4d4c', '#8d6f5f'], grass: ['#6a5135', '#8a6437', '#4d3d30'],
    tree: ['#33282f', '#46333a'], stone: ['#c9b9a6', '#e3d2b8', '#85766f'], rim: '#f3c585',
  },
  { // clear spring
    sky: ['#5f8fb4', '#84adc4', '#b0cdd1', '#e0e5cf'], sun: '#fdf3cf', peak: ['#c4d6e4', '#7895b4', '#f7f7ee'],
    far: '#7c9a9a', mid: '#5c8070', wall: ['#76786f', '#a5a391'], grass: ['#55784a', '#77944f', '#415f40'],
    tree: ['#2b463a', '#3c5c45'], stone: ['#c9c7ba', '#e5e1cf', '#87877f'], rim: '#fdf3cf',
  },
];

// summit outlines, [dx, dy] from the top, left foot to right foot
const PEAKS = [
  [[-150, 112], [-96, 76], [-62, 60], [-30, 24], [0, 0], [17, 19], [34, 25], [66, 62], [150, 110]],
  [[-140, 112], [-82, 68], [-48, 30], [-26, 27], [-7, 2], [9, 0], [30, 34], [82, 66], [150, 108]],
  [[-160, 110], [-100, 78], [-40, 20], [-14, 12], [0, 0], [12, 28], [40, 44], [58, 40], [140, 112]],
  [[-150, 110], [-70, 52], [-24, 10], [-6, 7], [10, 0], [44, 38], [70, 44], [104, 78], [150, 108]],
  [[-140, 110], [-92, 70], [-66, 64], [-44, 36], [-18, 28], [0, 0], [40, 55], [90, 76], [160, 112]],
];

const n = v => Math.round(v * 10) / 10;
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => {
  const y = rgb(b);
  return '#' + rgb(a).map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
};
const attr = (fill, op) => `fill="${fill}"${op < 1 ? ` opacity="${op}"` : ''}`;
const poly = (pts, fill, op = 1) => `<path ${attr(fill, op)} d="M${pts.map(p => n(p[0]) + ' ' + n(p[1])).join('L')}Z"/>`;
const shape = (d, fill, op = 1) => `<path ${attr(fill, op)} d="${d}"/>`;
// smooth closed curve; a third value of 1 keeps a corner
const blob = (p, fill, op = 1) => {
  const N = p.length, at = i => p[(i + N) % N];
  let d = `M${n(p[0][0])} ${n(p[0][1])}`;
  for (let i = 0; i < N; i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), e = at(i + 2), s = b[2] ? 0 : 1 / 6, t = c[2] ? 0 : 1 / 6;
    d += `C${n(b[0] + (c[0] - a[0]) * s)} ${n(b[1] + (c[1] - a[1]) * s)} ${n(c[0] - (e[0] - b[0]) * t)} ${n(c[1] - (e[1] - b[1]) * t)} ${n(c[0])} ${n(c[1])}`;
  }
  return shape(d + 'Z', fill, op);
};

// ---- lettering ----
const clean = s => Array.from(String(s == null ? '' : s)).filter(c => {
  const k = c.codePointAt(0);
  return k > 31 && !(k >= 0xd800 && k <= 0xdfff) && k !== 0xfffe && k !== 0xffff;
}).join('').replace(/\s+/g, ' ').trim();
const esc = s => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const width = (s, size) => size * Array.from(s).reduce((w, c) =>
  w + (/[ .,'’;:ilIjft!-]/.test(c) ? .32 : /[MWmw—]/.test(c) ? .86 : /[A-Z]/.test(c) ? .7 : .53), 0);
const wrap = (s, size, max) => {
  const out = [];
  for (const w of s.split(' ')) {
    const joined = out.length ? out[out.length - 1] + ' ' + w : w;
    if (out.length && width(joined, size) <= max) out[out.length - 1] = joined;
    else if (w) out.push(w);
  }
  return out;
};
const text = (s, x, y, size, max, fill, extra = '') => {
  const squeeze = width(s, size) > max ? ` textLength="${n(max)}" lengthAdjust="spacingAndGlyphs"` : '';
  return `<text x="${n(x)}" y="${n(y)}" font-size="${size}" fill="${fill}"${squeeze}${extra}>${esc(s)}</text>`;
};

// ---- one headstone: x centre, base y, width, height, which side shows ----
function headstone(s, x, base, w, h, turn, C, variant) {
  const [face, lit, side] = C.stone, l = x - w / 2, r = x + w / 2, t = base - h, depth = 7 * turn;
  const top = variant % 2
    // shouldered, with a round head
    ? `L${l} ${t + 24}L${l + 9} ${t + 23}C${l + 9} ${t + 15} ${l + 14} ${t + 13} ${l + 18} ${t + 13}C${x - w * .24} ${t - 4} ${x + w * .24} ${t - 4} ${r - 18} ${t + 13}C${r - 14} ${t + 13} ${r - 9} ${t + 15} ${r - 9} ${t + 23}L${r} ${t + 24}`
    // plain round top
    : `L${l} ${t + 26}C${l} ${t - 8} ${r} ${t - 8} ${r} ${t + 26}`;
  const d = `M${l} ${base}${top}L${r} ${base}Z`;
  let o = `<g transform="rotate(${turn * 1.3} ${x} ${base})">`
    + shape(`M${r} ${base}L${r + 40} ${base - 7}L${r + 30} ${base + 2}Z`, C.grass[2], .55)
    + `<g transform="translate(${depth} -2.5)">${shape(d, turn < 0 ? lit : side)}</g>`
    + shape(d, face)
    // worn light along the left and head, weather low down
    + poly([[l + 2, base - 2], [l + 2, t + 28], [l + 6, t + 30], [l + 5, base - 2]], lit)
    + blob([[l + 2, base - 16], [l + w * .3, base - 11], [x + 4, base - 14], [r - 12, base - 8], [r - 1, base - 20], [r - 1, base - 1, 1], [l + 2, base - 1, 1]], side, .4)
    + blob([[r - 22, t + 12], [r - 12, t + 16], [r - 8, t + 24], [r - 13, t + 23], [r - 16, t + 17]], C.grass[1], .45)
    + blob([[l + 7, base - 18], [l + 15, base - 22], [l + 18, base - 15], [l + 10, base - 12]], C.grass[1], .4);
  const max = w - 14, ink = '#262b30';
  let name = wrap(clean(s && s.name), 15, max);
  if (name.length > 2) name = [name[0], name.slice(1).join(' ')];
  const size = name.some(v => width(v, 15) > max) ? 13 : 15;
  const said = clean(s && s.line);
  let line = wrap(said, 10.5, max);
  for (let m = max - 4; m > max / 2 && line.length < 4 && wrap(said, 10.5, m).length === line.length; m -= 4) line = wrap(said, 10.5, m);
  if (line.length > 3) line = [line[0], line[1], line.slice(2).join(' ')];
  if (line[2] && width(line[2], 10.5) > max * 1.25) {
    while (line[2] && width(line[2] + '…', 10.5) > max) line[2] = line[2].slice(0, -1);
    line[2] = line[2].trim() + '…';
  }
  let y = t + (name.length > 1 ? 34 : 41);
  o += `<g text-anchor="middle" font-family="Georgia,'Times New Roman',serif">`;
  for (const v of name) { o += text(v, x, y, size, max, ink, ' font-weight="bold"'); y += 15.5; }
  o += shape(`M${x - 17} ${y - 8}h34v1h-34z`, ink, .6);
  y += 7;
  for (const v of line) { o += text(v, x, y, 10.5, max, ink, ' font-style="italic"'); y += 12.5; }
  return o + '</g></g>';
}

// ---- the mourner, from behind, head a little bowed ----
function figure(look, C, rnd) {
  const pick = (v, len) => ((Math.trunc(Number(v)) || 0) % len + len) % len;
  const hi = pick(look.hair, 10), si = pick(look.skin, 8), ci = pick(look.hairColour, 6);
  const [skin, skinL, skinS, deep] = SKINS[si];
  const [hb, hl, hd] = hairTones(si, ci);
  const cloth = clothOf(look);
  const coat = mix(cloth.coat, '#1e2530', cloth.coat > '#d' ? .62 : .5);
  const coatL = mix(coat, C.rim, .2), coatS = mix(coat, '#0d1018', .38), rim = mix(coat, C.rim, .38);
  const leg = mix(coatS, '#0d1018', .35);
  const x = 82;
  const P = pts => pts.map(([a, b, c]) => [x + a, b, c]);
  const B = (pts, fill, op) => blob(P(pts), fill, op);
  const L = (pts, fill, op) => poly(P(pts), fill, op);

  // ground shadow, legs
  let o = B([[-22, 318], [40, 292], [100, 282], [94, 294], [40, 322]], C.grass[2], .6)
    + L([[-22, 284], [-2, 286], [-4, 322], [-19, 322]], leg) + L([[4, 286], [24, 284], [21, 322], [6, 322]], leg)
    + L([[15, 288], [24, 284], [21, 322], [16, 322]], '#10131a')
    // overcoat
    + B([[-10, 166, 1], [-23, 172], [-35, 181], [-32, 200], [-28, 232], [-28, 258], [-32, 297, 1], [-14, 300], [0, 297], [15, 300], [32, 296, 1], [28, 258], [28, 232], [32, 200], [35, 181], [23, 172], [12, 166, 1]], coat)
    + B([[8, 172], [24, 173], [35, 182], [31, 206], [28, 236], [28, 260], [32, 296, 1], [14, 300, 1], [10, 262], [13, 225], [9, 195]], coatS)
    + B([[-30, 184], [-18, 175], [-4, 177], [-4, 200], [-9, 226], [-19, 232], [-25, 208]], coatL, .65)
    + L([[-.6, 180], [.8, 180], [1.8, 240], [.4, 252]], coatS)
    + L([[1, 250], [5, 298], [0, 297], [-1.5, 262]], leg)
    + L([[-26, 238], [-16, 236], [-17, 239], [-26, 241]], coatS) + L([[15, 236], [27, 238], [27, 241], [16, 239]], leg);
  // sleeves: one silhouette with the shoulder, parting from the body below
  for (const s of [-1, 1]) {
    const m = pts => pts.map(([a, b, c]) => [s * a, b, c]);
    o += B(m([[22, 173], [34, 179], [40, 192], [41, 222], [40, 250], [38.5, 268, 1], [30, 269, 1], [29, 244], [27.5, 218], [27, 196], [25, 180]]), s < 0 ? coat : coatS)
      + L(m([[27.5, 200], [29.5, 232], [30.5, 269], [28, 268], [26.5, 236], [26, 210]]), leg)
      + L(m([[30, 263.5], [38.7, 263], [38.5, 268], [30, 269]]), leg)
      + B(m([[31, 269, 1], [37.5, 268.5, 1], [37.5, 277], [35.5, 284], [33, 285.5], [31.5, 280], [29.5, 277], [30, 274]]), s < 0 ? skin : skinS);
  }
  o += B([[-37, 186], [-40.3, 200], [-40.5, 232], [-38, 262, 1], [-36.5, 230], [-36.5, 200], [-32, 184], [-18, 171], [-31, 176]], rim);

  // head: tipped forward, so the crown sits low and the nape shows long
  const hx = 2.5, hy = 150.5;
  const H = pts => pts.map(([a, b, c]) => [x + hx + a, hy + b, c]);
  const h = (pts, fill, op) => blob(H(pts), fill, op);
  const neck = B([[-8.5, 155], [11.5, 156], [10.5, 170], [1, 176], [-9, 170]], skin)
    + B([[4, 157], [11.5, 156], [10.5, 170], [3, 175], [6, 166]], skinS);
  const skull = h([[0, -18], [11, -15], [15.5, -4], [14.5, 7], [9, 14], [0, 16], [-9, 14], [-14.5, 7], [-15.5, -4], [-11, -15]], skin);
  const ears = h([[-14, 0], [-17, -.5], [-17.5, 4], [-15.5, 8.5], [-13, 7]], skin)
    + h([[14, 0], [17, -.5], [17.5, 4], [15.5, 8.5], [13, 7]], skinS);
  // turned-down collar
  const collar = B([[-13, 166, 1], [-6, 169.5], [1, 170.5], [9, 169], [15, 165.5, 1], [21, 174, 1], [11, 177.5], [1, 179], [-9, 177.5], [-19, 174, 1]], mix(coat, C.rim, .1))
    + B([[1, 170.5], [9, 169], [15, 165.5, 1], [21, 174, 1], [11, 177.5], [1, 179, 1]], coat)
    + B([[-19, 174, 1], [-9, 177.5], [1, 179], [11, 177.5], [21, 174, 1], [12, 180.5], [1, 182], [-10, 180.5]], leg);
  const curls = (cy, rx, ry, count, amp) => {
    const pts = [];
    for (let i = 0; i < count; i++) {
      const a = i / count * Math.PI * 2, k = i % 2 ? 1 + amp : 1 - amp * .4;
      pts.push([Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
    }
    return pts;
  };
  const flecks = (cy, rx, ry, count, size) => {
    let s = '';
    for (let i = 0; i < count; i++) {
      const a = i * 2.4, k = Math.sqrt((i + .5) / count), px = Math.cos(a) * rx * k, py = cy + Math.sin(a) * ry * k;
      s += L([[hx + px - size, hy + py + size * .3], [hx + px - size * .2, hy + py - size * .7], [hx + px + size, hy + py], [hx + px + size * .1, hy + py - size * .15]], px + py - cy < 0 ? hl : hd);
    }
    return s;
  };
  const crop = h([[0, -19.5], [12, -16.5], [16.5, -5], [15, 3], [12.5, 2], [11, 8], [6, 11], [1, 10], [-5, 11.5], [-11, 8], [-12.5, 2], [-15, 3], [-16.5, -5], [-12, -16.5]], hb)
    + h([[-15.5, -5], [-11, -15], [-1, -18.5], [4, -16], [-5, -13], [-11, -6], [-13, 0]], hl)
    + h([[6, -17], [14, -12], [16.5, -4], [15, 3], [12.5, 2], [11, 8], [5, 11], [10, 0], [11, -8]], hd);
  const shine = h([[-13, -8], [-8, -15], [0, -17], [-6, -12], [-10, -4]], skinL, .5);

  let behind = neck + skull + ears, hair = '';
  switch (hi) {
    case 1: // long, straight
      behind = neck;
      hair = h([[0, -20], [13, -17], [18, -4], [19, 12], [21, 30], [24, 47, 1], [12, 51], [0, 48], [-12, 51], [-23, 46, 1], [-21, 28], [-19, 10], [-18, -4], [-13, -17]], hb)
        + h([[-16, -4], [-11, -16], [0, -18.5], [-6, -10], [-10, 6], [-12, 28], [-14, 48], [-19, 45], [-17, 22]], hl)
        + h([[7, -17], [16, -9], [19, 10], [21, 30], [24, 47, 1], [13, 50], [12, 28], [13, 8]], hd)
        + h([[0, -18], [1.5, 6], [3, 47], [.5, 47], [-.5, 8]], hd, .7);
      break;
    case 2: // tied back
      hair = crop + h([[-7, 3], [0, -1], [9, 3], [10, 11], [2, 16], [-7, 12]], hd)
        + h([[-6, 4], [0, 1], [6, 4], [1, 6], [-4, 10]], hl) + h([[-3, -17], [1, -8], [1, -1], [-2, -8]], hd);
      break;
    case 3: // curls
      hair = h(curls(-2, 18.5, 18, 22, .07), hb) + flecks(-2, 16, 15, 30, 3.6);
      break;
    case 4: // tight coils
      hair = h(curls(-3.5, 16.5, 16, 34, .025), hb) + h([[-14, -8], [-8, -17], [2, -18.5], [-4, -13], [-10, -6]], hl) + flecks(-3.5, 14, 13, 24, 1.8);
      break;
    case 5: // shaved
      hair = h([[0, -18.3], [11, -15.5], [15.7, -4], [14, 5], [8, 10], [0, 8], [-8, 10], [-14, 5], [-15.7, -4], [-11, -15.5]], mix(hb, skin, .55))
        + h([[6, -16], [14, -10], [15.7, -2], [13, 7], [9, 2], [11, -8]], mix(hb, skinS, .45)) + shine;
      break;
    case 7: { // headscarf
      const [sb, sl, sd] = cloth.scarf;
      behind = '';
      hair = h([[0, -21], [13, -17.5], [18.5, -6], [18, 8], [20, 18], [32, 27], [35, 35, 1], [18, 39], [2, 60, 1], [-15, 41], [-35, 36, 1], [-32, 27], [-20, 18], [-18, 8], [-18.5, -6], [-13, -17.5]], sb)
        + h([[-16.5, -6], [-11, -16.5], [0, -19.5], [-8, -11], [-12, 3], [-13, 16], [-22, 25], [-31, 32], [-29, 25], [-18, 15], [-16, 5]], sl)
        + h([[7, -19], [17.5, -8], [18, 8], [20, 18], [32, 27], [35, 35, 1], [18, 39, 1], [2, 60, 1], [9, 40], [11, 22], [12, 2]], sd)
        // where it is gathered at the nape, and the folds falling from there
        + h([[-14, 13], [-4, 18], [2, 19], [14, 12], [6, 22], [-3, 23]], sd)
        + h([[-1, 21], [-14, 38], [-10, 39]], sd) + h([[2, 22], [2, 56], [-1.5, 40]], sd);
      break;
    }
    case 8: // bob
      behind = neck;
      hair = h([[0, -20], [13, -16.5], [19, -3], [20, 11], [21.5, 20, 1], [9, 18], [0, 20], [-10, 18], [-21.5, 20, 1], [-20, 10], [-19, -3], [-13, -16.5]], hb)
        + h([[-17, -3], [-12, -15], [-1, -18.5], [-8, -11], [-13, 2], [-15, 17], [-19, 18], [-18, 4]], hl)
        + h([[7, -18], [17, -9], [20, 10], [21.5, 20, 1], [12, 18], [13, 2]], hd)
        + h([[-1, -17], [1, 0], [1.5, 19], [-.5, 19], [-1, 2]], hd, .7);
      break;
    case 9: // rounded afro
      hair = h(curls(-5, 25, 23, 32, .035), hb) + h([[-22, -9], [-16, -22], [-3, -27], [8, -25], [-4, -21], [-14, -13], [-18, -2]], hl)
        + h([[23, -8], [22, 6], [12, 15], [0, 17], [12, 8], [17, -3]], hd) + flecks(-5, 21, 19, 26, 3);
      break;
    default: // short crop (side parting, or receding while still young)
      hair = crop + (hi === 6 ? h([[-5, -14], [1, -16], [6, -12], [1, -9]], mix(hb, skin, .35)) : h([[-7, -18], [-5, -10], [-8, -2], [-9, -11]], hd));
  }
  // light catching the near edge of the head
  const edge = hi === 9 ? 25 : hi === 7 ? 18.5 : 16.5;
  const halo = h([[-edge + 2, -11], [-edge, -2], [-edge + 1, 5], [-edge + 2.5, -3], [-edge + 7, -13]], mix(hi === 7 ? cloth.scarf[1] : hb, C.rim, .5), .8);
  // long hair and scarf fall over the collar
  const over = hi === 1 || hi === 7 || hi === 8;
  // the head leans a little towards the stones
  const lean = part => `<g transform="rotate(7 ${x} ${hy + 20})">${part}</g>`;
  const all = over ? lean(behind) + collar + lean(hair + halo) : lean(behind + hair + halo) + collar;
  return `<g transform="translate(${n(x * -.08)} -25.6) scale(1.08)">${o + all}</g>`;
}

export function graves({ look, stones, seed } = {}) {
  const key = String(seed == null ? 0 : seed);
  let a = 2166136261;
  for (let i = 0; i < key.length; i++) a = Math.imul(a ^ key.charCodeAt(i), 16777619);
  const rnd = () => {
    a = a + 0x6d2b79f5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  // a small whole number picks the light directly
  const num = Number(seed);
  const C = LIGHT[Number.isInteger(num) ? ((num % 5) + 5) % 5 : Math.floor(rnd() * 5)];
  const list = (Array.isArray(stones) ? stones : []).slice(0, 2);
  const between = (lo, hi) => lo + rnd() * (hi - lo);

  // sky
  let o = shape('M0 0H400V320H0Z', C.sky[0]);
  [[48, 40], [92, 86], [134, 130]].forEach(([l, r], i) => {
    const m = between(-14, 10);
    o += shape(`M0 ${l}Q200 ${n((l + r) / 2 + m)} 400 ${r}V320H0Z`, C.sky[i + 1]);
  });
  const px = between(222, 272), py = between(46, 62);
  if (C.sun) {
    const sx = between(52, 110), sy = between(46, 84);
    o += `<circle cx="${n(sx)}" cy="${n(sy)}" r="21" fill="${C.sun}" opacity=".25"/><circle cx="${n(sx)}" cy="${n(sy)}" r="14" fill="${C.sun}"/>`;
  }
  for (let i = 0; i < 3; i++) {
    const cx = between(20, 360), cy = between(18, 70) + i * 10, w = between(30, 64);
    o += shape(`M${n(cx - w)} ${n(cy)}q${n(w * .6)} -6 ${n(w)} -3q${n(w * .4)} -4 ${n(w)} 3q${n(-w)} 4 ${n(-w * 2)} 0z`, C.sky[3], .6);
  }

  // the mountain
  const raw = PEAKS[Math.floor(rnd() * PEAKS.length)];
  const pts = raw.map(([dx, dy]) => [px + dx, py + dy * 1.08]);
  const top = raw.findIndex(p => !p[1]);
  const at = i => pts[Math.max(0, Math.min(pts.length - 1, i))];
  const T = pts[top];
  o += poly([...pts, [px + 160, 200], [px - 160, 200]], C.peak[0]);
  // shadow side, split down the summit ridge
  o += poly([T, ...pts.slice(top + 1), [px + 150, 200], [px + 22, 200], [px + 4, py + 92], [px + 16, py + 66], [px - 2, py + 40], [px + 7, py + 22]], C.peak[1]);
  o += poly([at(top - 2), [at(top - 2)[0] + 6, at(top - 2)[1] + 26], [at(top - 2)[0] - 4, at(top - 2)[1] + 58], [at(top - 2)[0] + 24, at(top - 2)[1] + 30], [at(top - 1)[0] + 5, at(top - 1)[1] + 16]], C.peak[1], .7);
  // snow
  const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const L1 = lerp(at(top - 1), at(top - 2), .45), R1 = lerp(at(top + 1), at(top + 2), .5);
  o += poly([T, at(top - 1), L1, [px - 12, L1[1] - 5], [px - 11, py + 40], [px - 3, py + 25], [px + 3, py + 36], [px + 7, py + 22]], C.peak[2]);
  o += poly([T, at(top + 1), R1, [px + 16, R1[1] - 9], [px + 14, py + 34], [px + 7, py + 22]], mix(C.peak[2], C.peak[1], .45));

  // hills
  const ridge = (y, amp, fill, step) => {
    let d = `M0 ${n(y + between(-amp, amp))}`;
    for (let x = step; x <= 400 + step - 1; x += step) d += `Q${n(x - step / 2)} ${n(y + between(-amp * 1.6, amp))} ${Math.min(x, 400)} ${n(y + between(-amp, amp * .5))}`;
    return shape(d + 'V320H0Z', fill);
  };
  o += ridge(152, 10, C.far, 80) + ridge(172, 9, C.mid, 100);
  o += ridge(188, 5, C.grass[0], 100);

  // tree at the left edge: a yew, or a bare one
  if (rnd() < .55) {
    o += poly([[18, 214], [23, 170], [33, 170], [40, 214]], C.tree[0])
      + blob([[-16, 184], [-10, 150], [-2, 140], [-4, 118], [14, 108], [16, 90], [34, 86], [44, 104], [58, 112], [54, 132], [68, 148], [60, 170], [66, 186], [46, 190], [30, 182], [14, 192]], C.tree[0])
      + blob([[-6, 136], [2, 118], [17, 112], [19, 94], [32, 90], [40, 104], [28, 108], [24, 124], [8, 128]], C.tree[1])
      + blob([[-12, 176], [-6, 154], [10, 150], [22, 138], [34, 146], [18, 156], [12, 170]], C.tree[1])
      + blob([[32, 130], [48, 118], [52, 132], [62, 146], [46, 146], [34, 142]], C.tree[1]);
  } else {
    let d = 'M18 214Q27 178 24 140Q23 112 27 84L30 84Q31 114 32 136Q37 176 40 214Z';
    for (const [x0, y0, x1, y1, w] of [[26, 160, -6, 116, 4], [31, 146, 66, 104, 4], [26, 122, 4, 84, 3], [29, 112, 50, 66, 3], [28, 96, 14, 54, 2]]) {
      d += `M${x0 - w / 2} ${y0}Q${(x0 + x1) / 2 - 3} ${(y0 + y1) / 2 + 8} ${x1} ${y1}Q${(x0 + x1) / 2 + 2} ${(y0 + y1) / 2 + 8} ${x0 + w / 2} ${y0 + 6}Z`;
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + 5, s = x1 > x0 ? 1 : -1;
      d += `M${mx} ${my}q${s * 3} -12 ${s * 15} -19q${-s * 9} 10 ${-s * 12} 20zM${mx + s * 5} ${my - 6}q${-s * 5} -14 ${-s * 3} -25q${s * 1} 13 ${s * 6} 22z`;
    }
    o += shape(d, C.tree[0]);
  }

  // dry stone wall
  const wy = x => 196 + (x - 200) * .018 + Math.sin(x / 47) * 1.5;
  o += poly([[0, wy(0)], [100, wy(100)], [200, wy(200)], [300, wy(300)], [400, wy(400)], [400, wy(400) + 24], [0, wy(0) + 24]], C.wall[0]);
  let caps = '', faces = '';
  const i0 = v => Math.round(v);
  for (let x = -4; x < 402;) {
    const w = i0(between(11, 18)), y = i0(wy(x));
    caps += `M${x} ${y + 1}l2 -${i0(between(4, 6))}l${w - 5} -1l2 6z`;
    if (rnd() < .7) faces += `M${x + i0(between(-4, 4))} ${y + (rnd() < .5 ? 6 : 13)}h${w - 4}l1 4h-${w - 3}z`;
    x += w;
  }
  o += shape(caps, C.wall[1]) + shape(faces, C.wall[1], .55);

  // churchyard grass
  o += shape(`M0 ${n(wy(0) + 21)}Q120 ${n(wy(120) + 16)} 230 ${n(wy(230) + 22)}T400 ${n(wy(400) + 20)}V320H0Z`, C.grass[1]);
  o += shape(`M0 262Q90 246 190 268T400 258V320H0Z`, C.grass[0]);
  o += shape(`M0 304Q140 288 260 308T400 300V320H0Z`, C.grass[2]);
  const tuft = (x, y, s, fill) => poly([[x - 5 * s, y], [x - 4 * s, y - 5 * s], [x - 1.5 * s, y - 2 * s], [x, y - 8 * s], [x + 1.5 * s, y - 2 * s], [x + 5 * s, y - 6 * s], [x + 5 * s, y]], fill);
  for (let i = 0; i < 11; i++) o += tuft(between(130, 398), between(284, 318), between(.6, 1.1), i % 3 ? C.grass[2] : C.grass[1]);

  // the graves
  const two = list.length > 1;
  const spots = two ? [[199, 266, 104, 112, 1], [311, 262, 104, 112, -1]] : [[236, 268, 122, 120, rnd() < .5 ? 1 : -1]];
  const variant = Math.floor(rnd() * 2);
  list.forEach((s, i) => {
    const [x, base, w, h, turn] = spots[i];
    // grass mound, or earth still turned
    const earth = mix('#6b4c3a', C.grass[2], .25);
    o += shape(`M${x - w * .36} ${base + 2}h${w * .72}C${x + w * .5} ${base + 12} ${x + w * .48} ${base + 36} ${x} ${base + 37}C${x - w * .48} ${base + 36} ${x - w * .5} ${base + 12} ${x - w * .36} ${base + 2}z`, earth)
      + blob([[x - w * .3, base + 9], [x - w * .06, base + 5], [x + w * .18, base + 8], [x, base + 16], [x - w * .14, base + 31], [x - w * .32, base + 24]], mix(earth, C.rim, .22));
    for (let k = 0; k < 6; k++) {
      const cx = x + between(-.34, .38) * w, cy = base + between(10, 32);
      o += poly([[cx - 3, cy + 1], [cx - 1, cy - 2], [cx + 3, cy], [cx + 1, cy + 2]], k % 2 ? mix(earth, C.rim, .3) : mix(earth, '#000000', .3));
    }
    for (const dx of [-.44, -.2, .27, .45]) o += tuft(x + dx * w, base + (Math.abs(dx) > .3 ? 30 : 38), .7, C.grass[1]);
    o += headstone(s, x, base, w, h, turn, C, variant);
    for (let k = 0; k < 4; k++) o += tuft(x - w / 2 + k * w / 3 + between(-6, 6), base + between(1, 4), between(.5, .8), C.grass[k % 2 ? 1 : 2]);
  });

  // one bunch of fresh flowers
  if (list.length) {
    const fx = two ? 252 : 232, fy = 287;
    o += poly([[fx - 22, fy + 8], [fx - 2, fy - 3], [fx + 4, fy + 2], [fx - 20, fy + 11]], '#3f5a3a');
    o += poly([[fx - 6, fy - 2], [fx + 10, fy - 12], [fx + 16, fy - 2], [fx + 20, fy + 9], [fx + 2, fy + 8]], '#4f7048');
    const petal = ['#f3ead7', '#e0b04a', '#d98a7a', '#f3ead7', '#a99bc4'][Math.floor(rnd() * 5)];
    [[2, -6], [11, -8], [8, 1], [17, -1], [1, 3], [14, 7]].forEach(([dx, dy], i) => {
      const x = fx + dx, y = fy + dy, c = i % 3 === 2 ? '#f3ead7' : petal;
      o += blob([[x - 4, y], [x - 2, y - 3], [x + 2, y - 3.4], [x + 4, y], [x + 2, y + 2.6], [x - 2, y + 2.6]], c)
        + poly([[x - 1.2, y - .6], [x + 1.4, y - 1], [x + .6, y + 1]], '#8a6a2c');
    });
    o += poly([[fx - 13, fy + 2], [fx - 9, fy], [fx - 6, fy + 7], [fx - 10, fy + 8]], '#b5482a');
  }

  o += figure(look || {}, C, rnd);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 320">${o}</svg>`;
}
