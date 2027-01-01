// Escape-by-default HTML templates and small shared pieces.

import { KINDS } from '../engine/rules.js';

class Safe {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeText = (v) => String(v).replace(/[&<>"']/g, (c) => ESCAPES[c]);

const render = (v) => {
  if (v instanceof Safe) return v.value;
  if (Array.isArray(v)) return v.map(render).join('');
  if (v === null || v === undefined || v === false) return '';
  return escapeText(v);
};

// Every interpolated value is escaped unless it is itself the result of html``.
export function html(strings, ...values) {
  return new Safe(strings.reduce((out, s, i) => out + s + (i < values.length ? render(values[i]) : ''), ''));
}

export const money = (n) => `${n < 0 ? '−' : ''}£${Math.abs(Math.round(n)).toLocaleString('en-GB')}`;
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export const years = (n) => (n === 0 ? 'Now' : plural(n, 'year'));
export const signed = (n) => `${n > 0 ? '+' : ''}${money(n)}`;

// Markup from a trusted source of our own (the portrait drawer).
export const raw = (markup) => new Safe(markup);

// Grades are never shown as numbers: each kind of mountain has a name.
export const kind = (peak) => KINDS[peak.grade];

const asset = (path) => new URL(`../../${path}`, import.meta.url).href;

// A peak picture. The frame keeps its 4:3 shape and a drawn ridge if the file is missing.
export const picture = (id, alt = '', { eager = false, cls = '' } = {}) => html`<span class="pic ${cls}"><img
  src="${asset(`assets/peaks/${encodeURIComponent(id)}.svg`)}" alt="${alt}" width="400" height="300"
  loading="${eager ? 'eager' : 'lazy'}" decoding="async"></span>`;

// The hand-drawn rubber stamp.
export const stamp = (label, cls = '') => html`<span class="stamp ${cls}">
  <svg viewBox="0 0 200 120" role="img" aria-label="${label}">
    <path d="M14 22C62 9 138 8 187 17c6 26 5 58 0 86-52 9-122 10-172 2C8 80 8 49 14 22z"/>
    <path class="thin" d="M22 29C70 18 134 17 179 24c4 22 4 50 1 72-48 7-112 8-157 2-5-22-5-48-1-69z"/>
    <text x="100" y="71" text-anchor="middle" textLength="${Math.min(140, label.length * 24)}" lengthAdjust="spacingAndGlyphs">${label}</text>
  </svg></span>`;

// The face of the person whose life this is.
let draw = null;
export const setPortrait = (fn) => { draw = fn; };
export const face = (look, age, cls = '') => html`<span class="face ${cls}">${draw && look
  ? raw(draw(look, age))
  : raw('<svg viewBox="0 0 200 240" aria-hidden="true"><path fill="#c9b994" d="M0 0h200v240H0z"/><circle cx="100" cy="96" r="50" fill="#8a8270"/><path fill="#8a8270" d="M20 240c6-60 40-84 80-84s74 24 80 84z"/></svg>')}</span>`;

// The scene at the graves. A quiet stand-in if the drawing is missing.
let drawGraves = null;
export const setGraves = (fn) => { drawGraves = fn; };
export const graveside = (look, stones, seed) => html`<span class="scene">${drawGraves
  ? raw(drawGraves({ look, stones, seed }))
  : raw(`<svg viewBox="0 0 400 320" aria-hidden="true"><path fill="#c3ccc4" d="M0 0h400v320H0z"/><path fill="#6f7f66" d="M0 200l120-60 100 44 90-56 90 60v132H0z"/>${stones.map((_, i) => `<path fill="#5c5a55" d="M${stones.length === 1 ? 172 : 116 + i * 112} 270v-50a28 28 0 0 1 56 0v50z"/>`).join('')}</svg>`)}</span>`;

// What a job takes and what it gives.
export const jobDeal = (j, gain) => {
  const takes = j.status === 'now' ? 'No training.' : `${plural(j.years, 'year')}’ training, ${j.cost ? money(j.cost) : 'free'}.`.replace('1 year’', '1 year’s');
  const gets = gain > 0 ? `Then ${money(gain)} more a year.` : gain < 0 ? `${money(-gain)} less a year.` : 'The same money.';
  return `${takes} ${gets}`;
};

export const topbar = (title, { back = true } = {}) => html`<header class="topbar">
  ${back ? html`<button class="back" data-act="back" aria-label="Back">←</button>` : html`<span></span>`}
  <h1 tabindex="-1">${title}</h1><span></span></header>`;
