// Portraits as flat-plane printed posters. One light, upper left. The head is turned
// a little to the light, so the right-hand (shadow) side shows more.
// portrait(look, age) -> SVG string, 200 x 240. Pure; no ids.

// [base, light, shade, deep, upper lip, lower lip]
const SKIN = [
  ['#efd0ba', '#f8e3d0', '#d6a692', '#9c6558', '#ad6a63', '#c9877d'],
  ['#e6b999', '#f2d0b3', '#c58d74', '#8c5646', '#a45c52', '#bf776a'],
  ['#d3a47a', '#e4bc92', '#af7c5b', '#774b38', '#975446', '#af6c58'],
  ['#bd8760', '#d2a176', '#976348', '#633b2c', '#84463a', '#9e5c4a'],
  ['#9f6b48', '#b9835a', '#7b4c37', '#4d2c22', '#713a33', '#8c5045'],
  ['#825438', '#9d6b48', '#623a2a', '#3b211b', '#5e302c', '#7a453b'],
  ['#6a4331', '#8e6046', '#4a2b22', '#271412', '#4c2423', '#73403a'],
  ['#52342a', '#7a5241', '#37211d', '#180d0d', '#391a1c', '#63353a'],
];
// [base, light, dark]
const HAIR = [
  ['#252129', '#3d3843', '#17141b'], ['#3d2b23', '#59403300', '#281b18'],
  ['#684430', '#875d3e', '#482d22'], ['#8b4127', '#ad5b33', '#612b1e'],
  ['#977242', '#b8925a', '#6e5131'], ['#c49f5e', '#ddc083', '#977746'],
];
HAIR[1][1] = '#594033';

// face: t temple, c cheek, j jaw half-width, jy jaw height, k chin half-width, b chin bottom,
// bone = cheekbone strength, nk neck half-width
const FACE = [
  { t: 43, c: 45, j: 38, jy: 144, k: 18, b: 167, bone: .5, nk: 30.5 }, // oval
  { t: 40, c: 41, j: 35.5, jy: 149, k: 17, b: 175, bone: .6, nk: 28.5 }, // long, narrow
  { t: 45, c: 49, j: 43, jy: 143, k: 21, b: 163, bone: .1, nk: 33.5 }, // round
  { t: 45, c: 47, j: 44, jy: 148, k: 24, b: 166, bone: .4, nk: 34.5 }, // square
  { t: 47, c: 46, j: 36, jy: 141, k: 16.5, b: 167, bone: .5, nk: 29 }, // heart
  { t: 41, c: 48, j: 37, jy: 143, k: 17, b: 169, bone: .8, nk: 30 }, // high cheekbones
  { t: 45, c: 49, j: 45.5, jy: 150, k: 24, b: 171, bone: .3, nk: 37 }, // broad, heavy jaw
  { t: 43, c: 43.5, j: 36, jy: 140, k: 17, b: 159, bone: .2, nk: 28.5 }, // small, short
  { t: 43, c: 44, j: 40.5, jy: 153, k: 21, b: 175, bone: .7, nk: 32 }, // long, strong
  { t: 47, c: 50, j: 43, jy: 141, k: 21, b: 160, bone: .5, nk: 33.5 }, // wide, short
];

// eyes: w half-width, u upper opening, l lower, tilt (outer corner lift), cr crease height
// (0 = no fold), hood, sp centre offset; brow: by height, arch, bt thickness, btl tilt
const EYES = [
  { w: 9.4, u: 4.1, l: 2.9, tilt: .8, cr: 3.4, hood: 0, sp: 19, by: 10, arch: 2.4, bt: 3, btl: 0, iris: '#5b7896' },
  { w: 9, u: 3.2, l: 2.4, tilt: 2.3, cr: 0, hood: 0, sp: 19.5, by: 11, arch: 1.6, bt: 2.5, btl: 1.5, iris: '#3f2a1f' },
  { w: 9.6, u: 4.9, l: 3.3, tilt: .2, cr: 4.4, hood: 0, sp: 19, by: 12, arch: 3.6, bt: 2, btl: 0, iris: '#6b7d55' },
  { w: 9.2, u: 3.4, l: 2.7, tilt: -.3, cr: 2.3, hood: 1, sp: 18.5, by: 8, arch: .6, bt: 3.8, btl: 0, iris: '#6d7f8c' },
  { w: 8.8, u: 3.9, l: 2.7, tilt: -1.9, cr: 3.2, hood: .5, sp: 19, by: 10.5, arch: 1.8, bt: 2.6, btl: -2, iris: '#6a4a2a' },
  { w: 10.6, u: 4.4, l: 2.8, tilt: 1.7, cr: 4, hood: 0, sp: 20, by: 10, arch: 3, bt: 3.2, btl: 1, iris: '#4a3222' },
  { w: 8, u: 3.2, l: 2.4, tilt: .4, cr: 2.6, hood: .6, sp: 17, by: 7.5, arch: .4, bt: 4.4, btl: .8, iris: '#49657f' },
  { w: 9.2, u: 3.7, l: 2.3, tilt: 1, cr: 0, hood: 0, sp: 21, by: 12.5, arch: 2.2, bt: 2.2, btl: 0, iris: '#35241c' },
  { w: 8.6, u: 4.6, l: 3.2, tilt: 0, cr: 5, hood: 0, sp: 17.5, by: 11, arch: 4, bt: 3, btl: -.8, iris: '#7a6236' },
  { w: 10, u: 3, l: 2.6, tilt: .6, cr: 2.2, hood: .8, sp: 20, by: 8.5, arch: 1.2, bt: 3, btl: -.6, iris: '#54705f' },
];

// nose: len (base offset), br bridge half-width, wing half-width, hump, up (tip turned up), tip size
const NOSE = [
  { len: 0, br: 3.6, wg: 9.5, hump: 0, up: 0, tip: 5 },
  { len: 5, br: 3, wg: 8.5, hump: 3.2, up: -2, tip: 4.4 }, // aquiline
  { len: -4, br: 3.2, wg: 8.5, hump: -1.8, up: 2.6, tip: 4.6 }, // short, turned up
  { len: -1, br: 5.6, wg: 14, hump: -.6, up: .5, tip: 6.8 }, // broad
  { len: 6, br: 2.5, wg: 7.5, hump: .3, up: 0, tip: 3.7 }, // long, fine
  { len: 1, br: 5, wg: 11.5, hump: 1.4, up: -1, tip: 6.4 }, // strong
  { len: -2, br: 4.6, wg: 11.5, hump: -1, up: 1, tip: 5.4 }, // low bridge
  { len: 2, br: 4.2, wg: 10, hump: 0, up: -2.6, tip: 5 }, // drooping tip
  { len: -3, br: 2.8, wg: 7.8, hump: -.4, up: 1.4, tip: 3.8 }, // small
  { len: 3, br: 4, wg: 12.5, hump: 2.4, up: -.4, tip: 6 }, // wide, high bridge
];

