// mulberry32. The generator's state is kept in s.rng so a saved game resumes exactly.
export function random(s) {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const randInt = (s, min, max) => min + Math.floor(random(s) * (max - min + 1));

export const pick = (s, list) => list[Math.floor(random(s) * list.length)];

export function weighted(s, list) {
  const total = list.reduce((sum, x) => sum + (x.weight ?? 1), 0);
  let r = random(s) * total;
  for (const x of list) {
    r -= x.weight ?? 1;
    if (r < 0) return x;
  }
  return list[list.length - 1];
}
