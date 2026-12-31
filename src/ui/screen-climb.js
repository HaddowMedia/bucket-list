// The climb: the picture, the route up it, the odds and the card in hand.
import { html, picture, oddsBadge } from './dom.js';

export const ROUTE_POINTS = 5;

// A wandering line from the valley to the summit, in the picture's own 400x300 units.
export function route([sx, sy]) {
  const start = [sx > 200 ? sx - 110 : sx + 110, 288];
  return Array.from({ length: ROUTE_POINTS }, (_, i) => {
    const t = i / (ROUTE_POINTS - 1);
    const bend = i === 0 || i === ROUTE_POINTS - 1 ? 0 : (i % 2 ? 22 : -18) * (1 - t / 2);
    return [start[0] + (sx - start[0]) * t + bend, start[1] + (sy - start[1]) * (t ** .8)];
  });
}

export function along(points, f) {
  const x = Math.max(0, Math.min(1, f)) * (points.length - 1);
  const i = Math.min(points.length - 2, Math.floor(x));
  return [0, 1].map((k) => points[i][k] + (points[i + 1][k] - points[i][k]) * (x - i));
}

// `shown` is what is on screen before it moves: where the climber was and what the odds were.
export function climb({ data, s, scene, shown }) {
  const c = scene?.climb ?? s.climb;
  const peak = data.mountains.find((m) => m.id === c.peakId);
  const points = route(shown.summit);
  const [x, y] = along(points, shown.at);
  const [sx, sy] = points[points.length - 1];
  return html`<main class="climb ${scene ? 'breath' : ''}">
    <div class="mountain">
      ${picture(peak.id, peak.name, { eager: true })}
      <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <polyline points="${points.map((p) => p.join(',')).join(' ')}"/>
        <path class="flag" d="M${sx} ${sy}v-20l15 5-15 6"/>
        <g id="climber" style="transform:translate(${x}px,${y}px)"><circle r="9"/><circle class="head" r="3.5"/></g>
      </svg>
      <h1 tabindex="-1">${peak.name}</h1>
    </div>
    <div class="meter">
      <span>Chances</span>${oddsBadge(c.word)}
      <i><b id="odds" style="transform:scaleX(${shown.odds / 100})"></b></i>
      ${shown.change ? html`<em class="${shown.change > 0 ? 'up' : 'down'}">${shown.change > 0 ? '▲ better' : '▼ worse'}</em>` : ''}
    </div>
    ${s.lastResult ? html`<p class="result" role="status">${s.lastResult}</p>` : ''}
    ${scene ? html`<p class="wait" role="status">Holding your breath<span>.</span><span>.</span><span>.</span></p>` : html`
      <article class="card">
        <p class="cardtext">${c.card.text}</p>
        <div class="choices">${c.card.choices.map((choice, i) => html`
          <button class="btn choice ${choice.turnBack ? 'turnback' : ''}" data-act="card" data-arg="${i}">${choice.label}</button>`)}</div>
      </article>`}
  </main>`;
}