// mouth: w half-width, a upper lip, b lower lip, bow, c corner drop (+ down)
const MOUTH = [
  { w: 15, a: 4.2, b: 6, bow: 1.6, c: 0 },
  { w: 17.5, a: 2.4, b: 3.6, bow: .6, c: .3 }, // wide, thin
  { w: 13, a: 6, b: 8, bow: 2.2, c: 0 }, // small, full
  { w: 18, a: 6, b: 8.4, bow: 1.8, c: -.4 }, // wide, full
  { w: 11.5, a: 3, b: 4.6, bow: 1.2, c: 0 }, // small, thin
  { w: 15.5, a: 5.6, b: 5.4, bow: 3, c: -.6 }, // sharp bow
  { w: 15, a: 2.8, b: 7.6, bow: .8, c: 1 }, // full lower
  { w: 16.5, a: 4, b: 5, bow: .2, c: 1.8 }, // straight, down-turned
  { w: 13.5, a: 4.6, b: 5.2, bow: 2.6, c: -1.2 },
  { w: 19, a: 4, b: 6, bow: 1.4, c: -.8 },
];

const CLOTH = [
  ['#a8472d', '#c0603f', '#7f3322'], ['#56704a', '#6d875c', '#3e5337'],
  ['#31486a', '#43608a', '#22324c'], ['#bd8a36', '#d6a54e', '#916727'],
  ['#4d5a66', '#65737f', '#37414c'], ['#e3d8be', '#f1e9d4', '#bfb193'],
];
const BACK = ['#8ca6ae', '#cdb992', '#99a588', '#c2a097', '#8491ab', '#d9cba9', '#a9bcb4'];

// shared with graves.js, so the same person keeps the same colouring
export const SKINS = SKIN;
export const hairTones = (si, ci) => si > 4 && ci > 2 ? [HAIR[1], ['#2f2321', '#483532', '#1f1617'], HAIR[0]][ci - 3] : HAIR[ci];
export const clothOf = look => {
  const v = k => Math.abs(Math.trunc(Number((look || {})[k])) || 0);
  const coat = CLOTH[(v('face') + v('eyes') * 3 + v('mouth') + v('hairColour')) % CLOTH.length];
  return { coat: coat[0], scarf: CLOTH[(CLOTH.indexOf(coat) + 2 + v('nose') % 2) % CLOTH.length] };
};

const n = v => Math.round(v * 10) / 10;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => {
  const x = rgb(a), y = rgb(b);
  return '#' + x.map((v, i) => Math.round(lerp(v, y[i], t)).toString(16).padStart(2, '0')).join('');
};
const path = (d, fill, op = 1) =>
  op <= 0 ? '' : `<path fill="${fill}"${op < 1 ? ` opacity="${Math.round(op * 100) / 100}"` : ''} d="${d}"/>`;

// Catmull-Rom through points; a third value of 1 marks a sharp corner.
function curve(p, closed = true) {
  const N = p.length, at = i => closed ? p[(i + N) % N] : p[clamp(i, 0, N - 1)];
  let d = `M${n(p[0][0])} ${n(p[0][1])}`;
  for (let i = 0; i < (closed ? N : N - 1); i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), e = at(i + 2);
    const s = b[2] ? 0 : 1 / 6, t = c[2] ? 0 : 1 / 6;
    d += `C${n(b[0] + (c[0] - a[0]) * s)} ${n(b[1] + (c[1] - a[1]) * s)} ${n(c[0] - (e[0] - b[0]) * t)} ${n(c[1] - (e[1] - b[1]) * t)} ${n(c[0])} ${n(c[1])}`;
  }
  return d + (closed ? 'Z' : '');
}
const blob = (pts, fill, op) => path(curve(pts), fill, op);

// A sliver: along `a`, back along `b`.
const band = (a, b, fill, op) => {
  const r = b.slice().reverse();
  return path(curve(a, false) + 'L' + curve(r, false).slice(1) + 'Z', fill, op);
};

