// Escape-by-default HTML templates and small shared pieces.
import { CONFIG } from '../engine/index.js';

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

export const SEASONS = { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' };
export const kitName = (level) => CONFIG.kit.names[level];
export const years = (n) => (n === null ? 'Out of reach' : n === 0 ? 'Now' : plural(n, 'year'));

const asset = (path) => new URL(`../../${path}`, import.meta.url).href;

// A peak picture. The frame keeps its 4:3 shape and a drawn ridge if the file is missing.
export const picture = (id, alt = '', { eager = false, cls = '' } = {}) => html`<span class="pic ${cls}"><img
  src="${asset(`assets/peaks/${encodeURIComponent(id)}.svg`)}" alt="${alt}" width="400" height="300"
  loading="${eager ? 'eager' : 'lazy'}" decoding="async"></span>`;

export const oddsBadge = (word) => html`<span class="odds odds-${word.toLowerCase()}">${word}</span>`;

export const gradePips = (grade) => html`<span class="pips" role="img" aria-label="Grade ${grade} of 6">${
  [1, 2, 3, 4, 5, 6].map((i) => html`<i class="${i <= grade ? 'on' : ''}"></i>`)}</span>`;

// The hand-drawn rubber stamp.
export const stamp = (label, cls = '') => html`<span class="stamp ${cls}">
  <svg viewBox="0 0 200 120" role="img" aria-label="${label}">
    <path d="M14 22C62 9 138 8 187 17c6 26 5 58 0 86-52 9-122 10-172 2C8 80 8 49 14 22z"/>
    <path class="thin" d="M22 29C70 18 134 17 179 24c4 22 4 50 1 72-48 7-112 8-157 2-5-22-5-48-1-69z"/>
    <text x="100" y="71" text-anchor="middle" textLength="${Math.min(140, label.length * 24)}" lengthAdjust="spacingAndGlyphs">${label}</text>
  </svg></span>`;

export const topbar = (title, { back = true } = {}) => html`<header class="topbar">
  ${back ? html`<button class="back" data-act="back" aria-label="Back">←</button>` : html`<span></span>`}
  <h1 tabindex="-1">${title}</h1><span></span></header>`;
