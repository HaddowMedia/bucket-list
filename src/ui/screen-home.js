// Title, birth, the hub (where a climb also ends) and credits.
import { html, money, plural, picture, stamp, topbar, years } from './dom.js';

const find = (list, id) => list.find((x) => x.id === id);

export function title({ data, s, best }) {
  const hero = find(data.mountains, 'matterhorn') ?? data.mountains[0];
  const alive = s && s.phase !== 'dead';
  return html`<main class="title">
    <div class="poster">
      <h1 tabindex="-1">Bucket<br>List</h1>
      ${picture(hero.id, `${hero.name}, drawn as a travel poster`, { eager: true })}
      <p class="strap">One life. ${data.mountains.length} famous mountains.</p>
    </div>
    <div class="actions">
      ${s ? html`<button class="btn primary" data-act="continue">${alive ? `Continue: ${s.name}, ${s.age}` : `Read ${s.name}’s obituary`}</button>` : ''}
      <button class="btn ${s ? '' : 'primary'}" data-act="new-life">${s ? 'Start a new life' : 'Be born'}</button>
      <button class="btn quiet" data-act="go" data-arg="credits">Credits</button>
    </div>
    ${best.lives ? html`<p class="best">Best life: ${plural(best.ticks, 'mountain')}, by ${best.name}.</p>` : ''}
  </main>`;
}

export function birth({ s }) {
  return html`<main class="birth">
    <article class="postcard">
      <h1 tabindex="-1">${s.name}</h1>
      <p class="lead">${s.birth.text}</p>
    </article>
    <div class="actions dock"><button class="btn primary" data-act="begin">Start climbing</button></div>
  </main>`;
}

const LABELS = { reach: 'Within reach', stretch: 'A stretch', dream: 'The dream' };

function card({ data, s, engine }, slot, id) {
  const peak = find(data.mountains, id);
  const q = engine.quote(s, id);
  return html`<button class="goal ${slot}" data-act="peak" data-arg="${id}">
    ${picture(id, '', { eager: true })}
    <span class="goaltag">${LABELS[slot]}</span>
    <span class="goalinfo"><b>${peak.name}</b>
      ${q.status === 'ok'
        ? html`<span><span>${money(q.cost)}</span><span>${years(q.years)}</span></span>`
        : html`<small>${q.reason}</small>`}</span>
  </button>`;
}

// The top of the hub straight after a climb.
function summit({ data, ui }) {
  const { peakId, result, firstInArea } = ui.summit;
  const peak = find(data.mountains, peakId);
  const area = find(data.areas, peak.area);
  return html`<section class="summit">
    <div class="hero">${picture(peakId, peak.name, { eager: true })}${stamp('SUMMIT', 'slam')}</div>
    <h1 tabindex="-1">${peak.name}</h1>
    ${firstInArea ? html`<p class="moment">First in ${peak.area === 'uk' ? 'the ' : ''}${area.name}</p>` : ''}
    <p>${result}</p>
  </section>`;
}

export function hub(ctx) {
  const { data, s, engine, ui, note } = ctx;
  const goals = engine.suggestGoals(s);
  const slots = ['reach', 'stretch', 'dream'].filter((k) => goals[k]);
  const done = s.ticked.length === data.mountains.length;
  const stuck = !done && !data.mountains.some((m) => engine.quote(s, m.id).status === 'ok');
  return html`<main class="hub ${ui.summit ? 'after' : ''}">
    ${ui.summit ? summit(ctx) : html`<header class="hubhead">
      <h1 tabindex="-1">Age ${s.age}</h1><p>${money(s.cash)}</p><p>${s.ticked.length} ticked</p>
    </header>`}
    ${note ? html`<p class="result" role="status">${note}</p>` : ''}
    <div class="goals">${slots.map((k) => card(ctx, k, goals[k]))}
      ${done ? html`<p class="lead">Every mountain is ticked. You may now live as other people do.</p>` : ''}</div>
    ${stuck ? html`<button class="btn primary" data-act="rest">Nothing is open. Wait a year</button>` : ''}
    <nav class="nav">
      <button data-act="go" data-arg="peaks">All mountains</button>
      <button data-act="go" data-arg="passport">Passport</button>
      <button data-act="go" data-arg="work">Work</button>
    </nav>
  </main>`;
}

export function credits() {
  return html`${topbar('Credits')}<main class="credits">
    <h2>Mountain shapes</h2>
    <p>Drawn from Mapzen/Tilezen Terrain Tiles on AWS Open Data and their source providers, including SRTM, GMTED2010, NED, EU-DEM, ArcticDEM and ETOPO1.</p>
    <p class="fine">EU-DEM was produced using Copernicus data funded by the European Union. UK terrain includes Environment Agency data © Crown copyright.</p>
    <h2>Not advice</h2>
    <p>This is a game. Its prices and remarks are not mountaineering advice. Real mountains require a map, a forecast and someone who knows where you are.</p>
    <p class="fine">All people in this game are invented. Your progress is stored on this device only.</p>
    ${stamp('THE END?', 'small')}
  </main>`;
}
