// Everything that follows "Go": the years, what turns up in them, and the way up.
import { html, money, picture } from './dom.js';

const jobOf = (data, id) => data.careers.careers.find((c) => c.id === id);

const signed = (cash) => (cash > 0 ? `+${money(cash)}` : cash < 0 ? money(cash) : 'Free');

export function passing({ data, s, scene, note }) {
  const start = scene?.start ?? s;
  const trip = scene ? scene.trip : s.trip;
  const card = !scene && s.phase === 'event' ? s.pendingEvent : null;
  const why = !trip ? 'A year goes by'
    : trip.kind === 'train' ? `Training: ${jobOf(data, trip.jobId).name}`
      : `${scene && start.cash >= 0 && trip.short ? 'Saving' : 'Getting ready'} for ${data.mountains.find((m) => m.id === trip.peakId).name}`;
  return html`<main class="passing">
    <p class="kicker">${why}</p>
    <h1 tabindex="-1"><small>Age</small> <span id="p-age">${start.age}</span></h1>
    <p class="money" id="p-cash">${money(start.cash)}</p>
    ${note ? html`<p class="result">${note}</p>` : ''}
    ${card ? html`<article class="card">
      <p class="cardtext">${card.text}</p>
      <div class="choices">${card.choices.map((c, i) => html`
        <button class="btn choice" data-act="event" data-arg="${i}"><span>${c.label}</span><b>${signed(c.cash ?? 0)}</b></button>`)}</div>
    </article>` : ''}
  </main>`;
}

// A wandering line from the valley to the summit, in the picture's own 400x300 units.
export function route([sx, sy]) {
  const points = 5;
  const start = [sx > 200 ? sx - 110 : sx + 110, 288];
  return Array.from({ length: points }, (_, i) => {
    const t = i / (points - 1);
    const bend = i === 0 || i === points - 1 ? 0 : (i % 2 ? 22 : -18) * (1 - t / 2);
    return [start[0] + (sx - start[0]) * t + bend, start[1] + (sy - start[1]) * (t ** .8)];
  });
}

export function along(points, f) {
  const x = Math.max(0, Math.min(1, f)) * (points.length - 1);
  const i = Math.min(points.length - 2, Math.floor(x));
  return [0, 1].map((k) => points[i][k] + (points[i + 1][k] - points[i][k]) * (x - i));
}

// `shown` is where the climber is drawn before moving.
export function climb({ data, s, scene, shown, note }) {
  const peak = data.mountains.find((m) => m.id === shown.peakId);
  const points = route(shown.summit);
  const [x, y] = along(points, shown.at);
  const [sx, sy] = points[points.length - 1];
  const barrier = !scene && s.phase === 'barrier' ? s.barrier : null;
  return html`<main class="climb ${barrier || note ? '' : 'walking'}">
    <div class="mountain">
      ${picture(peak.id, peak.name, { eager: true })}
      <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <polyline points="${points.map((p) => p.join(',')).join(' ')}"/>
        <path class="flag" d="M${sx} ${sy}v-20l15 5-15 6"/>
        <g id="climber" style="transform:translate(${x}px,${y}px)"><circle r="9"/><circle class="head" r="3.5"/></g>
      </svg>
      <h1 tabindex="-1">${peak.name}</h1>
    </div>
    ${note ? html`<p class="result" role="status">${note}</p>` : ''}
    ${barrier ? html`<article class="card">
      <p class="cardtext">${barrier.text}</p>
      <div class="choices">
        <button class="btn choice" data-act="barrier" data-arg="pay" ${barrier.pay.affordable ? '' : html`disabled`}>
          <span>${barrier.pay.label}</span><b>${barrier.pay.affordable ? 'Pay' : 'You lack'} ${money(barrier.pay.cash)}</b></button>
        <button class="btn choice" data-act="barrier" data-arg="wait"><span>${barrier.wait.label}</span><b>Lose a year</b></button>
      </div>
    </article>` : ''}
  </main>`;
}