export function portrait(look, age) {
  const L = look || {};
  const pick = (v, len) => ((Math.trunc(Number(v)) || 0) % len + len) % len;
  const A = clamp(Number(age) || 30, 18, 100);
  const fi = pick(L.face, 10), ei = pick(L.eyes, 10), ni = pick(L.nose, 10), mi = pick(L.mouth, 10);
  const hi = pick(L.hair, 10), si = pick(L.skin, 8), ci = pick(L.hairColour, 6);
  const F = FACE[fi], E = EYES[ei], N = NOSE[ni], M = MOUTH[mi];
  const [base, light, shade, deep, lipU, lipL] = SKIN[si];
  const half = mix(base, shade, .5);

  const old = clamp((A - 29) / 49, 0, 1);       // folds
  const young = clamp((31 - A) / 10, 0, 1);     // fuller, smoother
  const sag = clamp((A - 55) / 35, 0, 1);       // soft jaw
  const grey = clamp((A - 44) / 31, 0, 1);
  const greyed = c => grey < .5 ? mix(c, '#8e8a8a', grey * 1.7) : mix(mix(c, '#8e8a8a', .85), '#e4dfd5', (grey - .5) * 2);
  // deep skin: the red and blond choices become dark browns and black
  const pal = hairTones(si, ci);
  const [hb, hl, hd] = pal.map((c, i) => grey ? mix(greyed(c), ['#000000', '#ffffff', '#3a3440'][i], grey * [0, .08, .14][i]) : c);
  const browC = mix(mix(pal[2], greyed(pal[2]), .65), base, ci > 3 && si < 5 ? .16 : .1);
  const brow = si > 3 ? mix(browC, '#140c0d', (si - 3) * .17) : browC;

  const seed = fi * 7 + ei * 13 + ni * 3 + mi * 11 + hi * 5 + si * 17 + ci;
  const cloth = CLOTH[(fi + ei * 3 + mi + ci) % CLOTH.length];
  let bg = BACK[(ni + mi * 3 + hi + ei) % BACK.length];
  if (grey > .5 && (hi !== 7)) bg = ['#7c94a0', '#8f9a7c', '#a8877f', '#717f9c'][seed % 4];

  // ---- head geometry ----
  const cx = 101;                // skull centre
  const fx = cx - 4;             // feature centre line (turned)
  const KL = .93, KR = 1.04;
  const jy = F.jy + sag * 3, jw = F.j + sag * 2.2 + young;
  const chk = F.c + young * 1.2;
  const sidePts = (s, k) => [
    [cx + s * F.t * k * .99, 78], [cx + s * F.t * k, 94], [cx + s * chk * k, 112 + (1 - F.bone) * 4],
    [cx + s * (lerp(chk, jw, .5 - F.bone * .1) + 1.2 - F.bone) * k, 129 + (1 - F.bone) * 2],
    [cx + s * (jw * k - 1.8), jy],
    [fx + s * lerp(F.k, jw, .45) * k + s * 1, lerp(jy, F.b, .74) + sag * 2],
    [fx + s * F.k * k, F.b - 2.5 + sag],
  ];
  const right = sidePts(1, KR), left = sidePts(-1, KL);
  const outline = [
    [cx, 40], [cx + F.t * .68, 47], [cx + F.t * .95, 62], ...right,
    [fx, F.b + sag * .5], ...left.slice().reverse(), [cx - F.t * .93, 62], [cx - F.t * .66, 47],
  ];
  // x of the outline at height y
  const edge = (pts, y) => {
    if (y <= pts[0][1]) return pts[0][0];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      if (y <= b[1]) return lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1] || 1));
    }
    return pts[pts.length - 1][0];
  };
  const RX = y => edge(right, y), LX = y => edge(left, y);

  const eyeY = 101;
  const noseY = 127 + N.len + (F.b - 167) * .3;
  const mouthY = noseY + 13.5 + (F.b - 167) * .18 + (M.a - 4) * .35;

  // ---- hair, in head-relative coordinates: u = -1..1 across the temples, y absolute ----
  const H = pts => pts.map(([u, y, c]) => [cx + u * (u < 0 ? F.t * .95 : F.t * 1.03), y, c]);
  const hp = (pts, fill, op) => blob(H(pts), fill, op);
  const thin = clamp((A - 50) / 40, 0, 1) * 4;  // hairline creeps back
  let back = '', front = '', ears = true;

  // a lumpy mass: an arc of small swells, then the given points back along the hairline
  const lumpy = (cy, rx, ry, a0, a1, step, amp, rest, fill) => {
    const o = [];
    for (let a = a0, i = 0; a <= a1; a += step, i++) {
      const r = a * Math.PI / 180, k = i % 2 ? 1 + amp * (1 + .5 * Math.sin(i * 2.3 + seed)) : 1 - amp * .35;
      o.push([cx + Math.cos(r) * F.t * rx * k, cy + Math.sin(r) * ry * k]);
    }
    return blob(o.concat(H(rest)), fill);
  };
  // a comma-shaped plane: one curl, or one lock catching the light
  const curl = (u, y, r, a, fill, op) => {
    const q = (d, k) => [cx + u * F.t + Math.cos((a + d) * Math.PI / 180) * r * k, y + Math.sin((a + d) * Math.PI / 180) * r * k];
    return blob([q(-85, 1), q(-40, 1.08), q(15, 1.05), q(75, .9), q(25, .55), q(-35, .55)], fill, op);
  };
  switch (hi) {
    case 0: // short, side parting
      back = hp([[-1.06, 100], [-1.14, 66], [-.8, 33], [0, 24], [.85, 32], [1.16, 66], [1.08, 102]], hd);
      front = hp([[-1.01, 99, 1], [-1.1, 66], [-.82, 36], [-.1, 25], [.72, 30], [1.12, 55], [1.08, 84], [1.01, 104, 1],
        [.93, 86], [.88, 70 - thin], [.5, 60 - thin], [-.1, 56 - thin], [-.5, 51 - thin, 1], [-.72, 62 - thin], [-.93, 76]], hb)
        + hp([[-.48, 50 - thin, 1], [-.2, 34], [.5, 31], [.98, 52], [.55, 45], [.05, 44]], hl)
        + hp([[-.5, 52 - thin, 1], [-.72, 36], [-.98, 55], [-.96, 76], [-.8, 60]], hd)
        + hp([[1.01, 104, 1], [.9, 78], [1.06, 64], [1.08, 86]], hd);
      break;
    case 1: // long, straight
      back = hp([[-.3, 30], [-1.05, 48], [-1.26, 90], [-1.3, 150], [-1.48, 205, 1], [-.7, 214], [0, 196], [.75, 216], [1.52, 204, 1], [1.34, 148], [1.3, 88], [1.04, 46], [.3, 29]], hd);
      front = hp([[-.3, 47 - thin, 1], [-.72, 60], [-.9, 88], [-.93, 120], [-.98, 150], [-1.08, 196, 1], [-1.38, 198, 1], [-1.22, 140], [-1.22, 80], [-.95, 40], [-.4, 27], [.1, 29]], hb)
        + hp([[-.3, 47 - thin, 1], [.2, 54], [.74, 70], [.94, 100], [.98, 140], [1.02, 198, 1], [1.42, 196, 1], [1.24, 140], [1.24, 78], [.98, 40], [.4, 26], [-.2, 29]], hb)
        + hp([[-.32, 45 - thin, 1], [-.8, 55], [-1.08, 86], [-1.08, 120], [-1.18, 80], [-.92, 42], [-.45, 32]], hl)
        + hp([[-.26, 44 - thin, 1], [.2, 35], [.75, 40], [1.05, 66], [.6, 51], [.15, 47]], hl)
        + hp([[.93, 100], [.98, 140], [1.01, 190], [1.14, 150], [1.08, 110]], hd);
      ears = false;
      break;
    case 2: // swept back into a bun
      back = hp([[.5, 34], [.72, 15], [1.18, 14], [1.44, 34], [1.36, 58], [1.02, 66], [.8, 50]], hd)
        + hp([[.7, 30], [.86, 19], [1.16, 19], [1.33, 34], [1.06, 30]], hb)
        + hp([[-1.04, 96], [-1.09, 62], [-.76, 34], [0, 28], [.8, 34], [1.12, 64], [1.08, 100]], hd);
      front = hp([[-.99, 96, 1], [-1.07, 64], [-.76, 37], [0, 28], [.76, 36], [1.1, 62], [1.06, 84], [1, 100, 1], [.93, 78], [.76, 62 - thin], [.3, 53 - thin], [-.2, 52 - thin], [-.7, 61 - thin], [-.92, 76]], hb)
        + hp([[-.84, 61 - thin, 1], [-.72, 40], [-.1, 32], [.56, 33], [.04, 40], [-.5, 47]], hl)
        + hp([[.1, 52 - thin, 1], [.5, 40], [1, 40], [.8, 48], [.45, 54]], hd)
        + hp([[1, 100, 1], [.92, 74], [.72, 60], [1.03, 66]], hd);
      break;
    case 3: { // curls
      back = lumpy(86, 1.22, 58, 140, 400, 11, .055, [[.9, 130], [-.9, 130]], hd);
      front = lumpy(76, 1.17, 47, 162, 378, 12, .055, [[.96, 90], [.9, 70 - thin], [.6, 62 - thin], [.35, 56 - thin], [.05, 61 - thin], [-.3, 54 - thin], [-.6, 62 - thin], [-.9, 69 - thin], [-.96, 90]], hb);
      const C = [[-.9, 55, 10, 200], [-.55, 39, 11, 240], [0, 34, 11, 265], [.52, 40, 10, 290], [-1.07, 76, 8, 180], [-.72, 60, 8, 220], [-.22, 49, 9, 250], [.25, 48, 8, 235], [-.4, 31, 7, 260], [.28, 27, 7, 245]];
      C.forEach(([u, y, r, a], i) => { front += curl(u, y + (y > 45 ? -thin / 2 : 0), r, a, hl, i > 6 ? .8 : 1) + curl(u + .09, y + 6, r * .75, a - 170, hd, .85); });
      [[.9, 57, 10, 20], [1.06, 80, 8, 60], [.7, 50, 8, 80], [-1.04, 92, 7, 120]].forEach(([u, y, r, a]) => { front += curl(u, y, r, a, hd); });
      break;
    }
    case 4: { // tight coils
      const o = lumpy(70, 1.17, 48, 162, 378, 6, .016, [[.97, 95], [.92, 74], [.8, 61 - thin], [.35, 55 - thin], [-.3, 55 - thin], [-.8, 61 - thin], [-.92, 74], [-.97, 95]], hb);
      back = lumpy(72, 1.18, 49, 165, 375, 6, .016, [[.9, 90], [-.9, 90]], hd);
      front = o + hp([[-1.04, 66], [-.86, 40], [-.45, 27], [0, 24], [-.1, 31], [-.5, 38], [-.8, 52]], hl, .85)
        + hp([[1.08, 90], [.96, 72], [.78, 59 - thin], [.62, 45], [.9, 40], [1.13, 62]], hd);
      for (let i = 0; i < 70; i++) {
        const u = -1.02 + (i * .618 % 1) * 2.04, y = 29 + (i * .381 % 1) * 36 + u * u * 16;
        if (y < 52 - thin + u * u * 22) front += curl(u, y, 2.6, i * 67 % 360, u + (y - 45) / 40 < 0 ? hl : hd, .8);
      }
      break;
    }
    case 5: // shaved
      front = hp([[-1.01, 99, 1], [-1.01, 72], [-.72, 47], [0, 38], [.74, 46], [1.03, 70], [1.02, 101, 1], [.9, 84], [.82, 65 - thin], [.35, 58 - thin], [-.35, 58 - thin], [-.82, 66 - thin], [-.91, 82]], mix(hb, base, .58))
        + hp([[1.02, 101, 1], [.84, 66 - thin], [.5, 45], [.82, 51], [1.03, 70]], mix(hb, shade, .45))
        + hp([[-.75, 56], [-.5, 44], [-.1, 41], [-.35, 47], [-.55, 55]], light, .35);
      break;
    case 6: { // receding: a full crop when young, gone back by 50
      const t = clamp((A - 35) / 15, 0, 1);
      back = hp([[-1.07, 104], [-1.13, 72], [-.9, 60], [0, 58], [.92, 60], [1.16, 72], [1.08, 106]], hd);
      // scalp first: rounded, and barer as the hair goes
      front = hp([[-.92, 60], [-.76, 45], [-.42, 38], [0, 36], [.44, 38], [.8, 45], [.95, 60], [.5, 58 - t * 11], [.1, 55 - t * 7], [-.5, 57 - t * 11]], mix(hb, base, .25 + t * .6))
        + (t < 1 ? hp([[-.86, 56], [-.74, 37], [0, 28], [.74, 38], [.9, 55], [.5, 58 - t * 13], [.1, 55 - t * 9], [-.5, 57 - t * 12]], hb, 1 - t) : '')
        + hp([[-.99, 101, 1], [-1.09, 76], [-1.02 - t * .02, 56 - t], [-.8, 44 + t * 3, 1], [-.72, 60], [-.84, 72], [-.9, 86]], hb)
        + hp([[1.01, 104, 1], [1.11, 78], [1.05, 55], [.82, 43 + t * 3, 1], [.73, 60], [.85, 73], [.9, 88]], hb)
        + hp([[.82, 43 + t * 3, 1], [1.04, 58], [1.09, 78], [.96, 66]], hd)
        + hp([[-.8, 44 + t * 3, 1], [-1, 58], [-1.05, 78], [-.9, 62]], hl)
        + (t < .5 ? hp([[-.66, 47], [-.3, 34], [.3, 34], [.72, 46], [.2, 42], [-.3, 44]], hl, 1 - t * 2) : '');
      break;
    }
    case 7: { // headscarf
      const sc = CLOTH[(CLOTH.indexOf(cloth) + 2 + ni % 2) % CLOTH.length];
      const y = F.b;
      const outer = H([[0, 23], [-.82, 33], [-1.17, 66], [-1.2, 110], [-1.16, 146], [-1.34, 180], [-1.52, 210], [-1.5, 246], [0, 248], [1.52, 246], [1.55, 210], [1.36, 176], [1.2, 146], [1.25, 110], [1.2, 66], [.84, 33]]);
      const hole = [[fx, 53 - thin * .4], [fx - F.t * .6, 61], [LX(82) + 4, 82], [LX(101) + 3.5, 101], [LX(122) + 3, 122], [LX(140) + 3, 140], [fx - F.k - 6, y], [fx, y + 6.5], [fx + F.k + 8, y], [RX(140) - 3, 140], [RX(122) - 3.5, 122], [RX(101) - 4, 101], [RX(82) - 5, 82], [fx + F.t * .64, 61]];
      const inner = (a, b, d) => hole.slice(a, b).map(p => [p[0] + (p[0] < fx ? -d : d), p[1]]);
      front = `<path fill="${sc[0]}" fill-rule="evenodd" d="${curve(outer)}${curve(hole)}"/>`
        // inner band at the face
        + band(hole.slice(0, 8), [[fx, 49 - thin * .4], ...inner(1, 7, 4), [fx, y + 10]], sc[2])
        + band([hole[0], ...hole.slice(7).reverse()], [[fx, 49 - thin * .4], ...inner(8, 14, 4).reverse(), [fx, y + 10]], sc[2])
        // light over the crown, shade down the far side
        + hp([[-1.08, 80], [-.98, 52], [-.6, 33], [0, 27], [.45, 31], [-.15, 35], [-.6, 46], [-.9, 66]], sc[1])
        + hp([[.84, 34], [1.19, 66], [1.24, 110], [1.19, 146], [1.34, 178], [1.08, 160], [1.02, 118], [1.08, 74]], sc[2])
        // wrap under the chin, falling over one shoulder
        + blob([[LX(138) - 3, 136], [fx - F.k - 6, y + 5], [fx, y + 13], [fx + F.k + 10, y + 5], [RX(134) + 4, 132], [RX(134) + 6, 150], [fx + 20, y + 20], [fx - 6, y + 24], [LX(146) - 6, 158]], sc[0])
        + band([[LX(138) - 3, 137], [fx - F.k - 6, y + 5], [fx, y + 13], [fx + F.k + 10, y + 5], [RX(134) + 4, 133]], [[LX(138) - 3, 141], [fx - F.k - 6, y + 11], [fx, y + 19], [fx + F.k + 10, y + 11], [RX(134) + 5, 138]], sc[1])
        + blob([[RX(136) + 6, 150], [fx + 20, y + 20], [fx - 6, y + 24], [LX(146) - 6, 158], [fx - 16, y + 34], [fx + 16, y + 32]], sc[2])
        + hp([[1.1, 156], [.4, y + 24], [-.35, y + 44], [-1.05, 242], [-.55, 242], [.2, y + 48], [1.22, 176]], sc[1], .75)
        + hp([[1.22, 176], [.5, y + 40], [.1, 242], [.65, 242], [.9, y + 40], [1.36, 190]], sc[2]);
      ears = false;
      break;
    }
    case 8: // bob with fringe
      back = hp([[0, 28], [-.9, 37], [-1.28, 80], [-1.34, 130], [-1.26, 160, 1], [-.6, 152], [.6, 153], [1.32, 160, 1], [1.4, 128], [1.32, 78], [.92, 36]], hd);
      front = hp([[-.9, 76, 1], [-.93, 104], [-.9, 132], [-.74, 156, 1], [-1.2, 158, 1], [-1.27, 118], [-1.2, 70], [-.86, 38], [-.1, 28], [.8, 34], [1.22, 68], [1.33, 118], [1.28, 158, 1], [.8, 156, 1], [.96, 132], [.98, 104], [.92, 78, 1], [.62, 74], [.1, 70 - thin], [-.4, 73 - thin]], hb)
        + hp([[-1.02, 72], [-.8, 45], [-.15, 35], [.5, 38], [-.1, 45], [-.62, 57]], hl)
        + hp([[-1.17, 88], [-1.14, 124], [-1.04, 152], [-1.01, 118], [-1.04, 86]], hl)
        + hp([[.92, 78, 1], [1.04, 104], [1.05, 132], [.9, 155], [1.24, 156], [1.24, 110], [1.14, 78]], hd)
        + hp([[.2, 70 - thin], [.55, 50], [.9, 48], [.72, 58], [.62, 74]], hd);
      ears = false;
      break;
    case 9: { // rounded afro
      back = lumpy(73, 1.6, 64, 0, 360, 8, .026, [], hd);
      front = lumpy(71, 1.55, 61, 153, 387, 8, .026, [[.98, 98], [.93, 76], [.78, 61 - thin], [.42, 55 - thin], [0, 52 - thin], [-.42, 55 - thin], [-.78, 61 - thin], [-.93, 76], [-.98, 98]], hb)
        + hp([[-1.44, 72], [-1.24, 35], [-.7, 15], [0, 11], [.4, 17], [-.2, 25], [-.76, 40], [-1.13, 60]], hl)
        + hp([[1.47, 68], [1.33, 101], [1, 102], [1.1, 70], [.9, 48], [.5, 35], [1.1, 33]], hd);
      for (let i = 0; i < 44; i++) {
        const u = -1.36 + (i * .618 % 1) * 2.72, y = 18 + (i * .381 % 1) * 70;
        const inside = u * u / 2 + (y - 71) * (y - 71) / 3100 < 1;
        if (inside && (y < 49 - thin + u * u * 14 || Math.abs(u) > 1.08)) front += curl(u, y, 3.4, i * 67 % 360, u + (y - 45) / 40 < 0 ? hl : hd, .5);
      }
      ears = false;
      break;
    }
  }

  // ---- shoulders, neck, clothes ----
  const nk = F.nk, ct = cloth;
  const style = (fi + ni * 3 + hi) % 4; // 0 collar, 1 crew, 2 roll neck, 3 jacket
  const broad = (F.nk - 31) * 1.2;
  const shoulders = blob([[-2, 244, 1], [6 - broad / 2, 212], [40 - broad, 194], [cx - nk - 3, 180], [cx, 188], [cx + nk + 3, 179], [164 + broad, 193], [196 + broad / 2, 212], [204, 244, 1]], ct[0])
    + blob([[cx + nk + 3, 179], [164 + broad, 193], [196 + broad / 2, 212], [204, 244, 1], [158, 244, 1], [156, 214], [138, 190]], ct[2])
    + blob([[cx - nk - 3, 180], [40 - broad, 194], [6 - broad / 2, 212], [20, 211], [48 - broad / 2, 199], [cx - nk, 188]], ct[1]);
  const neck = blob([[cx - nk + 2, 120, 1], [cx - nk + 1, 158], [cx - nk - 3, 182], [cx - 10, 201], [cx + 2, 206], [cx + 14, 199], [cx + nk + 4, 181], [cx + nk - 1, 156], [cx + nk - 1, 120, 1]], base)
    // shadow of the jaw
    + blob([[cx - nk + 2, 130, 1], [cx + nk - 1, 130, 1], [cx + nk - 1, 156], [cx + nk + 2, 174], [cx + 12, F.b + 12], [fx - 1, F.b + 11], [cx - nk + 2, jy + 6]], shade)
    + blob([[cx + nk - 1, 128, 1], [cx + nk - 1, 156], [cx + nk + 4, 181], [cx + 14, 197], [cx + 13, 180], [cx + nk - 8, 156]], shade)
    + blob([[fx + 2, F.b - 6], [cx + nk - 2, jy - 2], [cx + nk - 3, jy + 14], [fx + 8, F.b + 5]], deep, .35);
  let collar = '';
  if (style === 1) collar = band([[cx - nk - 4, 180], [cx - 10, 199], [cx + 2, 204], [cx + 14, 198], [cx + nk + 5, 179]], [[cx - nk - 10, 184], [cx - 14, 208], [cx + 2, 214], [cx + 18, 207], [cx + nk + 11, 183]], ct[1]);
  else if (style === 2) collar = blob([[cx - nk - 2, 170, 1], [cx - 10, 181], [cx + 2, 183], [cx + 14, 179], [cx + nk + 3, 169, 1], [cx + nk + 9, 189], [cx + 16, 205], [cx, 209], [cx - 16, 204], [cx - nk - 8, 190]], ct[1])
    + blob([[cx + 4, 183], [cx + nk + 3, 169, 1], [cx + nk + 9, 189], [cx + 16, 205], [cx + 2, 209], [cx + 12, 196]], ct[0])
    + band([[cx - nk - 5, 180], [cx - 9, 193], [cx + 5, 195], [cx + nk + 6, 179]], [[cx - nk - 5, 182], [cx - 9, 196], [cx + 5, 198], [cx + nk + 6, 181]], ct[2]);
  else {
    const open = style === 3 ? CLOTH[(CLOTH.indexOf(ct) + 3) % CLOTH.length] : null;
    if (open) collar += path(`M${cx - nk + 2} 188L${cx + 2} 231L${cx + nk} 187L${cx + 14} 199L${cx + 2} 206L${cx - 10} 201Z`, open[0])
      + path(`M${cx + 2} 231L${cx + nk} 187L${cx + 14} 199L${cx + 2} 206Z`, open[2]) + path(`M${cx + 1} 230h2.4v14h-2.4z`, ct[2]);
    else collar += path(`M${cx - 11} 198L${cx + 2} 206L${cx + 15} 197L${cx + 5} 221Z`, base) + path(`M${cx + 2} 206L${cx + 15} 197L${cx + 5} 221Z`, shade)
      + path(`M${cx + 4} 221h2v23h-2z`, ct[2]);
    collar += path(`M${cx - nk - 2} 177L${cx - 8} 200L${cx + 4} 219L${cx - 19} 214L${cx - 25} 205L${cx - 18} 203L${cx - nk - 13} 189Z`, ct[1])
      + path(`M${cx + nk + 3} 176L${cx + 13} 199L${cx + 4} 219L${cx + 25} 212L${cx + 30} 202L${cx + 23} 201L${cx + nk + 14} 187Z`, ct[0])
      + path(`M${cx + 4} 219L${cx + 25} 212L${cx + 30} 202L${cx + 31} 209L${cx + 26} 217L${cx + 8} 224Z`, ct[2]);
  }

  // ---- ears ----
  let ear = '';
  if (ears) {
    const ey = 97, xr = RX(108) - 3, xl = LX(108) + 2, len = 30 + old * 3;
    ear = blob([[xr, ey + 3], [xr + 7, ey - 2], [xr + 12, ey + 4], [xr + 9, ey + 18], [xr + 4, ey + len - 1], [xr - 1, ey + len - 4]], half)
      + blob([[xr + 3, ey + 4], [xr + 8, ey + 2], [xr + 9, ey + 9], [xr + 5, ey + 20], [xr + 2, ey + 21], [xr + 4, ey + 14], [xr + 5, ey + 8]], shade)
      + blob([[xr + 2, ey + 13], [xr + 5, ey + 16], [xr + 3, ey + 20], [xr + 1, ey + 18]], deep, .6)
      + blob([[xl, ey + 3], [xl - 5, ey + 1], [xl - 7, ey + 7], [xl - 4, ey + 21], [xl + 1, ey + len - 4]], base)
      + blob([[xl, ey + 7], [xl - 4, ey + 6], [xl - 4, ey + 13], [xl - 1, ey + 20]], shade);
  }

  // ---- face planes ----
  let f = blob(outline, base);

  // shadow side: temple, under the cheekbone, jaw, round to the chin
  const b = F.bone * (1 - young * .8);
  const ys = [F.b - 2.5, lerp(jy, F.b, .6), jy, 128, 112, 94, 78];
  const outer = ys.map(y => [RX(y), y]);
  f += blob([...outer, [cx + F.t * .95, 62],
    [cx + F.t * .68, 64], [fx + 35, 86], [fx + 33, 104], [lerp(fx + 31, fx + 37, b), 113],
    [fx + lerp(31, 22, b), lerp(126, 129, b)], [fx + lerp(29, 23, b), 141], [fx + F.k + 6, F.b - 11], [fx + F.k * .5, F.b - 1]], half);
  f += blob([[RX(82), 82], [RX(94), 94], [RX(112), 112], [RX(128), 128], [RX(jy), jy], [RX(lerp(jy, F.b, .6)), lerp(jy, F.b, .6)], [fx + F.k * KR, F.b - 2.5],
    [fx + F.k + 5, F.b - 7], [RX(jy) - 10, jy - 3], [lerp(RX(128) - 7, fx + 27, b * .7), 127], [RX(110) - 5, 108], [RX(94) - 7, 92]], shade, .8);
  // cheekbone catch and hollow
  f += blob([[fx + 19, 113], [fx + 30, 109], [RX(110) - 4, 108], [fx + 32, 116], [fx + 23, 118]], base, b);
  f += blob([[RX(124) - 4, 120], [fx + 31, 127], [fx + 21, 140], [fx + 30, 137], [RX(134) - 5, 133]], shade, b * .65);
  // far edge turning away
  f += blob([[LX(72), 72], [LX(94), 94], [LX(112), 112], [LX(129), 129], [LX(jy), jy], [LX(jy) + 5, jy - 2], [LX(126) + 4, 125], [LX(110) + 3, 109], [LX(92) + 5, 92], [LX(74) + 4, 74]], half, .75);

  // light: forehead, cheekbone, chin
  f += blob([[fx - 30, 80], [fx - 25, 64], [fx - 6, 57], [fx + 12, 61], [fx + 5, 72], [fx - 6, 80], [fx - 8, 87], [fx - 20, 84]], light, .75);
  f += blob([[LX(112) + 4, 110], [fx - 25, 111], [fx - 13, 115], [fx - 14, 121], [fx - 24, 128], [LX(126) + 5, 124]], light, .8);
  f += blob([[fx - F.k * .6 - 2, F.b - 11], [fx - 1, F.b - 13], [fx + F.k * .4, F.b - 10], [fx - 2, F.b - 6]], light, .8);
  f += blob([[LX(jy - 3) + 4, jy - 4], [fx - 22, 140], [fx - F.k - 5, F.b - 10], [fx - F.k - 2, F.b - 4], [LX(jy + 5) + 3, jy + 5]], half, .35 + b * .2);
  // under the jaw line
  f += blob([[fx + F.k * KR, F.b - 2.5], [fx, F.b], [fx - F.k * KL, F.b - 2.5], [fx, F.b - 4.5]], half, .7);

  // ---- eyes and brows ----
  let eyes = '';
  const u = (E.u - 3.8) * 1.25 + 3.8 - old * .6, l = E.l;
  const white = mix('#e6ded4', base, si > 4 ? .42 : .24);
  const irisC = si >= 3 ? (ei % 2 ? '#2e1d15' : '#3c271a') : ci === 0 && si === 2 ? '#3f2a1f' : E.iris;
  const lash = mix(deep, '#1a1115', .55);
  for (const s of [-1, 1]) {
    const k = s < 0 ? .93 : 1, w = ((E.w - 9.2) * 1.25 + 9.2) * k;
    const ex = fx + s * E.sp * (s < 0 ? .93 : 1.02);
    const P = (dx, dy) => [ex + s * dx, eyeY + dy];
    const inner = P(-w, .9 + E.tilt * .25), outerC = P(w, -E.tilt * .75 + old * .8);
    const top = [inner, P(-w * .48, -u * .82), P(w * .08, -u), P(w * .6, -u * .74 - E.tilt * .35), outerC];
    const bot = [inner, P(-w * .45, l * .82), P(w * .1, l), P(w * .64, l * .6 - E.tilt * .3), outerC];
    const yAt = (pts, x) => {
      const q = s < 0 ? pts.slice().reverse() : pts;
      return edge(q.map(p => [p[1], p[0]]), x);
    };
    // socket
    const browY = eyeY - E.by - u + .4;
    eyes += blob([P(-w - 3.5, -7), P(-2, -u - E.cr - 2.5 + E.hood), P(w - 1, -u - 3.5), P(w + 2.5, -2), P(w - 1, 2), P(1, -u - 1), P(-w, 1), P(-w - 3, 4)],
      s > 0 ? shade : half, s > 0 ? .55 : .7);
    eyes += blob([P(-w - 1, -1), P(-w - 5, -8), P(-w - 1, -10), P(-w + 4, -5), P(-w + 1, -1)], shade, s > 0 ? .7 : .45);
    // upper lid
    eyes += blob([inner, P(-w * .4, -u - (E.cr ? E.cr * .65 : 2.4)), P(w * .2, -u - (E.cr || 3.2)), P(w + .5, -u * .3 - E.tilt * .6), top[3], top[2], top[1]], E.cr ? base : half);
    if (s < 0) eyes += blob([P(-w * .3, -u - 1), P(w * .25, -u - E.cr * .7 - 1.2), P(w * .6, -u - .6), P(w * .15, -u - .5)], light, .7);
    // white and iris
    eyes += path(curve(top, false) + 'L' + curve(bot.slice().reverse(), false).slice(1) + 'Z', white);
    const ix = ex + .2 - .5, r = 4.15;
    const disc = (rad, cyy) => {
      const q = [];
      for (let i = 0; i < 20; i++) {
        const a = i / 10 * Math.PI, x = clamp(ix + Math.cos(a) * rad, ex - w + 1, ex + w - 1);
        q.push(`${n(x)} ${n(clamp(cyy + Math.sin(a) * rad, yAt(top, x) + .2, yAt(bot, x) - .1))}`);
      }
      return 'M' + q.join('L') + 'Z';
    };
    eyes += path(disc(r, eyeY - .5), mix(irisC, '#1c1418', .18)) + path(disc(1.9, eyeY - .8), '#180f12');
    eyes += `<circle cx="${n(ix - 1.5)}" cy="${n(Math.max(eyeY - 1.6, yAt(top, ix - 1.5) + 1.1))}" r=".7" fill="#f3ece0" opacity=".85"/>`;
    // shadow cast by the lid on the eyeball
    eyes += band(top, [inner, P(-w * .48, -u * .82 + 1.7), P(w * .08, -u + 1.9), P(w * .6, -u * .74 - E.tilt * .35 + 1.5), outerC], deep, .28);
    // lash line, thickening outwards
    eyes += band([P(-w, .6 + E.tilt * .25), P(-w * .48, -u * .82 - .8), P(w * .08, -u - 1.15), P(w * .62, -u * .74 - E.tilt * .35 - 1.1), P(w + 1.6, -E.tilt * .8 + old * .8 - .2)], top, lash, .76);
    // lower lid
    eyes += band(bot, [inner, P(-w * .45, l * .82 + 1.6), P(w * .1, l + 2), P(w * .64, l * .6 - E.tilt * .3 + 1.5), outerC], mix(base, light, s < 0 ? .7 : .15));
    eyes += band([P(-w * .4, l * .85 + 1.7), P(w * .1, l + 2.1), P(w * .75, l * .45 - E.tilt * .3 + 1.2)], [P(-w * .4, l * .85 + 1.9), P(w * .1, l + 3.2), P(w * .75, l * .45 - E.tilt * .3 + 1.4)], shade, .5);
    // fold / hooding
    if (E.cr) eyes += band([P(-w * .8, -u * .5 - 1.6), P(0, -u - E.cr + .3), P(w * .65, -u - E.cr * .65 + E.hood), P(w + 2, -E.tilt - .6 + E.hood)],
      [P(-w * .8, -u * .5 - 1.4), P(0, -u - E.cr + 1.4), P(w * .65, -u - E.cr * .65 + 1.5 + E.hood * 2), P(w + 2, -E.tilt - .2 + E.hood)], mix(shade, deep, .45), .85);
    if (E.hood) eyes += blob([P(-w * .2, -u - E.cr - .8), P(w * .7, -u - 2.4), P(w + 2.6, -E.tilt), P(w * .65, -u * .74 - E.tilt * .35 - 2.2 + E.hood), P(0, -u - 1.8)], s < 0 ? base : half, E.hood);
    // brow
    const by = browY + old * .7;
    const t = E.bt * (.86 - old * .2), arch = E.arch * .8 + .7;
    const b1 = [P(-w - 1.2, by - eyeY + .5 + E.btl * .35), P(-w * .3, by - eyeY - arch * .6), P(w * .45, by - eyeY - arch), P(w + 3.2, by - eyeY + .6 - E.btl * .7)];
    const b2 = [P(-w - .8, by - eyeY + .5 + t + E.btl * .35), P(-w * .3, by - eyeY - arch * .6 + t * .95), P(w * .45, by - eyeY - arch + t * .75), P(w + 3.2, by - eyeY + 1.2 - E.btl * .7)];
    eyes += band(b1, b2, brow, .84);
    eyes += band([b1[0], b1[1], b1[2]].map(p => [p[0], p[1] - 2.6]), [b1[0], b1[1], b1[2]], s < 0 ? light : base, .45);
  }

  // ---- nose ----
  const ny = noseY, br = (N.br - 4) * 1.2 + 4, wg = (N.wg - 10) * 1.15 + 10, tipX = fx - 2, tipY = ny - 5 - N.up * .5, h = N.hump * 1.2;
  let nose = '';
  // side plane away from the light
  nose += blob([[fx + br * .5, 95, 1], [fx + br + h * .7, 108], [tipX + N.tip * .75 + h * .35, tipY - 5], [tipX + N.tip, tipY + .5],
    [fx + wg * .9, ny - 5], [fx + wg + 3, ny - 1.5], [fx + wg + 4.5, ny - 9], [fx + br + 7.5, 114], [fx + br + 5, 101]], half);
  nose += blob([[fx + br * .6, 100], [fx + br + h * .9, 109], [tipX + N.tip * .7 + h * .3, tipY - 6], [tipX + N.tip * .9, tipY - .5], [fx + br + 4 + h * .4, tipY - 7], [fx + br + 3 + h * .5, 108]], shade, .85);
  // bridge light
  nose += blob([[fx - br * .7, 97], [fx + br * .3, 98], [fx + br * .25 + h, 110], [tipX + N.tip * .35, tipY - 4], [tipX - N.tip * .45, tipY - 4], [fx - br * .8 + h * .7, 110]], light, .85);
  if (h > 1) nose += blob([[fx + br * .4 + h * .4, 108], [fx + br + h * 1.5, 111], [fx + br * .6 + h * .5, 117]], deep, .22);
  nose += blob([[fx - br - 1, 101], [fx - br, 112], [tipX - N.tip * .8, tipY - 3], [fx - br - 3, 113]], half, .65);
  // tip
  nose += blob([[tipX - N.tip * .7, tipY - 1], [tipX - .5, tipY - N.tip * .75], [tipX + N.tip * .5, tipY - 1], [tipX, tipY + 2.2]], light, .85);
  // wings
  nose += blob([[fx - wg * .55, ny - 8], [fx - wg, ny - 4], [fx - wg + .5, ny], [fx - wg * .55, ny + .5, 1], [fx - wg * .7, ny - 2.5], [fx - wg * .7, ny - 5]], shade, .8);
  nose += blob([[fx + wg * .45, ny - 8.5], [fx + wg * .95, ny - 6], [fx + wg + 1.2, ny - 1], [fx + wg * .6, ny + 1], [fx + wg * .55, ny - 3]], shade);
  // underside, then nostrils
  nose += blob([[fx - wg * .7, ny - 2], [tipX - N.tip * .6, tipY + 2.2], [tipX, tipY + 3], [tipX + N.tip * .7, tipY + 1.5], [fx + wg * .8, ny - 2.5], [fx + wg * .55, ny + .8], [fx + 1, ny + 1.8 - N.up * .4], [fx - wg * .55, ny + .5]], shade);
  const nh = 1.25 + Math.max(0, N.up) * .35;
  for (const s of [-1, 1]) {
    const x = fx - 1 + s * wg * .45, y = ny - 1.6 - N.up * .2;
    nose += blob([[x - wg * .22, y - s * .4 + .3], [x, y - nh], [x + wg * .22, y + s * .4 + .3], [x, y + .5]], deep, .92);
  }
  // cast shadow, away from the light
  nose += blob([[fx, ny + 1.4], [fx + wg * .8, ny - .5], [fx + wg + 5, ny + 2], [fx + wg * .55, ny + 4], [fx + 2, ny + 3.4]], shade, .55);

  // ---- mouth ----
  const my = mouthY, mx = fx - .5;
  const wl = M.w * .93, wr = M.w * 1.01, ua = M.a * (1 - old * .3 + young * .1), lb = M.b * (1 - old * .25 + young * .1), c = M.c * .8 - .45 + old * .8;
  const line = [[mx - wl, my + c], [mx - wl * .45, my + .3], [mx, my + 1.1], [mx + wr * .45, my + .3], [mx + wr, my + c]];
  let mouth = '';
  // philtrum and upper lip area
  mouth += blob([[fx + .6, ny + 2.5], [fx + 3, my - ua - 1], [mx + 1, my - ua + M.bow], [fx, ny + 5]], half, .75);
  mouth += blob([[fx - 2.4, ny + 3], [fx - .6, ny + 3], [mx - 1.2, my - ua + M.bow - .6], [mx - 3.4, my - ua - .6]], light, .7);
  mouth += band([line[0], [mx - wl * .58, my - ua * .66], [mx - wl * .2, my - ua - M.bow * .25], [mx, my - ua + M.bow * .7], [mx + wr * .2, my - ua - M.bow * .25], [mx + wr * .58, my - ua * .66], line[4]], line, mix(lipU, base, old * .25));
  mouth += band(line, [line[0], [mx - wl * .55, my + lb * .76], [mx - wl * .15, my + lb + .5], [mx + wr * .25, my + lb + .3], [mx + wr * .62, my + lb * .7], line[4]], mix(lipL, base, old * .25));
  mouth += blob([[mx - wl * .52, my + lb * .45 + .5], [mx - wl * .2, my + 2], [mx + 1, my + lb * .45], [mx - wl * .15, my + lb * .75]], mix(lipL, light, .5), .8);
  mouth += blob([[mx + wr * .3, my + 1], [mx + wr, my + c], [mx + wr * .6, my + lb * .7], [mx + wr * .22, my + lb]], lipU, .55);
  // the parting
  mouth += band([line[0], [mx - wl * .45, my - .3], [mx, my + .5], [mx + wr * .45, my - .3], line[4]],
    [line[0], [mx - wl * .45, my + 1], [mx, my + 1.8], [mx + wr * .45, my + 1.1], line[4]], mix(lipU, '#1a0d0f', .55));
  mouth += blob([[mx - wl - 1.8, my + c - .4], [mx - wl, my + c - 1], [mx - wl + 1.6, my + c], [mx - wl, my + c + 1.4]], shade, .8);
  mouth += blob([[mx + wr - 1.4, my + c], [mx + wr + .4, my + c - 1.2], [mx + wr + 2.4, my + c + .4], [mx + wr, my + c + 2]], shade);
  // under the lower lip
  mouth += blob([[mx - wl * .52, my + lb + 2], [mx, my + lb + 2.2], [mx + wr * .6, my + lb + 1.4], [mx + wr * .3, my + lb + 4.6], [mx - wl * .2, my + lb + 4.6]], shade, .85);

  // ---- age ----
  let lines = '';
  if (old > 0) {
    const o = Math.min(1, old * 2), fold = mix(shade, deep, .4);
    for (const s of [-1, 1]) {
      const k = s < 0 ? .93 : 1, ex = fx + s * E.sp * k;
      // nose to mouth
      const x0 = fx + s * (wg + 2), x1 = mx + s * (M.w + 5);
      lines += band([[x0, ny - 5], [lerp(x0, x1, .6) + s * 1.5, ny + 4], [x1, my + 3 + sag * 2]],
        [[x0, ny - 5], [lerp(x0, x1, .6) - s * 1.2, ny + 5], [x1, my + 3 + sag * 2]], fold, o * .7);
      lines += band([[x0 + s, ny - 4], [lerp(x0, x1, .6) + s * 3.5, ny + 3], [x1 + s, my + 2]],
        [[x0 + s, ny - 4], [lerp(x0, x1, .6) + s * 1.5, ny + 4], [x1 + s, my + 2]], light, o * .4);
      // under the eye
      lines += band([[ex - s * E.w * .8, eyeY + E.l + 3], [ex, eyeY + E.l + 6], [ex + s * E.w, eyeY + E.l + 2]],
        [[ex - s * E.w * .8, eyeY + E.l + 3], [ex, eyeY + E.l + 4.4], [ex + s * E.w, eyeY + E.l + 2]], fold, o * .5);
      // corners of the eyes
      if (old > .3) for (const d of [-2.2, 3.2]) {
        const x = ex + s * (E.w * k + 2.5);
        lines += band([[x, eyeY + d * .3], [x + s * 6, eyeY + d * 1.4 - .6]], [[x, eyeY + d * .3 + .3], [x + s * 6, eyeY + d * 1.4 + .6]], fold, (old - .3) * .9);
      }
      // mouth to chin
      lines += band([[mx + s * M.w, my + 2], [mx + s * (M.w + 1), my + 10 + sag * 3]], [[mx + s * (M.w - 1), my + 3], [mx + s * (M.w - .5), my + 10 + sag * 3]], fold, sag * .6);
      // jowl
      const jx = (s < 0 ? LX : RX)(F.b - 11) - s * 7;
      lines += blob([[jx - s * 4, F.b - 9], [jx + s * 2, F.b - 14], [jx + s * 7, F.b - 11], [jx + s * 2, F.b - 7]], shade, sag * .6);
    }
    const yb = eyeY - E.by - u - 9;
    for (const [dy, len] of [[0, 20], [-7, 15]]) {
      const y = Math.max(yb + dy, 62);
      lines += band([[fx - len, y + 1], [fx - len * .3, y - 1], [fx + len * .4, y - .4], [fx + len, y + .6]],
        [[fx - len, y + 1], [fx - len * .3, y + .4], [fx + len * .4, y + 1], [fx + len, y + .6]], fold, clamp((A - 30) / 70, 0, .45));
    }
    lines += band([[fx - 4, 90], [fx - 3, 97]], [[fx - 2.6, 90], [fx - 2, 97]], fold, old * .55);
  }

  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 240">'
    + path('M0 0H200V240H0Z', bg)
    + back + shoulders + neck + collar + ear + f + lines + eyes + nose + mouth + front
    + '</svg>';
}
