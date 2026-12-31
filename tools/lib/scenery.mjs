// Poster dressing: colours, skies and foregrounds. Skies are invented weather; foregrounds are only
// generic ground cover. Neither ever adds water or a landmark: those come from the terrain.
import { num } from './raster.mjs';

const time = (sky, haze, light, shadow, disc, cloud, sunUp, tint, skies) => ({ sky, haze, light, shadow, disc, cloud, sunUp, tint, skies });
export const TIMES = {
  dawn: time(['#8d9bb8', '#c3adb6', '#e9bfa9', '#f6d9ae'], '#e0c4bd', '#ffcf8c', '#232a55', '#fbe8c4', '#f2d3c0', 16, ['#d99a8a', 0.08], ['clear', 'streaks', 'mist', 'mackerel']),
  sunrise: time(['#5c6c93', '#a9819a', '#e59a7c', '#f9cd7e'], '#e7b195', '#ffc070', '#2b2750', '#fff0b8', '#c9808a', 12, ['#e58a62', 0.1], ['rays', 'bank', 'streaks', 'mist']),
  morning: time(['#7fa7b8', '#a9c3c2', '#d3d9c6', '#f1e6c4'], '#cfdcd4', '#ffefc0', '#27405a', '#fdf3cf', '#f8f1dc', 26, ['#ffffff', 0], ['cumulus', 'mist', 'clear', 'mackerel']),
  noon: time(['#5f93ab', '#86b0bc', '#b4cdc6', '#e3e2c9'], '#c3d3cc', '#fff0c8', '#243552', null, '#f4efdc', 40, ['#ffffff', 0], ['cumulus', 'streaks', 'clear', 'bank']),
  golden: time(['#6d86a0', '#a7a9a0', '#d9bd8a', '#efd08c'], '#d8bd96', '#ffd27a', '#35304f', '#ffe6a0', '#f0ddb4', 20, ['#d9a04a', 0.12], ['cumulus', 'rays', 'streaks', 'rain']),
  dusk: time(['#574a6e', '#9a5f72', '#d67c5c', '#efb466'], '#c98a78', '#ffb566', '#2a2148', '#ffd98a', '#7d5070', 15, ['#c96b4a', 0.14], ['streaks', 'bank', 'rays', 'mackerel']),
  evening: time(['#2f3a63', '#565585', '#8b6f92', '#c9908a'], '#8f7f9c', '#e8a9a0', '#1a1c3d', '#f6dcc0', '#4a4874', 12, ['#514a80', 0.2], ['stars', 'streaks', 'mist', 'bank']),
  overcast: time(['#8c989c', '#a5afaf', '#c0c5bd', '#d9d8c8'], '#bdc3bd', '#e9e6d2', '#2e3b47', null, '#e4e3d6', 32, ['#8c989c', 0.12], ['rain', 'bank', 'mist', 'streaks']),
  winter: time(['#8499ac', '#aebdc4', '#d2d6d0', '#eee4d0'], '#d5dcd8', '#fff3dc', '#2c3b58', '#fbf0d8', '#eef0ea', 14, ['#9fb4c8', 0.14], ['clear', 'mackerel', 'bank', 'mist']),
  summit: time(['#1f4a80', '#3f74a8', '#86aac6', '#d5dfdd'], '#a9c2d6', '#ffe9bd', '#1b2750', '#fff6da', '#eef2f4', 24, ['#ffffff', 0], []),
  desert: time(['#7795a8', '#adbdb9', '#dccfae', '#eddcb4'], '#e2cba6', '#ffd99a', '#4a3050', '#fff3cf', '#f6ead0', 24, ['#e0a860', 0.1], []),
  haze: time(['#8aa3a8', '#aebfb8', '#cdd6c6', '#e6e4cd'], '#c8d5c8', '#fbf2cf', '#1f4040', '#f8f0cc', '#eef0e4', 34, ['#8fb0a0', 0.08], []),
  moonlit: time(['#17233f', '#22345a', '#33496d', '#4d647f'], '#56708a', '#c9dbe6', '#0c1129', '#eee9d0', '#3d5579', 26, ['#1d2f55', 0.42], ['stars', 'mist', 'streaks', 'stars']),
};

