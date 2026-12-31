// Event cards on the mountain, and how it ended.
import { CONFIG } from '../engine/index.js';
import { html, money, plural, picture, oddsBadge, stamp, SEASONS } from './dom.js';

export function climb({ data, s }) {
  const c = s.climb;
  const peak = data.mountains.find((m) => m.id === c.peakId);
  const n = c.used.length;
  const total = n + c.cardsLeft;
  return html`<main class="climb season-${c.options.season}">
    <div class="hero">${picture(peak.id, peak.name, { eager: true })}</div>
    <header class="climbhead">
      <h1 tabindex="-1">${peak.name}</h1>
      <p>${SEASONS[c.options.season]} · ${c.options.route} route${c.options.guide ? ' · with a guide' : ''}</p>
    </header>
    <div class="progress">
      <span>${Array.from({ length: total }, (_, i) => html`<i class="${i < n ? 'on' : ''}"></i>`)} Moment ${n} of ${total}</span>
      <span aria-live="polite">Chances ${oddsBadge(c.word)}</span>
    </div>
    ${s.lastResult ? html`<p class="result" role="status">${s.lastResult}</p>` : ''}
    <section class="card">
      <p class="cardtext">${c.card.text}</p>
      <div class="choices">${c.card.choices.map((ch, i) => html`
        <button class="btn choice ${ch.turnBack ? 'turnback' : ''}" data-act="card" data-arg="${i}">
          <span>${ch.label}</span>
          ${ch.turnBack ? html`<small>Safe. No tick.</small>` : ch.effects?.cash < 0 ? html`<small>${money(-ch.effects.cash)}</small>` : ''}
        </button>`)}</div>
    </section>
  </main>`;
}

const HEADINGS = {
  summit: ['TICKED', 'Summit'],
  'turned-back': ['TURNED BACK', 'Not today'],
  injured: ['INJURED', 'Carried out, in a sense'],
  dead: ['LOST', 'You did not come down'],
};

export function outcome({ data, s }) {
  const r = s.lastClimb;
  const peak = data.mountains.find((m) => m.id === r.peakId);
  const [label, heading] = HEADINGS[r.outcome] ?? HEADINGS['turned-back'];
  return html`<main class="outcome ${r.outcome}">
    <div class="hero">${picture(peak.id, peak.name, { eager: true })}${stamp(label, `slam ${r.outcome}`)}</div>
    <h1 tabindex="-1">${heading}</h1>
    <p class="peakname">${peak.name} · ${peak.height} m</p>
    ${s.lastResult ? html`<p class="result">${s.lastResult}</p>` : ''}
    <p class="lead">${r.text}</p>
    ${r.outcome === 'dead' ? '' : html`<dl class="stats">
      <div><dt>Ticks</dt><dd>${s.ticked.length}<small>/${data.mountains.length}</small></dd></div>
      <div><dt>Weeks left</dt><dd>${s.weeks}</dd></div>
      <div><dt>Fitness</dt><dd>${Math.round(s.fitness)}</dd></div>
    </dl>`}
    ${r.outcome === 'injured' ? html`<p class="note warn">No more free weeks this year.</p>` : ''}
    ${r.outcome === 'summit' && s.ticked.length === 1 ? html`<p class="note">Your first tick. ${plural(data.mountains.length - 1, 'mountain')} to go.</p>` : ''}
    <div class="actions dock"><button class="btn primary" data-act="close-outcome">${r.outcome === 'dead' ? 'Read the obituary' : 'Back to the year'}</button></div>
  </main>`;
}
