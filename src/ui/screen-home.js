// Title, birth, the hub (which is also where a climb ends), the passing years and credits.
import { html, money, plural, picture, oddsBadge, stamp, topbar, years } from './dom.js';
import { quoteFor, areaName } from './screen-peaks.js';

const find = (list, id) => list.find((x) => x.id === id);

export const jobName = (data, s) => (s.study
  ? find(data.careers.courses, s.study.courseId).name
  : find(data.careers.careers, s.career).name);

export function title({ data, s, best }) {
  const n = data.mountains.length;
  const alive = s && s.phase !== 'dead';
  const hero = find(data.mountains, 'matterhorn') ?? data.mountains[0];
  return html`<main class="title">
    <div class="poster">
      <p class="kicker">See the world while your knees last</p>
      <h1 tabindex="-1">Bucket<br>List</h1>
      ${picture(hero.id, `${hero.name}, drawn as a travel poster`, { eager: true })}
      <p class="strap">One life. ${n} famous mountains. Limited holiday.</p>
    </div>
    <div class="actions">
      ${alive ? html`<button class="btn primary" data-act="continue">Continue: ${s.name}, ${s.age}</button>` : ''}
      ${s && !alive ? html`<button class="btn primary" data-act="continue">Read ${s.name}’s obituary</button>` : ''}
      <button class="btn ${s ? '' : 'primary'}" data-act="new-life">${s ? 'Start a new life' : 'Be born'}</button>
      <button class="btn quiet" data-act="go" data-arg="credits">Credits and small print</button>
    </div>
    ${best.lives ? html`<p class="best">Best so far: ${plural(best.ticks, 'tick')}, by ${best.name}. Lives concluded: ${best.lives}.</p>` : ''}
  </main>`;
}

export function birth({ data, s }) {
  return html`<main class="birth">
    <article class="postcard">
      <p class="kicker">${s.generation > 1 ? `Generation ${s.generation}` : 'A birth'}</p>
      <h1 tabindex="-1">${s.name}</h1>
      <p class="lead">${s.birth.text}</p>
    </article>
    <dl class="stats">
      <div><dt>Age</dt><dd>${s.age}</dd></div>
      <div><dt>Bank</dt><dd>${money(s.cash)}</dd></div>
      <div><dt>Ticked</dt><dd>${s.ticked.length}<small>/${data.mountains.length}</small></dd></div>
    </dl>
    <p class="fine">First job: ${jobName(data, s)}. Every mountain costs money and years. You have a limited number of both.</p>
    <div class="actions dock"><button class="btn primary" data-act="begin">Start climbing</button></div>
  </main>`;
}

const LABELS = { reach: 'Within reach', stretch: 'A stretch', dream: 'The dream' };

function goalCard(ctx, kind, id) {
  const peak = find(ctx.data.mountains, id);
  const q = quoteFor(ctx, peak);
  const when = q.affordable ? 'Go now' : q.yearsToAfford === null ? 'Not on this wage'
    : ctx.s.cash >= q.cost && q.yearsToAfford <= 1 ? 'Next year' : `In ${years(q.yearsToAfford || 1)}`;
  return html`<button class="goal ${kind}" data-act="peak" data-arg="${id}">
    ${picture(id, '', { eager: true })}
    <span class="goaltag">${LABELS[kind]}</span>
    <span class="goalinfo"><b>${peak.name}</b>
      <span><span>${money(q.cost)}</span><span>${when}</span>${oddsBadge(q.word)}</span></span>
  </button>`;
}

const LIFESTYLES = [['graft', 'Graft', 'money'], ['steady', 'Steady', 'both'], ['train', 'Train', 'fitness']];

function passportLine({ data, s }, peak) {
  const inArea = s.ticked.filter((id) => find(data.mountains, id).area === peak.area).length;
  const where = `${peak.area === 'uk' ? 'the ' : ''}${areaName(data, peak.area)}`;
  return inArea === 1 ? `First in ${where}.` : `${inArea} stamps in ${where}.`;
}

// The top of the hub straight after a climb.
function result(ctx) {
  const { data, s } = ctx;
  const { peakId, outcome, text, cost } = s.lastClimb;
  const peak = find(data.mountains, peakId);
  const label = { summit: 'SUMMIT', 'turned-back': 'TURNED BACK', injured: 'INJURED', dead: 'LOST' }[outcome];
  return html`<section class="result-head ${outcome}">
    <div class="hero">${picture(peakId, peak.name, { eager: true })}${stamp(label, `slam ${outcome}`)}</div>
    <h1 tabindex="-1">${peak.name}</h1>
    ${outcome === 'summit' ? html`<p class="moment">${passportLine(ctx, peak)}</p>` : ''}
    <p>${text}</p>
    <p class="fine">Age ${s.age} · spent ${money(cost)} · ${money(s.cash)} left · ${s.ticked.length} of ${data.mountains.length} ticked</p>
  </section>`;
}