export const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
export const mix = (a, b, t) => {
  const x = rgb(a), y = rgb(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
};

export function seeded(id) {
  let a = 2166136261;
  for (const ch of id) a = Math.imul(a ^ ch.charCodeAt(0), 16777619);
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const pick = (list, rand) => list[Math.floor(rand() * list.length)];
const int = v => Math.round(v);

// ---------- skies ----------

function cumulus(x, y, size, fill, opacity) {
  const s = v => int(v * size);
  return `<path fill="${fill}" opacity="${opacity}" d="M${x} ${y}h${s(66)}q${s(8)}-${s(1)} ${s(2)}-${s(9)}q-${s(6)}-${s(8)}-${s(15)}-${s(4)}q-${s(3)}-${s(16)}-${s(19)}-${s(13)}q-${s(13)} ${s(2)}-${s(14)} ${s(13)}q-${s(12)}-${s(4)}-${s(17)} ${s(4)}q-${s(9)} ${s(1)}-${s(3)} ${s(9)}z"/>`;
}

export function sky(timeName, kind, rand, cam, view = {}) {
  const t = TIMES[timeName];
  // the band edges rise, fall or sag a little, so no two skies are ruled alike
  const edges = [0, 40 + rand() * 34, 88 + rand() * 30, 132 + rand() * 30], sag = (rand() - 0.5) * 26, slope = (rand() - 0.5) * 18;
  let s = `<path fill="${t.sky[0]}" d="M0 0H400V300H0z"/>`;
  for (let i = 1; i < 4; i++) s += `<path fill="${t.sky[i]}" d="M0 ${int(edges[i] - slope)}Q200 ${int(edges[i] + sag)} 400 ${int(edges[i] + slope)}V300H0z"/>`;

  const side = rand() < 0.5 ? -1 : 1;
  const night = timeName === 'moonlit' || timeName === 'evening';
  let sx = int(cam.cx + side * (70 + rand() * 90)), sy = int(night ? 30 + rand() * 45 : 45 + rand() * 75);
  if (timeName === 'sunrise' || timeName === 'dawn') sy = int(Math.max(50, cam.summitY + 8 + rand() * 45));
  sx = Math.max(32, Math.min(368, view.sunX ?? sx));
  sy = view.sunY ?? sy;

  if (kind === 'stars' || kind === 'aurora' || timeName === 'moonlit') {
    const count = kind === 'stars' ? 55 : 22;
    for (let i = 0; i < count; i++) s += `<circle cx="${int(rand() * 400)}" cy="${int(rand() * 130)}" r="${rand() < 0.12 ? 1.4 : 0.7}" fill="#ece9d6"/>`;
  }
  if (kind === 'aurora') {
    for (const [y, c, o] of [[34, '#7be0a8', 0.55], [62, '#9af0c0', 0.35], [20, '#a78fd0', 0.3]]) {
      const a = int(y + rand() * 20), b = int(y + rand() * 30 - 15);
      s += `<path fill="${c}" opacity="${o}" d="M0 ${a + 30}Q90 ${b - 34} 200 ${a}T400 ${b}v26Q300 ${b + 58} 200 ${a + 24}T0 ${a + 58}z"/>`;
    }
  }
  if (kind === 'lenticular') {
    for (let i = 0; i < 3; i++) {
      const x = int(i === 0 ? cam.cx - 70 : rand() * 330), y = int(26 + i * 24 + rand() * 12), len = int(90 - i * 18 + rand() * 40);
      s += `<path fill="${t.cloud}" opacity=".85" d="M${x} ${y}q${int(len / 2)}-${int(len / 7)} ${len} 0q-${int(len / 2)} ${int(len / 11)}-${len} 0zM${x + 14} ${y + 9}q${int(len * 0.36)}-9 ${int(len * 0.72)} 0q-${int(len * 0.36)} 5-${int(len * 0.72)} 0z"/>`;
    }
  }
  if (kind === 'rays') {
    let d = '';
    for (let a = rand() * 0.3; a < Math.PI * 2; a += 0.42) {
      d += `M${sx} ${sy}L${int(sx + 520 * Math.cos(a))} ${int(sy + 520 * Math.sin(a))} ${int(sx + 520 * Math.cos(a + 0.18))} ${int(sy + 520 * Math.sin(a + 0.18))}z`;
    }
    s += `<path fill="${t.disc ?? t.sky[3]}" opacity=".16" d="${d}"/>`;
  }
  if (t.disc && kind !== 'rain' && view.disc !== false) {
    const r = int(night ? 10 + rand() * 6 : 17 + rand() * 11);
    s += `<circle cx="${sx}" cy="${sy}" r="${r + 8}" fill="${t.disc}" opacity=".2"/><circle cx="${sx}" cy="${sy}" r="${r}" fill="${t.disc}"/>`;
    // a crescent: the sky's own colour bites into the moon
    if (night && rand() < 0.5) s += `<circle cx="${sx + int(r * 0.45)}" cy="${sy - int(r * 0.25)}" r="${int(r * 0.85)}" fill="${sy < edges[1] ? t.sky[0] : t.sky[1]}"/>`;
  }

  const streak = (x, y, len, thick) => `<path fill="${t.cloud}" opacity=".7" d="M${x} ${y}q${int(len * 0.3)}-${thick * 2} ${int(len * 0.62)}-${int(thick / 2)}q${int(len * 0.2)}-3 ${int(len * 0.38)} ${int(thick / 2)}q-${int(len * 0.2)} 3-${int(len * 0.45)} 2t-${int(len * 0.55)}-2z"/>`;
  if (kind === 'streaks' || kind === 'rays') {
    for (let i = 0, n = 2 + int(rand() * 3); i < n; i++) s += streak(int(rand() * 380 - 40), int(20 + i * 22 + rand() * 16), int(70 + rand() * 140), int(3 + rand() * 5));
  } else if (kind === 'cumulus') {
    for (let i = 0, n = 2 + int(rand() * 3); i < n; i++) s += cumulus(int(i * 400 / n + rand() * 60 - 10), int(40 + rand() * 50), 0.6 + rand() * 0.8, t.cloud, '.85');
  } else if (kind === 'mackerel') {
    const x0 = rand() * 180, y0 = 22 + rand() * 30, lean = (rand() - 0.5) * 0.3;
    let d = '';
    for (let row = 0; row < 6; row++) for (let i = 0; i < 9 - (row % 3); i++) {
      const x = int(x0 + i * 24 + row * 13 + rand() * 6), y = int(y0 + row * 8 + i * 24 * lean + rand() * 3), len = int(13 + rand() * 9);
      d += `M${x} ${y}q${int(len / 2)}-5 ${len}-1q-${int(len / 2)} 4-${len} 1z`;
    }
    s += `<path fill="${t.cloud}" opacity=".75" d="${d}"/>`;
  } else if (kind === 'bank') {
    const from = rand() < 0.5 ? -40 : int(120 + rand() * 120);
    for (let i = 0; i < 5; i++) s += cumulus(from + i * int(42 + rand() * 18), int(edges[2] + 14 - rand() * 26), 1.3 + rand() * 0.9, mix(t.cloud, t.sky[2], 0.25), '.9');
    s += streak(int(rand() * 250), int(24 + rand() * 30), int(90 + rand() * 90), 4);
  } else if (kind === 'rain') {
    const x = int(rand() < 0.5 ? rand() * 70 : 230 + rand() * 70), len = 150;
    const dark = mix(t.sky[0], t.shadow, 0.3);
    s += `<path fill="${dark}" opacity=".75" d="M${x - 30} 0h${len + 60}v18q-20 16-48 9q-14 18-42 8q-22 14-44 0q-30 6-56-15z"/>`;
    let d = '';
    for (let i = 0; i < 26; i++) d += `M${int(x + i * 6 + rand() * 6)} ${int(28 + rand() * 30)}l-${int(16 + rand() * 8)} ${int(70 + rand() * 60)}`;
    s += `<path stroke="${dark}" stroke-width="1.2" opacity=".4" d="${d}"/>`;
    s += streak(int(rand() * 300), int(56 + rand() * 30), int(70 + rand() * 80), 4);
  }
  return s;
}

/** Level bands of mist lying in the valleys, drawn between the far hills and the mountain. */
export function mistBands(timeName, rand, summitY, baseY) {
  const t = TIMES[timeName];
  let d = '';
  for (let i = 0; i < 2; i++) {
    const y = int(summitY + (baseY - summitY) * (0.6 + i * 0.17 + rand() * 0.08)), x = int(rand() * 160 - 40), len = int(200 + rand() * 200);
    d += `M${x} ${y}q${int(len * 0.25)}-9 ${int(len * 0.5)}-3t${int(len * 0.5)} 4q-${int(len * 0.25)} 6-${int(len * 0.5)} 3t-${int(len * 0.5)}-4z`;
  }
  return `<path fill="${mix(t.haze, '#ffffff', 0.35)}" opacity=".7" d="${d}"/>`;
}

// ---------- foregrounds ----------

/** `low` keeps everything near the bottom edge so that real water behind stays in view. */
export function foreground(kind, pal, timeName, rand, low) {
  const t = TIMES[timeName];
  if (!kind || kind === 'none') return '';
  const dark = mix(mix(pal.turf, t.shadow, 0.6), ...t.tint);
  const darker = mix(dark, t.shadow, 0.45);
  const bright = mix(mix(pal.turf, t.light, 0.15), ...t.tint);
  const stone = mix(mix('#8d897e', t.shadow, 0.3), ...t.tint);
  const drop = low ? 20 : 0;
  // the ground line: a rise from one side, a saddle, a hump or a nearly level edge
  const shape = Math.floor(rand() * 4), y0 = 250 + drop + rand() * 8;
  const ctrl = [[-16, 10, 14], [10, 14, -18], [8, -12, 10], [2, 4, -2]][shape].map(v => int(y0 + v * (low ? 0.5 : 1)));
  const [a, b, c] = ctrl;
  const ground = x => (x < 200 ? a + (b - a) * x / 200 : b + (c - b) * (x - 200) / 200);
  const hill = (lift, fill) => `<path fill="${fill}" d="M0 ${a + lift}C80 ${a + lift - 2} 110 ${b + lift} 200 ${b + lift}S330 ${c + lift + 2} 400 ${c + lift}V300H0z"/>`;
  const anywhere = () => {
    const x = int(rand() * 400);
    return [x, int(Math.min(292, ground(x) + 6 + rand() * (292 - ground(x))))];
  };
  let s = hill(0, kind === 'scree' || kind === 'boulders' ? darker : dark);
  if (kind === 'sand' || kind === 'snow') {
    const base = kind === 'snow' ? '#dfe6ee' : '#cf9d5e';
    const face = mix(mix(base, t.shadow, 0.22), ...t.tint), shadow = mix(mix(base, t.shadow, 0.5), ...t.tint);
    let d = '', ripple = '';
    for (let i = 0; i < 3; i++) {
      const x = int(rand() * 340 - 20), y = int(ground(x) + 12 + i * 12), w = int(90 + rand() * 120);
      d += `M${x} ${y}q${int(w * 0.6)}-${int(10 + rand() * 9)} ${w} ${int(6 + rand() * 6)}q-${int(w * 0.5)}-6-${w}-${int(rand() * 4)}z`;
    }
    for (let i = 0; i < 14; i++) { const [x, y] = anywhere(); ripple += `M${x} ${y}q9-3 ${int(14 + rand() * 22)} 0`; }
    return hill(0, face) + `<path fill="${shadow}" d="${d.replace(/--/g, '')}"/><path fill="none" stroke="${mix(face, t.light, 0.35)}" stroke-width="1.2" d="${ripple}"/>`;
  }
  if (kind === 'jungle') {
    const leaf = x => mix(mix('#1f4a36', t.shadow, x), ...t.tint);
    let back = '', front = '', frond = '';
    for (let x = -10; x < 410; x += int(13 + rand() * 12)) {
      const r = int(11 + rand() * 15), y = int(ground(Math.max(0, Math.min(400, x))) + 8 + rand() * 8);
      back += `M${x - r} 300V${y}q0-${r} ${r}-${r}t${r} ${r}V300z`;
      if (rand() < 0.55) front += `M${x - r} 300V${y + 20}q2-${r} ${r}-${r}t${r} ${r}V300z`;
    }
    for (let i = 0; i < 4; i++) { // tree ferns
      const x = int(i < 2 ? 12 + rand() * 80 : 308 + rand() * 80), y = int(236 + rand() * 24);
      for (const [a, b] of [[-24, -4], [-16, -14], [0, -18], [17, -13], [24, -2]]) frond += `M${x} ${y}q${int(a * 0.5)} ${b - 6} ${a} ${b + 8}q-${int(a * 0.5)}-8-${a}-${b + 8}z`;
      frond += `M${x - 1} ${y}h3l2 50h-6z`;
    }
    return `<path fill="${leaf(0.25)}" d="${back}"/><path fill="${leaf(0.5)}" d="${front}"/><path fill="${leaf(0.45)}" d="${frond.replace(/--/g, '')}"/>`;
  }
  if (kind === 'lupins') {
    s += hill(20, darker);
    let stems = '', heads = '';
    for (let i = 0; i < 90; i++) {
      const [x, y] = anywhere(), h = int(8 + rand() * 12);
      stems += `M${x} ${y}v-${h}`;
      heads += `M${x} ${y - h - 6}l3 9h-6z`;
    }
    return s + `<path stroke="${bright}" stroke-width="1.2" d="${stems}"/><path fill="${mix(mix('#6a4f9a', t.shadow, 0.1), ...t.tint)}" d="${heads}"/>`;
  }

  if (kind === 'moor' || kind === 'grass') {
    s += hill(22, darker);
    let d = '';
    const tall = kind === 'grass' ? 17 : 9;
    for (let i = 0; i < (kind === 'grass' ? 60 : 30); i++) {
      const [x, y] = anywhere(), h = int(tall * (0.5 + rand() * 0.7)), bend = int(rand() * 8 - 3);
      d += `M${x} ${y}q${int(bend / 3) - 2}-${int(h * 0.6)} ${bend - 4}-${h}M${x} ${y}q${int(bend / 3)}-${int(h * 0.7)} ${bend}-${h + 3}M${x} ${y}q3-${int(h * 0.5)} ${bend + 5}-${int(h * 0.8)}`;
    }
    s += `<path stroke="${mix(bright, '#d9b45a', kind === 'grass' ? 0.4 : 0.2)}" stroke-width="1.2" fill="none" d="${d}"/>`;
  } else if (kind === 'heather') {
    const bloom = mix(mix('#8d4f86', t.shadow, 0.2), ...t.tint);
    let clumps = '', flowers = '';
    for (let i = 0; i < 26; i++) {
      const [x, y] = anywhere(), w = int(14 + rand() * 24);
      clumps += `M${x} ${y}q${int(w * 0.1)}-${int(w * 0.45)} ${int(w * 0.5)}-${int(w * 0.4)}t${int(w * 0.5)} ${int(w * 0.4)}z`;
      for (let k = 0; k < 4; k++) flowers += `M${int(x + w * (0.2 + rand() * 0.6))} ${int(y - w * (0.1 + rand() * 0.25))}h2`;
    }
    s += `<path fill="${darker}" d="${clumps}"/><path stroke="${bloom}" stroke-width="2.4" d="${flowers}"/>`;
  } else if (kind === 'bracken') {
    const rust = mix(mix('#b46a2c', t.shadow, 0.25), ...t.tint);
    let d = '';
    for (let i = 0; i < 30; i++) {
      const [x, y] = anywhere(), h = int(13 + rand() * 14), lean = rand() < 0.5 ? -1 : 1;
      // an arching frond: a tapering blade with a toothed underside
      const at = (u, v) => `${int(x + lean * u * h)} ${int(y - v * h)}`;
      d += `M${at(0, 0)}Q${at(0.05, 1.05)} ${at(0.95, 0.75)}L${at(0.72, 0.68)} ${at(0.74, 0.46)} ${at(0.5, 0.58)} ${at(0.46, 0.34)} ${at(0.27, 0.48)} ${at(0.2, 0.22)} ${at(0.09, 0.3)}z`;
    }
    s += hill(24, darker) + `<path fill="${rust}" d="${d}"/>`;
  } else if (kind === 'boulders' || kind === 'scree') {
    let face = '', top = '';
    const count = kind === 'scree' ? 90 : 9;
    for (let i = 0; i < count; i++) {
      const [x, y] = anywhere();
      const w = int(kind === 'scree' ? 4 + rand() * 11 : 18 + rand() * 40), h = int(w * (0.3 + rand() * 0.3));
      const k = int(w * (0.2 + rand() * 0.3));
      face += `M${x} ${y}l${int(w * 0.12)}-${int(h * 0.7)} ${k}-${int(h * 0.4)} ${int(w * 0.5)} ${int(h * 0.25)} ${int(w * 0.3)} ${int(h * 0.85)}z`;
      top += `M${x + int(w * 0.12)} ${y - int(h * 0.7)}l${k}-${int(h * 0.4)} ${int(w * 0.5)} ${int(h * 0.25)}-${int(w * 0.35)} ${int(h * 0.15)}z`;
    }
    s += `<path fill="${mix(stone, t.shadow, 0.3)}" d="${face}"/><path fill="${mix(stone, t.light, 0.18)}" d="${top}"/>`;
  } else if (kind === 'pines') {
    const [from, to] = rand() < 0.4 ? [0, 130] : rand() < 0.66 ? [270, 400] : [0, 400];
    let d = '';
    for (let x = from + 4; x < to; x += int(9 + rand() * (to - from > 200 ? 26 : 9))) {
      const h = int(14 + rand() * 30), y = int(Math.min(296, ground(x) + 10 + rand() * 14)), w = num(h * 0.24);
      d += `M${x} ${y - h}l${w} ${int(h * 0.45)}h-${num(w / 2)}l${w} ${int(h * 0.5)}h-${num(w * 3)}l${w}-${int(h * 0.5)}h-${num(w / 2)}z`;
    }
    s += `<path fill="${darker}" d="${d}"/>` + hill(30, darker);
  } else {
    // a drystone wall, sometimes broken by a pair of gate posts
    const tilt = (rand() - 0.5) * 40, mid = 272 + drop * 0.5, wall = x => mid + tilt * (x - 200) / 200;
    const gap = kind === 'gate' ? int(70 + rand() * 250) : -200;
    s += `<path fill="${darker}" d="M0 ${int(wall(0))}L400 ${int(wall(400))}V300H0z"/>`;
    for (const row of [0, 1]) for (let x = -6 + row * 6; x < 400;) {
      const w = int(9 + rand() * 12);
      if (x + w < gap - 24 || x > gap + 24) s += `<path fill="${mix(stone, t.shadow, rand() * 0.35)}" d="M${x} ${int(wall(x) - row * 6)}l2-5h${w - 5}l3 5-2 2h-${w - 4}z"/>`;
      x += w;
    }
    if (kind === 'gate') {
      const y = int(wall(gap));
      s += `<path fill="${mix(stone, t.light, 0.1)}" d="M${gap - 24} ${y + 8}v-28l4-4 4 4v28zM${gap + 17} ${y + 8}v-26l4-4 4 4v26z"/>`;
      s += `<path stroke="${darker}" stroke-width="2.5" fill="none" d="M${gap - 16} ${y - 13}h33M${gap - 16} ${y - 5}h33M${gap - 16} ${y + 3}h33M${gap - 15} ${y + 2}l31-15"/>`;
    }
  }
  return s;
}