export function hub(ctx) {
  const { data, s, engine, ui, note } = ctx;
  if (s.phase === 'dead') {
    return html`<main class="hub after">${result(ctx)}
      <div class="actions dock"><button class="btn primary" data-act="close-outcome">Read the obituary</button></div></main>`;
  }
  const goals = engine.suggestGoals(s);
  const ids = ['reach', 'stretch', 'dream'].filter((k) => goals[k]);
  const after = ui.outcome && s.lastClimb;
  return html`<main class="hub ${after ? 'after' : ''}">
    ${after ? result(ctx) : html`<header class="hubhead">
      <h1 tabindex="-1">Age ${s.age}</h1>
      <dl><div><dt>Bank</dt><dd class="${s.cash < 0 ? 'neg' : ''}">${money(s.cash)}</dd></div>
        <div><dt>Fitness</dt><dd>${Math.round(s.fitness)}</dd></div>
        <div><dt>Ticked</dt><dd>${s.ticked.length}<small>/${data.mountains.length}</small></dd></div></dl>
    </header>`}
    ${note ? html`<p class="result" role="status">${note}</p>` : ''}
    ${after ? html`<h2>Next</h2>` : ''}
    <div class="goals">${ids.map((k) => goalCard(ctx, k, goals[k]))}
      ${ids.length ? '' : html`<p class="lead">Every mountain is ticked. You may now live as other people do.</p>`}</div>
    <div class="lifestyle" role="group" aria-label="How you spend your years">${LIFESTYLES.map(([id, label, gain]) => html`
      <button data-act="lifestyle" data-arg="${id}" data-key="ls:${id}" aria-pressed="${s.lifestyle === id}"><b>${label}</b><small>${gain}</small></button>`)}</div>
    <nav class="nav">
      <button data-act="go" data-arg="peaks">Peaks</button>
      <button data-act="go" data-arg="passport">Passport</button>
      <button data-act="go" data-arg="life">Life</button>
      <button data-act="a-year" aria-label="Wait a year">+1 year</button>
      <button data-act="title" aria-label="Title screen">☰</button>
    </nav>
  </main>`;
}

// Years going by, and whatever interrupts them.
export function passing({ data, s, scene, note }) {
  const p = scene?.passed ?? s.passed ?? { from: s.age, to: s.age, years: [], notes: [], saved: 0 };
  const start = scene ? scene.start : { age: s.age, cash: s.cash, fitness: s.fitness };
  const goal = find(data.mountains, s.goal);
  const card = !scene && s.phase === 'event' ? s.pendingEvent : null;
  return html`<main class="passing ${scene ? 'running' : ''}">
    <p class="kicker">${goal ? `Saving for ${goal.name}` : 'Life goes on'}</p>
    <h1 tabindex="-1"><small>Age</small> <span id="p-age">${start.age}</span></h1>
    <dl class="stats">
      <div><dt>Bank</dt><dd id="p-cash">${money(start.cash)}</dd></div>
      <div><dt>Fitness</dt><dd id="p-fit">${Math.round(start.fitness)}</dd></div>
    </dl>
    <div class="track" aria-hidden="true"><i id="p-bar"></i></div>
    ${note ? html`<p class="result">${note}</p>` : ''}
    ${scene ? html`<p class="fine center">Tap to skip</p>` : ''}
    ${(p.notes ?? []).map((n) => html`<p class="note">${n}</p>`)}
    ${card ? html`<article class="card">
      <p class="cardtext">${card.text}</p>
      <div class="choices">${card.choices.map((c, i) => html`<button class="btn choice" data-act="event" data-arg="${i}">${c.label}</button>`)}</div>
    </article>` : ''}
  </main>`;
}

export function credits() {
  return html`${topbar('Credits')}<main class="credits">
    <h2>Mountain shapes</h2>
    <p>Drawn from Mapzen/Tilezen Terrain Tiles on AWS Open Data and their source providers, including SRTM, GMTED2010, NED, EU-DEM, ArcticDEM and ETOPO1.</p>
    <p class="fine">EU-DEM was produced using Copernicus data funded by the European Union. UK terrain includes Environment Agency data © Crown copyright.</p>
    <h2>Not advice</h2>
    <p>This is a game. Its grades, prices, odds and remarks are not mountaineering advice. Real mountains require a map, a forecast and someone who knows where you are.</p>
    <p class="fine">All people in this game are invented. Your progress is stored on this device only.</p>
    ${stamp('THE END?', 'small')}
  </main>`;
}
